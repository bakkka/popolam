/**
 * Периоды повторяемых заданий (см. PopolamTasks/README.md, DSL.md, IMPLEMENTATION.md):
 *  - день:   `YYYY-MM-DD` — локальные сутки 00:00–23:59;
 *  - неделя: `YYYY-Www` — ISO-неделя (понедельник–воскресенье), локальное время;
 *  - месяц:  `YYYY-MM` — с 1-го по последнее число;
 *  - сезон:  `winter|spring|summer|autumn-YYYY`: зима — с 1 декабря YYYY по последний день февраля YYYY+1
 *            (ключ по году начала), весна — март–май, лето — июнь–август, осень — сентябрь–ноябрь.
 *
 * Ключ награды в progress.challengeRewards: `<challengeId>@<periodKey>`.
 * Модуль не имеет зависимостей от хранилища/DOM и используется и в coins.ts, и в storage.ts.
 */

/** Максимальный возраст ключа с нераспознанным периодом, после которого он считается устаревшим. */
export const PERIOD_KEY_MAX_AGE_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function localMidnight(year: number, monthIndex: number, day: number): Date {
  return new Date(year, monthIndex, day, 0, 0, 0, 0);
}

function isValidDateParts(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = localMidnight(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

/** ISO-год и номер ISO-недели для локальной даты. */
export function isoWeekOf(date: Date): { year: number; week: number } {
  const d = localMidnight(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = (d.getDay() + 6) % 7; // Пн = 0 … Вс = 6
  const thursday = localMidnight(d.getFullYear(), d.getMonth(), d.getDate() + 3 - dow);
  const year = thursday.getFullYear();
  const jan4 = localMidnight(year, 0, 4);
  const jan4Dow = (jan4.getDay() + 6) % 7;
  const week1Monday = localMidnight(year, 0, 4 - jan4Dow);
  const diffDays = Math.round((thursday.getTime() - week1Monday.getTime()) / DAY_MS);
  return { year, week: Math.floor(diffDays / 7) + 1 };
}

/** Понедельник ISO-недели (локальная полночь) или null, если такой недели нет (например, W53). */
function isoWeekMonday(year: number, week: number): Date | null {
  if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1 || week > 53) return null;
  const jan4 = localMidnight(year, 0, 4);
  const jan4Dow = (jan4.getDay() + 6) % 7;
  const monday = localMidnight(year, 0, 4 - jan4Dow + (week - 1) * 7);
  const check = isoWeekOf(monday);
  if (check.year !== year || check.week !== week) return null;
  return monday;
}

/** Ключ дня: `YYYY-MM-DD`. */
export function formatLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Ключ месяца: `YYYY-MM`. */
export function formatMonthKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/** Ключ ISO-недели: `YYYY-Www`. */
export function formatIsoWeekKey(date: Date): string {
  const { year, week } = isoWeekOf(date);
  return `${year}-W${pad2(week)}`;
}

/** Ключ сезона для даты: `winter-YYYY` (YYYY — год начала зимы), `spring-YYYY`, `summer-YYYY`, `autumn-YYYY`. */
export function formatSeasonKey(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = январь
  if (month === 11) return `winter-${year}`; // декабрь
  if (month <= 1) return `winter-${year - 1}`; // январь–февраль
  if (month <= 4) return `spring-${year}`;
  if (month <= 7) return `summer-${year}`;
  return `autumn-${year}`;
}

/**
 * Момент окончания периода (исключительная граница, локальная полночь) для суффикса ключа.
 * null — формат не распознан.
 */
export function periodEndMs(suffix: string): number | null {
  const value = suffix.trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidDateParts(year, month, day)) return null;
    return localMidnight(year, month - 1, day + 1).getTime();
  }
  match = /^(\d{4})-W(\d{2})$/.exec(value);
  if (match) {
    const monday = isoWeekMonday(Number(match[1]), Number(match[2]));
    if (!monday) return null;
    return localMidnight(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7).getTime();
  }
  match = /^(\d{4})-(\d{2})$/.exec(value);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return null;
    return localMidnight(year, month, 1).getTime();
  }
  match = /^(winter|spring|summer|autumn)-(\d{4})$/i.exec(value);
  if (match) {
    const season = match[1].toLowerCase();
    const year = Number(match[2]);
    if (season === 'winter') return localMidnight(year + 1, 2, 1).getTime();
    if (season === 'spring') return localMidnight(year, 5, 1).getTime();
    if (season === 'summer') return localMidnight(year, 8, 1).getTime();
    return localMidnight(year, 11, 1).getTime();
  }
  return null;
}

/**
 * Устарел ли ключ награды: ключи без "@" (разовые задания) — никогда;
 * ключи с распознанным периодом — если период закончился до nowMs;
 * ключи с нераспознанным суффиксом — если запись старше PERIOD_KEY_MAX_AGE_DAYS.
 */
export function isStalePeriodKey(key: string, ts: number, nowMs: number): boolean {
  const at = key.indexOf('@');
  if (at === -1) return false;
  const suffix = key.slice(at + 1).trim();
  if (!suffix) return false;
  const end = periodEndMs(suffix);
  if (end !== null) return nowMs >= end;
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return false;
  return nowMs - ts > PERIOD_KEY_MAX_AGE_DAYS * DAY_MS;
}
