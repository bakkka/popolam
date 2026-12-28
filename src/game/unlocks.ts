import type { Progress } from './types';
import type { DesignStyleId, LineStyleId } from './settings';
import { plural } from './board';

export type UnlockRule =
  | { type: 'default' }
  | { type: 'level'; level: number }
  | { type: 'noHintLevels'; count: number }
  | { type: 'stars'; count: number };

export const STYLE_UNLOCKS: Record<DesignStyleId, UnlockRule> = {
  classic: { type: 'default' },
  aquarium: { type: 'default' },
  clay: { type: 'level', level: 5 },
  herbarium: { type: 'level', level: 10 },
  crystals: { type: 'level', level: 15 },
  bauhaus: { type: 'level', level: 20 },
  knit: { type: 'level', level: 25 },
  blueprint: { type: 'level', level: 30 },
  toy: { type: 'level', level: 35 },
  sumi: { type: 'noHintLevels', count: 5 },
  graffiti: { type: 'stars', count: 24 },
  cosmos: { type: 'level', level: 45 },
  steam: { type: 'level', level: 55 },
  origami: { type: 'noHintLevels', count: 12 },
  winter: { type: 'level', level: 70 },
  artdeco: { type: 'stars', count: 90 },
  arcade: { type: 'level', level: 85 },
  neon: { type: 'level', level: 100 },
  seabreeze: { type: 'noHintLevels', count: 15 },
  collage: { type: 'level', level: 125 },
  confection: { type: 'level', level: 150 },
};

export const LINE_UNLOCKS: Record<LineStyleId, UnlockRule> = {
  ribbon: { type: 'default' },
  classic: { type: 'default' },
  glow: { type: 'default' },
  dashed: { type: 'level', level: 3 },
  thread: { type: 'level', level: 8 },
  bolt: { type: 'level', level: 13 },
  chain: { type: 'level', level: 18 },
  chalk: { type: 'level', level: 23 },
  snake: { type: 'level', level: 28 },
  train: { type: 'level', level: 33 },
  water: { type: 'level', level: 40 },
  laser: { type: 'level', level: 45 },
  rainbow: { type: 'level', level: 52 },
  aurora: { type: 'level', level: 60 },
  vine: { type: 'level', level: 68 },
  soap: { type: 'level', level: 76 },
  crystal: { type: 'level', level: 84 },
  candy: { type: 'level', level: 92 },
  piano: { type: 'level', level: 102 },
  metro: { type: 'level', level: 114 },
  circuit: { type: 'level', level: 128 },
};

export interface UnlockStats {
  completedCount: number;
  completedIds: Set<string>;
  noHintCount: number;
  totalStars: number;
  /** Тестовый режим: открыты все стили и линии независимо от прогресса. */
  testMode: boolean;
}

export function getUnlockStats(progress: Progress): UnlockStats {
  const completedIds = new Set(Object.keys(progress.completed));
  let noHintCount = 0;
  let totalStars = 0;
  for (const result of Object.values(progress.completed)) {
    if (result.hints === 0) noHintCount++;
    totalStars += result.stars;
  }
  return {
    completedCount: completedIds.size,
    completedIds,
    noHintCount,
    totalStars,
    testMode: Boolean(progress.demoUnlockAll),
  };
}

export function isRuleMet(rule: UnlockRule, stats: UnlockStats): boolean {
  if (stats.testMode) return true;
  switch (rule.type) {
    case 'default':
      return true;
    case 'level':
      return stats.completedIds.has(String(rule.level));
    case 'noHintLevels':
      return stats.noHintCount >= rule.count;
    case 'stars':
      return stats.totalStars >= rule.count;
  }
}

export function isDesignUnlocked(id: DesignStyleId, stats: UnlockStats): boolean {
  return isRuleMet(STYLE_UNLOCKS[id] ?? { type: 'default' }, stats);
}

export function isLineUnlocked(id: LineStyleId, stats: UnlockStats): boolean {
  return isRuleMet(LINE_UNLOCKS[id] ?? { type: 'default' }, stats);
}

export function describeUnlock(rule: UnlockRule, stats: UnlockStats): string {
  switch (rule.type) {
    case 'default':
      return '';
    case 'level':
      return `Откроется на ${rule.level}-м уровне`;
    case 'noHintLevels':
      return `Пройди ${rule.count} уровней без подсказок · ${Math.min(stats.noHintCount, rule.count)}/${rule.count}`;
    case 'stars':
      return `Собери ${rule.count} ${plural(rule.count, ['звезда', 'звезды', 'звёзд'])} · ${Math.min(stats.totalStars, rule.count)}/${rule.count}`;
  }
  return '';
}
