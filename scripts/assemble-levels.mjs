// Сборка итогового набора уровней:
//   • берутся baseline (scripts/baseline/levels-1-195.json; у монолитов 191–195
//     пересчитываются meta.turns / meta.blockShapes / loadBearing) и генераторы
//     новых монолитов и классических 8×8;
//   • все 258 уровней пересобираются в единую прогрессию по размеру и сложности:
//     4×4 классика → 4×4 монолиты → 6×6 классика → 6×6 монолиты → 8×8 (классика и
//     монолиты вместе, по сложности). Внутри блока — по difficulty, затем по steps/turns;
//   • id 1..258 присваиваются по порядку прогрессии, старые id → новые пишутся в
//     src/game/level-migration.ts (для миграции сохранений);
//   • каждому уровню проставляются chapter (1..8) и difficulty (1..10);
//   • пишутся src/data/levels.json, src/data/challenges-levels-meta.json и
//     src/game/level-migration.ts.
// Запуск: node scripts/assemble-levels.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LETTERS, pathTurns } from './lib/puzzle.mjs';
import { verifyLevel } from './lib/verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASELINE = path.join(__dirname, 'baseline/levels-1-195.json');
const GEN_DIR = path.join(__dirname, 'generated');
const OUT_LEVELS = path.join(ROOT, 'src/data/levels.json');
const OUT_META = path.join(ROOT, 'src/data/challenges-levels-meta.json');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ---------- Главы ----------
// Главы идут строго по прогрессии: 4×4 → 4×4 монолиты → 6×6 → 6×6 монолиты → 8×8.
// Пятицветные поля (P) встроены в те же блоки по размеру и сложности.
export const CHAPTER_RANGES = [
  { id: 1, from: 1, to: 16 }, // Первые шаги (4×4 классика, часть 1)
  { id: 2, from: 17, to: 32 }, // Разминка 4×4 (классика, часть 2)
  { id: 3, from: 33, to: 42 }, // Монолиты 4×4
  { id: 4, from: 43, to: 98 }, // Шесть на шесть: основы (6×6 классика, часть 1)
  { id: 5, from: 99, to: 153 }, // Шесть на шесть: тонкости (часть 2)
  { id: 6, from: 154, to: 208 }, // Шесть на шесть: мастерство (часть 3)
  { id: 7, from: 209, to: 229 }, // Монолиты 6×6
  { id: 8, from: 230, to: 272 }, // Большое поле 8×8 (классика, пятый цвет и монолиты)
];

export function chapterOfId(id) {
  for (const ch of CHAPTER_RANGES) if (id >= ch.from && id <= ch.to) return ch.id;
  return CHAPTER_RANGES[CHAPTER_RANGES.length - 1].id;
}

/** Блок прогрессии: сначала размер поля, внутри 4×4/6×6 — сначала классика, потом монолиты; 8×8 вместе. */
function progressionRank(level) {
  if (level.size === 4) return level.mode === 'blocks' ? 2 : 1;
  if (level.size === 6) return level.mode === 'blocks' ? 4 : 3;
  return 5;
}

// ---------- Сложность 1..10 ----------
export function computeDifficulty(level) {
  const sol = level.solution;
  const steps = sol.length - 1;
  const turns = pathTurns(sol);
  const blocks = level.blocks?.length ?? 0;
  const isBlocks = level.mode === 'blocks' && blocks > 0;
  const colors = new Set(level.rows.join('')).size;
  let s = 0;
  if (level.size === 4) s = 0.0 + 0.25 * Math.max(0, steps - 4) + 0.22 * turns;
  else if (level.size === 6) s = 3.2 + 0.35 * Math.max(0, steps - 10) + 0.22 * turns;
  else s = 5.4 + 0.25 * Math.max(0, steps - 12) + 0.22 * turns;
  if (colors >= 4) s += 0.5;
  // за длинные «змейки» на 6×6 не даём выйти за пределы шкалы раньше 8×8
  if (level.size === 6 && steps > 16) s += 0.1 * (steps - 16);
  if (isBlocks) {
    const anchors = level.meta?.anchorBlocks ?? 0;
    const lb = Boolean(level.meta?.loadBearing);
    s += 0.5 + 0.2 * Math.min(Math.max(blocks - 1, 0), 2) + (lb ? 0.4 : 0) + (anchors > 0 ? 0.2 : 0);
  }
  return Math.round(Math.max(1, Math.min(10, s)) * 10) / 10;
}

// ---------- Пересчёт meta по фактическим данным ----------
function recomputeMeta(level) {
  const sol = level.solution;
  const flat = level.rows.join('');
  const totals = {};
  for (const ch of flat) totals[ch] = (totals[ch] ?? 0) + 1;
  const counts = {};
  for (const ch of LETTERS) if (totals[ch]) counts[ch] = totals[ch] / 2;
  const meta = {
    ...(level.meta ?? {}),
    steps: sol.length - 1,
    turns: pathTurns(sol),
    counts,
  };
  if (level.mode === 'blocks' && level.blocks?.length) {
    const N = level.size;
    const shapes = level.blocks.map((cells) => {
      const rs = cells.map((i) => Math.floor(i / N));
      const cs = cells.map((i) => i % N);
      return `${Math.max(...rs) - Math.min(...rs) + 1}x${Math.max(...cs) - Math.min(...cs) + 1}`;
    });
    meta.blockShapes = shapes;
    meta.anchorBlocks = level.blocks.filter((cells) => cells.length === totals[flat[cells[0]]] / 2).length;
    // baseSolutions / loadBearing проставит verifyLevel (DP без плит)
  }
  return meta;
}

function main() {
  const baseline = readJson(BASELINE);
  const levels = baseline.levels.map((l) => ({ ...l, meta: recomputeMeta(l) }));

  // 1) чиним 191–195 (пересчёт loadBearing/baseSolutions/anchors через verifyLevel)
  for (const l of levels) {
    if (l.mode !== 'blocks') continue;
    const v = verifyLevel(l, { checkMeta: false });
    if (!v.ok) throw new Error(`baseline #${l.id} не прошёл проверку: ${v.issues.join('; ')}`);
    l.meta.anchorBlocks = v.anchors;
    l.meta.blockShapes = v.blockShapes;
    l.meta.baseSolutions = v.baseSolutions >= 2 ? '2+' : String(v.baseSolutions);
    l.meta.loadBearing = v.baseSolutions > 1;
    l.meta.steps = v.steps;
    l.meta.turns = v.turns;
  }

  // 2) новые монолиты 4×4/6×6, затем 8×8
  const genBlocks46Main = readJson(path.join(GEN_DIR, 'blocks-4-6.json')).levels;
  // Доборные спецификации (--only=...) из blocks-4-6-extra.json добавляются, если их ещё нет по tag.
  const extra46Path = path.join(GEN_DIR, 'blocks-4-6-extra.json');
  const extra46 = fs.existsSync(extra46Path) ? readJson(extra46Path).levels : [];
  const genBlocks46 = [...genBlocks46Main];
  for (const l of extra46) {
    if (!genBlocks46.some((x) => x.tag === l.tag)) genBlocks46.push(l);
  }
  const genBlocks8 = readJson(path.join(GEN_DIR, 'blocks-8x8.json')).levels;
  // Классические 8×8: остаток от конвертации в монолиты (classic-8x8-rest.json) +
  // добор из второго и третьего прогонов генератора (classic-8x8-extra*.json).
  const genClassic8 = [
    ...readJson(path.join(GEN_DIR, 'classic-8x8-rest.json')).levels,
    ...readJson(path.join(GEN_DIR, 'classic-8x8-extra.json')).levels,
    ...readJson(path.join(GEN_DIR, 'classic-8x8-extra2.json')).levels,
  ];
  // Пятицветные уровни (пятый цвет P): 4×4, 6×6 и 8×8; встраиваются в общую прогрессию по размеру и сложности.
  const fivePath = path.join(GEN_DIR, 'five-colors.json');
  const genFive = fs.existsSync(fivePath) ? readJson(fivePath).levels : [];

  for (const l of [...genBlocks46, ...genBlocks8]) {
    const meta = recomputeMeta(l);
    meta.baseSolutions = l.meta.baseSolutions;
    meta.loadBearing = l.meta.loadBearing;
    if (l.meta.attempts !== undefined) meta.attempts = l.meta.attempts;
    l.meta = meta;
  }
  for (const l of genClassic8) {
    l.meta = recomputeMeta(l);
  }

  const sortByDifficulty = (arr) => {
    return arr
      .map((l) => ({ l, d: computeDifficulty(l) }))
      .sort((a, b) => a.d - b.d || a.l.size - b.l.size || (a.l.meta?.steps ?? 0) - (b.l.meta?.steps ?? 0))
      .map((x) => x.l);
  };
  const b4 = sortByDifficulty(genBlocks46.filter((l) => l.size === 4));
  const b6 = sortByDifficulty(genBlocks46.filter((l) => l.size === 6));
  const b8 = sortByDifficulty(genBlocks8);
  const c8 = sortByDifficulty(genClassic8);

  // Сначала собираем все пазлы со старыми id (baseline 1–195 + сгенерированные 196–258,
  // пятицветные 259+), затем пересобираем в единую прогрессию: размер поля →
  // классика/монолиты → сложность. Старый id 67 — особый уровень без фона поля;
  // флаг переносится вместе с пазлом.
  const raw = [
    ...levels,
    ...[...b4, ...b6, ...b8, ...c8].map((l, i) => ({ ...l, id: 196 + i })),
    ...genFive.map((l, i) => ({ ...l, id: 259 + i })),
  ];
  for (const l of raw) if (l.id === 67) l.noBg = true;

  const enriched = raw.map((l) => ({
    l,
    oldId: l.id,
    rank: progressionRank(l),
    d: computeDifficulty(l),
    steps: l.meta?.steps ?? 0,
    turns: l.meta?.turns ?? 0,
    colors: l.colors.length,
  }));
  enriched.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.d - b.d ||
      a.steps - b.steps ||
      a.turns - b.turns ||
      a.colors - b.colors ||
      a.oldId - b.oldId,
  );

  /** Старый id (до пересортировки) → новый id. */
  const legacyMap = {};
  const all = enriched.map((x, i) => {
    const newId = i + 1;
    legacyMap[x.oldId] = newId;
    const l = x.l;
    l.id = newId;
    l.chapter = chapterOfId(newId);
    l.difficulty = x.d;
    return {
      id: l.id,
      size: l.size,
      orientation: l.orientation,
      ...(l.mode ? { mode: l.mode } : {}),
      chapter: l.chapter,
      difficulty: l.difficulty,
      colors: l.colors,
      rows: l.rows,
      start: l.start,
      end: l.end,
      solution: l.solution,
      ...(l.blocks ? { blocks: l.blocks } : {}),
      ...(l.noBg ? { noBg: true } : {}),
      meta: l.meta,
    };
  });

  // 3) проверка каждого уровня (8×8 — только DP; 4×4/6×6 — DP + DFS)
  let failures = 0;
  for (const l of all) {
    const v = verifyLevel(l);
    if (!v.ok) {
      failures++;
      console.error(`✗ #${l.id} (${l.size}×${l.size} ${l.mode ?? 'classic'}): ${v.issues.join('; ')}`);
      console.error(`   rows=${l.rows.join('/')} start=${l.start} end=${l.end} orient=${l.orientation} sol=${JSON.stringify(l.solution)}`);
    }
  }
  if (failures) throw new Error(`Проверка провалена для ${failures} уровней`);

  // 4) запись
  const payload = {
    version: 1,
    seed: baseline.seed,
    generatedAt: new Date().toISOString(),
    levels: all,
  };
  fs.writeFileSync(OUT_LEVELS, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  const meta = all.map((l) => ({
    id: l.id,
    size: l.size,
    colors: l.colors.length,
    turns: pathTurns(l.solution),
    steps: l.solution.length - 1,
  }));
  fs.writeFileSync(OUT_META, JSON.stringify(meta) + '\n', 'utf8');

  // 5) карта старых id → новых id для миграции сохранений
  const MIGRATION_FILE = path.join(ROOT, 'src/game/level-migration.ts');
  const migrationRows = Object.keys(legacyMap)
    .map(Number)
    .sort((a, b) => a - b)
    .map((oldId) => `  ${oldId}: ${legacyMap[oldId]},`)
    .join('\n');
  const migrationTs =
    `// Сгенерировано scripts/assemble-levels.mjs — не редактировать вручную.\n` +
    `// Старый id уровня (порядок до пересортировки прогрессии) → новый id.\n` +
    `export const LEVEL_ORDER_VERSION = 2;\n` +
    `export const LEGACY_LEVEL_ID_MAP: Record<number, number> = {\n${migrationRows}\n};\n`;
  fs.writeFileSync(MIGRATION_FILE, migrationTs, 'utf8');

  // 6) сводка
  console.log(`Итого уровней: ${all.length} (baseline 195 + сгенерированных ${all.length - 195}; из них пятицветных ${genFive.length})`);
  console.log(`Блоки: 4×4 классика=${all.filter((l) => l.size === 4 && l.mode !== 'blocks').length}, 4×4 монолиты=${all.filter((l) => l.size === 4 && l.mode === 'blocks').length}, 6×6 классика=${all.filter((l) => l.size === 6 && l.mode !== 'blocks').length}, 6×6 монолиты=${all.filter((l) => l.size === 6 && l.mode === 'blocks').length}, 8×8 классика=${all.filter((l) => l.size === 8 && l.mode !== 'blocks').length}, 8×8 монолиты=${all.filter((l) => l.size === 8 && l.mode === 'blocks').length}`);
  console.log(`Главы: ${CHAPTER_RANGES.map((c) => `${c.from}–${c.to}`).join(' / ')}`);
  console.log(`→ ${path.relative(ROOT, OUT_LEVELS)}, ${path.relative(ROOT, OUT_META)}, ${path.relative(ROOT, MIGRATION_FILE)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
