import coinRules from './coin-rules.json';
import { getChallengeRewardCoins } from './challenge-coins';
import { isStalePeriodKey } from './challenge-periods';
import { COIN_LEDGER_LIMIT, saveProgress } from './storage';
import type { CoinLedgerEntry, CoinMeta, CoinReason, Level, LevelResult, Progress } from './types';

export interface LevelCoinRules {
  starsCoins: Record<string, number>;
  sizeMultiplier: Record<string, number>;
  defaultSizeMultiplier: number;
  repeatWithoutImprovement: number;
  sameStarsFasterTime: number;
  improvementPaysDifference: boolean;
  testModePays: boolean;
  legacyRetroactive: boolean;
}

export interface CoinRulesFile {
  version: number;
  currency: { id: string; name: string; short: string; icon: string };
  levels: LevelCoinRules;
  challenges: {
    tierDefaults: Record<string, number>;
    repeatableOverrides?: Record<string, number>;
    repeatableIdOverrides?: Record<string, number>;
    rewards: Record<string, number>;
  };
}

const RULES = coinRules as unknown as CoinRulesFile;

/** Правила начисления монет за уровни (из coin-rules.json). */
export const LEVEL_COIN_RULES: LevelCoinRules = RULES.levels;

/** Разумный потолок одной операции — защита от опечаток и переполнений. */
export const MAX_COIN_AMOUNT = 1_000_000;

const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function own<T>(obj: Record<string, T> | undefined, key: string): T | undefined {
  return obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

function isSafeKey(key: string): boolean {
  return typeof key === 'string' && key.trim().length > 0 && key.length <= 128 && !UNSAFE_KEYS.has(key);
}

function normalizeAmount(amount: number): number | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || !Number.isInteger(amount)) return null;
  if (amount <= 0 || amount > MAX_COIN_AMOUNT) return null;
  return amount;
}

function clampStars(stars: number, fallback: number): number {
  if (typeof stars !== 'number' || !Number.isFinite(stars)) return fallback;
  return Math.max(0, Math.min(3, Math.round(stars)));
}

/** Базовая награда за звёзды без множителя поля (0 звёзд → 0). */
export function starsBaseCoins(stars: number): number {
  const s = Math.max(0, Math.min(3, Math.trunc(Number.isFinite(stars) ? stars : 0)));
  if (s === 0) return 0;
  const value = own(LEVEL_COIN_RULES.starsCoins, String(s));
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Множитель награды за размер поля: 4×4 → 1, 6×6 → 2. */
export function sizeCoinMultiplier(size: number): number {
  const value = own(LEVEL_COIN_RULES.sizeMultiplier, String(size));
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  return LEVEL_COIN_RULES.defaultSizeMultiplier;
}

/** Полная награда за уровень при данном числе звёзд (без учёта уже полученного). */
export function levelCoinValue(size: number, stars: number): number {
  return Math.round(starsBaseCoins(stars) * sizeCoinMultiplier(size));
}

// ---------- Баланс и леджер ----------

export function getCoins(progress: Progress): number {
  return typeof progress.coins === 'number' && Number.isFinite(progress.coins) && progress.coins > 0
    ? Math.floor(progress.coins)
    : 0;
}

/** Копия истории операций (новые в конце). */
export function getCoinLedger(progress: Progress): CoinLedgerEntry[] {
  return progress.coinLedger.map((entry) => ({
    ...entry,
    ...(entry.meta ? { meta: { ...entry.meta } } : {}),
  }));
}

function appendLedger(
  progress: Progress,
  delta: number,
  reason: CoinReason,
  balanceAfter: number,
  ref?: string,
  meta?: CoinMeta,
): CoinLedgerEntry {
  const ledger = progress.coinLedger;
  const nextId = ledger.length > 0 ? ledger[ledger.length - 1].id + 1 : 1;
  const entry: CoinLedgerEntry = {
    id: nextId,
    ts: Date.now(),
    delta,
    reason,
    balance: balanceAfter,
  };
  if (ref) entry.ref = ref;
  if (meta && Object.keys(meta).length > 0) entry.meta = { ...meta };
  ledger.push(entry);
  if (ledger.length > COIN_LEDGER_LIMIT) ledger.splice(0, ledger.length - COIN_LEDGER_LIMIT);
  return entry;
}

export interface AddCoinsResult {
  ok: boolean;
  added: number;
  balance: number;
  entry?: CoinLedgerEntry;
  error?: 'invalid-amount';
}

/** Начисление монет (бонусы, ручные корректировки, будущие источники). Сохраняет прогресс. */
export function addCoins(
  progress: Progress,
  amount: number,
  reason: CoinReason,
  meta?: CoinMeta,
  ref?: string,
): AddCoinsResult {
  const value = normalizeAmount(amount);
  const balance = getCoins(progress);
  if (value === null) return { ok: false, added: 0, balance, error: 'invalid-amount' };
  progress.coins = balance + value;
  const entry = appendLedger(progress, value, reason, progress.coins, ref, meta);
  saveProgress(progress);
  return { ok: true, added: value, balance: progress.coins, entry };
}

export interface SpendCoinsResult {
  ok: boolean;
  spent: number;
  balance: number;
  /** Сколько монет не хватило (только при error === 'insufficient-funds'). */
  shortfall?: number;
  entry?: CoinLedgerEntry;
  error?: 'invalid-amount' | 'insufficient-funds';
}

/**
 * Списание монет с проверкой баланса. Отрицательный баланс невозможен:
 * при нехватке средств операция отклоняется и ничего не меняется.
 */
export function spendCoins(progress: Progress, amount: number, reason: CoinReason = 'spend', meta?: CoinMeta): SpendCoinsResult {
  const value = normalizeAmount(amount);
  const balance = getCoins(progress);
  if (value === null) return { ok: false, spent: 0, balance, error: 'invalid-amount' };
  if (value > balance) {
    return { ok: false, spent: 0, balance, shortfall: value - balance, error: 'insufficient-funds' };
  }
  progress.coins = balance - value;
  const entry = appendLedger(progress, -value, reason, progress.coins, undefined, meta);
  saveProgress(progress);
  return { ok: true, spent: value, balance: progress.coins, entry };
}

// ---------- Задания / испытания ----------

export function hasChallengeReward(progress: Progress, challengeId: string): boolean {
  return isSafeKey(challengeId) && Object.prototype.hasOwnProperty.call(progress.challengeRewards, challengeId);
}

/**
 * Удаляет из progress.challengeRewards устаревшие ключи повторяемых заданий (`<id>@<period>`),
 * чей период закончился до now. Разовые задания (ключи без "@") не затрагиваются.
 * Возвращает число удалённых записей; при изменениях сохраняет прогресс.
 */
export function pruneChallengeRewards(progress: Progress, now: number = Date.now()): number {
  const records = progress.challengeRewards;
  if (!records) return 0;
  let removed = 0;
  for (const key of Object.keys(records)) {
    if (!key.includes('@')) continue;
    const record = records[key];
    if (!record) continue;
    if (isStalePeriodKey(key, record.ts, now)) {
      delete records[key];
      removed++;
    }
  }
  if (removed > 0) saveProgress(progress);
  return removed;
}

export interface ChallengeCoinAward {
  awarded: number;
  alreadyClaimed: boolean;
  balance: number;
  /** Размер награды, зафиксированный за заданием (0, если не выдана). */
  coins: number;
  error?: 'invalid-id' | 'invalid-amount' | 'unknown-challenge';
}

/**
 * Идемпотентное начисление монет за задание/испытание: одно задание — одна выплата.
 * Сумма берётся из аргумента или из реестра coin-rules.json → challenges.rewards.
 */
export function awardChallengeCoins(progress: Progress, challengeId: string, amount?: number): ChallengeCoinAward {
  const balance = getCoins(progress);
  if (!isSafeKey(challengeId)) {
    return { awarded: 0, alreadyClaimed: false, balance, coins: 0, error: 'invalid-id' };
  }
  // Заодно чистим устаревшие периоды, чтобы progress.challengeRewards не копился годами.
  pruneChallengeRewards(progress);
  if (hasChallengeReward(progress, challengeId)) {
    const record = progress.challengeRewards[challengeId];
    return { awarded: 0, alreadyClaimed: true, balance, coins: record.coins };
  }
  const resolved = amount === undefined ? getChallengeRewardCoins(challengeId) : amount;
  if (resolved === undefined) {
    return { awarded: 0, alreadyClaimed: false, balance, coins: 0, error: 'unknown-challenge' };
  }
  const value = normalizeAmount(resolved);
  if (value === null) {
    return { awarded: 0, alreadyClaimed: false, balance, coins: 0, error: 'invalid-amount' };
  }
  progress.challengeRewards[challengeId] = { coins: value, ts: Date.now() };
  progress.coins = balance + value;
  appendLedger(progress, value, 'challenge', progress.coins, challengeId, { challengeId });
  saveProgress(progress);
  return { awarded: value, alreadyClaimed: false, balance: progress.coins, coins: value };
}

/** Синоним awardChallengeCoins для сценария «задание выполнено» (награда из реестра). */
export function completeChallenge(progress: Progress, challengeId: string): ChallengeCoinAward {
  return awardChallengeCoins(progress, challengeId);
}

// ---------- Уровни ----------

export type LevelCoinKind = 'first' | 'improve' | 'repeat' | 'test-mode';

export interface LevelCoinAward {
  kind: LevelCoinKind;
  awarded: number;
  balance: number;
  stars: number;
  size: number;
  /** Полная стоимость уровня при полученных звёздах (для подсказок UI). */
  maxForStars: number;
}

/**
 * Учёт монет за уровень. Вызывается из saveResult один раз на каждое прохождение.
 *  - первое прохождение: +полная награда за звёзды и размер поля;
 *  - улучшение звёзд: +разница между новой и прежней наградой;
 *  - повтор без улучшения звёзд (включая лучшее время): 0;
 *  - тестовый режим: 0, но достигнутые звёзды фиксируются как базовая планка (без монет);
 *  - старые сохранения: prevResult без записи в levelRewards считается базовой планкой (без ретро-монет).
 */
export function awardLevelCoins(
  progress: Progress,
  levelData: Pick<Level, 'id' | 'size'>,
  prevResult: LevelResult | undefined,
  newResult: LevelResult,
): LevelCoinAward {
  const key = String(levelData.id);
  const size = levelData.size;
  const stars = clampStars(newResult.stars, 0);
  const maxForStars = levelCoinValue(size, stars);
  const rec = own(progress.levelRewards, key);
  const testMode = Boolean(progress.demoUnlockAll) && !LEVEL_COIN_RULES.testModePays;
  const legacyStars = prevResult ? clampStars(prevResult.stars, 0) : 0;
  // «hinted»-запись осталась от старых сохранений (уровень был пройден с подсказкой и не оплачен):
  // повтор после неё получает полную награду, а не только разницу.
  const recBaseline = rec && !rec.hinted ? clampStars(rec.stars, 0) : 0;
  const baseline = Math.max(recBaseline, rec ? 0 : legacyStars);

  if (testMode) {
    const nextStars = Math.max(recBaseline, stars);
    if (!rec || rec.hinted) {
      progress.levelRewards[key] = { stars: nextStars, coins: rec?.coins ?? 0 };
      saveProgress(progress);
    } else if (nextStars !== rec.stars) {
      rec.stars = nextStars;
      saveProgress(progress);
    }
    return { kind: 'test-mode', awarded: 0, balance: getCoins(progress), stars, size, maxForStars };
  }

  if (stars <= baseline) {
    if (!rec && baseline > 0) {
      // Страховка для немигрированных данных: фиксируем базовую планку без выплаты.
      progress.levelRewards[key] = { stars: baseline, coins: 0 };
      saveProgress(progress);
    }
    const kind: LevelCoinKind = !rec && !prevResult ? 'first' : 'repeat';
    return { kind, awarded: 0, balance: getCoins(progress), stars, size, maxForStars };
  }

  const target = maxForStars;
  const baseValue = baseline > 0 ? levelCoinValue(size, baseline) : 0;
  const rawPayout = LEVEL_COIN_RULES.improvementPaysDifference ? target - baseValue : target;
  const payout = normalizeAmount(rawPayout) ?? 0;
  const nextRecord = { stars, coins: (rec?.coins ?? 0) + payout };
  progress.levelRewards[key] = nextRecord;
  if (payout > 0) {
    const kind: LevelCoinKind = baseline === 0 ? 'first' : 'improve';
    addCoins(
      progress,
      payout,
      kind === 'first' ? 'level-first' : 'level-improve',
      {
        levelId: levelData.id,
        stars,
        size,
        ...(kind === 'improve' ? { fromStars: baseline } : {}),
      },
      key,
    );
  } else {
    saveProgress(progress);
  }
  return { kind: baseline === 0 ? 'first' : 'improve', awarded: payout, balance: getCoins(progress), stars, size, maxForStars };
}
