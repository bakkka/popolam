// Сборка итогового набора уровней:
//   • id 1–195 — неприкосновенный baseline (scripts/baseline/levels-1-195.json),
//     у монолитов 191–195 исправляются ошибочные meta.turns / meta.blockShapes;
//   • id 196+ — новые монолиты (4×4, 6×6, 8×8), затем классические поля 8×8;
//   • каждому уровню проставляются chapter (1..8) и difficulty (1..10);
//   • пишутся src/data/levels.json и src/data/challenges-levels-meta.json.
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
// id 1–195 зафиксированы исторически; новые главы идут после них.
export const CHAPTER_RANGES = [
  { id: 1, from: 1, to: 10 }, // Первые шаги (4×4)
  { id: 2, from: 11, to: 40 }, // Первое большое поле (6×6)
  { id: 3, from: 41, to: 61 }, // Разминка 4×4
  { id: 4, from: 62, to: 100 }, // Шесть на шесть: основы
  { id: 5, from: 101, to: 145 }, // Шесть на шесть: тонкости
  { id: 6, from: 146, to: 190 }, // Шесть на шесть: мастерство
  { id: 7, from: 191, to: 0 }, // Монолиты (to подставляется: последний монолит)
  { id: 8, from: 0, to: 0 }, // Большое поле 8×8 (после монолитов)
];

export function chapterOfId(id, monolithEnd) {
  if (id >= 1 && id <= 190) {
    for (const ch of CHAPTER_RANGES) if (ch.id <= 6 && id >= ch.from && id <= ch.to) return ch.id;
  }
  if (id >= 191 && id <= monolithEnd) return 7;
  return 8;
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

  let nextId = 196;
  const newMonoliths = [...b4, ...b6, ...b8].map((l) => ({ ...l, id: nextId++ }));
  const monolithEnd = nextId - 1; // последний id главы «Монолиты»
  const newClassic = c8.map((l) => ({ ...l, id: nextId++ }));

  const all = [...levels, ...newMonoliths, ...newClassic];
  for (const l of all) {
    l.chapter = chapterOfId(l.id, monolithEnd);
    l.difficulty = computeDifficulty(l);
    // порядок ключей как в исходном формате (id в конце для baseline сохраняем как есть)
    if (l.id > 195) {
      const ordered = {
        id: l.id,
        size: l.size,
        orientation: l.orientation,
        mode: l.mode,
        chapter: l.chapter,
        difficulty: l.difficulty,
        colors: l.colors,
        rows: l.rows,
        start: l.start,
        end: l.end,
        solution: l.solution,
        ...(l.blocks ? { blocks: l.blocks } : {}),
        meta: l.meta,
      };
      Object.keys(l).forEach((k) => delete l[k]);
      Object.assign(l, ordered);
    } else {
      // baseline: добавляем chapter/difficulty, не меняя остальные поля
      l.chapter = l.chapter;
      l.difficulty = l.difficulty;
    }
  }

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

  // 5) сводка
  const newCounts = {
    monolith4: b4.length,
    monolith6: b6.length,
    monolith8: b8.length,
    classic8: c8.length,
  };
  console.log(`Итого уровней: ${all.length} (baseline 195 + новых ${all.length - 195})`);
  console.log(`Новые: монолиты 4×4=${b4.length}, 6×6=${b6.length}, 8×8=${b8.length}; классические 8×8=${c8.length}`);
  console.log(`Глава «Монолиты»: 191–${monolithEnd}; глава «8×8»: ${monolithEnd + 1}–${all.length}`);
  console.log(`→ ${path.relative(ROOT, OUT_LEVELS)}, ${path.relative(ROOT, OUT_META)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
