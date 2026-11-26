/**
 * Hjälpmodul för smart duplicering och kopiering över läsår (Version Bäver – Etapp 2, B1).
 *
 * Ansvarar för:
 * 1. Automatisk datumflytt till samma ISO-veckonummer och samma veckodag (mån–sön)
 *    i mål-läsårets motsvarande termin, med snygg fallback om veckonumret saknas (t.ex. V. 53).
 * 2. Verklig krockkontroll mot mål-läsårets skolkalender (lov, studiedagar, svenska röda
 *    dagar och helger) via `window.SchoolCalendar`.
 * 3. Byggande och live-omräkning av granskningsutkastet för Modal 6 (Steg B) och Modal 10.
 */

(function () {
  'use strict';

  function addDaysLocal(date, days) {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + days);
    return d;
  }

  /**
   * Returnerar veckodagsindex 0..6 (0 = måndag, 6 = söndag) för ett Date-objekt.
   */
  function getIsoWeekdayIndex(date) {
    const day = date.getDay(); // 0 = sön, 1 = mån, ..., 6 = lör
    return day === 0 ? 6 : day - 1;
  }

  /**
   * Hämtar mål-läsårets skolkalender samt kompletta terminsveckor annoterade med
   * lov-, studiedags- och helgdagsmetadata från `window.SchoolCalendar`.
   */
  function getTargetTermContext(schoolId, targetAcademicYear, term) {
    const cleanTerm = term === 'vt' ? 'vt' : 'ht';
    const { htYear, vtYear } = window.DateUtils.parseAcademicYear(
      targetAcademicYear,
      2026
    );
    const calendarYear = cleanTerm === 'vt' ? vtYear : htYear;

    let calendarConfig = null;
    if (window.DataService && window.DataService.calendar) {
      if (typeof window.DataService.calendar.getCalendarForSchoolYear === 'function') {
        calendarConfig = window.DataService.calendar.getCalendarForSchoolYear(
          schoolId,
          targetAcademicYear
        );
      } else if (typeof window.DataService.calendar.getCalendar === 'function') {
        calendarConfig = window.DataService.calendar.getCalendar(
          schoolId,
          targetAcademicYear
        );
      }
    }

    const baseTermData = window.DateUtils.generateTermWeeks(cleanTerm, calendarYear);
    const annotatedWeeks = (baseTermData.weeks || []).map((w) => ({
      ...w,
      calendarMeta:
        window.SchoolCalendar && window.SchoolCalendar.getWeekCalendarMeta
          ? window.SchoolCalendar.getWeekCalendarMeta(w, calendarConfig)
          : null
    }));

    return {
      term: cleanTerm,
      calendarYear,
      calendarConfig,
      weeks: annotatedWeeks
    };
  }

  /**
   * Säkerställer att ett veckonummer finns i målterminen (hanterar t.ex. V. 53 -> V. 52).
   */
  function clampWeekToTargetWeeks(weekNumber, targetWeeks = []) {
    const num = Number(weekNumber);
    if (!targetWeeks || targetWeeks.length === 0) {
      return { weekNumber: num || 36, fellBackWeek: false, note: '' };
    }
    const exactMatch = targetWeeks.find((w) => w.weekNumber === num);
    if (exactMatch) {
      return { weekNumber: exactMatch.weekNumber, fellBackWeek: false, note: '' };
    }

    // Hitta närmaste giltiga vecka i målterminen
    let closest = targetWeeks[0];
    let bestDist = Math.abs(targetWeeks[0].weekNumber - num);
    for (let i = 1; i < targetWeeks.length; i++) {
      const dist = Math.abs(targetWeeks[i].weekNumber - num);
      if (dist < bestDist) {
        bestDist = dist;
        closest = targetWeeks[i];
      }
    }

    return {
      weekNumber: closest.weekNumber,
      fellBackWeek: true,
      note: `V. ${num} finns inte i målåret – flyttad till V. ${closest.weekNumber}`
    };
  }

  /**
   * Flyttar ett exakt ISO-datum (YYYY-MM-DD) till samma ISO-veckonummer och samma veckodag
   * (måndag–söndag) i mål-läsårets motsvarande termin.
   */
  function shiftDateToTargetYear(isoDateStr, term, targetAcademicYear, targetWeeksOverride = null) {
    if (!isoDateStr || typeof isoDateStr !== 'string' || !isoDateStr.trim()) {
      return {
        date: '',
        weekNumber: null,
        wasShifted: false,
        fellBackWeek: false,
        note: ''
      };
    }

    const srcDate = window.DateUtils.parseISODateString(isoDateStr);
    if (!srcDate) {
      return {
        date: '',
        weekNumber: null,
        wasShifted: false,
        fellBackWeek: false,
        note: ''
      };
    }

    const srcInfo = window.DateUtils.getISOWeekInfo(srcDate);
    const weekdayIdx = getIsoWeekdayIndex(srcDate);

    let targetWeeks = targetWeeksOverride;
    if (!Array.isArray(targetWeeks) || targetWeeks.length === 0) {
      const { htYear, vtYear } = window.DateUtils.parseAcademicYear(
        targetAcademicYear,
        2026
      );
      const targetCalYear = term === 'vt' ? vtYear : htYear;
      targetWeeks = window.DateUtils.generateTermWeeks(
        term === 'vt' ? 'vt' : 'ht',
        targetCalYear
      ).weeks;
    }

    const clamped = clampWeekToTargetWeeks(srcInfo.weekNumber, targetWeeks);
    const targetWeekObj =
      targetWeeks.find((w) => w.weekNumber === clamped.weekNumber) || targetWeeks[0];

    if (!targetWeekObj || !targetWeekObj.mondayISO) {
      return {
        date: '',
        weekNumber: clamped.weekNumber,
        wasShifted: false,
        fellBackWeek: clamped.fellBackWeek,
        note: clamped.note
      };
    }

    const targetMonday = window.DateUtils.parseISODateString(targetWeekObj.mondayISO);
    const shiftedDate = addDaysLocal(targetMonday, weekdayIdx);
    const newIso = window.DateUtils.formatISODate(shiftedDate);

    return {
      date: newIso,
      weekNumber: targetWeekObj.weekNumber,
      wasShifted: newIso !== isoDateStr,
      fellBackWeek: clamped.fellBackWeek,
      note: clamped.note
    };
  }

  /**
   * Skapar en kort, tydlig krocketikett utifrån ett varningsobjekt från `window.SchoolCalendar`.
   */
  function buildShortConflictLabel(warning) {
    if (!warning || !warning.message) return 'Krock att kontrollera';
    const msg = warning.message;

    if (warning.type === 'break') {
      const m1 = msg.match(/ligger under ([^–]+?) enligt/i);
      const m2 = msg.match(/är ([^–]+?) enligt/i);
      const name = (m1 && m1[1]) || (m2 && m2[1]) || 'lov';
      return `Krockar med ${name.trim()}`;
    }
    if (warning.type === 'studyday') {
      return 'Krockar med Studiedag';
    }
    if (warning.type === 'holiday') {
      const m = msg.match(/är ([^(]+?)\s*\(/i);
      const name = (m && m[1]) || 'röd dag';
      return `Krockar med ${name.trim()}`;
    }
    if (warning.type === 'weekend') {
      return 'Infaller på helg';
    }
    return 'Kontrollera datum';
  }

  /**
   * Kontrollerar krockar mot mål-läsårets skolkalender (lov, studiedagar, svenska röda dagar & helg).
   */
  function checkProposalConflicts({
    schoolId,
    targetAcademicYear,
    term,
    isMultiActivity = false,
    executionWeek,
    endWeek,
    exactDate = ''
  }) {
    if (!window.SchoolCalendar) return [];

    const ctx = getTargetTermContext(schoolId, targetAcademicYear, term);
    const rawWarnings = window.SchoolCalendar.checkActivityConflicts({
      calendarConfig: ctx.calendarConfig,
      weeks: ctx.weeks,
      isMultiActivity,
      executionWeek: Number(executionWeek),
      endWeek: isMultiActivity
        ? Math.max(Number(executionWeek), Number(endWeek) || Number(executionWeek))
        : Number(executionWeek),
      exactDate: isMultiActivity ? '' : String(exactDate || '').trim()
    });

    return rawWarnings.map((w) => ({
      type: w.type || 'conflict',
      shortLabel: buildShortConflictLabel(w),
      message: w.message
    }));
  }

  /**
   * Bygger ett komplett redigerbart granskningsutkast för duplicering av en hel läsårsplanering (B1a).
   */
  function buildPlanDuplicationDraft(
    sourcePlan,
    {
      targetAcademicYear,
      dateMode = 'shift',
      resetChecklists = true,
      includeAttachments = true
    }
  ) {
    if (!sourcePlan) {
      return {
        items: [],
        stats: { totalActivities: 0, shiftedDatesCount: 0, conflictCount: 0 }
      };
    }

    const schoolId = sourcePlan.schoolId;
    const isSameYear = sourcePlan.academicYear === targetAcademicYear;
    const htCtx = getTargetTermContext(schoolId, targetAcademicYear, 'ht');
    const vtCtx = getTargetTermContext(schoolId, targetAcademicYear, 'vt');

    const sourceActivities = Array.isArray(sourcePlan.activities)
      ? sourcePlan.activities
      : [];

    const items = sourceActivities.map((rawAct) => {
      const term = rawAct.term === 'vt' ? 'vt' : 'ht';
      const ctx = term === 'vt' ? vtCtx : htCtx;

      const origExecWeek = Number(rawAct.executionWeek) || 36;
      const origEndWeek =
        rawAct.isMultiActivity && rawAct.endWeek
          ? Math.max(origExecWeek, Number(rawAct.endWeek))
          : origExecWeek;

      const clampedStart = clampWeekToTargetWeeks(origExecWeek, ctx.weeks);
      const clampedEnd = rawAct.isMultiActivity
        ? clampWeekToTargetWeeks(origEndWeek, ctx.weeks)
        : clampedStart;
      const clampedPlan = rawAct.planningWeek
        ? clampWeekToTargetWeeks(rawAct.planningWeek, ctx.weeks)
        : null;

      let proposedExecWeek = clampedStart.weekNumber;
      let proposedEndWeek = Math.max(proposedExecWeek, clampedEnd.weekNumber);
      let proposedPlanWeek = clampedPlan ? clampedPlan.weekNumber : null;
      let proposedExactDate = '';
      let dateWasShifted = false;
      const notes = [];

      if (clampedStart.fellBackWeek && clampedStart.note) {
        notes.push(clampedStart.note);
      }

      if (!rawAct.isMultiActivity && rawAct.exactDate) {
        if (dateMode === 'clear') {
          proposedExactDate = '';
        } else if (isSameYear) {
          proposedExactDate = rawAct.exactDate;
        } else {
          const shifted = shiftDateToTargetYear(
            rawAct.exactDate,
            term,
            targetAcademicYear,
            ctx.weeks
          );
          proposedExactDate = shifted.date;
          if (shifted.weekNumber) proposedExecWeek = shifted.weekNumber;
          dateWasShifted = shifted.wasShifted;
          if (shifted.fellBackWeek && shifted.note && !notes.includes(shifted.note)) {
            notes.push(shifted.note);
          }
        }
      }

      const subItems =
        rawAct.isMultiActivity && Array.isArray(rawAct.subActivities)
          ? rawAct.subActivities.map((sub, sIdx) => {
              const origSubWeek = Number(sub.week) || origExecWeek;
              const clampedSub = clampWeekToTargetWeeks(origSubWeek, ctx.weeks);
              let subWeek = Math.min(
                proposedEndWeek,
                Math.max(proposedExecWeek, clampedSub.weekNumber)
              );
              let subDate = '';
              let subDateShifted = false;
              let subNote = clampedSub.fellBackWeek ? clampedSub.note : '';

              if (sub.exactDate) {
                if (dateMode === 'clear') {
                  subDate = '';
                } else if (isSameYear) {
                  subDate = sub.exactDate;
                } else {
                  const sShift = shiftDateToTargetYear(
                    sub.exactDate,
                    term,
                    targetAcademicYear,
                    ctx.weeks
                  );
                  subDate = sShift.date;
                  if (sShift.weekNumber) {
                    subWeek = Math.min(
                      proposedEndWeek,
                      Math.max(proposedExecWeek, sShift.weekNumber)
                    );
                  }
                  subDateShifted = sShift.wasShifted;
                  if (sShift.fellBackWeek && sShift.note) subNote = sShift.note;
                }
              }

              const subConflicts = checkProposalConflicts({
                schoolId,
                targetAcademicYear,
                term,
                isMultiActivity: false,
                executionWeek: subWeek,
                endWeek: subWeek,
                exactDate: subDate
              });

              return {
                subIndex: sIdx,
                subId: sub.id,
                title: sub.title,
                originalWeek: origSubWeek,
                originalExactDate: sub.exactDate || '',
                week: subWeek,
                exactDate: subDate,
                dateWasShifted: subDateShifted,
                note: subNote,
                conflicts: subConflicts
              };
            })
          : [];

      const mainConflicts = checkProposalConflicts({
        schoolId,
        targetAcademicYear,
        term,
        isMultiActivity: Boolean(rawAct.isMultiActivity),
        executionWeek: proposedExecWeek,
        endWeek: proposedEndWeek,
        exactDate: proposedExactDate
      });

      return {
        sourceActivityId: rawAct.id,
        title: rawAct.title,
        labelId: rawAct.labelId,
        term,
        isMultiActivity: Boolean(rawAct.isMultiActivity),
        originalExecutionWeek: origExecWeek,
        originalEndWeek: origEndWeek,
        originalExactDate: rawAct.exactDate || '',
        executionWeek: proposedExecWeek,
        endWeek: proposedEndWeek,
        planningWeek: proposedPlanWeek,
        exactDate: proposedExactDate,
        dateWasShifted,
        notes,
        conflicts: mainConflicts,
        subItems
      };
    });

    // Sortera kronologiskt: HT först, sedan VT, sedan efter vecka
    items.sort((a, b) => {
      if (a.term !== b.term) return a.term === 'ht' ? -1 : 1;
      if (a.executionWeek !== b.executionWeek) return a.executionWeek - b.executionWeek;
      return a.title.localeCompare(b.title, 'sv');
    });

    return {
      sourcePlanId: sourcePlan.id,
      schoolId,
      targetAcademicYear,
      dateMode,
      resetChecklists: Boolean(resetChecklists),
      includeAttachments: Boolean(includeAttachments),
      items,
      stats: computeDraftStats(items)
    };
  }

  /**
   * Räknar om krockar för en enskild rad (och dess delaktiviteter) efter att läraren justerat
   * vecka eller exakt datum direkt i granskningslistan (Steg B).
   */
  function refreshDraftItemConflicts(draft, itemIndex) {
    if (!draft || !draft.items || !draft.items[itemIndex]) return;
    const item = draft.items[itemIndex];

    if (item.isMultiActivity && item.endWeek < item.executionWeek) {
      item.endWeek = item.executionWeek;
    }

    item.conflicts = checkProposalConflicts({
      schoolId: draft.schoolId,
      targetAcademicYear: draft.targetAcademicYear,
      term: item.term,
      isMultiActivity: item.isMultiActivity,
      executionWeek: item.executionWeek,
      endWeek: item.endWeek,
      exactDate: item.exactDate
    });

    if (item.isMultiActivity && Array.isArray(item.subItems)) {
      item.subItems.forEach((sub) => {
        if (sub.week < item.executionWeek) sub.week = item.executionWeek;
        if (sub.week > item.endWeek) sub.week = item.endWeek;
        sub.conflicts = checkProposalConflicts({
          schoolId: draft.schoolId,
          targetAcademicYear: draft.targetAcademicYear,
          term: item.term,
          isMultiActivity: false,
          executionWeek: sub.week,
          endWeek: sub.week,
          exactDate: sub.exactDate
        });
      });
    }

    draft.stats = computeDraftStats(draft.items);
  }

  function computeDraftStats(items = []) {
    let shiftedDatesCount = 0;
    let conflictCount = 0;

    items.forEach((item) => {
      if (!item.isMultiActivity) {
        if (item.dateWasShifted && item.exactDate) shiftedDatesCount++;
        if (item.conflicts && item.conflicts.length > 0) conflictCount++;
      } else {
        let themeHasConflict = Boolean(item.conflicts && item.conflicts.length > 0);
        (item.subItems || []).forEach((sub) => {
          if (sub.dateWasShifted && sub.exactDate) shiftedDatesCount++;
          if (sub.conflicts && sub.conflicts.length > 0) themeHasConflict = true;
        });
        if (themeHasConflict) conflictCount++;
      }
    });

    return {
      totalActivities: items.length,
      shiftedDatesCount,
      conflictCount
    };
  }

  window.DuplicationHelper = {
    getTargetTermContext,
    clampWeekToTargetWeeks,
    shiftDateToTargetYear,
    checkProposalConflicts,
    buildPlanDuplicationDraft,
    refreshDraftItemConflicts,
    computeDraftStats
  };
})();
