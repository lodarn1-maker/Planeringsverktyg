/**
 * A3 Liggande Affisch-utskrift för personalrummet (Version Bäver – Etapp 3, C3b).
 *
 * Bygger en ren, överskådlig helårsaffisch (HT överst, VT underst) avsedd för
 * utskrift på 1 liggande A3-sida (420 × 297 mm) samt hanterar dynamisk @page-stil
 * som alltid återställs till A4 när utskriften avslutas.
 */

(function () {
  'use strict';

  const DYNAMIC_STYLE_ID = 'dynamic-print-page-style';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Injicerar dynamisk @page-regel för liggande A3 (10 mm marginal) under affischutskrift.
   */
  function applyA3LandscapePageStyle() {
    let styleEl = document.getElementById(DYNAMIC_STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = DYNAMIC_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@page { size: A3 landscape; margin: 10mm; }';
    document.body.classList.add('is-printing-a3');
  }

  /**
   * Återställer sidstorleken till standard (A4 i css/styles.css) när utskriften avslutas.
   */
  function resetDynamicPageStyle() {
    const styleEl = document.getElementById(DYNAMIC_STYLE_ID);
    if (styleEl && styleEl.parentNode) {
      styleEl.parentNode.removeChild(styleEl);
    }
    document.body.classList.remove('is-printing-a3');
  }

  function getLabelMeta(dataService, labelId) {
    if (dataService && typeof dataService.getActivityLabelById === 'function') {
      return dataService.getActivityLabelById(labelId);
    }
    return { id: 'ovrigt', name: 'Övrigt', color: '#475569' };
  }

  function buildTermBandHtml({
    term,
    calendarYear,
    termWeekData,
    rows,
    activities,
    dataService,
    dateUtils
  }) {
    const weeks = termWeekData.weeks || [];
    const monthGroups = termWeekData.monthGroups || [];
    const termTitle =
      term === 'ht'
        ? `Hösttermin ${calendarYear} (Aug–Dec)`
        : `Vårtermin ${calendarYear} (Jan–Jun)`;

    const colWidthPct = weeks.length > 0 ? (92.2 / weeks.length).toFixed(3) : '4.5';
    const colgroupHtml = [
      '<colgroup>',
      '<col style="width: 7.8%;" />',
      ...weeks.map(() => `<col style="width: ${colWidthPct}%;" />`),
      '</colgroup>'
    ].join('');

    const monthBoundaryWeeks = new Set();
    monthGroups.forEach((mg) => {
      const lastW = mg.weeks[mg.weeks.length - 1];
      if (lastW !== undefined) monthBoundaryWeeks.add(lastW);
    });

    // Rad 1: Månader
    const monthCellsHtml = monthGroups
      .map(
        (mg, idx) =>
          `<th colspan="${mg.colspan}" class="a3-month-th${
            idx % 2 === 1 ? ' is-alt' : ''
          }">${escapeHtml(mg.monthName)}</th>`
      )
      .join('');

    // Rad 2: Veckonummer + lov / studiedag
    const weekCellsHtml = weeks
      .map((w) => {
        const meta = w.calendarMeta || {};
        const isBreak = Boolean(meta.isBreakWeek);
        const isBoundary = monthBoundaryWeeks.has(w.weekNumber);
        const shortInterval = String(w.intervalText || '').split('–')[0] || '';
        const classes = [
          'a3-week-th',
          isBreak ? 'is-break-week' : '',
          isBoundary ? 'is-month-boundary' : ''
        ]
          .filter(Boolean)
          .join(' ');

        const breakHtml =
          isBreak && meta.breakLabel
            ? `<div class="a3-week-break-tag">${escapeHtml(meta.breakLabel)}</div>`
            : '';
        const studyHtml =
          Array.isArray(meta.studyDays) && meta.studyDays.length > 0
            ? `<div class="a3-week-study-tag">Studiedag ${escapeHtml(
                meta.studyDays[0].shortDate || ''
              )}</div>`
            : '';

        return `<th class="${classes}">
          <div class="a3-week-num">V.${w.weekNumber}</div>
          <div class="a3-week-date">${escapeHtml(shortInterval)}</div>
          ${breakHtml}${studyHtml}
        </th>`;
      })
      .join('');

    // Raderna i planeringen: Planera + Att genomföra + ev. egna rader (som har aktiviteter eller alltid standardrader)
    const visibleRows = rows.filter((r) => {
      if (r.isSystem) return true;
      return activities.some((a) => a.rowId === r.id);
    });

    const bodyRowsHtml = visibleRows
      .map((row) => {
        const isPlanningRow = row.id === 'borja_planera';
        const cellsHtml = weeks
          .map((w) => {
            const meta = w.calendarMeta || {};
            const isBreak = Boolean(meta.isBreakWeek);
            const isBoundary = monthBoundaryWeeks.has(w.weekNumber);
            const tdClasses = [
              'a3-cell',
              isPlanningRow ? 'is-plan-row-cell' : '',
              isBreak ? 'is-break-week' : '',
              isBoundary ? 'is-month-boundary' : ''
            ]
              .filter(Boolean)
              .join(' ');

            if (isPlanningRow) {
              const planActs = activities.filter((a) => a.planningWeek === w.weekNumber);
              const pillsHtml = planActs
                .map((act) => {
                  const lbl = getLabelMeta(dataService, act.labelId);
                  return `<div class="a3-plan-pill label-theme-${lbl.id}">
                    <span class="a3-plan-dot"></span>
                    <span class="a3-plan-text">${escapeHtml(act.title)} (v.${
                    act.executionWeek
                  })</span>
                  </div>`;
                })
                .join('');
              return `<td class="${tdClasses}">${pillsHtml}</td>`;
            }

            const cellActs = activities.filter((act) => {
              if (act.rowId !== row.id) return false;
              if (act.isMultiActivity) {
                const endW = act.endWeek || act.executionWeek;
                return w.weekNumber >= act.executionWeek && w.weekNumber <= endW;
              }
              return act.executionWeek === w.weekNumber;
            });

            const cardsHtml = cellActs
              .map((act) => {
                const lbl = getLabelMeta(dataService, act.labelId);
                let subLine = '';
                if (act.isMultiActivity) {
                  const subsInWeek = (act.subActivities || []).filter(
                    (s) => Number(s.week) === w.weekNumber
                  );
                  if (subsInWeek.length > 0) {
                    subLine = subsInWeek
                      .map((s) => {
                        const d =
                          s.exactDate && dateUtils
                            ? ` (${dateUtils.formatExactDateShort(s.exactDate)})`
                            : '';
                        return `▸ ${s.title}${d}`;
                      })
                      .join(' · ');
                  } else {
                    const endW = act.endWeek || act.executionWeek;
                    subLine = endW > act.executionWeek ? `Tema V.${act.executionWeek}–${endW}` : 'Tema';
                  }
                } else if (act.exactDate && dateUtils) {
                  subLine = dateUtils.formatExactDateShort(act.exactDate);
                }

                const doneTick = act.status === 'completed' ? ' ✓' : '';

                return `<div class="a3-act-card label-theme-${lbl.id}${
                  act.isMultiActivity ? ' is-theme' : ''
                }">
                  <div class="a3-act-title">${escapeHtml(act.title)}${doneTick}</div>
                  ${subLine ? `<div class="a3-act-sub">${escapeHtml(subLine)}</div>` : ''}
                </div>`;
              })
              .join('');

            return `<td class="${tdClasses}">${cardsHtml}</td>`;
          })
          .join('');

        return `<tr class="${isPlanningRow ? 'a3-tr-plan' : 'a3-tr-exec'}">
          <th class="a3-row-label" scope="row">${escapeHtml(row.name)}</th>
          ${cellsHtml}
        </tr>`;
      })
      .join('');

    return `
      <section class="a3-term-band">
        <div class="a3-term-band-header">
          <span class="a3-term-band-title">${escapeHtml(termTitle)}</span>
          <span class="a3-term-band-count">${activities.length} ${
      activities.length === 1 ? 'aktivitet' : 'aktiviteter'
    }</span>
        </div>
        <table class="a3-poster-table">
          ${colgroupHtml}
          <thead>
            <tr class="a3-tr-months">
              <th class="a3-corner-th">Månad</th>
              ${monthCellsHtml}
            </tr>
            <tr class="a3-tr-weeks">
              <th class="a3-corner-th">Vecka</th>
              ${weekCellsHtml}
            </tr>
          </thead>
          <tbody>
            ${bodyRowsHtml}
          </tbody>
        </table>
      </section>
    `;
  }

  /**
   * Genererar komplett HTML för liggande A3-affisch för hela läsåret (HT + VT).
   */
  function buildA3PosterHtml({ school, plan, dataService, dateUtils, schoolCalendar }) {
    if (!plan || !dataService || !dateUtils) return '';

    const { htYear, vtYear } = dateUtils.parseAcademicYear(plan.academicYear, 2026);
    const calConfig =
      dataService.calendar && typeof dataService.calendar.getCalendar === 'function'
        ? dataService.calendar.getCalendar(plan.schoolId, plan.academicYear)
        : null;

    const rows = dataService.plans.getRowsForPlan(plan.id);
    const htActivities = dataService.activities.getActivitiesByTerm(plan.id, 'ht');
    const vtActivities = dataService.activities.getActivitiesByTerm(plan.id, 'vt');

    const getWeeks = (term, calYear, acts) => {
      if (schoolCalendar && typeof schoolCalendar.generateTermWeeksForSchool === 'function') {
        return schoolCalendar.generateTermWeeksForSchool(term, calYear, calConfig, acts);
      }
      return dateUtils.generateTermWeeks(term, calYear);
    };

    const htWeekData = getWeeks('ht', htYear, htActivities);
    const vtWeekData = getWeeks('vt', vtYear, vtActivities);

    const labels = dataService.ACTIVITY_LABELS || [];
    const legendHtml = labels
      .map(
        (lbl) => `
        <span class="a3-legend-pill label-theme-${lbl.id}">
          <span class="a3-legend-dot"></span>
          <span>${escapeHtml(lbl.name)}</span>
        </span>
      `
      )
      .join('');

    const todayStr = dateUtils.formatSwedishDate(new Date().toISOString());
    const totalCount = htActivities.length + vtActivities.length;

    const htBandHtml = buildTermBandHtml({
      term: 'ht',
      calendarYear: htYear,
      termWeekData: htWeekData,
      rows,
      activities: htActivities,
      dataService,
      dateUtils
    });

    const vtBandHtml = buildTermBandHtml({
      term: 'vt',
      calendarYear: vtYear,
      termWeekData: vtWeekData,
      rows,
      activities: vtActivities,
      dataService,
      dateUtils
    });

    return `
      <div class="a3-poster-doc" data-poster-academic-year="${escapeHtml(plan.academicYear)}">
        <header class="a3-poster-header">
          <div class="a3-poster-header-left">
            <div class="a3-poster-brand-row">
              <span class="a3-poster-school">${escapeHtml(
                school ? school.name : 'Skolåret.se'
              )}</span>
              <span class="a3-poster-year-pill">Läsår ${escapeHtml(plan.academicYear)}</span>
              <span class="a3-poster-count-pill">Hela läsåret • ${totalCount} aktiviteter</span>
            </div>
            <h1 class="a3-poster-title">${escapeHtml(plan.name)}</h1>
          </div>
          <div class="a3-poster-header-right">
            <div class="a3-legend-row" aria-label="Färgförklaring för etiketter">
              ${legendHtml}
            </div>
            <div class="a3-poster-meta-line">
              Grå kolumner = skolans lovveckor • Utskriven ${escapeHtml(todayStr)} • Skolåret.se
            </div>
          </div>
        </header>

        <div class="a3-poster-bands">
          ${htBandHtml}
          ${vtBandHtml}
        </div>
      </div>
    `;
  }

  window.PrintPoster = {
    applyA3LandscapePageStyle,
    resetDynamicPageStyle,
    buildA3PosterHtml
  };
})();
