// Рантайм-каталог (без документации tracking/edge_cases/progress) собирается
// scripts/build-challenges-runtime.mjs из полного src/data/challenges.json.
import rawCatalog from '../../data/challenges-runtime.json';
import rawLevelsMeta from '../../data/challenges-levels-meta.json';
import rawRewards from '../../data/challenge-rewards.json';
import { CATEGORIES } from './dsl';
import type { Challenge } from './types';

export const CHALLENGES = rawCatalog as unknown as Challenge[];

export const LEVELS_META = rawLevelsMeta as unknown as Array<{
  id: number;
  size: number;
  colors: number;
  turns: number;
  steps: number;
}>;

/** Монетные награды из экономики (tasks-rewards.proposed.json). */
export const CHALLENGE_REWARDS = rawRewards as unknown as Record<string, number>;

export const CHALLENGE_BY_ID: Record<string, Challenge> = Object.fromEntries(
  CHALLENGES.map((ch) => [ch.id, ch]),
);

export interface ChallengeCategory {
  id: string;
  title: string;
  blurb: string;
  order: number;
}

interface RawCategory {
  title: string;
  order: number;
  blurb: string;
}

const RAW_CATEGORIES = CATEGORIES as unknown as Record<string, RawCategory>;

export const CATEGORY_ORDER: ChallengeCategory[] = Object.entries(RAW_CATEGORIES)
  .map(([id, category]) => ({
    id,
    title: category.title,
    blurb: category.blurb,
    order: category.order,
  }))
  .sort((a, b) => a.order - b.order);

export function challengeReward(challengeId: string): number {
  const value = CHALLENGE_REWARDS[challengeId];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const fallback = CHALLENGE_BY_ID[challengeId]?.coinValueSuggestion;
  return typeof fallback === 'number' ? fallback : 0;
}
