/**
 * Samlad skolvy med planeringslager & veckovis belastningsanalys (Version Bäver – Etapp 3, C2).
 *
 * Ansvarar för:
 * 1. Sammanställning av veckokolumner (HT, VT eller Hela läsåret med Jullov/Nyår-avdelare)
 *    med skolans läsårstider, lov och studiedagar som bakgrundslager via `window.SchoolCalendar`.
 * 2. Belastningsanalys per vecka utifrån påslagna planeringslager:
 *    - 3 eller fler aktiviteter samtidigt i en vecka ("⚠ X akt.")
 *    - Samma ansvarig (normaliserad textmatch, ignorerar tom/"Ej angiven") på 2+ aktiviteter
 *      samma vecka ("⚠ Dubbelbokat") med tydlig hover-tooltip som listar krockarna.
 * 3. Rendering av lager-piller, sammanfattningsrad med klickbara hoppknappar och gemensam tidslinje.
 */

(function () {
  'use strict';

  const PLAN_ACCENT_COLORS = [
    '#1B17FF',
    '#FF751F',
    '#0D9488',
    '#9333EA',
    '#D97706',
    '#2563EB',
    '#E11D48',
    '#059669'
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeResponsibleKey(raw) {
    const cleaned = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    if (
      !cleaned ||
      cleaned === 'ej angiven' ||
      cleaned === 'ej angivet' ||
      cleaned === '-' ||
      cleaned === '–' ||
      cleaned === 'ingen'
    ) {
      return '';
    }
    return cleaned;
  }

  function getPlanAccentColor(planIndex) {
    return PLAN_ACCENT_COLORS[planIndex % PLAN_ACCENT_COLORS.length];
  }

  /**
   * Skapar en kort och tydlig planeringstag för visning på aktivitetskorten i samlad skolvy.
   */
  function getShortPlanTag(planName) {
    const clean = String(planName || '').trim();
    if (!clean) return 'Planering';
    if (clean.length <= 20) return clean;
    if (/fritids/i.test(clean)) return 'Fritidshemmet';
    if (/årshjul/i.test(clean)) {
      const m = clean.match(/årshjul\s*[^\s(]*/i);
      if (m && m[0].length <= 18) return m[0];
    }
    return clean.slice(0, 18).trim() + '…';
  }

  function getPaperclipSvg(size = 10) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg>`;
  }

  /**
   * Bygger kolumnlistan (inkl. månadsgrupper & ev. Jullov/Nyår-avdelare i helårsläge)
   * utifrån skolans kalender och de planeringar som hör till valt läsår.
   */
  function buildOverviewColumns({
    schoolId,
    academicYear,
    termMode,
    plans,
    dataService,
    dateUtils,
    schoolCalendar
  }) {
    const { htYear, vtYear } = dateUtils.parseAcademicYear(academicYear, 2026);
    const calConfig =
      dataService.calendar && typeof dataService.calendar.getCalendar === 'function'
        ? dataService.calendar.getCalendar(schoolId, academicYear)
        : null;

    const allHtActs = [];
    const allVtActs = [];
    (plans || []).forEach((p) => {
      (p.activities || []).forEach((a) => {
        if ((a.term || 'ht') === 'vt') allVtActs.push(a);
        else allHtActs.push(a);
      });
    });

    const genTerm = (term, calYear, acts) => {
      const data =
        schoolCalendar && typeof schoolCalendar.generateTermWeeksForSchool === 'function'
          ? schoolCalendar.generateTermWeeksForSchool(term, calYear, calConfig, acts)
          : dateUtils.generateTermWeeks(term, calYear);

      const taggedWeeks = (data.weeks || []).map((w) => ({
        ...w,
        term,
        weekKey: `${term}-${w.weekNumber}`
      }));
      const taggedGroups = (data.monthGroups || []).map((mg) => ({
        ...mg,
        term,
        firstWeekKey: `${term}-${mg.weeks[0]}`,
        lastWeekKey: `${term}-${mg.weeks[mg.weeks.length - 1]}`
      }));
      return { weeks: taggedWeeks, monthGroups: taggedGroups };
    };

    if (termMode === 'ht') {
      const ht = genTerm('ht', htYear, allHtActs);
      return {
        htYear,
        vtYear,
        columns: ht.weeks,
        monthGroups: ht.monthGroups
      };
    }

    if (termMode === 'vt') {
      const vt = genTerm('vt', vtYear, allVtActs);
      return {
        htYear,
        vtYear,
        columns: vt.weeks,
        monthGroups: vt.monthGroups
      };
    }

    // Hela läsåret: HT + Jullov/Nyår-avdelare + VT
    const ht = genTerm('ht', htYear, allHtActs);
    const vt = genTerm('vt', vtYear, allVtActs);
    const dividerCol = {
      isDivider: true,
      weekKey: 'divider-jullov',
      label: 'Jullov / Nyår',
      shortLabel: 'Nyår',
      subtitle: `${htYear}/${vtYear}`
    };

    return {
      htYear,
      vtYear,
      columns: [...ht.weeks, dividerCol, ...vt.weeks],
      monthGroups: [
        ...ht.monthGroups,
        {
          isDivider: true,
          monthName: 'Jullov',
          colspan: 1,
          term: 'divider',
          firstWeekKey: 'divider-jullov',
          lastWeekKey: 'divider-jullov'
        },
        ...vt.monthGroups
      ]
    };
  }

  /**
   * Analyserar varje vecka för påslagna planeringslager:
   * - Hög belastning: 3 eller fler aktiviteter samtidigt under veckan
   * - Dubbelbokad ansvarig: samma normaliserade ansvarig på 2+ aktiviteter samma vecka
   */
  function analyzeWeeklyWorkload(columns, enabledPlans) {
    const workloadMap = new Map();
    const flaggedWeeks = [];

    (columns || []).forEach((col) => {
      if (col.isDivider) return;

      const entries = [];
      (enabledPlans || []).forEach((plan) => {
        const acts = Array.isArray(plan.activities) ? plan.activities : [];
        acts.forEach((act) => {
          const actTerm = act.term === 'vt' ? 'vt' : 'ht';
          if (actTerm !== col.term) return;

          let matchesWeek = false;
          if (act.isMultiActivity) {
            const endW = act.endWeek || act.executionWeek;
            matchesWeek = col.weekNumber >= act.executionWeek && col.weekNumber <= endW;
          } else {
            matchesWeek = act.executionWeek === col.weekNumber;
          }

          if (matchesWeek) {
            entries.push({ plan, activity: act });
          }
        });
      });

      // Gruppera ansvariga (normaliserat, ignorerar "Ej angiven") per unik aktivitet i denna vecka
      const responsibleBuckets = new Map();
      const registerResponsible = (rawName, entry, labelSuffix = '') => {
        const key = normalizeResponsibleKey(rawName);
        if (!key) return;
        if (!responsibleBuckets.has(key)) {
          responsibleBuckets.set(key, {
            displayName: String(rawName).trim(),
            activityIds: new Set(),
            items: []
          });
        }
        const bucket = responsibleBuckets.get(key);
        const uniqueActKey = `${entry.plan.id}::${entry.activity.id}`;
        if (!bucket.activityIds.has(uniqueActKey)) {
          bucket.activityIds.add(uniqueActKey);
          bucket.items.push({
            planName: entry.plan.name,
            title: labelSuffix
              ? `${entry.activity.title} (${labelSuffix})`
              : entry.activity.title
          });
        }
      };

      entries.forEach((entry) => {
        const act = entry.activity;
        registerResponsible(act.responsible, entry);
        if (act.isMultiActivity && Array.isArray(act.subActivities)) {
          act.subActivities.forEach((sub) => {
            if (Number(sub.week) === col.weekNumber && sub.responsible) {
              registerResponsible(sub.responsible, entry, sub.title);
            }
          });
        }
      });

      const doubleBookedEntries = [];
      responsibleBuckets.forEach((bucket) => {
        if (bucket.items.length >= 2) {
          doubleBookedEntries.push({
            responsible: bucket.displayName,
            items: bucket.items
          });
        }
      });

      const activityCount = entries.length;
      const highLoad = activityCount >= 3;
      const doubleBooked = doubleBookedEntries.length > 0;
      const hasWarning = highLoad || doubleBooked;

      const tooltipLines = [];
      if (highLoad) {
        tooltipLines.push(
          `Hög belastning i V. ${col.weekNumber} (${activityCount} aktiviteter samtidigt):`
        );
        entries.forEach((e) => {
          tooltipLines.push(`• ${e.activity.title} (${getShortPlanTag(e.plan.name)})`);
        });
      }
      if (doubleBooked) {
        if (tooltipLines.length > 0) tooltipLines.push('');
        tooltipLines.push(`Dubbelbokad ansvarig i V. ${col.weekNumber}:`);
        doubleBookedEntries.forEach((db) => {
          const actList = db.items
            .map((it) => `${it.title} [${getShortPlanTag(it.planName)}]`)
            .join(' + ');
          tooltipLines.push(`• ${db.responsible}: ${actList}`);
        });
      }

      const info = {
        weekKey: col.weekKey,
        term: col.term,
        weekNumber: col.weekNumber,
        isoYear: col.isoYear,
        intervalText: col.intervalText,
        activityCount,
        entries,
        highLoad,
        doubleBooked,
        doubleBookedEntries,
        hasWarning,
        tooltipText: tooltipLines.join('\n')
      };

      workloadMap.set(col.weekKey, info);
      if (hasWarning) {
        flaggedWeeks.push(info);
      }
    });

    return { workloadMap, flaggedWeeks };
  }

  /**
   * Renderar hela Samlad skolvy (lager-piller, sammanfattningsrad, månadshopp & gemensam tidslinje).
   */
  function renderSchoolOverview(dom, options) {
    const {
      schoolId,
      academicYear,
      termMode = 'ht',
      plans = [],
      enabledPlanIds = new Set(),
      dataService,
      dateUtils,
      schoolCalendar,
      onTogglePlan,
      onToggleAllPlans,
      onOpenActivity
    } = options;

    if (!dom || !dom.layersBar || !dom.summaryBar || !dom.thead || !dom.tbody) {
      return { scrollToCurrentWeek: () => {}, scrollToWeekKey: () => {} };
    }

    const prevScrollLeft = dom.scrollContainer ? dom.scrollContainer.scrollLeft : 0;

    // Tilldela stabil accentfärg per planering i läsåret
    const planMetaMap = new Map();
    plans.forEach((p, idx) => {
      planMetaMap.set(p.id, {
        accentColor: getPlanAccentColor(idx),
        shortTag: getShortPlanTag(p.name)
      });
    });

    const enabledPlans = plans.filter((p) => enabledPlanIds.has(p.id));

    // 1. Rendera lager-piller (På/Av per planering i valt läsår)
    dom.layersBar.innerHTML = '';

    if (plans.length === 0) {
      dom.layersBar.innerHTML = `<span class="so-layers-empty">Inga läsårsplaneringar finns för läsåret ${escapeHtml(
        academicYear
      )}. Välj ett annat läsår ovan.</span>`;
    } else {
      const labelSpan = document.createElement('span');
      labelSpan.className = 'so-layers-label';
      labelSpan.textContent = 'Planeringslager:';
      dom.layersBar.appendChild(labelSpan);

      plans.forEach((plan) => {
        const meta = planMetaMap.get(plan.id);
        const isChecked = enabledPlanIds.has(plan.id);
        const termActCount = (plan.activities || []).filter((a) =>
          termMode === 'full' ? true : (a.term || 'ht') === termMode
        ).length;

        const pillLabel = document.createElement('label');
        pillLabel.className = `so-layer-pill${isChecked ? ' is-active' : ''}`;
        pillLabel.style.setProperty('--plan-accent', meta.accentColor);
        pillLabel.title = isChecked
          ? `Klicka för att dölja "${plan.name}"`
          : `Klicka för att visa "${plan.name}"`;

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'so-layer-checkbox';
        checkbox.checked = isChecked;
        checkbox.dataset.planLayerId = plan.id;
        checkbox.addEventListener('change', () => {
          if (typeof onTogglePlan === 'function') {
            onTogglePlan(plan.id, checkbox.checked);
          }
        });

        const dot = document.createElement('span');
        dot.className = 'so-layer-dot';
        dot.setAttribute('aria-hidden', 'true');

        const nameEl = document.createElement('span');
        nameEl.className = 'so-layer-name';
        nameEl.textContent = plan.name;

        const countEl = document.createElement('span');
        countEl.className = 'so-layer-count';
        countEl.textContent = `${termActCount}`;

        pillLabel.appendChild(checkbox);
        pillLabel.appendChild(dot);
        pillLabel.appendChild(nameEl);
        pillLabel.appendChild(countEl);
        dom.layersBar.appendChild(pillLabel);
      });

      if (plans.length >= 2 && typeof onToggleAllPlans === 'function') {
        const allEnabled = enabledPlans.length === plans.length;
        const toggleAllBtn = document.createElement('button');
        toggleAllBtn.type = 'button';
        toggleAllBtn.className = 'btn btn-ghost-subtle btn-sm so-toggle-all-btn';
        toggleAllBtn.textContent = allEnabled ? 'Dölj alla' : 'Visa alla';
        toggleAllBtn.addEventListener('click', () => onToggleAllPlans(!allEnabled));
        dom.layersBar.appendChild(toggleAllBtn);
      }
    }

    // 2. Bygg kolumner & belastningsanalys
    const overviewData = buildOverviewColumns({
      schoolId,
      academicYear,
      termMode,
      plans,
      dataService,
      dateUtils,
      schoolCalendar
    });
    const { columns, monthGroups } = overviewData;
    const { workloadMap, flaggedWeeks } = analyzeWeeklyWorkload(columns, enabledPlans);

    const scrollToWeekKey = (weekKey, flashHighlight = false) => {
      if (!dom.thead || !dom.scrollContainer) return false;
      const targetTh = dom.thead.querySelector(`th[data-so-week-key="${weekKey}"]`);
      if (!targetTh) return false;
      const stickyWidth = 230;
      const offsetLeft = targetTh.offsetLeft - stickyWidth - 20;
      dom.scrollContainer.scrollTo({
        left: Math.max(0, offsetLeft),
        behavior: 'smooth'
      });
      if (flashHighlight) {
        targetTh.classList.remove('so-week-flash');
        void targetTh.offsetWidth;
        targetTh.classList.add('so-week-flash');
        setTimeout(() => targetTh.classList.remove('so-week-flash'), 1600);
      }
      return true;
    };

    const scrollToCurrentWeek = () => {
      if (!dom.thead || !dom.scrollContainer) return null;
      const targetTh = dom.thead.querySelector('th.current-week-col');
      const curInfo = dateUtils.getCurrentWeekAndYear();
      if (!targetTh) return { found: false, curInfo };
      const stickyWidth = 230;
      const offsetLeft = targetTh.offsetLeft - stickyWidth - 20;
      dom.scrollContainer.scrollTo({
        left: Math.max(0, offsetLeft),
        behavior: 'smooth'
      });
      return { found: true, curInfo };
    };

    // 3. Sammanfattningsrad med klickbara hopp-piller till markerade belastningsveckor
    dom.summaryBar.innerHTML = '';
    const summaryLeft = document.createElement('div');
    summaryLeft.className = 'so-summary-text';

    if (plans.length === 0) {
      summaryLeft.textContent = `Inga planeringar att visa för ${academicYear}.`;
    } else if (enabledPlans.length === 0) {
      summaryLeft.textContent = `Visar 0 av ${plans.length} planeringar • Slå på ett eller flera planeringslager ovan.`;
    } else if (flaggedWeeks.length === 0) {
      summaryLeft.innerHTML = `<strong>Visar ${enabledPlans.length} av ${plans.length} planeringar</strong> <span class="so-summary-sep">•</span> <span class="so-summary-ok">✓ Inga veckor med hög belastning eller dubbelbokad ansvarig</span>`;
    } else {
      summaryLeft.innerHTML = `<strong>Visar ${enabledPlans.length} av ${plans.length} planeringar</strong> <span class="so-summary-sep">•</span> <span class="so-summary-warn">⚠ ${flaggedWeeks.length} ${
        flaggedWeeks.length === 1
          ? 'vecka med hög belastning eller dubbelbokad ansvarig'
          : 'veckor med hög belastning eller dubbelbokad ansvarig'
      }</span>`;
    }
    dom.summaryBar.appendChild(summaryLeft);

    if (flaggedWeeks.length > 0) {
      const chipsWrap = document.createElement('div');
      chipsWrap.className = 'so-workload-jump-chips';

      flaggedWeeks.forEach((fw) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `so-workload-jump-chip${
          fw.doubleBooked ? ' is-double-booked' : ' is-high-load'
        }`;
        chip.title = `${fw.tooltipText}\n\nKlicka för att hoppa direkt till V. ${fw.weekNumber}`;
        const reasons = [];
        if (fw.highLoad) reasons.push(`${fw.activityCount} akt.`);
        if (fw.doubleBooked) reasons.push('Dubbelbokat');
        chip.textContent = `⚠ V. ${fw.weekNumber} (${reasons.join(' • ')})`;
        chip.addEventListener('click', () => scrollToWeekKey(fw.weekKey, true));
        chipsWrap.appendChild(chip);
      });

      dom.summaryBar.appendChild(chipsWrap);
    }

    // 4. Månadshopp
    if (dom.monthJumpPills) {
      dom.monthJumpPills.innerHTML = '';
      monthGroups.forEach((mg) => {
        if (mg.isDivider) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'month-pill-btn';
        btn.textContent = mg.monthName;
        btn.addEventListener('click', () => scrollToWeekKey(mg.firstWeekKey, false));
        dom.monthJumpPills.appendChild(btn);
      });
    }

    // 5. Rendera THEAD (Månader, Veckonummer + lov + belastningsindikator, Datumintervall)
    const currentWeekInfo = dateUtils.getCurrentWeekAndYear();
    const monthBoundaryKeys = new Set();
    monthGroups.forEach((mg) => {
      if (!mg.isDivider && mg.lastWeekKey) {
        monthBoundaryKeys.add(mg.lastWeekKey);
      }
    });

    const theadHtml = [];
    theadHtml.push('<tr class="row-months">');
    theadHtml.push('<th class="sticky-col" scope="row">Månader</th>');
    let monthTintIdx = 0;
    monthGroups.forEach((mg) => {
      if (mg.isDivider) {
        theadHtml.push(
          '<th colspan="1" class="term-divider-col term-divider-month" scope="col">Jullov</th>'
        );
        return;
      }
      const altClass = monthTintIdx % 2 === 1 ? 'month-alt' : '';
      monthTintIdx++;
      theadHtml.push(
        `<th colspan="${mg.colspan}" class="${altClass}" scope="colgroup">${escapeHtml(
          mg.monthName
        )}</th>`
      );
    });
    theadHtml.push('</tr>');

    theadHtml.push('<tr class="row-weeks">');
    theadHtml.push('<th class="sticky-col" scope="row">Veckonummer</th>');
    columns.forEach((col) => {
      if (col.isDivider) {
        theadHtml.push(
          `<th class="term-divider-col term-divider-week" scope="col" title="Övergång mellan Hösttermin och Vårtermin"><span>❄️ ${escapeHtml(
            col.shortLabel
          )}</span></th>`
        );
        return;
      }

      const isCurrent =
        col.weekNumber === currentWeekInfo.weekNumber &&
        col.isoYear === currentWeekInfo.isoYear;
      const isBoundary = monthBoundaryKeys.has(col.weekKey);
      const calMeta = col.calendarMeta || {};
      const isBreakWeek = Boolean(calMeta.isBreakWeek);
      const isBeforeStart = Boolean(calMeta.isBeforeTermStart);
      const studyDays = Array.isArray(calMeta.studyDays) ? calMeta.studyDays : [];
      const wl = workloadMap.get(col.weekKey);

      const classes = [
        isCurrent ? 'current-week-col' : '',
        isBoundary ? 'month-boundary' : '',
        isBreakWeek ? 'is-break-week' : '',
        isBeforeStart ? 'is-before-term-start' : '',
        wl && wl.hasWarning ? 'is-workload-warning-col' : ''
      ]
        .filter(Boolean)
        .join(' ');

      const currentPill = isCurrent
        ? ' <span class="current-week-header-pill">Denna vecka</span>'
        : '';

      const subBadges = [];
      if (isBreakWeek && calMeta.breakLabel) {
        subBadges.push(
          `<span class="week-break-pill" title="Lovvecka enligt skolans läsårstider">${escapeHtml(
            calMeta.breakLabel
          )}</span>`
        );
      }
      studyDays.forEach((sd) => {
        subBadges.push(
          `<span class="week-studyday-pill" title="${escapeHtml(
            `${sd.label} (${sd.shortDate})`
          )}">Studiedag ${escapeHtml(sd.shortDate)}</span>`
        );
      });
      if (wl && wl.highLoad) {
        subBadges.push(
          `<span class="so-workload-badge is-high-load" title="${escapeHtml(
            wl.tooltipText
          )}">⚠ ${wl.activityCount} akt.</span>`
        );
      }
      if (wl && wl.doubleBooked) {
        subBadges.push(
          `<span class="so-workload-badge is-double-booked" title="${escapeHtml(
            wl.tooltipText
          )}">⚠ Dubbelbokat</span>`
        );
      }

      const subBadgesHtml =
        subBadges.length > 0
          ? `<div class="week-header-sub-badges">${subBadges.join('')}</div>`
          : '';

      const headerTitle =
        wl && wl.hasWarning
          ? wl.tooltipText
          : isBreakWeek && calMeta.breakLabel
          ? `Lovvecka: ${calMeta.breakLabel}`
          : '';

      theadHtml.push(
        `<th data-so-week-key="${escapeHtml(col.weekKey)}" class="${classes}" scope="col"${
          headerTitle ? ` title="${escapeHtml(headerTitle)}"` : ''
        }><div class="week-header-top-line"><span>V. ${
          col.weekNumber
        }</span>${currentPill}</div>${subBadgesHtml}</th>`
      );
    });
    theadHtml.push('</tr>');

    theadHtml.push('<tr class="row-dates">');
    theadHtml.push('<th class="sticky-col" scope="row">Datumintervall</th>');
    columns.forEach((col) => {
      if (col.isDivider) {
        theadHtml.push(
          `<th class="term-divider-col term-divider-date">${escapeHtml(col.subtitle)}</th>`
        );
        return;
      }
      const isCurrent =
        col.weekNumber === currentWeekInfo.weekNumber &&
        col.isoYear === currentWeekInfo.isoYear;
      const isBoundary = monthBoundaryKeys.has(col.weekKey);
      const isBreakWeek = Boolean(col.calendarMeta && col.calendarMeta.isBreakWeek);
      const classes = [
        isCurrent ? 'current-week-col' : '',
        isBoundary ? 'month-boundary' : '',
        isBreakWeek ? 'is-break-week' : ''
      ]
        .filter(Boolean)
        .join(' ');
      theadHtml.push(`<th class="${classes}">${escapeHtml(col.intervalText)}</th>`);
    });
    theadHtml.push('</tr>');

    dom.thead.innerHTML = theadHtml.join('');

    // 6. Rendera TBODY (Rad 1: Planera kompakt, Rad 2: Samlad genomföranderad)
    dom.tbody.innerHTML = '';

    const combinedRows = [
      {
        id: 'borja_planera',
        name: 'Planera',
        subtitle: 'Kompakt planeringsstart (alla valda planeringar)',
        type: 'planning'
      },
      {
        id: 'genomforande_all',
        name: 'Att genomföra (Samlad)',
        subtitle: 'Alla aktiviteter från påslagna planeringar',
        type: 'execution'
      }
    ];

    const getLabelMeta = (labelId) =>
      dataService && dataService.getActivityLabelById
        ? dataService.getActivityLabelById(labelId)
        : { id: 'ovrigt', name: 'Övrigt', color: '#475569' };

    combinedRows.forEach((rowDef) => {
      const tr = document.createElement('tr');
      tr.className = `row-type-${rowDef.type}`;

      const tdHeader = document.createElement('td');
      tdHeader.className = 'sticky-col row-header-cell';
      tdHeader.innerHTML = `
        <div class="row-header-inner">
          <div class="row-header-top">
            <span class="row-title">${escapeHtml(rowDef.name)}</span>
          </div>
          <span class="row-subtitle">${escapeHtml(rowDef.subtitle)}</span>
        </div>
      `;
      tr.appendChild(tdHeader);

      columns.forEach((col) => {
        if (col.isDivider) {
          const tdDiv = document.createElement('td');
          tdDiv.className = 'timeline-cell term-divider-col term-divider-cell';
          tdDiv.setAttribute('aria-hidden', 'true');
          tr.appendChild(tdDiv);
          return;
        }

        const td = document.createElement('td');
        const isCurrent =
          col.weekNumber === currentWeekInfo.weekNumber &&
          col.isoYear === currentWeekInfo.isoYear;
        const isBoundary = monthBoundaryKeys.has(col.weekKey);
        const isBreakWeek = Boolean(col.calendarMeta && col.calendarMeta.isBreakWeek);
        const wl = workloadMap.get(col.weekKey);

        td.className = [
          'timeline-cell',
          isCurrent ? 'current-week-col' : '',
          isBoundary ? 'month-boundary' : '',
          isBreakWeek ? 'is-break-week' : '',
          wl && wl.hasWarning && rowDef.id !== 'borja_planera'
            ? 'is-workload-warning-cell'
            : ''
        ]
          .filter(Boolean)
          .join(' ');

        const stack = document.createElement('div');
        stack.className = 'cell-items-stack';

        if (rowDef.id === 'borja_planera') {
          enabledPlans.forEach((plan) => {
            const pMeta = planMetaMap.get(plan.id);
            const planActs = (plan.activities || []).filter(
              (act) =>
                (act.term === 'vt' ? 'vt' : 'ht') === col.term &&
                act.planningWeek === col.weekNumber
            );
            planActs.forEach((act) => {
              const lbl = getLabelMeta(act.labelId);
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = `planning-compact-pill has-label-theme label-theme-${lbl.id}`;
              const weekRangeStr =
                act.isMultiActivity && act.endWeek > act.executionWeek
                  ? `v. ${act.executionWeek}–${act.endWeek}`
                  : `v. ${act.executionWeek}`;
              btn.title = `[${plan.name}] ${lbl.name}: ${act.title} · Genomförs ${weekRangeStr}`;
              btn.innerHTML = `
                <span class="planning-pill-dot" aria-hidden="true"></span>
                <span class="planning-pill-label">
                  <span class="so-mini-plan-tag" style="--plan-accent: ${pMeta.accentColor};">${escapeHtml(
                pMeta.shortTag
              )}</span>
                  ${escapeHtml(act.title)} · <span class="planning-pill-week">${escapeHtml(
                weekRangeStr
              )}</span>
                </span>
              `;
              btn.addEventListener('click', () => {
                if (typeof onOpenActivity === 'function') {
                  onOpenActivity(plan.id, act.id, 0);
                }
              });
              stack.appendChild(btn);
            });
          });
        } else {
          const wlInfo = workloadMap.get(col.weekKey);
          const weekEntries = wlInfo ? wlInfo.entries : [];

          weekEntries.forEach(({ plan, activity }) => {
            const pMeta = planMetaMap.get(plan.id);
            const lbl = getLabelMeta(activity.labelId);
            const totalAtt = dataService.files.getTotalAttachmentCount(activity);

            const card = document.createElement('button');
            card.type = 'button';
            card.className = `timeline-item-card card-variant-blue has-label-theme label-theme-${lbl.id} so-overview-card`;

            const planTagHtml = `<span class="so-card-plan-tag" style="--plan-accent: ${
              pMeta.accentColor
            };" title="Planering: ${escapeHtml(plan.name)}"><span class="so-card-plan-dot"></span>${escapeHtml(
              pMeta.shortTag
            )}</span>`;

            let dateBadgeHtml = '';
            if (!activity.isMultiActivity && activity.exactDate) {
              const shortDate = dateUtils.formatExactDateShort(activity.exactDate);
              if (shortDate) {
                dateBadgeHtml = `<span class="item-date-badge">📅 ${escapeHtml(
                  shortDate
                )}</span>`;
              }
            } else if (activity.isMultiActivity) {
              const endW = activity.endWeek || activity.executionWeek;
              const spanStr =
                endW > activity.executionWeek
                  ? `Tema V.${activity.executionWeek}–${endW}`
                  : 'Tema';
              dateBadgeHtml = `<span class="item-date-badge">${escapeHtml(spanStr)}</span>`;
            }

            const doneCheckHtml =
              activity.status === 'completed'
                ? '<span class="item-card-done-check" title="Status: Genomförd">✓</span>'
                : '';

            const attBadgeHtml =
              totalAtt > 0
                ? `<span class="item-card-attach-pill">${getPaperclipSvg(10)} ${totalAtt}</span>`
                : '';

            // Visa ev. delaktivitet för denna vecka om det är ett tema
            let themeSubLineHtml = '';
            let defaultSubIdx = 0;
            if (activity.isMultiActivity && Array.isArray(activity.subActivities)) {
              const matchedSubs = [];
              activity.subActivities.forEach((sub, sIdx) => {
                if (Number(sub.week) === col.weekNumber) {
                  matchedSubs.push({ sub, sIdx });
                }
              });
              if (matchedSubs.length > 0) {
                defaultSubIdx = matchedSubs[0].sIdx;
                themeSubLineHtml = `<span class="so-card-theme-sub">${matchedSubs
                  .map(({ sub }) => `▸ ${escapeHtml(sub.title)}`)
                  .join(' · ')}</span>`;
              }
            }

            card.innerHTML = `
              <div class="so-card-plan-row">
                ${planTagHtml}
                ${doneCheckHtml}
              </div>
              <div class="item-card-top-badges">
                <span class="item-label-pill label-theme-${lbl.id}">${escapeHtml(
              lbl.name
            )}</span>
                ${dateBadgeHtml}
              </div>
              <span class="item-card-title">${escapeHtml(activity.title)}</span>
              ${themeSubLineHtml}
              <span class="item-card-meta">
                <span>${escapeHtml(activity.responsible || 'Ej angiven')}</span>
                <span class="item-card-badges-right">${attBadgeHtml}</span>
              </span>
            `;

            card.addEventListener('click', () => {
              if (typeof onOpenActivity === 'function') {
                onOpenActivity(plan.id, activity.id, defaultSubIdx);
              }
            });

            stack.appendChild(card);
          });
        }

        td.appendChild(stack);
        tr.appendChild(td);
      });

      dom.tbody.appendChild(tr);
    });

    if (dom.scrollContainer && prevScrollLeft > 0) {
      dom.scrollContainer.scrollLeft = prevScrollLeft;
    }

    return {
      scrollToCurrentWeek,
      scrollToWeekKey,
      flaggedWeeks
    };
  }

  window.SchoolOverview = {
    getShortPlanTag,
    buildOverviewColumns,
    analyzeWeeklyWorkload,
    renderSchoolOverview
  };
})();
