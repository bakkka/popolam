// @ts-nocheck
// Эталонный движок условий «Пополам» (reference implementation).
// Не является частью самой игры: показывает точную семантику DSL из challenges.json
// и может быть перенесён/использован в PopolamCoin или в основной игре.
//
// API:
//   const tracker = createTracker({ levelsMeta, catalog });
//   applyStart(tracker, { levelId });                        // на startLevel (обычный режим)
//   applySolve(tracker, solveEvent);                         // на onSolved (обычный режим)
//   completeChallenges(tracker, catalog, now);               // выдаёт новые выполнения
//   getStatuses(tracker, catalog, now);                      // прогресс для UI
//   evaluateCondition(cond, tracker, { now, challenge });    // точечная проверка
//
// ВАЖНО: события с demoUnlockAll: true игнорируются полностью.

import {
  FLAG_BITS, FLAGS, DESIGN_STYLES, LINE_STYLES, WIN_STYLES,
} from './dsl';
import { STYLE_UNLOCKS, LINE_UNLOCKS, unlockStats, isRuleMet } from './unlocks';

const pad2 = (n) => String(n).padStart(2, '0');
const DAY_MS = 86400000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DESIGN_INDEX = Object.fromEntries(DESIGN_STYLES.map((s, i) => [s, i]));
const LINE_INDEX = Object.fromEntries(LINE_STYLES.map((s, i) => [s, i]));
const WIN_INDEX = Object.fromEntries(WIN_STYLES.map((s, i) => [s, i]));

// ---------- Стабильная сериализация ----------
export function stableStringify(v) {
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined)
      .map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}
const filterKey = (f) => stableStringify(f ?? null);
const burstKey = (window_min, f) => `${window_min}|${filterKey(f)}`;
const peakKey = (period, f) => `${period}|${filterKey(f)}`;

// ---------- Локальные даты и периоды ----------
export function localParts(ts) {
  const d = new Date(ts);
  return {
    y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), wd: d.getDay(), hh: d.getHours(), mm: d.getMinutes(),
  };
}
export function localDateKey(ts) {
  const { y, m, d } = localParts(ts);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}
const keyFromUtc = (dt) => `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
export function dayNumber(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}
export function keyFromDayNumber(n) {
  return keyFromUtc(new Date(n * DAY_MS));
}
export function addDaysKey(key, n) { return keyFromDayNumber(dayNumber(key) + n); }
export function diffDaysKeys(a, b) { return dayNumber(b) - dayNumber(a); }

export function isoWeekKey(ts) {
  const { y, m, d } = localParts(ts);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - wd);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((dt - yearStart) / DAY_MS) + 1) / 7);
  return `${dt.getUTCFullYear()}-W${pad2(week)}`;
}
export function monthKey(ts) {
  const { y, m } = localParts(ts);
  return `${y}-${pad2(m)}`;
}
export function currentSeason(ts) {
  const { y, m } = localParts(ts);
  if (m === 12 || m <= 2) return { season: 'winter', startYear: m === 12 ? y : y - 1 };
  if (m <= 5) return { season: 'spring', startYear: y };
  if (m <= 8) return { season: 'summer', startYear: y };
  return { season: 'autumn', startYear: y };
}
export function seasonPeriodKey(ts) {
  const s = currentSeason(ts);
  return `${s.season}-${s.startYear}`;
}
export function isInSeason(ts, season) {
  return Boolean(season) && currentSeason(ts).season === season;
}
export function seasonRange(ts, season) {
  const cur = currentSeason(ts);
  if (cur.season !== season) return null;
  const y = cur.startYear;
  switch (season) {
    case 'winter': return [`${y}-12-01`, `${y + 1}-03-01`];
    case 'spring': return [`${y}-03-01`, `${y}-06-01`];
    case 'summer': return [`${y}-06-01`, `${y}-09-01`];
    case 'autumn': return [`${y}-09-01`, `${y}-12-01`];
    default: return null;
  }
}
export function periodRange(period, ts, schedule = null) {
  const today = localDateKey(ts);
  switch (period) {
    case 'day': return [today, addDaysKey(today, 1)];
    case 'week': {
      const wd = new Date(dayNumber(today) * DAY_MS).getUTCDay(); // 0=Sun..6=Sat
      const monOffset = (wd + 6) % 7;
      const start = addDaysKey(today, -monOffset);
      return [start, addDaysKey(start, 7)];
    }
    case 'month': {
      const { y, m } = localParts(ts);
      const start = `${y}-${pad2(m)}-01`;
      const next = m === 12 ? `${y + 1}-01-01` : `${y}-${pad2(m + 1)}-01`;
      return [start, next];
    }
    case 'season': {
      const season = schedule?.season ?? currentSeason(ts).season;
      return seasonRange(ts, season);
    }
    default: return null;
  }
}
export function periodKeyForChallenge(ch, now) {
  const p = ch.schedule?.period;
  if (p === 'day') return localDateKey(now);
  if (p === 'week') return isoWeekKey(now);
  if (p === 'month') return monthKey(now);
  if (p === 'season') return isInSeason(now, ch.schedule.season) ? seasonPeriodKey(now) : null;
  return null;
}
export function badgesFor(ts) {
  const { m, d, wd, hh } = localParts(ts);
  const out = [WEEKDAYS[wd]];
  if (wd === 6 || wd === 0) out.push('weekend');
  if (hh < 5) out.push('night_owl');
  else if (hh < 8) out.push('early_bird');
  if (hh >= 18) out.push('evening');
  if (wd === 5 && hh >= 18) out.push('friday_evening');
  if (wd === 5 && d === 13) out.push('friday13');
  if ((m === 12 && d === 31) || (m === 1 && (d === 1 || d === 2))) out.push('new_year');
  if ((m === 10 && d >= 30) || (m === 11 && d === 1)) out.push('halloween');
  return out;
}

// ---------- Флаги и фильтры ----------
const FLAG_ORDER = ['no_hint', 'no_undo', 'no_reset', 'no_mistake', 'clean', 'from_end', 'one_gesture', 'first_try', 'upgraded_3star', 'three_star'];
export function maskOfFlags(flags) {
  let m = 0;
  for (const f of flags) m |= FLAG_BITS[f];
  return m;
}
export function flagsOfMask(mask) {
  return FLAG_ORDER.filter((f) => (mask & FLAG_BITS[f]) !== 0);
}
const popcount = (n) => {
  let c = 0;
  let x = n >>> 0;
  while (x) { x &= x - 1; c++; }
  return c;
};

export function matchLevelProps(f, meta) {
  if (!f) return true;
  if (f.ids && !f.ids.includes(meta.id)) return false;
  if (f.id_min != null && meta.id < f.id_min) return false;
  if (f.id_max != null && meta.id > f.id_max) return false;
  if (f.size != null && meta.size !== f.size) return false;
  if (f.colors != null && meta.colors !== f.colors) return false;
  if (f.min_turns != null && !(meta.turns >= f.min_turns)) return false;
  if (f.max_turns != null && !(meta.turns <= f.max_turns)) return false;
  if (f.min_steps != null && !(meta.steps >= f.min_steps)) return false;
  if (f.max_steps != null && !(meta.steps <= f.max_steps)) return false;
  return true;
}

export function matchSolveFilter(f, info) {
  if (!f) return true;
  if (!matchLevelProps(f, info.meta)) return false;
  if (f.flags_all && !f.flags_all.every((fl) => (info.flagsMask & FLAG_BITS[fl]) !== 0)) return false;
  if (f.min_stars != null && !(info.stars >= f.min_stars)) return false;
  if (f.max_time_ms != null && !(info.timeMs <= f.max_time_ms)) return false;
  if (f.design_style && info.designStyle !== f.design_style) return false;
  if (f.line_style && info.lineStyle !== f.line_style) return false;
  if (f.win_style && info.winStyle !== f.win_style) return false;
  if (f.sound != null && info.sound !== f.sound) return false;
  return true;
}

export function hasProfile(rec, flagsAll = [], maxTimeMs = null) {
  const required = maskOfFlags(flagsAll ?? []);
  for (const [maskStr, timeMs] of Object.entries(rec.profiles)) {
    const mask = Number(maskStr);
    if ((mask & required) === required && (maxTimeMs == null || timeMs <= maxTimeMs)) return true;
  }
  return false;
}

function profileBest(rec, requiredMask) {
  let best = null;
  for (const [maskStr, timeMs] of Object.entries(rec.profiles)) {
    const mask = Number(maskStr);
    if ((mask & requiredMask) === requiredMask) {
      if (best == null || timeMs < best) best = timeMs;
    }
  }
  return best;
}

// ---------- Регистрация фильтров из каталога ----------
function freshLevel(id) {
  return {
    id, attempts: 0, solveCount: 0, solved: false, bestStars: 0, bestHints: null,
    profiles: {}, styleMask: 0, styleMaskHi: 0, lineMask: 0, lineMaskHi: 0, winMask: 0, firstTryDone: false,
  };
}

function ensureSolveFilter(state, filter) {
  const fk = filterKey(filter);
  if (!(fk in state.filterCounts)) {
    state.filterCounts[fk] = 0;
    state.filterDefs.solves[fk] = filter ?? null;
    state.registry.solves.push(fk);
  }
  return fk;
}
function ensureStreakFilter(state, filter) {
  const fk = ensureSolveFilter(state, filter);
  if (!(fk in state.streaks)) {
    state.streaks[fk] = { current: 0, best: 0 };
    state.registry.streaks.push(fk);
  }
  return fk;
}
function ensureBurst(state, window_min, filter) {
  const fk = ensureSolveFilter(state, filter);
  const realKey = `${window_min}|${fk}`;
  if (!(realKey in state.burstBest)) {
    state.burstBest[realKey] = 0;
    state.registry.bursts.push({ key: realKey, window_min, filterKey: fk });
  }
  return realKey;
}
function ensurePeak(state, period, filter) {
  const fk = ensureSolveFilter(state, filter);
  const key = `${period}|${fk}`;
  if (!(key in state.peaks)) {
    state.peaks[key] = { periodKey: null, current: 0, best: 0 };
    state.registry.peaks.push({ key, period, filterKey: fk });
  }
  return key;
}

function walkConditions(cond, fn) {
  if (!cond) return;
  fn(cond);
  if (cond.conditions) cond.conditions.forEach((c) => walkConditions(c, fn));
}

export function createTracker({ levelsMeta, catalog = [] }) {
  const levels = {};
  const levelMeta = {};
  for (const m of levelsMeta) {
    levels[m.id] = freshLevel(m.id);
    levelMeta[m.id] = m;
  }
  const state = {
    schema: 1,
    levelMeta,
    levels,
    totals: {
      solves: 0,
      styleSolves: Object.fromEntries(DESIGN_STYLES.map((s) => [s, 0])),
      lineSolves: Object.fromEntries(LINE_STYLES.map((s) => [s, 0])),
      winSolves: Object.fromEntries(WIN_STYLES.map((s) => [s, 0])),
      soundOffSolves: 0,
      pairSolves: {},
    },
    pairs: {},
    days: {},          // dateKey -> [{ts,timeMs,mask,size}] (храним скользящее окно ~400 дней)
    activeDates: {},   // dateKey -> true (все активные даты)
    badges: {},        // badge -> count
    completedOnce: {}, // id -> at(ms)
    recurringDone: {}, // "<id>@<periodKey>" -> at(ms)
    ignoredTestSolves: 0,
    registry: { solves: [], streaks: [], bursts: [], peaks: [] },
    filterDefs: { solves: {} },
    filterCounts: {},
    streaks: {},
    bursts: {},
    peaks: {},
    burstBest: {},
    recentEvents: [],
  };

  for (const ch of catalog) {
    walkConditions(ch.condition, (c) => {
      switch (c.type) {
        case 'solves_count': ensureSolveFilter(state, c.filter); break;
        case 'streak': ensureStreakFilter(state, c.filter); break;
        case 'burst': ensureBurst(state, c.window_min, c.filter); break;
        case 'period_count': if (c.scope === 'best') ensurePeak(state, c.period, c.filter); break;
        default: break;
      }
    });
  }
  return state;
}

// ---------- События ----------
export function applyStart(state, event = {}) {
  if (event.demoUnlockAll) { state.ignoredTestSolves++; return { ignored: true }; }
  const rec = state.levels[event.levelId];
  if (!rec) throw new Error(`Неизвестный уровень: ${event.levelId}`);
  rec.attempts++;
  return { ignored: false, attempts: rec.attempts };
}

function buildSolveInfo(state, event) {
  const meta = state.levelMeta[event.levelId];
  const rec = state.levels[event.levelId];
  if (!meta || !rec) throw new Error(`Неизвестный уровень: ${event.levelId}`);
  const hints = event.hints ?? 0;
  const undoCount = event.undoCount ?? 0;
  const resetCount = event.resetCount ?? 0;
  const invalidCount = event.invalidCount ?? 0;
  const strokes = event.strokes ?? 1;
  const designStyle = event.designStyle ?? 'classic';
  const lineStyle = event.lineStyle ?? 'ribbon';
  const winStyle = event.winStyle ?? 'channel';
  const sound = event.sound ?? true;
  const startedAtNotch = event.startedAtNotch === 'end' ? 'end' : 'start';
  if (!(designStyle in DESIGN_INDEX)) throw new Error(`Неизвестный стиль оформления: ${designStyle}`);
  if (!(lineStyle in LINE_INDEX)) throw new Error(`Неизвестная линия: ${lineStyle}`);
  if (!(winStyle in WIN_INDEX)) throw new Error(`Неизвестное оформление победы: ${winStyle}`);

  const no_hint = hints === 0;
  const no_undo = undoCount === 0;
  const no_reset = resetCount === 0;
  const no_mistake = invalidCount === 0;
  const clean = no_hint && no_undo && no_reset && no_mistake;
  const from_end = startedAtNotch === 'end';
  const one_gesture = strokes === 1 && no_hint && no_undo && no_reset;
  const first_try = rec.attempts === 1 && !rec.firstTryDone;
  const stars =
    typeof event.stars === 'number' && Number.isFinite(event.stars)
      ? Math.max(0, Math.min(3, Math.round(event.stars)))
      : hints === 0
        ? 3
        : hints <= 2
          ? 2
          : 1;
  const three_star = stars >= 3;
  const upgraded_3star = three_star && rec.bestStars > 0 && rec.bestStars < 3;

  const flags = { no_hint, no_undo, no_reset, no_mistake, clean, from_end, one_gesture, first_try, upgraded_3star, three_star };
  const flagsMask = maskOfFlags(FLAGS.filter((f) => flags[f]));
  const info = {
    meta, levelId: meta.id, timeMs: event.timeMs, hints, undoCount, resetCount, invalidCount, strokes,
    designStyle, lineStyle, winStyle, sound, startedAtNotch, stars, flags, flagsMask,
  };
  return info;
}

export function applySolve(state, event = {}) {
  if (event.demoUnlockAll || event.ranked === false) {
    state.ignoredTestSolves++;
    return { ignored: true };
  }
  const at = event.at ?? Date.now();
  const rec0 = state.levels[event.levelId];
  if (rec0 && !rec0.attempts) rec0.attempts = 1; // защита от вызова applySolve без applyStart
  const info = buildSolveInfo(state, event);
  const { meta, levelId: id } = info;
  const rec = state.levels[id];
  if (!(info.timeMs >= 0)) throw new Error('timeMs должен быть неотрицательным числом');

  // 1. Запись уровня и профилей
  rec.solved = true;
  rec.solveCount++;
  const prevBest = rec.bestStars;
  rec.bestStars = Math.max(prevBest, info.stars);
  if (info.flags.no_hint) rec.bestHints = 0;
  else if (rec.bestHints == null || info.hints < rec.bestHints) rec.bestHints = info.hints;
  const maskKey = String(info.flagsMask);
  if (rec.profiles[maskKey] == null || info.timeMs < rec.profiles[maskKey]) rec.profiles[maskKey] = info.timeMs;
  if (info.flags.first_try) rec.firstTryDone = true;
  // Стилей и линий теперь по 41 (> 32 бита): индексы 0–31 идут в основной маске,
  // 32–40 — в дополнительной (Hi), чтобы старшие не заворачивались на младшие биты.
  const designIdx = DESIGN_INDEX[info.designStyle];
  if (designIdx < 32) rec.styleMask = ((rec.styleMask | (1 << designIdx)) >>> 0);
  else rec.styleMaskHi = (((rec.styleMaskHi ?? 0) | (1 << (designIdx - 32))) >>> 0);
  const lineIdx = LINE_INDEX[info.lineStyle];
  if (lineIdx < 32) rec.lineMask = ((rec.lineMask | (1 << lineIdx)) >>> 0);
  else rec.lineMaskHi = (((rec.lineMaskHi ?? 0) | (1 << (lineIdx - 32))) >>> 0);
  rec.winMask |= (1 << WIN_INDEX[info.winStyle]) >>> 0;

  // 2. Глобальные счётчики
  state.totals.solves++;
  state.totals.styleSolves[info.designStyle]++;
  state.totals.lineSolves[info.lineStyle]++;
  state.totals.winSolves[info.winStyle]++;
  if (!info.sound) state.totals.soundOffSolves++;
  const pair = `${info.designStyle}|${info.lineStyle}`;
  state.pairs[pair] = true;
  state.totals.pairSolves[pair] = (state.totals.pairSolves[pair] ?? 0) + 1;

  // 3. Календарь и журнал дней
  const dk = localDateKey(at);
  state.activeDates[dk] = true;
  (state.days[dk] ??= []).push({ ts: at, timeMs: info.timeMs, mask: info.flagsMask, size: meta.size });
  for (const b of badgesFor(at)) state.badges[b] = (state.badges[b] ?? 0) + 1;
  for (const k of Object.keys(state.days)) {
    if (diffDaysKeys(k, dk) > 400) delete state.days[k];
  }

  // 4. Зарегистрированные счётчики, серии, пики, окна
  for (const fk of state.registry.solves) {
    if (matchSolveFilter(state.filterDefs.solves[fk], info)) state.filterCounts[fk]++;
  }
  for (const fk of state.registry.streaks) {
    const s = state.streaks[fk];
    if (matchSolveFilter(state.filterDefs.solves[fk], info)) {
      s.current++;
      if (s.current > s.best) s.best = s.current;
    } else {
      s.current = 0;
    }
  }
  for (const pk of state.registry.peaks) {
    const p = state.peaks[pk.key];
    const curKey = pk.period === 'day' ? localDateKey(at) : pk.period === 'week' ? isoWeekKey(at) : monthKey(at);
    if (p.periodKey !== curKey) { p.periodKey = curKey; p.current = 0; }
    if (matchSolveFilter(state.filterDefs.solves[pk.filterKey], info)) {
      p.current++;
      if (p.current > p.best) p.best = p.current;
    }
  }
  const compact = {
    ts: at, timeMs: info.timeMs, flagsMask: info.flagsMask, size: meta.size, colors: meta.colors,
    id: meta.id, turns: meta.turns, steps: meta.steps, designStyle: info.designStyle,
    lineStyle: info.lineStyle, winStyle: info.winStyle, sound: info.sound, meta,
  };
  state.recentEvents.push(compact);
  if (state.recentEvents.length > 800) state.recentEvents.splice(0, state.recentEvents.length - 800);
  for (const b of state.registry.bursts) {
    const filter = state.filterDefs.solves[b.filterKey];
    const left = at - b.window_min * 60000;
    let cnt = 0;
    for (const e of state.recentEvents) {
      if (e.ts <= at && e.ts >= left && matchSolveFilter(filter, e)) cnt++;
    }
    if (cnt > (state.burstBest[b.key] ?? 0)) state.burstBest[b.key] = cnt;
  }

  return { ignored: false, flags: info.flags, flagsMask: info.flagsMask, stars: info.stars, profileKey: maskKey };
}

export function migrateV1(state, completed = {}) {
  for (const [idStr, r] of Object.entries(completed ?? {})) {
    const id = Number(idStr);
    const rec = state.levels[id];
    if (!rec || !r) continue;
    const hints = r.hints ?? 0;
    const stars = r.stars ?? (hints === 0 ? 3 : hints <= 2 ? 2 : 1);
    const mask = (hints === 0 ? FLAG_BITS.no_hint : 0) | (stars >= 3 ? FLAG_BITS.three_star : 0);
    const t = Number(r.timeMs ?? 0);
    rec.solved = true;
    rec.bestStars = Math.max(rec.bestStars, stars);
    if (hints === 0) rec.bestHints = 0;
    else if (rec.bestHints == null || hints < rec.bestHints) rec.bestHints = hints;
    const key = String(mask);
    if (rec.profiles[key] == null || t < rec.profiles[key]) rec.profiles[key] = t;
    // attempts не трогаем: первый заход v2 на уровень даст first_try (осознанное правило миграции).
    // activeDates, badges, стили, clean и счётчики событий задним числом не восстанавливаются.
  }
}

// ---------- Вычисление условий ----------
function evalLevelsCount(c, state) {
  let count = 0;
  for (const rec of Object.values(state.levels)) {
    const meta = state.levelMeta[rec.id];
    const f = c.filter;
    if (!rec.solved) continue;
    if (f) {
      if (!matchLevelProps(f, meta)) continue;
      if (f.min_stars != null && !(rec.bestStars >= f.min_stars)) continue;
      if (f.max_stars != null && !(rec.bestStars <= f.max_stars)) continue;
      if (f.solve && !hasProfile(rec, f.solve.flags_all, f.solve.max_time_ms)) continue;
    }
    count++;
  }
  return { met: count >= c.min, value: count, target: c.min };
}

function countInRange(state, startKey, endKey, filter) {
  let cnt = 0;
  for (const [dk, arr] of Object.entries(state.days)) {
    if (dk < startKey || dk >= endKey) continue;
    for (const e of arr) {
      if (filter) {
        if (filter.flags_all && !filter.flags_all.every((fl) => (e.mask & FLAG_BITS[fl]) !== 0)) continue;
        if (filter.size != null && e.size !== filter.size) continue;
        if (filter.max_time_ms != null && !(e.timeMs <= filter.max_time_ms)) continue;
      }
      cnt++;
    }
  }
  return cnt;
}

export function evaluateCondition(cond, state, ctx = {}) {
  const now = ctx.now ?? Date.now();
  const schedule = ctx.schedule ?? ctx.challenge?.schedule ?? null;
  switch (cond.type) {
    case 'levels_count':
      return evalLevelsCount(cond, state);
    case 'solves_count': {
      const v = state.filterCounts[filterKey(cond.filter)] ?? 0;
      return { met: v >= cond.min, value: v, target: cond.min };
    }
    case 'stars_sum': {
      const sum = Object.values(state.levels).reduce((s, r) => s + (r.bestStars || 0), 0);
      return { met: sum >= cond.min, value: sum, target: cond.min };
    }
    case 'time_sum': {
      const req = cond.metric === 'clean' ? FLAG_BITS.clean : cond.metric === 'no_hint' ? FLAG_BITS.no_hint : 0;
      let covered = 0; let total = 0; let sum = 0;
      for (const rec of Object.values(state.levels)) {
        const meta = state.levelMeta[rec.id];
        if (!matchLevelProps(cond.filter, meta)) continue;
        total++;
        if (!rec.solved) continue;
        const best = profileBest(rec, req);
        if (best == null) continue;
        covered++; sum += best;
      }
      const met = total > 0 && covered === total && sum <= cond.max_ms;
      return { met, value: sum, target: cond.max_ms, covered, total };
    }
    case 'streak': {
      const s = state.streaks[filterKey(cond.filter)] ?? { best: 0 };
      return { met: s.best >= cond.min, value: s.best, target: cond.min };
    }
    case 'burst': {
      const v = state.burstBest[burstKey(cond.window_min, cond.filter)] ?? 0;
      return { met: v >= cond.min, value: v, target: cond.min };
    }
    case 'play_days': {
      const dates = Object.keys(state.activeDates).sort();
      let value;
      if (!cond.consecutive) value = dates.length;
      else {
        value = 0; let run = 0; let prev = null;
        for (const d of dates) {
          if (prev != null && diffDaysKeys(prev, d) === 1) run++; else run = 1;
          if (run > value) value = run;
          prev = d;
        }
      }
      return { met: value >= cond.min, value, target: cond.min };
    }
    case 'return_after_gap': {
      const dates = Object.keys(state.activeDates).sort();
      let maxGap = 0;
      for (let i = 1; i < dates.length; i++) {
        const gap = diffDaysKeys(dates[i - 1], dates[i]) - 1;
        if (gap > maxGap) maxGap = gap;
      }
      return { met: maxGap >= cond.gap_days, value: maxGap, target: cond.gap_days };
    }
    case 'period_count': {
      if (cond.scope === 'best') {
        const p = state.peaks[`${cond.period}|${filterKey(cond.filter)}`];
        const v = p?.best ?? 0;
        return { met: v >= cond.min, value: v, target: cond.min };
      }
      const range = periodRange(cond.period, now, schedule);
      if (!range) return { met: false, value: 0, target: cond.min, active: false };
      const v = countInRange(state, range[0], range[1], cond.filter);
      return { met: v >= cond.min, value: v, target: cond.min };
    }
    case 'styles_unlocked': {
      const stats = unlockStats(Object.values(state.levels));
      const value = Object.entries(STYLE_UNLOCKS).filter(([, rule]) => isRuleMet(rule, stats)).length;
      return { met: value >= cond.min, value, target: cond.min };
    }
    case 'lines_unlocked': {
      const stats = unlockStats(Object.values(state.levels));
      const value = Object.entries(LINE_UNLOCKS).filter(([, rule]) => isRuleMet(rule, stats)).length;
      return { met: value >= cond.min, value, target: cond.min };
    }
    case 'style_used':
    case 'line_used': {
      const isLine = cond.type === 'line_used';
      const all = isLine ? LINE_STYLES : DESIGN_STYLES;
      const list = (isLine ? cond.lines : cond.styles) ?? all;
      let qualifying = 0;
      for (const id of list) {
        const idx = isLine ? LINE_INDEX[id] : DESIGN_INDEX[id];
        if (idx == null) continue;
        let n;
        if (cond.count_mode === 'solves') {
          n = isLine ? state.totals.lineSolves[id] : state.totals.styleSolves[id];
        } else if (idx >= 32) {
          const bitHi = (1 << (idx - 32)) >>> 0;
          n = 0;
          for (const rec of Object.values(state.levels)) {
            const hi = isLine ? rec.lineMaskHi : rec.styleMaskHi;
            if (((hi ?? 0) & bitHi) !== 0) n++;
          }
        } else {
          const bit = (1 << idx) >>> 0;
          n = 0;
          for (const rec of Object.values(state.levels)) {
            if (isLine ? (rec.lineMask & bit) !== 0 : (rec.styleMask & bit) !== 0) n++;
          }
        }
        if (n >= (cond.min_per_style ?? 1)) qualifying++;
      }
      return { met: qualifying >= cond.min_styles, value: qualifying, target: cond.min_styles };
    }
    case 'win_style_used': {
      const qualifying = cond.styles.filter((s) => (state.totals.winSolves[s] ?? 0) >= (cond.min_per_style ?? 1)).length;
      return { met: qualifying >= cond.styles.length, value: qualifying, target: cond.styles.length };
    }
    case 'style_line_pairs': {
      const v = Object.keys(state.pairs).length;
      return { met: v >= cond.min, value: v, target: cond.min };
    }
    case 'level_variety': {
      let qualifying = 0; let maxVariety = 0;
      for (const rec of Object.values(state.levels)) {
        const meta = state.levelMeta[rec.id];
        if (!matchLevelProps(cond.filter, meta)) continue;
        if (!rec.solved) continue;
        const v =
          cond.dimension === 'design_styles'
            ? popcount(rec.styleMask) + popcount(rec.styleMaskHi ?? 0)
            : cond.dimension === 'line_styles'
              ? popcount(rec.lineMask) + popcount(rec.lineMaskHi ?? 0)
              : popcount(rec.winMask);
        if (v > maxVariety) maxVariety = v;
        if (v >= cond.min_per_level) qualifying++;
      }
      if ((cond.min_levels ?? 1) <= 1) {
        return { met: maxVariety >= cond.min_per_level, value: maxVariety, target: cond.min_per_level };
      }
      return { met: qualifying >= cond.min_levels, value: qualifying, target: cond.min_levels };
    }
    case 'calendar_solve': {
      const v = state.badges[cond.badge] ?? 0;
      return { met: v >= cond.min, value: v, target: cond.min };
    }
    case 'all_of': {
      const rs = cond.conditions.map((c) => evaluateCondition(c, state, ctx));
      const value = rs.filter((r) => r.met).length;
      return { met: value === rs.length, value, target: rs.length, parts: rs };
    }
    case 'any_of': {
      const rs = cond.conditions.map((c) => evaluateCondition(c, state, ctx));
      const met = rs.some((r) => r.met);
      let ratio = 0;
      for (const r of rs) {
        const x = r.met ? 1 : (r.target > 0 ? Math.max(0, Math.min(1, r.value / r.target)) : 0);
        if (x > ratio) ratio = x;
      }
      return { met, value: ratio, target: 1, parts: rs };
    }
    case 'challenges_completed': {
      let v;
      if (cond.ids) v = cond.ids.filter((id) => Boolean(state.completedOnce[id])).length;
      else v = Object.keys(state.completedOnce).length;
      const target = cond.ids ? cond.ids.length : cond.min;
      return { met: v >= (cond.ids ? target : cond.min), value: v, target };
    }
    default:
      throw new Error(`Неизвестный тип условия: ${cond.type}`);
  }
}

// ---------- Выполнение заданий ----------
export function completeChallenges(state, catalog, now = Date.now()) {
  const newOnce = [];
  const newRecurring = [];
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 50) {
    changed = false;
    for (const ch of catalog) {
      if (ch.recurrence !== 'once' || state.completedOnce[ch.id]) continue;
      const res = evaluateCondition(ch.condition, state, { now, challenge: ch });
      if (res.met) {
        state.completedOnce[ch.id] = now;
        newOnce.push(ch.id);
        changed = true;
      }
    }
  }
  for (const ch of catalog) {
    if (ch.recurrence === 'once') continue;
    if (ch.recurrence === 'seasonal' && !isInSeason(now, ch.schedule?.season)) continue;
    const pk = periodKeyForChallenge(ch, now);
    if (!pk) continue;
    const key = `${ch.id}@${pk}`;
    if (state.recurringDone[key]) continue;
    const res = evaluateCondition(ch.condition, state, { now, challenge: ch, schedule: ch.schedule });
    if (res.met) {
      state.recurringDone[key] = now;
      newRecurring.push(key);
    }
  }
  return { newOnce, newRecurring };
}

export function applySolveAndComplete(state, catalog, event) {
  const r = applySolve(state, event);
  if (r.ignored) return { ...r, newOnce: [], newRecurring: [] };
  const now = event.at ?? Date.now();
  const done = completeChallenges(state, catalog, now);
  return { ...r, ...done };
}

export function getStatuses(state, catalog, now = Date.now()) {
  const out = {};
  for (const ch of catalog) {
    if (ch.recurrence === 'once') {
      const done = Boolean(state.completedOnce[ch.id]);
      const res = done
        ? { met: true, value: 1, target: 1 }
        : evaluateCondition(ch.condition, state, { now, challenge: ch });
      out[ch.id] = { ...res, done };
    } else {
      const active = ch.recurrence !== 'seasonal' || isInSeason(now, ch.schedule?.season);
      const pk = active ? periodKeyForChallenge(ch, now) : null;
      const key = pk ? `${ch.id}@${pk}` : null;
      const done = Boolean(key && state.recurringDone[key]);
      const res = active
        ? evaluateCondition(ch.condition, state, { now, challenge: ch, schedule: ch.schedule })
        : { met: false, value: 0, target: ch.condition.min ?? 1 };
      out[ch.id] = { ...res, met: done || res.met, done, active, periodKey: pk };
    }
  }
  return out;
}

export { FLAG_BITS, FLAGS };
