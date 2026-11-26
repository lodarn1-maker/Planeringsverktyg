/**
 * Dra och släpp för den horisontella tidslinjen (Version Bäver – Etapp 4, C4).
 *
 * Ansvarar för:
 * 1. Aktivering ENBART i Redigeringsläge (100 % låst i Läsläge – inga dragbara kort).
 * 2. Smidig dra-och-släpp av aktivitetskort, flerveckorsteman och kompakta planeringsbrickor
 *    mellan veckor, rader och (i "Hela läsåret") över nyårsgränsen (HT <-> VT).
 * 3. Automatisk förflyttning av exakt datum (samma veckodag i ny vecka/år), planeringsvecka
 *    samt temans hela spann och samtliga delaktiviteter.
 * 4. Skyddsräcken: Lov-/studiedags-/helgdagsvarning via `window.SchoolCalendar` före släpp
 *    samt fullständig ögonblicksbild för 1-klicks "Ångra" direkt i toast-notifieringen.
 */

(function () {
  'use strict';

  const dragRuntime = {
    activeDrag: null,
    lastDragEndAt: 0
  };

  function wasJustDragging() {
    return Date.now() - dragRuntime.lastDragEndAt < 180;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Flyttar ett ISO-datum (YYYY-MM-DD) till samma ISO-veckodag (mån–sön)
   * inuti målveckans `weekObj` (`mondayISO`).
   */
  function shiftIsoDateToWeekSameWeekday(isoDateStr, targetWeekObj, dateUtils) {
    if (!isoDateStr || !targetWeekObj || !targetWeekObj.mondayISO || !dateUtils) {
      return '';
    }
    const srcDate = dateUtils.parseISODateString(isoDateStr);
    const targetMonday = dateUtils.parseISODateString(targetWeekObj.mondayISO);
    if (!srcDate || !targetMonday) return '';
    const day = srcDate.getDay(); // 0 = sön, 1 = mån, ... 6 = lör
    const weekdayIdx = day === 0 ? 6 : day - 1;
    const moved = new Date(targetMonday.getTime());
    moved.setDate(moved.getDate() + weekdayIdx);
    return dateUtils.formatISODate(moved);
  }

  /**
   * Hämtar giltiga veckor för en specifik termin (HT eller VT) i aktuell planering.
   */
  function getWeeksForTerm(plan, targetTerm, renderedWeeks, dataService, dateUtils, schoolCalendar) {
    const cleanTerm = targetTerm === 'vt' ? 'vt' : 'ht';

    // Försök först använda redan genererade veckor för målterminen (inkl. calendarMeta)
    const fromRendered = (renderedWeeks || []).filter(
      (w) => !w.isDivider && w.term === cleanTerm
    );
    if (fromRendered.length > 0) {
      return fromRendered;
    }

    const { htYear, vtYear } = dateUtils.parseAcademicYear(plan.academicYear, 2026);
    const calYear = cleanTerm === 'vt' ? vtYear : htYear;
    const calConfig =
      dataService.calendar && typeof dataService.calendar.getCalendar === 'function'
        ? dataService.calendar.getCalendar(plan.schoolId, plan.academicYear)
        : null;
    const acts = dataService.activities.getActivitiesByTerm(plan.id, cleanTerm);

    const data =
      schoolCalendar && typeof schoolCalendar.generateTermWeeksForSchool === 'function'
        ? schoolCalendar.generateTermWeeksForSchool(cleanTerm, calYear, calConfig, acts)
        : dateUtils.generateTermWeeks(cleanTerm, calYear);

    return (data.weeks || []).map((w) => ({
      ...w,
      term: cleanTerm,
      weekKey: `${cleanTerm}-${w.weekNumber}`
    }));
  }

  function clampWeekToTermWeeks(desiredWeek, termWeeks) {
    if (!Array.isArray(termWeeks) || termWeeks.length === 0) {
      return Number(desiredWeek) || 36;
    }
    const num = Number(desiredWeek);
    const exact = termWeeks.find((w) => w.weekNumber === num);
    if (exact) return exact.weekNumber;

    const firstW = termWeeks[0].weekNumber;
    const lastW = termWeeks[termWeeks.length - 1].weekNumber;
    if (num <= firstW) return firstW;
    if (num >= lastW) return lastW;

    let closest = termWeeks[0];
    let bestDist = Math.abs(termWeeks[0].weekNumber - num);
    for (let i = 1; i < termWeeks.length; i++) {
      const d = Math.abs(termWeeks[i].weekNumber - num);
      if (d < bestDist) {
        bestDist = d;
        closest = termWeeks[i];
      }
    }
    return closest.weekNumber;
  }

  function isValidDropTarget(dragPayload, cellEl) {
    if (!dragPayload || !cellEl) return false;
    if (cellEl.classList.contains('term-divider-col')) return false;

    const targetRowId = cellEl.dataset.dropRowId;
    const targetTerm = cellEl.dataset.dropTerm;
    const targetWeek = Number(cellEl.dataset.dropWeek);
    if (!targetRowId || !targetTerm || !targetWeek) return false;

    if (dragPayload.kind === 'planning') {
      // Planeringsbricka får endast flyttas längs översta "Planera"-raden inom samma termin
      return targetRowId === 'borja_planera' && targetTerm === dragPayload.sourceTerm;
    }

    // Aktivitets- eller temakort får endast släppas på "Att genomföra" eller egna kategorirader
    return targetRowId !== 'borja_planera';
  }

  /**
   * Beräknar en uppdaterad kopia av aktiviteten utifrån dragkällan och målcellen.
   * Returnerar `{ changed: false }` om målet är identiskt med utgångsläget.
   */
  function computeMoveProposal({
    plan,
    activity,
    dragPayload,
    targetRowId,
    targetTerm,
    targetWeek,
    renderedWeeks,
    dataService,
    dateUtils,
    schoolCalendar
  }) {
    const origTerm = activity.term === 'vt' ? 'vt' : 'ht';
    const updated = deepClone(activity);

    const targetTermWeeks = getWeeksForTerm(
      plan,
      targetTerm,
      renderedWeeks,
      dataService,
      dateUtils,
      schoolCalendar
    );
    const weekByNum = new Map();
    targetTermWeeks.forEach((w) => weekByNum.set(w.weekNumber, w));

    const firstTermWeek = targetTermWeeks[0]?.weekNumber ?? targetWeek;
    const lastTermWeek =
      targetTermWeeks[targetTermWeeks.length - 1]?.weekNumber ?? targetWeek;

    // --- FALL B: Flytt av planeringsbricka längs "Planera"-raden ---
    if (dragPayload.kind === 'planning') {
      const clampedPlanW = clampWeekToTermWeeks(targetWeek, targetTermWeeks);
      if (clampedPlanW === Number(activity.planningWeek)) {
        return { changed: false };
      }
      updated.planningWeek = clampedPlanW;
      return {
        changed: true,
        kind: 'planning',
        updatedActivity: updated,
        targetTermWeeks,
        summaryMessage: `Planeringsstart för "${activity.title}" flyttad till V. ${clampedPlanW}`
      };
    }

    // --- FALL A: Flytt av enskild aktivitet eller flerveckorstema ---
    const rows = dataService.plans.getRowsForPlan(plan.id);
    const targetRowObj = rows.find((r) => r.id === targetRowId);
    const rowChanged = targetRowId !== activity.rowId;
    const sameTerm = targetTerm === origTerm;
    const termChanged = !sameTerm;

    if (
      sameTerm &&
      !rowChanged &&
      targetWeek === Number(dragPayload.sourceWeek)
    ) {
      return { changed: false };
    }

    updated.term = targetTerm;
    updated.rowId = targetRowId;

    if (!activity.isMultiActivity) {
      const origExecW = Number(activity.executionWeek) || targetWeek;
      const clampedExecW = clampWeekToTermWeeks(targetWeek, targetTermWeeks);
      const deltaWeeks = clampedExecW - origExecW;

      updated.executionWeek = clampedExecW;
      updated.endWeek = clampedExecW;

      // Flytta ev. exakt datum till samma veckodag i målveckan & rätt kalenderår
      const targetWeekObj = weekByNum.get(clampedExecW);
      if (activity.exactDate && targetWeekObj) {
        updated.exactDate = shiftIsoDateToWeekSameWeekday(
          activity.exactDate,
          targetWeekObj,
          dateUtils
        );
      }

      // Flytta ev. planeringsvecka med samma förskjutning (eller bevara framförhållning vid terminsbyte)
      if (activity.planningWeek !== null && activity.planningWeek !== undefined) {
        const origPlanW = Number(activity.planningWeek);
        if (sameTerm) {
          updated.planningWeek = clampWeekToTermWeeks(
            origPlanW + deltaWeeks,
            targetTermWeeks
          );
        } else {
          const leadWeeks = Math.max(0, origExecW - origPlanW);
          updated.planningWeek = clampWeekToTermWeeks(
            clampedExecW - leadWeeks,
            targetTermWeeks
          );
        }
      }

      const detailParts = [];
      if (updated.exactDate && dateUtils) {
        const shortD = dateUtils.formatExactDateShort(updated.exactDate);
        if (shortD) detailParts.push(shortD);
      }
      if (updated.planningWeek) {
        detailParts.push(`Planera: V. ${updated.planningWeek}`);
      }
      if (rowChanged && targetRowObj) {
        detailParts.push(`Rad: ${targetRowObj.name}`);
      }
      if (termChanged) {
        detailParts.push(targetTerm === 'vt' ? 'Vårtermin' : 'Hösttermin');
      }

      const suffix = detailParts.length > 0 ? ` (${detailParts.join(' • ')})` : '';
      return {
        changed: true,
        kind: 'activity',
        updatedActivity: updated,
        targetTermWeeks,
        summaryMessage: `"${activity.title}" flyttad till V. ${clampedExecW}${suffix}`
      };
    }

    // --- Flerveckorstema (isMultiActivity === true) ---
    const origStart = Number(activity.executionWeek) || targetWeek;
    const origEnd = Math.max(origStart, Number(activity.endWeek) || origStart);
    const spanLen = origEnd - origStart;
    const draggedFromWeek = Number(dragPayload.sourceWeek) || origStart;

    let desiredStart;
    if (sameTerm) {
      const deltaWeeks = targetWeek - draggedFromWeek;
      desiredStart = origStart + deltaWeeks;
    } else {
      const offsetInTheme = Math.max(0, draggedFromWeek - origStart);
      desiredStart = targetWeek - offsetInTheme;
    }

    const maxAllowedStart = Math.max(firstTermWeek, lastTermWeek - spanLen);
    const newStart = clampWeekToTermWeeks(
      Math.min(maxAllowedStart, Math.max(firstTermWeek, desiredStart)),
      targetTermWeeks
    );
    const newEnd = clampWeekToTermWeeks(
      Math.min(lastTermWeek, newStart + spanLen),
      targetTermWeeks
    );
    const appliedDelta = newStart - origStart;

    if (
      sameTerm &&
      !rowChanged &&
      newStart === origStart &&
      newEnd === origEnd
    ) {
      return { changed: false };
    }

    updated.executionWeek = newStart;
    updated.endWeek = Math.max(newStart, newEnd);

    // Flytta temats planeringsvecka
    if (activity.planningWeek !== null && activity.planningWeek !== undefined) {
      const origPlanW = Number(activity.planningWeek);
      if (sameTerm) {
        updated.planningWeek = clampWeekToTermWeeks(
          origPlanW + appliedDelta,
          targetTermWeeks
        );
      } else {
        const leadWeeks = Math.max(0, origStart - origPlanW);
        updated.planningWeek = clampWeekToTermWeeks(
          newStart - leadWeeks,
          targetTermWeeks
        );
      }
    }

    // Flytta samtliga delaktiviteter + ev. exakta datum till samma veckodag
    if (Array.isArray(updated.subActivities)) {
      updated.subActivities = updated.subActivities.map((sub) => {
        const origSubW = Number(sub.week) || origStart;
        const relOffset = Math.max(0, origSubW - origStart);
        const newSubW = Math.min(
          updated.endWeek,
          Math.max(updated.executionWeek, updated.executionWeek + relOffset)
        );
        const subWeekObj = weekByNum.get(newSubW);
        const newSubDate =
          sub.exactDate && subWeekObj
            ? shiftIsoDateToWeekSameWeekday(sub.exactDate, subWeekObj, dateUtils)
            : sub.exactDate || '';
        return {
          ...sub,
          week: newSubW,
          exactDate: newSubDate
        };
      });
    }

    const spanLabel =
      updated.endWeek > updated.executionWeek
        ? `V. ${updated.executionWeek}–${updated.endWeek}`
        : `V. ${updated.executionWeek}`;
    const detailParts = [];
    if (updated.planningWeek) {
      detailParts.push(`Planera: V. ${updated.planningWeek}`);
    }
    if (rowChanged && targetRowObj) {
      detailParts.push(`Rad: ${targetRowObj.name}`);
    }
    if (termChanged) {
      detailParts.push(targetTerm === 'vt' ? 'Vårtermin' : 'Hösttermin');
    }
    const suffix = detailParts.length > 0 ? ` (${detailParts.join(' • ')})` : '';

    return {
      changed: true,
      kind: 'activity',
      updatedActivity: updated,
      targetTermWeeks,
      summaryMessage: `"${activity.title}" flyttad till ${spanLabel}${suffix}`
    };
  }

  /**
   * Kontrollerar målveckan (och ev. nytt exakt datum) mot skolans kalender (lov, studiedag, röd dag).
   */
  function collectMoveCalendarWarnings(proposal, plan, dataService, schoolCalendar) {
    if (!schoolCalendar || !proposal || !proposal.updatedActivity) return [];
    const calConfig =
      dataService.calendar && typeof dataService.calendar.getCalendar === 'function'
        ? dataService.calendar.getCalendar(plan.schoolId, plan.academicYear)
        : null;
    const act = proposal.updatedActivity;
    const weeks = proposal.targetTermWeeks || [];

    const warnings = [];
    const seen = new Set();
    const pushUnique = (w) => {
      if (w && w.message && !seen.has(w.message)) {
        seen.add(w.message);
        warnings.push(w);
      }
    };

    if (proposal.kind === 'planning') {
      schoolCalendar
        .checkActivityConflicts({
          calendarConfig: calConfig,
          weeks,
          isMultiActivity: false,
          executionWeek: act.planningWeek,
          endWeek: act.planningWeek,
          exactDate: ''
        })
        .forEach(pushUnique);
      return warnings;
    }

    schoolCalendar
      .checkActivityConflicts({
        calendarConfig: calConfig,
        weeks,
        isMultiActivity: Boolean(act.isMultiActivity),
        executionWeek: act.executionWeek,
        endWeek: act.endWeek,
        exactDate: act.isMultiActivity ? '' : act.exactDate || ''
      })
      .forEach(pushUnique);

    if (act.isMultiActivity && Array.isArray(act.subActivities)) {
      act.subActivities.forEach((sub) => {
        schoolCalendar
          .checkSubActivityConflicts({
            calendarConfig: calConfig,
            weeks,
            week: sub.week,
            exactDate: sub.exactDate || ''
          })
          .forEach((w) => {
            if (w && w.message && !seen.has(w.message)) {
              const labelled = `${sub.title}: ${w.message}`;
              if (!seen.has(labelled)) {
                seen.add(labelled);
                warnings.push({ ...w, message: labelled });
              }
            }
          });
      });
    }

    return warnings;
  }

  function clearAllDropHighlights(tbodyEl) {
    if (!tbodyEl) return;
    tbodyEl
      .querySelectorAll('.is-drop-target, .is-drop-target-planning')
      .forEach((el) => {
        el.classList.remove('is-drop-target', 'is-drop-target-planning');
      });
  }

  /**
   * Kopplar dra-och-släpp på den renderade tidslinjen (tbody).
   * Gör absolut ingenting i Läsläge (`isEditMode === false`).
   */
  function attachToTimeline({
    tbodyEl,
    scrollContainerEl,
    plan,
    renderedWeeks,
    isEditMode,
    dataService,
    dateUtils,
    schoolCalendar,
    onAfterMove,
    onShowUndoToast,
    onShowToast
  }) {
    if (!tbodyEl || !plan || !isEditMode) {
      return;
    }

    // 1. Gör aktivitetskort, temakort och planeringsbrickor dragbara
    const draggableEls = tbodyEl.querySelectorAll(
      '.timeline-item-card[data-activity-id], .timeline-theme-card[data-activity-id], .planning-compact-pill[data-activity-id]'
    );

    draggableEls.forEach((el) => {
      el.setAttribute('draggable', 'true');
      el.classList.add('is-draggable-item');

      el.addEventListener('dragstart', (e) => {
        const payload = {
          kind: el.dataset.dragKind || 'activity',
          activityId: el.dataset.activityId,
          sourceWeek: Number(el.dataset.sourceWeek),
          sourceTerm: el.dataset.sourceTerm || 'ht',
          sourceRowId: el.dataset.sourceRowId || 'genomforande'
        };
        dragRuntime.activeDrag = payload;

        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try {
            e.dataTransfer.setData('text/plain', JSON.stringify(payload));
          } catch (_) {}
        }

        // Lägg på tydlig drag-stil efter ett ögonblick så webbläsarens dragbild syns tydligt
        requestAnimationFrame(() => {
          el.classList.add('is-dragging');
        });
      });

      el.addEventListener('dragend', () => {
        dragRuntime.lastDragEndAt = Date.now();
        dragRuntime.activeDrag = null;
        el.classList.remove('is-dragging');
        clearAllDropHighlights(tbodyEl);
      });
    });

    // 2. Gör giltiga målceller till dropzoner
    const dropCells = tbodyEl.querySelectorAll(
      'td.timeline-cell[data-drop-row-id][data-drop-week]'
    );

    dropCells.forEach((cell) => {
      cell.addEventListener('dragover', (e) => {
        const dragPayload = dragRuntime.activeDrag;
        if (!isValidDropTarget(dragPayload, cell)) return;

        e.preventDefault();
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'move';
        }

        const highlightClass =
          dragPayload.kind === 'planning'
            ? 'is-drop-target-planning'
            : 'is-drop-target';
        if (!cell.classList.contains(highlightClass)) {
          clearAllDropHighlights(tbodyEl);
          cell.classList.add(highlightClass);
        }
      });

      cell.addEventListener('dragleave', (e) => {
        if (e.relatedTarget && cell.contains(e.relatedTarget)) return;
        cell.classList.remove('is-drop-target', 'is-drop-target-planning');
      });

      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        clearAllDropHighlights(tbodyEl);

        let dragPayload = dragRuntime.activeDrag;
        if (!dragPayload && e.dataTransfer) {
          try {
            const raw = e.dataTransfer.getData('text/plain');
            if (raw) dragPayload = JSON.parse(raw);
          } catch (_) {}
        }
        dragRuntime.activeDrag = null;
        dragRuntime.lastDragEndAt = Date.now();

        if (!isValidDropTarget(dragPayload, cell)) return;

        const originalActivity = dataService.activities.getActivityById(
          plan.id,
          dragPayload.activityId
        );
        if (!originalActivity) return;

        const targetRowId = cell.dataset.dropRowId;
        const targetTerm = cell.dataset.dropTerm === 'vt' ? 'vt' : 'ht';
        const targetWeek = Number(cell.dataset.dropWeek);

        const proposal = computeMoveProposal({
          plan,
          activity: originalActivity,
          dragPayload,
          targetRowId,
          targetTerm,
          targetWeek,
          renderedWeeks,
          dataService,
          dateUtils,
          schoolCalendar
        });

        if (!proposal || !proposal.changed) {
          return;
        }

        // Skyddsräcke 1: Kontrollera lov, studiedag och svensk röd dag via SchoolCalendar
        const warnings = collectMoveCalendarWarnings(
          proposal,
          plan,
          dataService,
          schoolCalendar
        );
        if (warnings.length > 0) {
          const warnText = warnings.map((w) => w.message).join('\n');
          const confirmQuestion =
            proposal.kind === 'planning'
              ? `Vill du ändå flytta planeringsstarten för "${originalActivity.title}" till V. ${targetWeek}?`
              : `Vill du ändå flytta "${originalActivity.title}" hit?`;
          if (!window.confirm(`${warnText}\n\n${confirmQuestion}`)) {
            return;
          }
        }

        // Spara fullständig ögonblicksbild före flytten för 1-klicks "Ångra"
        const previousSnapshot = deepClone(originalActivity);
        const savedScrollLeft = scrollContainerEl ? scrollContainerEl.scrollLeft : 0;

        dataService.activities.saveActivity(plan.id, proposal.updatedActivity);

        if (typeof onAfterMove === 'function') {
          onAfterMove(savedScrollLeft);
        }

        // Skyddsräcke 2: Tydlig toast med "Ångra"-knapp (synlig i ca 7 sekunder)
        if (typeof onShowUndoToast === 'function') {
          onShowUndoToast(
            proposal.summaryMessage,
            () => {
              const undoScrollLeft = scrollContainerEl ? scrollContainerEl.scrollLeft : 0;
              dataService.activities.saveActivity(plan.id, previousSnapshot);
              if (typeof onAfterMove === 'function') {
                onAfterMove(undoScrollLeft);
              }
              if (typeof onShowToast === 'function') {
                onShowToast('Flytten ångrades');
              }
            },
            7000
          );
        }
      });
    });
  }

  window.TimelineDragDrop = {
    attachToTimeline,
    computeMoveProposal,
    wasJustDragging
  };
})();
