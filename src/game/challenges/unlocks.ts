// @ts-nocheck
// Копия правил открытия из C:\Users\artem\PopolamApp\src\game\unlocks.ts (снимок для эталонного движка).
// В продакшене модуль заданий должен читать актуальные STYLE_UNLOCKS / LINE_UNLOCKS из игры.

export const STYLE_UNLOCKS = {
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

export const LINE_UNLOCKS = {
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

export function unlockStats(levelsState) {
  const recs = Object.values(levelsState);
  return {
    completedIds: new Set(recs.filter((r) => r.solved).map((r) => String(r.id))),
    completedCount: recs.filter((r) => r.solved).length,
    noHintCount: recs.filter((r) => r.bestStars >= 3).length,
    totalStars: recs.reduce((s, r) => s + (r.bestStars || 0), 0),
    testMode: false,
  };
}

export function isRuleMet(rule, stats) {
  switch (rule.type) {
    case 'default': return true;
    case 'level': return stats.completedIds.has(String(rule.level));
    case 'noHintLevels': return stats.noHintCount >= rule.count;
    case 'stars': return stats.totalStars >= rule.count;
    default: return false;
  }
}
