/**
 * Datum- och veckologik enligt svensk standard (ISO-8601).
 *
 * Regler:
 * - Veckor börjar på måndag och slutar på söndag.
 * - 4-dagarsregeln (Månadstillhörighet): En vecka tillhör den månad där den har
 *   minst 4 dagar, vilket alltid är den månad där veckans torsdag infaller.
 * - Hösttermin (HT): Alla veckor från och med augusti till och med december.
 * - Vårtermin (VT): Alla veckor från och med januari till och med vecka 25 i juni.
 */

const SWEDISH_MONTHS = [
  'Januari',
  'Februari',
  'Mars',
  'April',
  'Maj',
  'Juni',
  'Juli',
  'Augusti',
  'September',
  'Oktober',
  'November',
  'December'
];

const SWEDISH_MONTHS_SHORT = [
  'jan',
  'feb',
  'mar',
  'apr',
  'maj',
  'jun',
  'jul',
  'aug',
  'sep',
  'okt',
  'nov',
  'dec'
];

const SWEDISH_WEEKDAYS_SHORT = ['Sön', 'Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör'];
const SWEDISH_WEEKDAYS_LONG = [
  'Söndag',
  'Måndag',
  'Tisdag',
  'Onsdag',
  'Torsdag',
  'Fredag',
  'Lördag'
];

/**
 * Skapar ett lokalt Date-objekt (kl 12:00 för att undvika sommartids-/tidszonsglidning).
 */
function createSafeDate(year, monthIndex, day) {
  return new Date(year, monthIndex, day, 12, 0, 0, 0);
}

/**
 * Tolkar en ISO-datumsträng (YYYY-MM-DD) till ett lokalt Date-objekt.
 */
function parseISODateString(isoDateStr) {
  if (!isoDateStr || typeof isoDateStr !== 'string') return null;
  const parts = isoDateStr.trim().split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return createSafeDate(y, m, d);
}

/**
 * Lägger till ett antal dagar till ett datum och returnerar ett nytt Date-objekt.
 */
function addDays(date, days) {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * Returnerar måndagen i samma vecka som det angivna datumet.
 */
function getMondayOfWeek(date) {
  const d = createSafeDate(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = söndag, 1 = måndag, ..., 6 = lördag
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDays(d, diffToMonday);
}

/**
 * Beräknar ISO-8601 veckonummer och ISO-veckans år för ett givet datum.
 * @param {Date} date
 * @returns {{ weekNumber: number, isoYear: number, thursday: Date, monday: Date, sunday: Date }}
 */
function getISOWeekInfo(date) {
  const monday = getMondayOfWeek(date);
  const thursday = addDays(monday, 3);
  const sunday = addDays(monday, 6);

  // Enligt ISO-8601 bestäms veckans år av torsdagens år
  const isoYear = thursday.getFullYear();

  // Vecka 1 är den vecka som innehåller 4 januari
  const jan4 = createSafeDate(isoYear, 0, 4);
  const week1Monday = getMondayOfWeek(jan4);

  const diffMs = monday.getTime() - week1Monday.getTime();
  const weekNumber = 1 + Math.round(diffMs / (7 * 24 * 60 * 60 * 1000));

  return {
    weekNumber,
    isoYear,
    monday,
    thursday,
    sunday
  };
}

/**
 * Beräknar ISO-veckoinfo direkt från en YYYY-MM-DD sträng.
 */
function getWeekInfoFromISODate(isoDateStr) {
  const d = parseISODateString(isoDateStr);
  if (!d) return null;
  return getISOWeekInfo(d);
}

/**
 * Formaterar datumintervall som D/M–D/M (t.ex. "9/11–15/11").
 */
function formatDateInterval(monday, sunday) {
  const startDay = monday.getDate();
  const startMonth = monday.getMonth() + 1;
  const endDay = sunday.getDate();
  const endMonth = sunday.getMonth() + 1;
  return `${startDay}/${startMonth}–${endDay}/${endMonth}`;
}

/**
 * Formaterar ett exakt datum (YYYY-MM-DD) kort på svenska, t.ex. "Ons 16/9".
 */
function formatExactDateShort(isoDateStr) {
  const d = parseISODateString(isoDateStr);
  if (!d) return '';
  const weekday = SWEDISH_WEEKDAYS_SHORT[d.getDay()];
  const day = d.getDate();
  const month = d.getMonth() + 1;
  return `${weekday} ${day}/${month}`;
}

/**
 * Formaterar ett exakt datum (YYYY-MM-DD) längre på svenska, t.ex. "Onsdag 16/9".
 */
function formatExactDateLong(isoDateStr) {
  const d = parseISODateString(isoDateStr);
  if (!d) return '';
  const weekday = SWEDISH_WEEKDAYS_LONG[d.getDay()];
  const day = d.getDate();
  const month = d.getMonth() + 1;
  return `${weekday} ${day}/${month}`;
}

/**
 * Formaterar ett skapandedatum (ISO-sträng eller YYYY-MM-DD) till läsbar svensk text, t.ex. "15 nov 2026".
 */
function formatSwedishDate(dateStrOrTimestamp) {
  if (!dateStrOrTimestamp) return '';
  let d = parseISODateString(String(dateStrOrTimestamp).slice(0, 10));
  if (!d) {
    const parsed = new Date(dateStrOrTimestamp);
    if (isNaN(parsed.getTime())) return '';
    d = parsed;
  }
  const day = d.getDate();
  const month = SWEDISH_MONTHS_SHORT[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Returnerar en lista med alla 7 dagar (måndag–söndag) för ett veckoobjekt.
 */
function getDaysOfWeekObject(weekObj) {
  if (!weekObj || !weekObj.mondayISO) return [];
  const monday = parseISODateString(weekObj.mondayISO);
  if (!monday) return [];
  const days = [];
  for (let i = 0; i < 7; i++) {
    const cur = addDays(monday, i);
    const iso = formatISODate(cur);
    days.push({
      iso,
      shortLabel: `${SWEDISH_WEEKDAYS_SHORT[cur.getDay()]} ${cur.getDate()}/${cur.getMonth() + 1}`,
      dayName: SWEDISH_WEEKDAYS_SHORT[cur.getDay()],
      dateNumeric: `${cur.getDate()}/${cur.getMonth() + 1}`
    });
  }
  return days;
}

/**
 * Genererar alla veckor för en vald termin och kalenderår enligt 4-dagarsregeln.
 *
 * @param {'ht' | 'vt'} term - 'ht' för Hösttermin (aug–dec), 'vt' för Vårtermin (jan–v.25 juni)
 * @param {number} calendarYear - Kalenderåret för terminen (t.ex. 2026 för HT 2026, 2027 för VT 2027)
 */
function generateTermWeeks(term, calendarYear) {
  const year = Number(calendarYear);
  const weeks = [];

  if (term === 'ht') {
    let currentMonday = getMondayOfWeek(createSafeDate(year, 6, 28));
    const limitDate = createSafeDate(year + 1, 0, 10);

    while (currentMonday <= limitDate) {
      const info = getISOWeekInfo(currentMonday);
      const thursdayYear = info.thursday.getFullYear();
      const thursdayMonth = info.thursday.getMonth(); // 0..11

      if (thursdayYear === year && thursdayMonth >= 7 && thursdayMonth <= 11) {
        weeks.push({
          weekNumber: info.weekNumber,
          isoYear: info.isoYear,
          monthIndex: thursdayMonth,
          monthName: SWEDISH_MONTHS[thursdayMonth],
          intervalText: formatDateInterval(info.monday, info.sunday),
          mondayISO: formatISODate(info.monday),
          sundayISO: formatISODate(info.sunday)
        });
      }

      currentMonday = addDays(currentMonday, 7);
    }
  } else {
    let currentMonday = getMondayOfWeek(createSafeDate(year, 0, 4)); // Måndagen i vecka 1

    while (true) {
      const info = getISOWeekInfo(currentMonday);
      const thursdayYear = info.thursday.getFullYear();
      const thursdayMonth = info.thursday.getMonth();

      if (thursdayYear === year && info.weekNumber >= 1 && info.weekNumber <= 25) {
        weeks.push({
          weekNumber: info.weekNumber,
          isoYear: info.isoYear,
          monthIndex: thursdayMonth,
          monthName: SWEDISH_MONTHS[thursdayMonth],
          intervalText: formatDateInterval(info.monday, info.sunday),
          mondayISO: formatISODate(info.monday),
          sundayISO: formatISODate(info.sunday)
        });
      }

      if (info.weekNumber >= 25 && thursdayYear >= year) {
        break;
      }
      currentMonday = addDays(currentMonday, 7);
    }
  }

  // Gruppera veckorna per månad för Rad 1 (Månader med colspan)
  const monthGroups = [];
  for (const w of weeks) {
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

  return { weeks, monthGroups };
}

/**
 * Hjälpfunktion för att formatera YYYY-MM-DD.
 */
function formatISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Tolkar läsårssträng (t.ex. "2026/2027") och returnerar kalenderår för HT respektive VT.
 */
function parseAcademicYear(academicYearStr, fallbackStartYear = 2026) {
  if (!academicYearStr || typeof academicYearStr !== 'string') {
    return { htYear: fallbackStartYear, vtYear: fallbackStartYear + 1 };
  }
  const matches = academicYearStr.match(/(\d{4})/g);
  if (matches && matches.length >= 2) {
    let y1 = parseInt(matches[0], 10);
    let y2 = parseInt(matches[1], 10);
    return { htYear: y1, vtYear: y2 };
  } else if (matches && matches.length === 1) {
    const y1 = parseInt(matches[0], 10);
    return { htYear: y1, vtYear: y1 + 1 };
  }
  return { htYear: fallbackStartYear, vtYear: fallbackStartYear + 1 };
}

/**
 * Returnerar nuvarande ISO-veckonummer och år.
 */
function getCurrentWeekAndYear() {
  const now = new Date();
  const info = getISOWeekInfo(now);
  return { weekNumber: info.weekNumber, isoYear: info.isoYear };
}

window.DateUtils = {
  SWEDISH_MONTHS,
  SWEDISH_MONTHS_SHORT,
  SWEDISH_WEEKDAYS_SHORT,
  SWEDISH_WEEKDAYS_LONG,
  parseISODateString,
  formatISODate,
  getISOWeekInfo,
  getWeekInfoFromISODate,
  formatDateInterval,
  formatExactDateShort,
  formatExactDateLong,
  formatSwedishDate,
  getDaysOfWeekObject,
  generateTermWeeks,
  parseAcademicYear,
  getCurrentWeekAndYear
};
