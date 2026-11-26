/**
 * Modul "Nu och snart" för skolans startsida (Version Bäver – Etapp 1, A1).
 *
 * Analyserar ALLA skolans läsårsplaneringar samtidigt utifrån dagens aktuella
 * ISO-vecka och renderar en kompakt, hopfällbar översiktspanel med tre lugna kategorier:
 * 1. Dags att börja planera (planningWeek är innevarande eller nästa vecka)
 * 2. Genomförs snart (genomförande denna vecka eller närmaste 2–3 veckorna)
 * 3. Planering ej påbörjad (planningWeek har passerat, genomförande ej passerat, och
 *    checklista finns men har 0 klara punkter – visas bara när den är relevant)
 */

(function () {
  'use strict';

  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Beräknar måndagens lokala Date (kl. 12:00) för en given ISO-vecka & ISO-år.
   * Ger helt exakta veckoavstånd även över årsskifte (t.ex. V. 52 -> V. 1).
   */
  function getMondayOfIsoWeek(isoYear, weekNumber) {
    const jan4 = new Date(isoYear, 0, 4, 12, 0, 0, 0);
    const day = jan4.getDay(); // 0 = sön, 1 = mån ...
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const week1Monday = new Date(jan4.getTime());
    week1Monday.setDate(week1Monday.getDate() + diffToMonday);
    const targetMonday = new Date(week1Monday.getTime());
    targetMonday.setDate(targetMonday.getDate() + (Number(weekNumber) - 1) * 7);
    return targetMonday;
  }

  /**
   * Räknar sammanlagda checklistpunkter (klara / totalt) för en enskild aktivitet eller ett tema.
   */
  function getChecklistStats(activity) {
    let total = 0;
    let done = 0;
    if (!activity) return { total, done };

    if (activity.isMultiActivity && Array.isArray(activity.subActivities)) {
      activity.subActivities.forEach((sub) => {
        if (Array.isArray(sub.checklist)) {
          total += sub.checklist.length;
          done += sub.checklist.filter((c) => c.completed).length;
        }
      });
    } else if (Array.isArray(activity.checklist)) {
      total = activity.checklist.length;
      done = activity.checklist.filter((c) => c.completed).length;
    }

    return { total, done };
  }

  function formatRelativeWeekBadge(weekDiff) {
    if (weekDiff === 0) return 'Denna vecka';
    if (weekDiff === 1) return 'Nästa vecka';
    if (weekDiff > 1) return `Om ${weekDiff} veckor`;
    if (weekDiff === -1) return 'Förra veckan';
    return `${Math.abs(weekDiff)} v. sedan`;
  }

  /**
   * Analyserar samtliga läsårsplaneringar för en skola utifrån dagens ISO-vecka.
   */
  function computeNowAndSoon(schoolId, dataService, dateUtils) {
    const ds = dataService || window.DataService;
    const du = dateUtils || window.DateUtils;
    if (!schoolId || !ds || !du) {
      return {
        currentWeek: 1,
        currentYear: 2026,
        startPlanning: [],
        upcomingExecution: [],
        notStarted: [],
        totalItems: 0
      };
    }

    const { weekNumber: curWeek, isoYear: curYear } = du.getCurrentWeekAndYear();
    const currentMondayMs = getMondayOfIsoWeek(curYear, curWeek).getTime();

    const allPlans = ds.plans.getPlansForSchool(schoolId, {
      academicYear: 'all',
      sortBy: 'created_desc'
    });

    const startPlanning = [];
    const upcomingExecution = [];
    const notStarted = [];

    allPlans.forEach((plan) => {
      const { htYear, vtYear } = du.parseAcademicYear(plan.academicYear, curYear);
      const activities = Array.isArray(plan.activities) ? plan.activities : [];

      activities.forEach((act) => {
        // Redan genomförda aktiviteter visas inte i "Nu och snart"
        if (act.status === 'completed') return;

        const term = act.term === 'vt' ? 'vt' : 'ht';
        const actYear = term === 'vt' ? vtYear : htYear;
        const execStartWeek = Number(act.executionWeek);
        const execEndWeek =
          act.isMultiActivity && act.endWeek
            ? Math.max(execStartWeek, Number(act.endWeek))
            : execStartWeek;

        if (!execStartWeek || isNaN(execStartWeek)) return;

        const execStartMs = getMondayOfIsoWeek(actYear, execStartWeek).getTime();
        const execEndMs = getMondayOfIsoWeek(actYear, execEndWeek).getTime();
        const execStartDiff = Math.round((execStartMs - currentMondayMs) / MS_PER_WEEK);
        const execEndDiff = Math.round((execEndMs - currentMondayMs) / MS_PER_WEEK);

        const checkStats = getChecklistStats(act);
        const labelMeta = ds.getActivityLabelById
          ? ds.getActivityLabelById(act.labelId)
          : { id: 'ovrigt', name: 'Övrigt' };

        const weekDisplay =
          act.isMultiActivity && execEndWeek > execStartWeek
            ? `V. ${execStartWeek}–${execEndWeek}`
            : `V. ${execStartWeek}`;

        const baseItem = {
          planId: plan.id,
          planName: plan.name,
          academicYear: plan.academicYear,
          term,
          calendarYear: actYear,
          activityId: act.id,
          title: act.title,
          labelId: labelMeta.id,
          labelName: labelMeta.name,
          responsible: act.responsible || '',
          isMultiActivity: Boolean(act.isMultiActivity),
          executionWeek: execStartWeek,
          endWeek: execEndWeek,
          weekDisplay,
          planningWeek: act.planningWeek ? Number(act.planningWeek) : null,
          exactDate: act.exactDate || '',
          checklistDone: checkStats.done,
          checklistTotal: checkStats.total,
          execStartDiff,
          execEndDiff
        };

        // 1. Dags att börja planera: planningWeek är innevarande vecka eller nästa vecka (diff 0..1)
        if (baseItem.planningWeek && execEndDiff >= 0) {
          const planMs = getMondayOfIsoWeek(actYear, baseItem.planningWeek).getTime();
          const planDiff = Math.round((planMs - currentMondayMs) / MS_PER_WEEK);

          if (planDiff >= 0 && planDiff <= 1) {
            startPlanning.push({
              ...baseItem,
              planDiff,
              timingLabel: formatRelativeWeekBadge(planDiff),
              primaryWeekBadge: `Planera V. ${baseItem.planningWeek}`
            });
          }

          // 3. Planering ej påbörjad: planningWeek har passerat (< 0), genomförande ej passerat (>= 0),
          //    och aktiviteten har checklista där 0 punkter är klara
          if (planDiff < 0 && checkStats.total > 0 && checkStats.done === 0) {
            notStarted.push({
              ...baseItem,
              planDiff,
              timingLabel: `Planeringsstart var V. ${baseItem.planningWeek}`,
              primaryWeekBadge: weekDisplay
            });
          }
        }

        // 2. Genomförs snart: denna vecka eller närmaste 2–3 veckorna (execEndDiff >= 0 && execStartDiff <= 3)
        if (execEndDiff >= 0 && execStartDiff <= 3) {
          const isOngoingNow = execStartDiff <= 0 && execEndDiff >= 0;
          upcomingExecution.push({
            ...baseItem,
            timingLabel: isOngoingNow
              ? 'Denna vecka'
              : formatRelativeWeekBadge(execStartDiff),
            primaryWeekBadge: weekDisplay
          });
        }
      });
    });

    startPlanning.sort(
      (a, b) =>
        a.planDiff - b.planDiff ||
        a.execStartDiff - b.execStartDiff ||
        a.title.localeCompare(b.title, 'sv')
    );
    upcomingExecution.sort(
      (a, b) =>
        a.execStartDiff - b.execStartDiff || a.title.localeCompare(b.title, 'sv')
    );
    notStarted.sort(
      (a, b) =>
        a.execStartDiff - b.execStartDiff ||
        a.planDiff - b.planDiff ||
        a.title.localeCompare(b.title, 'sv')
    );

    return {
      currentWeek: curWeek,
      currentYear: curYear,
      startPlanning,
      upcomingExecution,
      notStarted,
      totalItems:
        startPlanning.length + upcomingExecution.length + notStarted.length
    };
  }

  function createItemButton(item, categoryType, onOpenActivity) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nas-item-card label-theme-${item.labelId} nas-type-${categoryType}`;
    btn.title = `Öppna "${item.title}" i ${item.planName}`;

    const checkPillHtml =
      item.checklistTotal > 0
        ? `<span class="nas-check-pill ${
            item.checklistDone === 0 ? 'is-zero' : ''
          }">${item.checklistDone}/${item.checklistTotal} klara</span>`
        : '';

    const exactDatePart =
      item.exactDate && window.DateUtils
        ? ` • ${window.DateUtils.formatExactDateShort(item.exactDate)}`
        : '';

    const secondLineMeta =
      categoryType === 'start'
        ? `Genomförs ${item.weekDisplay}${exactDatePart}`
        : categoryType === 'not_started'
        ? `${item.timingLabel} • Genomförs ${item.weekDisplay}`
        : `${item.timingLabel}${exactDatePart}`;

    btn.innerHTML = `
      <div class="nas-item-top">
        <span class="nas-item-title">${escapeHtml(item.title)}</span>
        <span class="nas-item-week-pill">${escapeHtml(item.primaryWeekBadge)}</span>
      </div>
      <div class="nas-item-badges">
        <span class="item-label-pill label-theme-${item.labelId}">${escapeHtml(
      item.labelName
    )}</span>
        <span class="nas-plan-name">${escapeHtml(item.planName)}</span>
        ${checkPillHtml}
      </div>
      <div class="nas-item-subline">${escapeHtml(secondLineMeta)}</div>
    `;

    btn.addEventListener('click', () => {
      if (typeof onOpenActivity === 'function') {
        onOpenActivity(item);
      }
    });

    return btn;
  }

  function createColumnEl({ title, iconSvg, items, emptyText, colClass, categoryType, onOpenActivity }) {
    const col = document.createElement('div');
    col.className = `nas-column ${colClass}`;

    const header = document.createElement('div');
    header.className = 'nas-column-header';
    header.innerHTML = `
      <div class="nas-column-title-wrap">
        <span class="nas-column-icon" aria-hidden="true">${iconSvg}</span>
        <h3 class="nas-column-title">${escapeHtml(title)}</h3>
      </div>
      <span class="nas-column-count">${items.length}</span>
    `;
    col.appendChild(header);

    const list = document.createElement('div');
    list.className = 'nas-column-list';

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'nas-column-empty';
      empty.textContent = emptyText;
      list.appendChild(empty);
    } else {
      items.forEach((item) => {
        list.appendChild(createItemButton(item, categoryType, onOpenActivity));
      });
    }

    col.appendChild(list);
    return col;
  }

  /**
   * Renderar panelen "Nu och snart" i angiven container på skolans startsida.
   */
  function renderNowAndSoonPanel(containerEl, options = {}) {
    if (!containerEl) return null;
    const {
      schoolId,
      dataService = window.DataService,
      dateUtils = window.DateUtils,
      isCollapsed = false,
      onToggleCollapse,
      onOpenActivity
    } = options;

    const data = computeNowAndSoon(schoolId, dataService, dateUtils);
    containerEl.innerHTML = '';

    // Lugnt läge: krymp hela panelen till en enda lugn rad
    if (data.totalItems === 0) {
      const calmRow = document.createElement('div');
      calmRow.className = 'nas-calm-strip';
      calmRow.innerHTML = `
        <div class="nas-calm-left">
          <span class="nas-week-badge">V. ${data.currentWeek}</span>
          <strong class="nas-calm-title">Nu och snart:</strong>
          <span class="nas-calm-text">Lugnt läge – inga aktiviteter kräver start eller genomförande de närmaste veckorna.</span>
        </div>
      `;
      containerEl.appendChild(calmRow);
      return data;
    }

    const panel = document.createElement('div');
    panel.className = `nas-panel ${isCollapsed ? 'is-collapsed' : ''}`;

    // Sammanfattningsbrickor i panelhuvudet (syns alltid, även i hopfällt läge)
    const pills = [];
    if (data.startPlanning.length > 0) {
      pills.push(
        `<span class="nas-summary-pill nas-pill-orange">${data.startPlanning.length} att börja planera</span>`
      );
    }
    if (data.upcomingExecution.length > 0) {
      pills.push(
        `<span class="nas-summary-pill nas-pill-blue">${data.upcomingExecution.length} genomförs snart</span>`
      );
    }
    if (data.notStarted.length > 0) {
      pills.push(
        `<span class="nas-summary-pill nas-pill-amber">${data.notStarted.length} ej påbörjad</span>`
      );
    }

    const headerBar = document.createElement('div');
    headerBar.className = 'nas-panel-header';
    headerBar.innerHTML = `
      <div class="nas-header-left">
        <span class="nas-week-badge">V. ${data.currentWeek}</span>
        <div class="nas-header-titles">
          <h2 class="nas-panel-title">Nu och snart</h2>
          <span class="nas-panel-subtitle">Överblick över alla skolans planeringar</span>
        </div>
        <div class="nas-summary-pills">${pills.join('')}</div>
      </div>
      <button
        type="button"
        id="btn-toggle-now-and-soon"
        class="btn btn-secondary-outline btn-sm nas-toggle-btn"
        aria-expanded="${String(!isCollapsed)}"
      >
        <span>${isCollapsed ? 'Visa överblick' : 'Fäll ihop'}</span>
        <svg class="nas-chevron-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
    `;

    const toggleBtn = headerBar.querySelector('#btn-toggle-now-and-soon');
    if (toggleBtn && typeof onToggleCollapse === 'function') {
      toggleBtn.addEventListener('click', () => {
        onToggleCollapse(!isCollapsed);
      });
    }

    panel.appendChild(headerBar);

    if (!isCollapsed) {
      const hasNotStarted = data.notStarted.length > 0;
      const bodyGrid = document.createElement('div');
      bodyGrid.className = `nas-columns-grid ${hasNotStarted ? 'cols-3' : 'cols-2'}`;

      // Spalt 1: Dags att börja planera
      bodyGrid.appendChild(
        createColumnEl({
          title: 'Dags att börja planera',
          iconSvg:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
          items: data.startPlanning,
          emptyText: 'Inga aktiviteter har planeringsstart denna eller nästa vecka.',
          colClass: 'nas-col-start',
          categoryType: 'start',
          onOpenActivity
        })
      );

      // Spalt 2: Genomförs snart
      bodyGrid.appendChild(
        createColumnEl({
          title: 'Genomförs snart',
          iconSvg:
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>',
          items: data.upcomingExecution,
          emptyText: 'Inga aktiviteter genomförs de närmaste 3 veckorna.',
          colClass: 'nas-col-upcoming',
          categoryType: 'upcoming',
          onOpenActivity
        })
      );

      // Spalt 3: Planering ej påbörjad (visas endast när relevant, i lugn bärnstens-/orange ton)
      if (hasNotStarted) {
        bodyGrid.appendChild(
          createColumnEl({
            title: 'Planering ej påbörjad',
            iconSvg:
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
            items: data.notStarted,
            emptyText: '',
            colClass: 'nas-col-not-started',
            categoryType: 'not_started',
            onOpenActivity
          })
        );
      }

      panel.appendChild(bodyGrid);
    }

    containerEl.appendChild(panel);
    return data;
  }

  window.NowAndSoon = {
    computeNowAndSoon,
    renderNowAndSoonPanel,
    getChecklistStats
  };
})();
