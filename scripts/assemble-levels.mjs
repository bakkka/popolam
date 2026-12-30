// Сборка итогового набора уровней (330):
//   • берутся baseline (scripts/baseline/levels-1-195.json; у монолитов 191–195
//     пересчитываются meta.turns / meta.blockShapes / loadBearing), генераторы
//     новых монолитов, классических 8×8 и пятицветных уровней (five-colors.json),
//     а также 56 уровней «Натрое» (src/data/levels-tri.json);
//   • стартовый блок 4×4 сокращён до 4 обычных (raw 3, 41, 55, 260) + 4 монолитов
//     (raw 191, 196, 197, 198); остальные 4×4 в игру не попадают;
//   • прогрессия: 4×4 классика → 4×4 монолиты → 3×3 «Натрое» → 6×6 классика/
//     пятицветные/«Натрое» → 6×6 монолиты → 8×8. Внутри блока — по difficulty,
//     затем по steps/turns/числу цветов;
//   • id 1..N присваиваются по порядку прогрессии; карты LEGACY/V2/V3 → новые id
//     пишутся в src/game/level-migration.ts (LEVEL_ORDER_VERSION = 4);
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
// Главы идут по прогрессии: 4×4 классика (4) → 4×4 монолиты (4) → 3×3 «Натрое» (2) →
// 6×6 (классика, 5 цветов, «Натрое») → 6×6 монолиты → 8×8.
export const CHAPTER_RANGES = [
  { id: 1, from: 1, to: 4 }, // Первые шаги (4 обычных поля 4×4)
  { id: 2, from: 5, to: 8 }, // Монолиты 4×4 (4 поля)
  { id: 3, from: 9, to: 10 }, // Натрое 3×3 (2 поля)
  { id: 4, from: 11, to: 90 }, // Шесть на шесть: основы (часть 1, 80 полей)
  { id: 5, from: 91, to: 169 }, // Шесть на шесть: тонкости (часть 2, 79 полей)
  { id: 6, from: 170, to: 248 }, // Шесть на шесть: мастерство (часть 3, 79 полей)
  { id: 7, from: 249, to: 269 }, // Монолиты 6×6 (21 поле)
  { id: 8, from: 270, to: 330 }, // Большое поле 8×8 (61 поле: классика, пять цветов и монолиты)
];

export function chapterOfId(id) {
  for (const ch of CHAPTER_RANGES) if (id >= ch.from && id <= ch.to) return ch.id;
  return CHAPTER_RANGES[CHAPTER_RANGES.length - 1].id;
}

/**
 * Блок прогрессии: 4 обычных 4×4 → 4 монолита 4×4 → 2 поля 3×3 «Натрое» →
 * 6×6 классика/пятицветные вместе с 6×6 «Натрое» → 6×6 монолиты → 8×8.
 */
function progressionRank(level) {
  if (level.size === 4) return level.mode === 'blocks' ? 2 : 1;
  if (level.mode === 'tri') return level.size === 3 ? 3 : 4;
  if (level.size === 6) return level.mode === 'blocks' ? 5 : 4;
  return 6;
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
  // «Натрое» (mode: 'tri', две линии — три равные части): 2× 3×3 + 54× 6×6; встраиваются по сложности.
  const triPath = path.join(ROOT, 'src/data/levels-tri.json');
  const genTri = fs.existsSync(triPath) ? readJson(triPath).levels : [];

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
  const rawAll = [
    ...levels,
    ...[...b4, ...b6, ...b8, ...c8].map((l, i) => ({ ...l, id: 196 + i })),
    ...genFive.map((l, i) => ({ ...l, id: 259 + i })),
    ...genTri.map((l, i) => {
      // Для сортировки по сложности нужны шаги/повороты (у «Натрое» — по первой линии).
      const sol0 = l.cuts?.[0]?.solution ?? l.solution ?? [];
      return {
        ...l,
        id: 1001 + i,
        meta: {
          ...(l.meta ?? {}),
          steps: l.meta?.steps ?? Math.max(0, sol0.length - 1),
          turns: l.meta?.turns ?? pathTurns(sol0),
        },
      };
    }),
  ];
  // Сокращаем стартовый блок 4×4: остаются 4 обычных поля (raw 3, 41, 55 — 3/4 цвета,
  // и пятицветный raw 260) и 4 монолита (raw 191, 196, 197, 198). Остальные 4×4
  // удаляются из игры; сырые id остальных уровней не меняются, поэтому карты миграции
  // legacy/v2/v3 продолжают работать и просто не содержат удалённые поля.
  const KEEP_4X4_CLASSIC = new Set([3, 41, 55, 260]);
  const KEEP_4X4_BLOCKS = new Set([191, 196, 197, 198]);
  const raw = rawAll.filter((l) => {
    if (l.size !== 4) return true;
    return l.mode === 'blocks' ? KEEP_4X4_BLOCKS.has(l.id) : KEEP_4X4_CLASSIC.has(l.id);
  });
  for (const l of raw) if (l.id === 67) l.noBg = true;

  const enriched = raw.map((l) => ({
    l,
    oldId: l.id,
    rank: progressionRank(l),
    d: l.mode === 'tri' && typeof l.difficulty === 'number' ? l.difficulty : computeDifficulty(l),
    tri: l.mode === 'tri' ? 1 : 0,
    steps: l.meta?.steps ?? 0,
    turns: l.meta?.turns ?? 0,
    colors: l.colors.length,
  }));
  enriched.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.d - b.d ||
      // При равной сложности классическое поле идёт раньше «Натрое» (первый уровень — классика)
      a.tri - b.tri ||
      a.steps - b.steps ||
      a.turns - b.turns ||
      a.colors - b.colors ||
      a.oldId - b.oldId,
  );

  /** Старый id из сырого набора (до пересортировки) → новый id. */
  const rawOldToNew = {};
  const all = enriched.map((x, i) => {
    const newId = i + 1;
    rawOldToNew[x.oldId] = newId;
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
      ...(l.cuts ? { cuts: l.cuts } : {}),
      ...(l.noBg ? { noBg: true } : {}),
      meta: l.meta,
    };
  });

  // Карты миграции сохранений: v0.17 (272 уровня, meta.levelOrder=2) и предыдущий
  // порядок v0.18 (364 уровня, meta.levelOrder=3) → новая нумерация (330 уровней).
  // В карты попадают только сохранившиеся поля; удалённые 4×4 при миграции отбрасываются.
  const V2_FILE = path.join(__dirname, 'baseline/levels-v2-272.json');
  const V3_FILE = path.join(__dirname, 'baseline/levels-v3-364.json');
  const puzzleSig = (l) =>
    JSON.stringify([
      l.size,
      l.orientation ?? 'v',
      l.mode ?? 'classic',
      l.colors,
      l.rows,
      l.start,
      l.end,
      l.solution,
      l.blocks ?? null,
      l.cuts ?? null,
    ]);
  const buildIdMap = (file) => {
    const prev = fs.existsSync(file) ? readJson(file).levels : [];
    const idBySig = new Map(prev.map((l) => [puzzleSig(l), l.id]));
    const map = {};
    for (const l of all) {
      const prevId = idBySig.get(puzzleSig(l));
      if (prevId != null) map[prevId] = l.id;
    }
    return map;
  };
  const v2Map = buildIdMap(V2_FILE);
  const v3Map = buildIdMap(V3_FILE);

  // 3) проверка каждого уровня (8×8 — только DP; 4×4/6×6 — DP + DFS); «Натрое» проверен генератором.
  let failures = 0;
  for (const l of all) {
    if (l.mode === 'tri') {
      if (!Array.isArray(l.cuts) || l.cuts.length !== 2 || l.meta?.solutions !== 1) {
        failures++;
        console.error(`✗ #${l.id} (tri): нет двух линий или единственность не подтверждена`);
      }
      continue;
    }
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

  // 5) карты старых id → новых id для миграции сохранений:
  //    • legacy (v0.16 и раньше, без метки порядка): сырые id 1..258 → новые id;
  //    • v2 (v0.17, 272 уровня, meta.levelOrder = 2): id 1..272 → новые id;
  //    • v3 (v0.18, 364 уровня, meta.levelOrder = 3): id 1..364 → новые id.
  const MIGRATION_FILE = path.join(ROOT, 'src/game/level-migration.ts');
  const legacyMap = {};
  for (let oldId = 1; oldId <= 258; oldId++) {
    if (rawOldToNew[oldId] != null) legacyMap[oldId] = rawOldToNew[oldId];
  }
  const rowsFor = (map) =>
    Object.keys(map)
      .map(Number)
      .sort((a, b) => a - b)
      .map((oldId) => `  ${oldId}: ${map[oldId]},`)
      .join('\n');
  const migrationTs =
    `// Сгенерировано scripts/assemble-levels.mjs — не редактировать вручную.\n` +
    `// Карты перенумерации уровней для миграции сохранений.\n` +
    `export const LEVEL_ORDER_VERSION = 4;\n` +
    `/** Старые id v0.16 и раньше (без meta.levelOrder) → id текущей прогрессии; удалённые 4×4 отсутствуют. */\n` +
    `export const LEGACY_LEVEL_ID_MAP: Record<number, number> = {\n${rowsFor(legacyMap)}\n};\n` +
    `/** Id порядка v0.17 (272 уровня, meta.levelOrder = 2) → id текущей прогрессии; удалённые 4×4 отсутствуют. */\n` +
    `export const V2_LEVEL_ID_MAP: Record<number, number> = {\n${rowsFor(v2Map)}\n};\n` +
    `/** Id порядка v0.18 (364 уровня, meta.levelOrder = 3) → id текущей прогрессии; удалённые 4×4 отсутствуют. */\n` +
    `export const V3_LEVEL_ID_MAP: Record<number, number> = {\n${rowsFor(v3Map)}\n};\n`;
  fs.writeFileSync(MIGRATION_FILE, migrationTs, 'utf8');

  // 6) сводка
  console.log(`Итого уровней: ${all.length} (baseline 195 + сгенерированных ${all.length - 195}; пятицветных ${all.filter((l) => l.colors.includes('P')).length}, «Натрое» ${all.filter((l) => l.mode === 'tri').length})`);
  console.log(`Блоки: 4×4 классика=${all.filter((l) => l.size === 4 && l.mode !== 'blocks').length}, 4×4 монолиты=${all.filter((l) => l.size === 4 && l.mode === 'blocks').length}, 6×6 классика=${all.filter((l) => l.size === 6 && l.mode !== 'blocks').length}, 6×6 монолиты=${all.filter((l) => l.size === 6 && l.mode === 'blocks').length}, 8×8 классика=${all.filter((l) => l.size === 8 && l.mode !== 'blocks').length}, 8×8 монолиты=${all.filter((l) => l.size === 8 && l.mode === 'blocks').length}`);
  console.log(`Главы: ${CHAPTER_RANGES.map((c) => `${c.from}–${c.to}`).join(' / ')}`);
  console.log(`→ ${path.relative(ROOT, OUT_LEVELS)}, ${path.relative(ROOT, OUT_META)}, ${path.relative(ROOT, MIGRATION_FILE)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
