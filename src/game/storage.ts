import { isStalePeriodKey } from './challenge-periods';
import type {
  ChallengeRewardRecord,
  CoinLedgerEntry,
  CoinReason,
  LevelResult,
  LevelRewardRecord,
  Progress,
} from './types';
import {
  createEmptyTracker,
  migrateCompletedInto,
  serializeTracker,
} from './challenges/tracker';
import type { ChallengeStats, TasksUiState } from './challenges/types';
import { LEGACY_LEVEL_ID_MAP, LEVEL_ORDER_VERSION, V2_LEVEL_ID_MAP, V3_LEVEL_ID_MAP } from './level-migration';

/**
 * Ключ намеренно оставлен прежним: старые сохранения читаются и мигрируют
 * на месте, а веб-версия и QA-скрипты продолжают видеть completed/demoUnlockAll/coins.
 * Внутри хранится формат версии 2: completed + meta + stats заданий + tasksUi + монеты.
 */
const KEY = 'popolam.progress.v1';

/** Сколько последних операций хранить в леджере (старые вытесняются). */
export const COIN_LEDGER_LIMIT = 300;

const VALID_REASONS: ReadonlySet<string> = new Set<CoinReason>([
  'level-first',
  'level-improve',
  'challenge',
  'spend',
  'shop',
  'chest',
  'refund',
  'adjustment',
  'ads',
  'bundle',
  'gift',
]);

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function clampStars(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(3, Math.round(value)));
}

function cleanCompleted(value: unknown): Record<string, LevelResult> {
  if (!isRecord(value)) return {};
  const out: Record<string, LevelResult> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!isRecord(raw)) continue;
    const timeMs = typeof raw.timeMs === 'number' && Number.isFinite(raw.timeMs) ? Math.max(0, raw.timeMs) : 0;
    // Старые сохранения хранили hints — используем только как запасной источник звёзд.
    const hints = typeof raw.hints === 'number' && Number.isFinite(raw.hints) ? Math.max(0, Math.floor(raw.hints)) : 0;
    const stars =
      typeof raw.stars === 'number' && Number.isFinite(raw.stars)
        ? Math.max(0, Math.min(3, Math.floor(raw.stars)))
        : hints === 0
          ? 3
          : hints <= 2
            ? 2
            : 1;
    out[key] = { timeMs, stars };
  }
  return out;
}

function cleanTasksUi(value: unknown): TasksUiState {
  if (!isRecord(value)) return { seenCompletions: [] };
  const seenCompletions = Array.isArray(value.seenCompletions)
    ? value.seenCompletions.filter((item): item is string => typeof item === 'string')
    : [];
  const out: TasksUiState = { seenCompletions };
  if (typeof value.activeCategory === 'string') out.activeCategory = value.activeCategory;
  if (typeof value.introSeen === 'boolean') out.introSeen = value.introSeen;
  return out;
}

function sanitizeLevelRewards(raw: unknown): Record<string, LevelRewardRecord> {
  const out: Record<string, LevelRewardRecord> = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue;
    out[key] = {
      stars: clampStars(value.stars, 0),
      coins: nonNegInt(value.coins, 0),
      ...(value.hinted === true ? { hinted: true } : {}),
    };
  }
  return out;
}

function sanitizeChallengeRewards(raw: unknown): Record<string, ChallengeRewardRecord> {
  const out: Record<string, ChallengeRewardRecord> = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue;
    const coins = nonNegInt(value.coins, 0);
    if (coins <= 0) continue;
    out[key] = { coins, ts: nonNegInt(value.ts, 0) };
  }
  return out;
}

function sanitizeLedger(raw: unknown): CoinLedgerEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: CoinLedgerEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const delta = item.delta;
    const id = item.id;
    if (typeof delta !== 'number' || !Number.isInteger(delta) || delta === 0) continue;
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) continue;
    const reason =
      typeof item.reason === 'string' && VALID_REASONS.has(item.reason)
        ? (item.reason as CoinReason)
        : 'adjustment';
    const entry: CoinLedgerEntry = {
      id,
      ts: nonNegInt(item.ts, 0),
      delta,
      reason,
      balance: nonNegInt(item.balance, 0),
    };
    if (typeof item.ref === 'string' && item.ref) entry.ref = item.ref;
    if (isRecord(item.meta)) {
      const meta: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(item.meta)) {
        if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
          meta[k] = v;
        }
      }
      if (Object.keys(meta).length > 0) entry.meta = meta;
    }
    entries.push(entry);
  }
  entries.sort((a, b) => a.id - b.id);
  return entries.length > COIN_LEDGER_LIMIT ? entries.slice(entries.length - COIN_LEDGER_LIMIT) : entries;
}

/** completed — источник правды по звёздам: старые результаты становятся базовой планкой без ретро-монет. */
function seedLevelRewards(
  levelRewards: Record<string, LevelRewardRecord>,
  completed: Record<string, LevelResult>,
): Record<string, LevelRewardRecord> {
  for (const [key, result] of Object.entries(completed)) {
    const existing = levelRewards[key];
    if (!existing) {
      levelRewards[key] = { stars: result.stars, coins: 0 };
    } else if (result.stars > existing.stars) {
      existing.stars = result.stars;
    }
  }
  return levelRewards;
}

function cleanDaily(value: unknown): { date: string; bestMs: number } | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.date !== 'string' || typeof value.bestMs !== 'number' || !Number.isFinite(value.bestMs)) {
    return undefined;
  }
  return { date: value.date, bestMs: Math.max(0, value.bestMs) };
}

function pruneStaleChallengePeriods(progress: Progress, nowMs: number): void {
  const records = progress.challengeRewards;
  for (const key of Object.keys(records)) {
    if (!key.includes('@')) continue;
    const record = records[key];
    if (record && isStalePeriodKey(key, record.ts, nowMs)) delete records[key];
  }
}

/**
 * Старый id уровня → новый id по карте. undefined означает, что уровень удалён из игры
 * (например, сокращённые 4×4): такие записи прогресса при миграции отбрасываются.
 */
function mappedLevelId(id: number, map: Record<number, number>): number | undefined {
  return map[id];
}

/** Переносит ключи-уровни; записи удалённых уровней (нет в карте) отбрасываются. */
function remapLevelKeyed<T>(record: Record<string, T>, map: Record<number, number>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    const oldId = Number(key);
    if (Number.isInteger(oldId) && oldId > 0) {
      const mapped = mappedLevelId(oldId, map);
      if (mapped == null) continue;
      out[String(mapped)] = value;
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Переносит ключи уровней в сохранённой статистике заданий (levels + recentEvents); удалённые отбрасываются. */
function remapStatsLevelIds(stats: Record<string, any>, map: Record<number, number>): void {
  if (isRecord(stats.levels)) {
    const remapped: Record<string, any> = {};
    for (const [key, raw] of Object.entries(stats.levels)) {
      const oldId = Number(key);
      if (Number.isInteger(oldId) && oldId > 0) {
        const newId = mappedLevelId(oldId, map);
        if (newId == null) continue;
        if (isRecord(raw)) raw.id = newId;
        remapped[String(newId)] = raw;
      } else {
        remapped[key] = raw;
      }
    }
    stats.levels = remapped;
  }
  if (Array.isArray(stats.recentEvents)) {
    const kept: any[] = [];
    for (const event of stats.recentEvents) {
      if (!isRecord(event)) {
        kept.push(event);
        continue;
      }
      const oldId = Number(event.levelId);
      if (Number.isInteger(oldId) && oldId > 0) {
        const newId = mappedLevelId(oldId, map);
        if (newId == null) continue;
        event.levelId = newId;
      }
      if (isRecord(event.meta)) {
        const metaOld = Number(event.meta.id);
        if (Number.isInteger(metaOld) && metaOld > 0) {
          const metaNew = mappedLevelId(metaOld, map);
          if (metaNew != null) event.meta.id = metaNew;
        }
      }
      kept.push(event);
    }
    stats.recentEvents = kept;
  }
}

/** Переносит ссылки на уровни в леджере монет; для удалённых уровней ссылка остаётся исторической. */
function remapLedgerLevelRefs(entries: CoinLedgerEntry[], map: Record<number, number>): CoinLedgerEntry[] {
  for (const entry of entries) {
    if ((entry.reason === 'level-first' || entry.reason === 'level-improve') && entry.ref) {
      const refId = Number(entry.ref);
      if (Number.isInteger(refId) && refId > 0) {
        const mapped = mappedLevelId(refId, map);
        if (mapped != null) entry.ref = String(mapped);
      }
    }
    if (entry.meta && typeof entry.meta.levelId === 'number') {
      const mapped = mappedLevelId(entry.meta.levelId, map);
      if (mapped != null) entry.meta.levelId = mapped;
    }
  }
  return entries;
}

function freshProgress(now: number): Progress {
  const tracker = createEmptyTracker();
  return {
    version: 2,
    completed: {},
    demoUnlockAll: false,
    meta: {
      everDemoUsed: false,
      statsStartedAt: now,
      migratedFromV1At: now,
      v1Imported: false,
      levelOrder: LEVEL_ORDER_VERSION,
    },
    stats: serializeTracker(tracker),
    tasksUi: { seenCompletions: [] },
    coins: 0,
    coinLedger: [],
    levelRewards: {},
    challengeRewards: {},
  };
}

export function loadProgress(): Progress {
  const now = Date.now();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshProgress(now);
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return freshProgress(now);

    const savedMeta = isRecord(parsed.meta) ? parsed.meta : null;
    // Миграция id уровней:
    //  • levelOrder = 4 — текущая нумерация (330 уровней), ничего не меняем;
    //  • levelOrder = 3 — порядок v0.18 (364 уровня) → V3_LEVEL_ID_MAP (удалённые 4×4 отбрасываются);
    //  • levelOrder = 2 — порядок v0.17 (272 уровня) → V2_LEVEL_ID_MAP;
    //  • нет метки (v0.16 и раньше) → LEGACY_LEVEL_ID_MAP (старые id 1..258).
    const savedOrder = savedMeta?.levelOrder;
    const levelMap =
      savedOrder === LEVEL_ORDER_VERSION
        ? null
        : savedOrder === 3
          ? V3_LEVEL_ID_MAP
          : savedOrder === 2
            ? V2_LEVEL_ID_MAP
            : LEGACY_LEVEL_ID_MAP;
    const needsLevelRemap = levelMap !== null;
    const rawCompleted = cleanCompleted(parsed.completed);
    const completed = levelMap ? remapLevelKeyed(rawCompleted, levelMap) : rawCompleted;
    const demo = Boolean(parsed.demoUnlockAll);
    const rawRewards = sanitizeLevelRewards(parsed.levelRewards);
    const levelRewards = levelMap ? remapLevelKeyed(rawRewards, levelMap) : rawRewards;
    const coinLedger = sanitizeLedger(parsed.coinLedger);
    if (levelMap) remapLedgerLevelRefs(coinLedger, levelMap);
    const coinFields = {
      coins: nonNegInt(parsed.coins, 0),
      coinLedger,
      levelRewards: seedLevelRewards(levelRewards, completed),
      challengeRewards: sanitizeChallengeRewards(parsed.challengeRewards),
    };

    const daily = cleanDaily(parsed.daily);
    let progress: Progress;
    if (parsed.version === 2 && isRecord(parsed.stats)) {
      const metaRaw = isRecord(parsed.meta) ? parsed.meta : {};
      const stats = parsed.stats as ChallengeStats;
      if (levelMap) remapStatsLevelIds(stats as unknown as Record<string, any>, levelMap);
      progress = {
        version: 2,
        completed,
        demoUnlockAll: demo,
        meta: {
          everDemoUsed: Boolean(metaRaw.everDemoUsed) || demo,
          statsStartedAt:
            typeof metaRaw.statsStartedAt === 'number' && Number.isFinite(metaRaw.statsStartedAt)
              ? metaRaw.statsStartedAt
              : now,
          migratedFromV1At:
            typeof metaRaw.migratedFromV1At === 'number' && Number.isFinite(metaRaw.migratedFromV1At)
              ? metaRaw.migratedFromV1At
              : undefined,
          v1Imported: Boolean(metaRaw.v1Imported),
          levelOrder: LEVEL_ORDER_VERSION,
        },
        stats,
        tasksUi: cleanTasksUi(parsed.tasksUi),
        ...coinFields,
        ...(daily ? { daily } : {}),
      };
    } else {
      // Миграция старого формата (completed + demoUnlockAll +, возможно, монеты).
      const trusted = !demo;
      const tracker = createEmptyTracker();
      if (trusted) migrateCompletedInto(tracker, completed);
      progress = {
        version: 2,
        completed,
        demoUnlockAll: demo,
        meta: {
          everDemoUsed: demo,
          statsStartedAt: now,
          migratedFromV1At: now,
          v1Imported: trusted,
          levelOrder: LEVEL_ORDER_VERSION,
        },
        stats: serializeTracker(tracker),
        tasksUi: { seenCompletions: [] },
        ...coinFields,
        ...(daily ? { daily } : {}),
      };
    }
    pruneStaleChallengePeriods(progress, now);
    // Если переносили старые id — сразу фиксируем новую версию, чтобы не переносить повторно.
    if (needsLevelRemap) saveProgress(progress);
    return progress;
  } catch {
    return freshProgress(now);
  }
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // localStorage may be unavailable — ignore, progress just won't persist
  }
}
