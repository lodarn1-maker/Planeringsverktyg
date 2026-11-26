/**
 * Skolkalender-modul för Skolåret.se (Version Bäver – Etapp 1, C1).
 *
 * Ansvarar för:
 * 1. Beräkning av svenska röda dagar (helgdagar) för valfritt kalenderår.
 * 2. Standardmallar för skolans läsårstider, lov och studiedagar per läsår.
 * 3. Generering av terminsveckor anpassade efter skolans faktiska terminsstart/-slut
 *    (med 2 veckors planeringsmarginal före terminsstart samt garanti att inga veckor
 *    som redan har aktiviteter eller planeringsstart försvinner).
 * 4. Veckomarkering (gråtonade lovveckor + studiedagsmarkering i kolumnhuvudet).
 * 5. Krockkontroll (vänliga, icke-blockerande varningar när en aktivitet eller
 *    delaktivitet hamnar under ett lov, på en studiedag eller svensk röd dag).
 */

(function () {
  'use strict';

  function createLocalDate(year, monthIndex, day) {
    return new Date(year, monthIndex, day, 12, 0, 0, 0);
  }

  function addDaysLocal(date, days) {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + days);
    return d;
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseISO(isoStr) {
    if (window.DateUtils && window.DateUtils.parseISODateString) {
      return window.DateUtils.parseISODateString(isoStr);
    }
    if (!isoStr || typeof isoStr !== 'string') return null;
    const parts = isoStr.trim().split('-');
    if (parts.length !== 3) return null;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
    return createLocalDate(y, m, d);
  }

  /**
   * Beräknar Påskdagen för ett givet gregorianskt år (Meeus/Jones/Butcher).
   */
  function getEasterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31) - 1; // 0-baserad
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return createLocalDate(year, month, day);
  }

  /**
   * Beräknar Midsommarafton (fredagen mellan 19 och 25 juni).
   */
  function getMidsummerEve(year) {
    for (let day = 19; day <= 25; day++) {
      const d = createLocalDate(year, 5, day);
      if (d.getDay() === 5) return d; // Fredag
    }
    return createLocalDate(year, 5, 19);
  }

  /**
   * Beräknar Alla helgons dag (lördagen mellan 31 oktober och 6 november).
   */
  function getAllSaintsDay(year) {
    let cur = createLocalDate(year, 9, 31); // 31 okt
    for (let i = 0; i < 7; i++) {
      if (cur.getDay() === 6) return cur; // Lördag
      cur = addDaysLocal(cur, 1);
    }
    return createLocalDate(year, 10, 1);
  }

  /**
   * Returnerar alla svenska röda dagar (inkl. Midsommarafton och Julafton som
   * alltid är skolfria dagar i Sverige) för valt kalenderår.
   *
   * @param {number} year
   * @returns {Array<{ date: string, name: string, isOfficialRedDay: boolean }>}
   */
  function getSwedishHolidaysForYear(year) {
    const y = Number(year);
    if (!y || isNaN(y)) return [];

    const easter = getEasterSunday(y);
    const goodFriday = addDaysLocal(easter, -2);
    const easterMonday = addDaysLocal(easter, 1);
    const ascensionDay = addDaysLocal(easter, 39);
    const midsummerEve = getMidsummerEve(y);
    const midsummerDay = addDaysLocal(midsummerEve, 1);
    const allSaints = getAllSaintsDay(y);

    const list = [
      { date: `${y}-01-01`, name: 'Nyårsdagen', isOfficialRedDay: true },
      { date: `${y}-01-06`, name: 'Trettondedag jul', isOfficialRedDay: true },
      { date: toISODate(goodFriday), name: 'Långfredagen', isOfficialRedDay: true },
      { date: toISODate(easter), name: 'Påskdagen', isOfficialRedDay: true },
      { date: toISODate(easterMonday), name: 'Annandag påsk', isOfficialRedDay: true },
      { date: `${y}-05-01`, name: 'Första maj', isOfficialRedDay: true },
      { date: toISODate(ascensionDay), name: 'Kristi himmelsfärdsdag', isOfficialRedDay: true },
      { date: `${y}-06-06`, name: 'Sveriges nationaldag', isOfficialRedDay: true },
      { date: toISODate(midsummerEve), name: 'Midsommarafton', isOfficialRedDay: false },
      { date: toISODate(midsummerDay), name: 'Midsommardagen', isOfficialRedDay: true },
      { date: toISODate(allSaints), name: 'Alla helgons dag', isOfficialRedDay: true },
      { date: `${y}-12-24`, name: 'Julafton', isOfficialRedDay: false },
      { date: `${y}-12-25`, name: 'Juldagen', isOfficialRedDay: true },
      { date: `${y}-12-26`, name: 'Annandag jul', isOfficialRedDay: true }
    ];

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }

  function getSwedishHolidayMap(year) {
    const map = new Map();
    getSwedishHolidaysForYear(year).forEach((h) => {
      map.set(h.date, h);
    });
    return map;
  }

  /**
   * Hittar måndag och fredag för en given ISO-vecka och år.
   */
  function getIsoWeekRange(isoYear, weekNumber) {
    const jan4 = createLocalDate(isoYear, 0, 4);
    const day = jan4.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const week1Monday = addDaysLocal(jan4, diffToMonday);
    const monday = addDaysLocal(week1Monday, (weekNumber - 1) * 7);
    const friday = addDaysLocal(monday, 4);
    const sunday = addDaysLocal(monday, 6);
    return {
      mondayISO: toISODate(monday),
      fridayISO: toISODate(friday),
      sundayISO: toISODate(sunday)
    };
  }

  /**
   * Skapar en realistisk svensk standardkalender (läsårstider, lov och exempel-studiedagar)
   * för ett givet läsår, t.ex. "2026/2027".
   */
  function createDefaultSchoolCalendar(academicYear = '2026/2027', schoolId = '') {
    const parsed = window.DateUtils
      ? window.DateUtils.parseAcademicYear(academicYear, 2026)
      : { htYear: 2026, vtYear: 2027 };
    const { htYear, vtYear } = parsed;

    // Skräddarsydda, realistiska datum för standardläsåret 2026/2027
    if (htYear === 2026 && vtYear === 2027) {
      return {
        schoolId: schoolId || '',
        academicYear: `${htYear}/${vtYear}`,
        htStartDate: '2026-08-18',
        htEndDate: '2026-12-18',
        vtStartDate: '2027-01-11',
        vtEndDate: '2027-06-11',
        breaks: [
          {
            id: 'brk-hostlov-2627',
            name: 'Höstlov',
            startDate: '2026-10-26',
            endDate: '2026-10-30'
          },
          {
            id: 'brk-jullov-2627',
            name: 'Jullov',
            startDate: '2026-12-19',
            endDate: '2027-01-10'
          },
          {
            id: 'brk-sportlov-2627',
            name: 'Sportlov',
            startDate: '2027-03-01',
            endDate: '2027-03-05'
          },
          {
            id: 'brk-pasklov-2627',
            name: 'Påsklov',
            startDate: '2027-03-29',
            endDate: '2027-04-02'
          }
        ],
        studyDays: [
          {
            id: 'sd-2627-1',
            date: '2026-09-23',
            label: 'Studiedag – Kollegialt lärande'
          },
          {
            id: 'sd-2627-2',
            date: '2026-11-02',
            label: 'Studiedag – Halvterminsavstämning'
          },
          {
            id: 'sd-2627-3',
            date: '2027-05-07',
            label: 'Studiedag – Utvärdering & planering'
          }
        ]
      };
    }

    // Generell realistisk standardmall för övriga läsår (t.ex. 2025/2026, 2027/2028)
    const hostlovRange = getIsoWeekRange(htYear, 44);
    const sportlovRange = getIsoWeekRange(vtYear, 9);
    const easter = getEasterSunday(vtYear);
    const easterWeekInfo = window.DateUtils
      ? window.DateUtils.getISOWeekInfo(addDaysLocal(easter, 1))
      : { weekNumber: 14 };
    const pasklovRange = getIsoWeekRange(vtYear, easterWeekInfo.weekNumber);

    return {
      schoolId: schoolId || '',
      academicYear: `${htYear}/${vtYear}`,
      htStartDate: `${htYear}-08-18`,
      htEndDate: `${htYear}-12-18`,
      vtStartDate: `${vtYear}-01-10`,
      vtEndDate: `${vtYear}-06-11`,
      breaks: [
        {
          id: `brk-hostlov-${htYear}`,
          name: 'Höstlov',
          startDate: hostlovRange.mondayISO,
          endDate: hostlovRange.fridayISO
        },
        {
          id: `brk-jullov-${htYear}`,
          name: 'Jullov',
          startDate: `${htYear}-12-19`,
          endDate: `${vtYear}-01-09`
        },
        {
          id: `brk-sportlov-${vtYear}`,
          name: 'Sportlov',
          startDate: sportlovRange.mondayISO,
          endDate: sportlovRange.fridayISO
        },
        {
          id: `brk-pasklov-${vtYear}`,
          name: 'Påsklov',
          startDate: pasklovRange.mondayISO,
          endDate: pasklovRange.fridayISO
        }
      ],
      studyDays: []
    };
  }

  /**
   * Normaliserar ett kalenderobjekt så att alla fält alltid har ren struktur.
   */
  function normalizeCalendarObject(raw, academicYear = '2026/2027', schoolId = '') {
    const fallback = createDefaultSchoolCalendar(academicYear, schoolId);
    if (!raw || typeof raw !== 'object') {
      return fallback;
    }

    const breaks = Array.isArray(raw.breaks)
      ? raw.breaks
          .filter((b) => b && b.startDate && b.endDate)
          .map((b, idx) => {
            const start = String(b.startDate).trim();
            const end = String(b.endDate).trim();
            return {
              id: b.id || `brk-${Date.now()}-${idx}`,
              name: String(b.name || 'Lov').trim() || 'Lov',
              startDate: start <= end ? start : end,
              endDate: end >= start ? end : start
            };
          })
          .sort((a, b) => a.startDate.localeCompare(b.startDate))
      : fallback.breaks;

    const studyDays = Array.isArray(raw.studyDays)
      ? raw.studyDays
          .filter((s) => s && s.date)
          .map((s, idx) => ({
            id: s.id || `sd-${Date.now()}-${idx}`,
            date: String(s.date).trim(),
            label: String(s.label || 'Studiedag').trim() || 'Studiedag'
          }))
          .sort((a, b) => a.date.localeCompare(b.date))
      : fallback.studyDays;

    return {
      schoolId: raw.schoolId || schoolId || fallback.schoolId,
      academicYear: raw.academicYear || academicYear || fallback.academicYear,
      htStartDate: String(raw.htStartDate || fallback.htStartDate || '').trim(),
      htEndDate: String(raw.htEndDate || fallback.htEndDate || '').trim(),
      vtStartDate: String(raw.vtStartDate || fallback.vtStartDate || '').trim(),
      vtEndDate: String(raw.vtEndDate || fallback.vtEndDate || '').trim(),
      breaks,
      studyDays
    };
  }

  /**
   * Formaterar ISO-datum (YYYY-MM-DD) kort som "23/9".
   */
  function formatDayMonthNumeric(isoDateStr) {
    const d = parseISO(isoDateStr);
    if (!d) return isoDateStr || '';
    return `${d.getDate()}/${d.getMonth() + 1}`;
  }

  /**
   * Kontrollerar om en specifik vecka (weekObj) täcks av lov, innehåller studiedagar
   * eller svenska röda dagar.
   */
  function getWeekCalendarMeta(weekObj, calendarConfig) {
    const result = {
      isBreakWeek: false,
      breakNames: [],
      breakLabel: '',
      studyDays: [],
      holidays: [],
      isBeforeTermStart: false
    };

    if (!weekObj || !weekObj.mondayISO || !weekObj.sundayISO) return result;

    const cal = calendarConfig || null;
    const days = window.DateUtils
      ? window.DateUtils.getDaysOfWeekObject(weekObj)
      : [];
    const weekdays = days.slice(0, 5); // Måndag–Fredag

    // 1. Svenska röda dagar i veckan
    const holidayMap = getSwedishHolidayMap(weekObj.isoYear);
    // Kolla även intilliggande år om veckan spänner över nyår
    const mondayYear = parseInt(weekObj.mondayISO.slice(0, 4), 10);
    const sundayYear = parseInt(weekObj.sundayISO.slice(0, 4), 10);
    if (mondayYear && mondayYear !== weekObj.isoYear) {
      getSwedishHolidaysForYear(mondayYear).forEach((h) => holidayMap.set(h.date, h));
    }
    if (sundayYear && sundayYear !== weekObj.isoYear) {
      getSwedishHolidaysForYear(sundayYear).forEach((h) => holidayMap.set(h.date, h));
    }

    days.forEach((d) => {
      const hol = holidayMap.get(d.iso);
      if (hol) {
        result.holidays.push({
          date: d.iso,
          name: hol.name,
          shortDate: d.dateNumeric,
          isWeekday: weekdays.some((wd) => wd.iso === d.iso)
        });
      }
    });

    if (!cal) return result;

    // 2. Lovveckor (räkna hur många skoldagar mån–fre som träffas av varje lov)
    const matchedBreaks = [];
    (cal.breaks || []).forEach((brk) => {
      if (!brk.startDate || !brk.endDate) return;
      let weekdayOverlap = 0;
      weekdays.forEach((wd) => {
        if (wd.iso >= brk.startDate && wd.iso <= brk.endDate) {
          weekdayOverlap++;
        }
      });
      if (weekdayOverlap >= 3) {
        matchedBreaks.push(brk.name);
      }
    });

    if (matchedBreaks.length > 0) {
      result.isBreakWeek = true;
      result.breakNames = matchedBreaks;
      result.breakLabel = matchedBreaks[0];
    }

    // 3. Studiedagar i veckan
    (cal.studyDays || []).forEach((sd) => {
      if (sd.date >= weekObj.mondayISO && sd.date <= weekObj.sundayISO) {
        result.studyDays.push({
          id: sd.id,
          date: sd.date,
          label: sd.label || 'Studiedag',
          shortDate: formatDayMonthNumeric(sd.date)
        });
      }
    });

    return result;
  }

  /**
   * Genererar terminsveckor anpassade efter skolans läsårstider (htStartDate/htEndDate
   * respektive vtStartDate/vtEndDate) med 2 veckors planeringsmarginal före terminsstart.
   *
   * Säkerhetsgaranti: Varje vecka som redan innehåller befintliga aktiviteter
   * (executionWeek, endWeek, planningWeek eller subActivities[].week) inkluderas alltid!
   */
  function generateTermWeeksForSchool(
    term,
    calendarYear,
    calendarConfig,
    existingActivities = []
  ) {
    const base = window.DateUtils.generateTermWeeks(term, calendarYear);
    const allWeeks = base.weeks || [];
    if (allWeeks.length === 0) {
      return { weeks: [], monthGroups: [] };
    }

    const startDateStr =
      calendarConfig && term === 'ht'
        ? calendarConfig.htStartDate
        : calendarConfig
        ? calendarConfig.vtStartDate
        : '';
    const endDateStr =
      calendarConfig && term === 'ht'
        ? calendarConfig.htEndDate
        : calendarConfig
        ? calendarConfig.vtEndDate
        : '';

    let termStartWeekNum = null;
    let termEndWeekNum = null;

    if (startDateStr) {
      const sInfo = window.DateUtils.getWeekInfoFromISODate(startDateStr);
      if (sInfo && sInfo.isoYear === Number(calendarYear)) {
        termStartWeekNum = sInfo.weekNumber;
      }
    }
    if (endDateStr) {
      const eInfo = window.DateUtils.getWeekInfoFromISODate(endDateStr);
      if (eInfo && eInfo.isoYear === Number(calendarYear)) {
        termEndWeekNum = eInfo.weekNumber;
      }
    }

    let minVisibleWeek = allWeeks[0].weekNumber;
    let maxVisibleWeek = allWeeks[allWeeks.length - 1].weekNumber;

    if (termStartWeekNum !== null) {
      // 2 veckors planeringsmarginal före skolans terminsstart
      minVisibleWeek = Math.max(allWeeks[0].weekNumber, termStartWeekNum - 2);
    }
    if (termEndWeekNum !== null) {
      // Inkludera terminsslut + eventuell nästföljande jullovsvecka om aktiviteter finns
      maxVisibleWeek = Math.min(allWeeks[allWeeks.length - 1].weekNumber, termEndWeekNum);
    }

    // Säkerställ att ingen befintlig aktivitet eller planeringsvecka någonsin kapas bort
    (existingActivities || []).forEach((act) => {
      if (!act) return;
      const wCandidates = [act.executionWeek, act.endWeek, act.planningWeek];
      if (Array.isArray(act.subActivities)) {
        act.subActivities.forEach((sub) => {
          if (sub && sub.week) wCandidates.push(sub.week);
        });
      }
      wCandidates.forEach((wNum) => {
        const n = Number(wNum);
        if (!isNaN(n) && n > 0) {
          if (n < minVisibleWeek) minVisibleWeek = Math.max(allWeeks[0].weekNumber, n);
          if (n > maxVisibleWeek) {
            maxVisibleWeek = Math.min(allWeeks[allWeeks.length - 1].weekNumber, n);
          }
        }
      });
    });

    // Säkerställ att även innevarande vecka inkluderas om den ligger inom samma termins grundveckor
    const curInfo = window.DateUtils.getCurrentWeekAndYear();
    if (curInfo && curInfo.isoYear === Number(calendarYear)) {
      const hasCurInTerm = allWeeks.some((w) => w.weekNumber === curInfo.weekNumber);
      if (hasCurInTerm) {
        if (curInfo.weekNumber < minVisibleWeek) minVisibleWeek = curInfo.weekNumber;
        if (curInfo.weekNumber > maxVisibleWeek) maxVisibleWeek = curInfo.weekNumber;
      }
    }

    const filteredWeeks = allWeeks
      .filter((w) => w.weekNumber >= minVisibleWeek && w.weekNumber <= maxVisibleWeek)
      .map((w) => {
        const meta = getWeekCalendarMeta(w, calendarConfig);
        if (termStartWeekNum !== null && w.weekNumber < termStartWeekNum) {
          meta.isBeforeTermStart = true;
        }
        return {
          ...w,
          calendarMeta: meta
        };
      });

    const finalWeeks =
      filteredWeeks.length > 0
        ? filteredWeeks
        : allWeeks.map((w) => ({
            ...w,
            calendarMeta: getWeekCalendarMeta(w, calendarConfig)
          }));

    // Bygg månadsgrupper (colspan) enligt 4-dagarsregeln för de visade veckorna
    const monthGroups = [];
    for (const w of finalWeeks) {
      const lastGroup = monthGroups[monthGroups.length - 1];
      if (lastGroup && lastGroup.monthIndex === w.monthIndex) {
        lastGroup.colspan += 1;
        lastGroup.weeks.push(w.weekNumber);
      } else {
        monthGroups.push({
          monthIndex: w.monthIndex,
          monthName: w.monthName,
          colspan: 1,
          weeks: [w.weekNumber]
        });
      }
    }

    return { weeks: finalWeeks, monthGroups };
  }

  /**
   * Kontrollerar om ett specifikt datum (YYYY-MM-DD) krockar med lov, studiedag,
   * svensk röd dag eller helg.
   */
  function checkDateConflict(isoDateStr, calendarConfig) {
    const warnings = [];
    if (!isoDateStr) return warnings;

    const d = parseISO(isoDateStr);
    if (!d) return warnings;

    const prettyDate = window.DateUtils
      ? window.DateUtils.formatExactDateLong(isoDateStr)
      : isoDateStr;
    const weekInfo = window.DateUtils
      ? window.DateUtils.getWeekInfoFromISODate(isoDateStr)
      : null;
    const weekSuffix = weekInfo ? ` (V. ${weekInfo.weekNumber})` : '';

    // 1. Kontrollera skolans lov
    if (calendarConfig && Array.isArray(calendarConfig.breaks)) {
      calendarConfig.breaks.forEach((brk) => {
        if (brk.startDate && brk.endDate && isoDateStr >= brk.startDate && isoDateStr <= brk.endDate) {
          warnings.push({
            type: 'break',
            message: `Obs: ${prettyDate}${weekSuffix} ligger under ${brk.name} enligt skolans läsårstider – kontrollera om datumet stämmer.`
          });
        }
      });
    }

    // 2. Kontrollera skolans studiedagar
    if (calendarConfig && Array.isArray(calendarConfig.studyDays)) {
      calendarConfig.studyDays.forEach((sd) => {
        if (sd.date === isoDateStr) {
          warnings.push({
            type: 'studyday',
            message: `Obs: ${prettyDate}${weekSuffix} är inlagd som ${sd.label || 'studiedag'} i skolans läsårstider – kontrollera om aktiviteten krockar.`
          });
        }
      });
    }

    // 3. Kontrollera svenska röda dagar
    const holidayMap = getSwedishHolidayMap(d.getFullYear());
    const hol = holidayMap.get(isoDateStr);
    if (hol) {
      warnings.push({
        type: 'holiday',
        message: `Obs: ${prettyDate} är ${hol.name} (röd/helgdag) – kontrollera om datumet stämmer.`
      });
    } else if (d.getDay() === 0 || d.getDay() === 6) {
      warnings.push({
        type: 'weekend',
        message: `Obs: ${prettyDate} infaller på en helgdag (${d.getDay() === 6 ? 'lördag' : 'söndag'}) – kontrollera om datumet stämmer.`
      });
    }

    return warnings;
  }

  /**
   * Kontrollerar krockar för en enskild aktivitet eller temats veckointervall (när
   * datum inte är angivet, eller utöver exakt datum).
   */
  function checkActivityConflicts({
    calendarConfig,
    weeks = [],
    isMultiActivity = false,
    executionWeek,
    endWeek,
    exactDate = ''
  }) {
    const warnings = [];
    const seenMessages = new Set();

    const pushUnique = (w) => {
      if (w && w.message && !seenMessages.has(w.message)) {
        seenMessages.add(w.message);
        warnings.push(w);
      }
    };

    // Om exakt datum är valt på enskild aktivitet, gör exakt datumkoll
    if (!isMultiActivity && exactDate) {
      checkDateConflict(exactDate, calendarConfig).forEach(pushUnique);
      return warnings;
    }

    const startW = Number(executionWeek);
    const stopW = isMultiActivity ? Math.max(startW, Number(endWeek) || startW) : startW;

    weeks.forEach((w) => {
      if (w.weekNumber < startW || w.weekNumber > stopW) return;
      const meta = w.calendarMeta || getWeekCalendarMeta(w, calendarConfig);
      if (meta.isBreakWeek && meta.breakLabel) {
        pushUnique({
          type: 'break',
          message: `Obs: Vecka ${w.weekNumber} är ${meta.breakLabel} enligt skolans läsårstider – kontrollera om ${
            isMultiActivity ? 'temaperioden' : 'veckan'
          } stämmer.`
        });
      }
      if (meta.studyDays && meta.studyDays.length > 0) {
        meta.studyDays.forEach((sd) => {
          pushUnique({
            type: 'studyday',
            message: `Obs: Vecka ${w.weekNumber} innehåller ${sd.label} (${sd.shortDate}) – kontrollera om datumet krockar.`
          });
        });
      }
    });

    return warnings;
  }

  /**
   * Kontrollerar krockar för en enskild delaktivitet i ett tema.
   */
  function checkSubActivityConflicts({ calendarConfig, weeks = [], week, exactDate = '' }) {
    if (exactDate) {
      return checkDateConflict(exactDate, calendarConfig);
    }
    return checkActivityConflicts({
      calendarConfig,
      weeks,
      isMultiActivity: false,
      executionWeek: week,
      endWeek: week,
      exactDate: ''
    });
  }

  /**
   * Formaterar ett lovintervall med veckonummer för visning i kalendermodalen.
   */
  function formatBreakSummary(brk) {
    if (!brk || !brk.startDate || !brk.endDate) return '';
    const startStr = window.DateUtils
      ? window.DateUtils.formatSwedishDate(brk.startDate)
      : brk.startDate;
    const endStr = window.DateUtils
      ? window.DateUtils.formatSwedishDate(brk.endDate)
      : brk.endDate;
    const sInfo = window.DateUtils
      ? window.DateUtils.getWeekInfoFromISODate(brk.startDate)
      : null;
    const eInfo = window.DateUtils
      ? window.DateUtils.getWeekInfoFromISODate(brk.endDate)
      : null;
    let weekPart = '';
    if (sInfo && eInfo) {
      weekPart =
        sInfo.weekNumber === eInfo.weekNumber
          ? `V. ${sInfo.weekNumber}`
          : `V. ${sInfo.weekNumber}–${eInfo.weekNumber}`;
    }
    return {
      dateRangeText: `${startStr} – ${endStr}`,
      weekText: weekPart
    };
  }

  window.SchoolCalendar = {
    getEasterSunday,
    getSwedishHolidaysForYear,
    getSwedishHolidayMap,
    createDefaultSchoolCalendar,
    normalizeCalendarObject,
    getWeekCalendarMeta,
    generateTermWeeksForSchool,
    checkDateConflict,
    checkActivityConflicts,
    checkSubActivityConflicts,
    formatBreakSummary,
    formatDayMonthNumeric
  };
})();
