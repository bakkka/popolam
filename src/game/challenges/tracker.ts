import {
  applySolveAndComplete,
  applyStart,
  completeChallenges,
  createTracker,
  getStatuses,
  migrateV1,
} from './engine';
import { CHALLENGES, LEVELS_META } from './catalog';
import type { ChallengeStats, ChallengeStatus, SolveEventData } from './types';

export type TrackerState = Record<string, any>;

const RUN_TIME_KEYS = ['levelMeta', 'registry', 'filterDefs', 'bursts'] as const;

/** Сколько последних закрытых периодов повторяемых заданий хранить для одного id. */
const RECURRING_HISTORY_PER_CHALLENGE = 6;

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function numMap(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(value)) return out;
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw === 'number' && Number.isFinite(raw)) out[key] = raw;
  }
  return out;
}

function createFreshTracker(): TrackerState {
  return createTracker({ levelsMeta: LEVELS_META as unknown as never[], catalog: CHALLENGES as unknown as never[] }) as TrackerState;
}

function hydrateLevel(base: Record<string, any>, raw: unknown): Record<string, any> {
  if (!isRecord(raw)) return base;
  const profiles: Record<string, number> = {};
  if (isRecord(raw.profiles)) {
    for (const [mask, time] of Object.entries(raw.profiles)) {
      if (typeof time === 'number' && Number.isFinite(time) && time >= 0) {
        profiles[String(mask)] = time;
      }
    }
  }
  return {
    ...base,
    id: base.id,
    attempts: Math.max(0, Math.floor(num(raw.attempts))),
    solveCount: Math.max(0, Math.floor(num(raw.solveCount))),
    solved: Boolean(raw.solved),
    bestStars: Math.max(0, Math.min(3, Math.floor(num(raw.bestStars)))),
    bestHints:
      raw.bestHints === null || raw.bestHints === undefined
        ? null
        : Math.max(0, Math.floor(num(raw.bestHints))),
    profiles,
    styleMask: num(raw.styleMask) >>> 0,
    styleMaskHi: num(raw.styleMaskHi) >>> 0,
    lineMask: num(raw.lineMask) >>> 0,
    lineMaskHi: num(raw.lineMaskHi) >>> 0,
    winMask: num(raw.winMask) >>> 0,
    firstTryDone: Boolean(raw.firstTryDone),
  };
}

function hydrateDays(raw: unknown): Record<string, Array<{ ts: number; timeMs: number; mask: number; size: number }>> {
  const out: Record<string, Array<{ ts: number; timeMs: number; mask: number; size: number }>> = {};
  if (!isRecord(raw)) return out;
  for (const [dateKey, entries] of Object.entries(raw)) {
    if (!Array.isArray(entries)) continue;
    const clean = entries
      .filter((e) => isRecord(e) && typeof e.ts === 'number' && Number.isFinite(e.ts))
      .map((e) => {
        // Размер поля: 4×4, 6×6 и 8×8 (различается в окне поиска по размеру).
        const rawSize = num(e.size);
        const size = rawSize === 8 ? 8 : rawSize === 6 ? 6 : 4;
        return {
          ts: num(e.ts),
          timeMs: Math.max(0, num(e.timeMs)),
          mask: num(e.mask) >>> 0,
          size,
        };
      });
    if (clean.length) out[dateKey] = clean;
  }
  return out;
}

/**
 * Собирает полное состояние движка из сохранённого stats и каталога.
 * Реестры фильтров, мета уровней и определения условий пересоздаются заново,
 * поэтому новые задания в каталоге подхватываются без миграции сохранений.
 */
export function hydrateTracker(saved: unknown): TrackerState {
  const state = createFreshTracker();
  if (!isRecord(saved)) return state;

  if (isRecord(saved.levels)) {
    for (const [id, raw] of Object.entries(saved.levels)) {
      const base = state.levels[id];
      if (!base) continue;
      state.levels[id] = hydrateLevel(base, raw);
    }
  }

  if (isRecord(saved.totals)) {
    const totals = saved.totals;
    state.totals.solves = Math.max(0, Math.floor(num(totals.solves)));
    const savedStyle = isRecord(totals.styleSolves) ? totals.styleSolves : {};
    for (const key of Object.keys(state.totals.styleSolves)) {
      state.totals.styleSolves[key] = Math.max(0, Math.floor(num(savedStyle[key])));
    }
    const savedLine = isRecord(totals.lineSolves) ? totals.lineSolves : {};
    for (const key of Object.keys(state.totals.lineSolves)) {
      state.totals.lineSolves[key] = Math.max(0, Math.floor(num(savedLine[key])));
    }
    const savedWin = isRecord(totals.winSolves) ? totals.winSolves : {};
    for (const key of Object.keys(state.totals.winSolves)) {
      state.totals.winSolves[key] = Math.max(0, Math.floor(num(savedWin[key])));
    }
    state.totals.soundOffSolves = Math.max(0, Math.floor(num(totals.soundOffSolves)));
    state.totals.pairSolves = numMap(totals.pairSolves);
  }

  if (isRecord(saved.pairs)) {
    for (const [key, value] of Object.entries(saved.pairs)) {
      if (value) state.pairs[key] = true;
    }
  }
  state.days = hydrateDays(saved.days);

  if (isRecord(saved.activeDates)) {
    for (const [key, value] of Object.entries(saved.activeDates)) {
      if (value) state.activeDates[key] = true;
    }
  }
  state.badges = numMap(saved.badges);
  state.completedOnce = numMap(saved.completedOnce);
  state.recurringDone = numMap(saved.recurringDone);
  state.ignoredTestSolves = Math.max(0, Math.floor(num(saved.ignoredTestSolves)));

  const savedCounts = isRecord(saved.filterCounts) ? saved.filterCounts : {};
  for (const filterKey of state.registry.solves) {
    state.filterCounts[filterKey] = Math.max(0, Math.floor(num(savedCounts[filterKey])));
  }
  const savedStreaks = isRecord(saved.streaks) ? saved.streaks : {};
  for (const filterKey of state.registry.streaks) {
    const raw = savedStreaks[filterKey];
    state.streaks[filterKey] = isRecord(raw)
      ? {
          current: Math.max(0, Math.floor(num(raw.current))),
          best: Math.max(0, Math.floor(num(raw.best))),
        }
      : { current: 0, best: 0 };
  }
  const savedPeaks = isRecord(saved.peaks) ? saved.peaks : {};
  for (const peak of state.registry.peaks) {
    const raw = savedPeaks[peak.key];
    state.peaks[peak.key] = isRecord(raw)
      ? {
          periodKey: typeof raw.periodKey === 'string' ? raw.periodKey : null,
          current: Math.max(0, Math.floor(num(raw.current))),
          best: Math.max(0, Math.floor(num(raw.best))),
        }
      : { periodKey: null, current: 0, best: 0 };
  }
  const savedBursts = isRecord(saved.burstBest) ? saved.burstBest : {};
  for (const burst of state.registry.bursts) {
    state.burstBest[burst.key] = Math.max(0, Math.floor(num(savedBursts[burst.key])));
  }

  state.recentEvents = Array.isArray(saved.recentEvents)
    ? saved.recentEvents.filter(isRecord).slice(-800)
    : [];

  return state;
}

/** Старый v1-прогресс: импортируем только факты completed (без отмен, стилей и дат). */
export function migrateCompletedInto(state: TrackerState, completed: unknown): void {
  if (!isRecord(completed)) return;
  migrateV1(state, completed);
}

/** Убирает устаревшие ключи периодов, оставляя несколько последних на задание. */
export function pruneRecurringDone(state: TrackerState): void {
  const done = state.recurringDone as Record<string, number>;
  if (!isRecord(done)) return;
  const byChallenge: Record<string, Array<[string, number]>> = {};
  for (const [key, when] of Object.entries(done)) {
    const at = key.indexOf('@');
    if (at <= 0) continue;
    const id = key.slice(0, at);
    (byChallenge[id] ??= []).push([key, num(when)]);
  }
  for (const entries of Object.values(byChallenge)) {
    if (entries.length <= RECURRING_HISTORY_PER_CHALLENGE) continue;
    entries.sort((a, b) => b[1] - a[1]);
    for (const [key] of entries.slice(RECURRING_HISTORY_PER_CHALLENGE)) delete done[key];
  }
}

export function serializeTracker(state: TrackerState): ChallengeStats {
  pruneRecurringDone(state);
  const saved: Record<string, unknown> = { schema: 1 };
  for (const [key, value] of Object.entries(state)) {
    if ((RUN_TIME_KEYS as readonly string[]).includes(key)) continue;
    saved[key] = value;
  }
  return JSON.parse(JSON.stringify(saved)) as ChallengeStats;
}

export function applyLevelStart(state: TrackerState, levelId: number, demoUnlockAll: boolean): boolean {
  const result = applyStart(state, { levelId, demoUnlockAll });
  return !result?.ignored;
}

export function applyLevelSolve(
  state: TrackerState,
  event: SolveEventData,
): { ignored: boolean; newOnce: string[]; newRecurring: string[] } {
  const result = applySolveAndComplete(state, CHALLENGES, event);
  return {
    ignored: Boolean(result?.ignored),
    newOnce: Array.isArray(result?.newOnce) ? (result.newOnce as string[]) : [],
    newRecurring: Array.isArray(result?.newRecurring) ? (result.newRecurring as string[]) : [],
  };
}

export function runCompletionPass(
  state: TrackerState,
  now: number = Date.now(),
): { newOnce: string[]; newRecurring: string[] } {
  const result = completeChallenges(state, CHALLENGES, now);
  return {
    newOnce: Array.isArray(result?.newOnce) ? (result.newOnce as string[]) : [],
    newRecurring: Array.isArray(result?.newRecurring) ? (result.newRecurring as string[]) : [],
  };
}

export function getChallengeStatuses(
  state: TrackerState,
  now: number = Date.now(),
): Record<string, ChallengeStatus> {
  return getStatuses(state, CHALLENGES, now) as Record<string, ChallengeStatus>;
}

/** Ключи всех когда-либо засчитанных выполнений (для счётчика «новых»). */
export function completionKeys(state: TrackerState): string[] {
  const keys: string[] = [];
  withObjectKeys(state.completedOnce, (id) => keys.push(`once:${id}`));
  withObjectKeys(state.recurringDone, (key) => keys.push(key));
  return keys;
}

function withObjectKeys(value: unknown, fn: (key: string) => void): void {
  if (!isRecord(value)) return;
  for (const key of Object.keys(value)) fn(key);
}

export function createEmptyTracker(): TrackerState {
  return createFreshTracker();
}
