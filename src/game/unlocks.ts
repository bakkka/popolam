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
  // ---- 20 новых стилей (new20) ----
  noir: { type: 'level', level: 40 },
  fiesta: { type: 'stars', count: 45 },
  picnic: { type: 'noHintLevels', count: 8 },
  jungle: { type: 'level', level: 50 },
  opart: { type: 'stars', count: 60 },
  gzhel: { type: 'level', level: 60 },
  mail: { type: 'noHintLevels', count: 16 },
  stadium: { type: 'level', level: 65 },
  chalkboard: { type: 'stars', count: 80 },
  rosemaling: { type: 'noHintLevels', count: 22 },
  provence: { type: 'level', level: 75 },
  zellige: { type: 'stars', count: 120 },
  chess: { type: 'level', level: 80 },
  terminal: { type: 'noHintLevels', count: 34 },
  pirates: { type: 'level', level: 90 },
  shadow: { type: 'noHintLevels', count: 50 },
  fireflies: { type: 'stars', count: 260 },
  tiki: { type: 'level', level: 120 },
  cinema: { type: 'level', level: 135 },
  vitrage: { type: 'level', level: 165 },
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
  // третья волна (new-lines-20.ts)
  zipper: { type: 'level', level: 6 },
  paws: { type: 'level', level: 11 },
  road: { type: 'level', level: 16 },
  brick: { type: 'level', level: 21 },
  rope: { type: 'level', level: 26 },
  magnet: { type: 'level', level: 36 },
  equalizer: { type: 'level', level: 48 },
  feather: { type: 'level', level: 56 },
  phone: { type: 'level', level: 64 },
  thermometer: { type: 'level', level: 72 },
  braid: { type: 'stars', count: 40 },
  beads: { type: 'level', level: 88 },
  dna: { type: 'level', level: 96 },
  vitrage: { type: 'noHintLevels', count: 18 },
  honey: { type: 'level', level: 108 },
  garland: { type: 'stars', count: 75 },
  film: { type: 'level', level: 136 },
  puzzle: { type: 'level', level: 152 },
  octopus: { type: 'noHintLevels', count: 30 },
  magma: { type: 'stars', count: 240 },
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
