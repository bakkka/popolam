import coinRules from './coin-rules.json';

/**
 * Адаптер каталога заданий/испытаний (C:\Users\artem\PopolamTasks) к монетной системе.
 * Сам каталог в игру не входит: скрипт scripts/sync-challenge-coins.mjs читает challenges.json
 * и переносит награды в coin-rules.json → challenges.rewards, откуда их читает этот модуль.
 *
 * Ключи наград (progress.challengeRewards):
 *  - разовые задания (recurrence: "once"): ключ = id задания, например "path_first_step";
 *  - повторяемые (daily/weekly/monthly/seasonal): ключ = "<id>@<periodKey>",
 *    например "rhythm_daily_three@2026-12-28", "rhythm_weekly_15@2026-W53",
 *    "rhythm_monthly_40@2026-12", "rhythm_winter_20@winter-2026".
 *    Для таких ключей награда резолвится по базовому id до "@".
 */

export type ChallengeTier = 'easy' | 'medium' | 'hard' | 'epic' | 'default';
export type ChallengeRecurrence = 'once' | 'daily' | 'weekly' | 'monthly' | 'seasonal';

export const CHALLENGE_REPEATABLE_RECURRENCES: readonly ChallengeRecurrence[] = ['daily', 'weekly', 'monthly', 'seasonal'];

interface ChallengeRulesConfig {
  tierDefaults: Record<string, number>;
  repeatableOverrides?: Record<string, number>;
  repeatableIdOverrides?: Record<string, number>;
  rewards: Record<string, number>;
}

const CHALLENGE_RULES = (coinRules as unknown as { challenges: ChallengeRulesConfig }).challenges;

const DEFAULT_TIER_COINS: Record<ChallengeTier, number> = {
  easy: 15,
  medium: 30,
  hard: 50,
  epic: 80,
  default: 20,
};

const DEFAULT_REPEATABLE_COINS: Record<string, number> = {
  daily: 15,
  weekly: 40,
  monthly: 80,
  seasonal: 50,
};

function own<T>(obj: Record<string, T> | undefined, key: string): T | undefined {
  return obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

function positiveInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.floor(value);
  if (typeof value === 'string') {
    const match = value.replace(/\u00a0/g, ' ').match(/\d[\d\s]*/);
    if (match) {
      const parsed = Number.parseInt(match[0].replace(/\s+/g, ''), 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return undefined;
}

/** Базовый id задания для ключа с периодом: "rhythm_daily_three@2026-12-28" → "rhythm_daily_three". */
export function baseChallengeId(challengeId: string): string {
  const at = challengeId.indexOf('@');
  return at === -1 ? challengeId : challengeId.slice(0, at);
}

/** Ключ учёта награды: без периода — сам id, с периодом — "<id>@<periodKey>". */
export function challengeRewardKey(challengeId: string, periodKey?: string | null): string {
  return periodKey ? `${challengeId}@${periodKey}` : challengeId;
}

export function tierCoins(tier: string | undefined | null): number {
  const key = typeof tier === 'string' ? tier.trim().toLowerCase() : '';
  const fromConfig = key ? positiveInt(own(CHALLENGE_RULES.tierDefaults, key)) : undefined;
  if (fromConfig !== undefined) return fromConfig;
  return positiveInt(own(CHALLENGE_RULES.tierDefaults, 'default')) ?? DEFAULT_TIER_COINS.default;
}

/** Награда повторяемого задания по типу периодичности (daily/weekly/monthly/seasonal). */
export function repeatableCoins(recurrence: string | undefined | null, challengeId?: string): number | undefined {
  const key = typeof recurrence === 'string' ? recurrence.trim().toLowerCase() : '';
  if (!key || key === 'once') return undefined;
  if (challengeId) {
    const byId = positiveInt(own(CHALLENGE_RULES.repeatableIdOverrides, challengeId));
    if (byId !== undefined) return byId;
  }
  const fromConfig = positiveInt(own(CHALLENGE_RULES.repeatableOverrides, key));
  if (fromConfig !== undefined) return fromConfig;
  return positiveInt(own(DEFAULT_REPEATABLE_COINS, key));
}

/** Явная награда задания из реестра coin-rules.json → challenges.rewards (или undefined). */
export function getChallengeRewardCoins(challengeId: string): number | undefined {
  if (typeof challengeId !== 'string' || !challengeId) return undefined;
  const direct = positiveInt(own(CHALLENGE_RULES.rewards, challengeId));
  if (direct !== undefined) return direct;
  const base = baseChallengeId(challengeId);
  return base !== challengeId ? positiveInt(own(CHALLENGE_RULES.rewards, base)) : undefined;
}

/** Все зарегистрированные награды заданий (базовые id, для UI/QA/скриптов). */
export function listChallengeRewards(): Array<{ id: string; coins: number }> {
  return Object.entries(CHALLENGE_RULES.rewards)
    .map(([id, coins]) => ({ id, coins: positiveInt(coins) ?? 0 }))
    .filter((item) => item.coins > 0)
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function hasChallengeInRegistry(challengeId: string): boolean {
  return getChallengeRewardCoins(challengeId) !== undefined;
}

export interface ChallengeCatalogLike {
  id?: string | number;
  coinValueSuggestion?: unknown;
  coinValue?: unknown;
  coins?: unknown;
  reward?: unknown;
  tier?: unknown;
  difficulty?: unknown;
  recurrence?: unknown;
  schedule?: unknown;
}

export interface ResolvedChallengeReward {
  id: string;
  coins: number;
  source: 'explicit' | 'repeatable' | 'suggestion' | 'tier' | 'default';
}

/** Нормализует tier/difficulty из произвольного каталога к ключу tierDefaults. */
export function normalizeTier(raw: unknown): ChallengeTier {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 1) return 'easy';
    if (raw <= 2) return 'medium';
    if (raw <= 3) return 'hard';
    return 'epic';
  }
  if (typeof raw !== 'string') return 'default';
  const value = raw.trim().toLowerCase();
  if (!value) return 'default';
  if (/(^|\b)(easy|light|simple|beginner|novice|лёгк|легк|новичок|низк|1)/.test(value)) return 'easy';
  if (/(^|\b)(medium|normal|middle|confident|уверен|средн|2)/.test(value)) return 'medium';
  if (/(^|\b)(hard|complex|experienced|опытн|сложн|высок|3)/.test(value)) return 'hard';
  if (/(^|\b)(epic|expert|master|legend|легенд|мастер|эксперт|очень|4|5)/.test(value)) return 'epic';
  return 'default';
}

/** Нормализует recurrence каталога: "once" либо один из повторяемых типов. */
export function normalizeRecurrence(raw: unknown): ChallengeRecurrence | 'other' {
  if (typeof raw !== 'string') return 'once';
  const value = raw.trim().toLowerCase();
  if (!value || value === 'once' || value === 'single' || value === 'one-time') return 'once';
  if (value === 'daily' || value === 'weekly' || value === 'monthly' || value === 'seasonal') return value;
  return 'other';
}

/**
 * Вычисляет награду для записи каталога заданий (та же логика, что в scripts/sync-challenge-coins.mjs):
 *  - повторяемые: repeatableIdOverrides[id] → repeatableOverrides[recurrence] → coinValueSuggestion → tier;
 *  - разовые: coinValueSuggestion (или число из строки) → tier/difficulty → default.
 */
export function resolveChallengeCoinValue(entry: ChallengeCatalogLike): ResolvedChallengeReward | null {
  if (entry.id === undefined || entry.id === null || String(entry.id).trim() === '') return null;
  const id = String(entry.id).trim();

  const explicit = getChallengeRewardCoins(id);
  if (explicit !== undefined) return { id, coins: explicit, source: 'explicit' };

  const recurrence = entry.recurrence ?? entry.schedule;
  const rec = normalizeRecurrence(recurrence);
  if (rec !== 'once' && rec !== 'other') {
    const repeatable = repeatableCoins(rec, id);
    if (repeatable !== undefined) return { id, coins: repeatable, source: 'repeatable' };
  }

  const suggestion = positiveInt(entry.coinValueSuggestion ?? entry.coinValue ?? entry.coins ?? entry.reward);
  if (suggestion !== undefined) return { id, coins: suggestion, source: 'suggestion' };

  const tier = normalizeTier(entry.tier ?? entry.difficulty);
  return { id, coins: tierCoins(tier), source: tier === 'default' ? 'default' : 'tier' };
}
