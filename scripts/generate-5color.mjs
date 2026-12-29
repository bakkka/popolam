// Генератор 5-цветных уровней «Пополам» (пятый цвет — P, фиолетовый).
//
// Всего генерируется 50 уровней: 2× 4×4, 24× 6×6, 24× 8×8.
//   • Первые 14 уровней (2× 4×4, 6× 6×6, 6× 8×8) — исходный набор, генерируются ТЕМ ЖЕ кодом
//     и в том же порядке RNG, что и раньше (seed 20261230) → воспроизводятся без изменений.
//   • Новые 36 уровней (18× 6×6, 18× 8×8) генерируются после них и имеют РАВНОМЕРНЫЕ счётчики цветов:
//       6×6: на половину — перестановка [4,4,4,3,3]  → в поле 8/8/8/6/6 (разброс 2);
//       8×8: на половину — перестановка [6,6,6,7,7]  → в поле 12/12/12/14/14 (разброс 2).
//
// Способы получения уровней (все дают ДОКАЗАННУЮ единственность решения):
//
// 1) 4×4 и 6×6 — «пятна на половинах»:
//    случайный вертикальный разрез (start сверху, end снизу) делит поле ровно пополам;
//    каждая половина раскрашивается пятнами в 5 цветов с одинаковым набором количеств
//    (counts на половину). Тогда каждого цвета в поле чётное число (2×counts[c]), а задуманный
//    разрез делит каждый цвет поровну. Единственность проверяется точным DFS по простым путям
//    (countSolutions, cap 2) и контрольным построчным connectivity-DP (dpCount, cap 2).
//
// 2) 8×8 (старые 6) — «расщепление цвета» (split):
//    берётся классический 4-цветной уровень 8×8 с единственным решением (id 234–258) и часть
//    клеток одного цвета X на каждой стороне разреза (по k штук, связными пятнами у линии)
//    перекрашивается в новый цвет P. Любой разрез нового поля был бы разрезом исходного
//    4-цветного поля (X+P вместе делятся поровну), а оно единственно → решение ровно одно.
//
// 3) 8×8 (новые 18) — «реколор + расщепление» (recolor-split):
//    берётся классический 4-цветной уровень 8×8 (id 234–258), и несколькими парными перекрасками
//    (по одной клетке цвета-донора на каждой стороне разреза → в цвет-получатель) его счётчики
//    на половину приводятся к одной из целей {12,7,7,6}, {13,6,6,7}, {14,6,6,6} (минимум ходов).
//    После каждого шага проверяется точным DP, что решение по-прежнему единственно (иначе шаг
//    откатывается). Затем цвет с m ∈ {12,13,14} расщепляется на X и P (k = 6 или 7 клеток на
//    сторону, связные пятна у линии разреза), что даёт равномерные счётчики [6,6,6,7,7] на половину.
//    Единственность итогового 5-цветного поля гарантирована (реколор-база уникальна, расщепление —
//    частный случай приёма 2) и подтверждена verifyLevel (DP → solutions = 1).
//
// Запуск: node scripts/generate-5color.mjs [seed] [outFile]
// Детерминирован: фиксированный seed → одинаковый набор уровней.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  makeBoard,
  randomCut,
  blobColoring,
  mulberry32,
  pathTurns,
  dpCount,
  countSolutions,
  canonicalGrid,
  LETTERS,
} from './lib/puzzle.mjs';
import { verifyLevel } from './lib/verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SEED = Number(process.argv[2] || 20261230);
const OUT = path.resolve(process.argv[3] || path.join(__dirname, 'generated/five-colors.json'));
const LEVELS_FILE = path.join(ROOT, 'src/data/levels.json');

const OLD_TOTAL = 14;
const NEW_6X6_NEED = 18;
const NEW_8X8_NEED = 18;
const NEW_TOTAL = OLD_TOTAL + NEW_6X6_NEED + NEW_8X8_NEED; // 50

// ---------- 1. Исходные спецификации 4×4 и 6×6 (первые 14 уровней — не менять!) ----------
// counts — количество клеток каждого цвета (R,Y,T,B,P) в ОДНОЙ половине; сумма = N*N/2.
const SPECS = [
  // 4×4: по 8 клеток в половине → у трёх цветов по 2 клетки в половине, у двух — по 1
  { N: 4, bucket: 'entry', counts: [2, 2, 2, 1, 1], minSteps: 6, maxSteps: 10, minTurns: 3, maxTurns: 7, edgeMargin: 1, minLen: 4 },
  { N: 4, bucket: 'easy', counts: [2, 1, 2, 2, 1], minSteps: 6, maxSteps: 10, minTurns: 3, maxTurns: 7, edgeMargin: 1, minLen: 4 },
  // 6×6: по 18 клеток в половине
  { N: 6, bucket: 'entry', counts: [4, 4, 4, 3, 3], minSteps: 9, maxSteps: 13, minTurns: 4, maxTurns: 6, edgeMargin: 2, minLen: 8 },
  { N: 6, bucket: 'entry', counts: [5, 3, 4, 3, 3], minSteps: 9, maxSteps: 13, minTurns: 4, maxTurns: 6, edgeMargin: 2, minLen: 8 },
  { N: 6, bucket: 'medium', counts: [4, 4, 3, 4, 3], minSteps: 11, maxSteps: 16, minTurns: 6, maxTurns: 8, edgeMargin: 2, minLen: 9 },
  { N: 6, bucket: 'medium', counts: [5, 4, 3, 3, 3], minSteps: 11, maxSteps: 16, minTurns: 6, maxTurns: 8, edgeMargin: 1, minLen: 10 },
  { N: 6, bucket: 'hard', counts: [3, 4, 4, 4, 3], minSteps: 13, maxSteps: 24, minTurns: 8, maxTurns: 14, edgeMargin: 2, minLen: 11 },
  { N: 6, bucket: 'hard', counts: [4, 4, 3, 3, 4], minSteps: 13, maxSteps: 24, minTurns: 8, maxTurns: 14, edgeMargin: 1, minLen: 11 },
];

// ---------- 2. Исходные спецификации 8×8 (расщепление цвета; первые 14 уровней — не менять!) ----------
// base — id исходного 4-цветного уровня 8×8 (234–258), color — какой цвет расщепляем, k — клеток на половину.
const SPLIT_8X8 = [
  { base: 235, color: 'Y', k: 4, bucket: 'entry' },
  { base: 238, color: 'Y', k: 5, bucket: 'entry' },
  { base: 242, color: 'T', k: 5, bucket: 'medium' },
  { base: 247, color: 'R', k: 5, bucket: 'medium' },
  { base: 250, color: 'T', k: 5, bucket: 'hard' },
  { base: 255, color: 'Y', k: 5, bucket: 'hard' },
];

// ---------- 3. Новые 18 уровней 6×6: равномерные счётчики [4,4,4,3,3] на половину ----------
// Сложность по формуле проекта держим в диапазоне 4.1–6.9 (как у классических 6×6).
const NEW_6X6_SPECS = [
  // ВАЖНО: у разреза от верхней грани к нижней число поворотов всегда ЧЁТНОЕ (2, 4, 6, 8, 10, 12).
  // Полосы сложности задают 18 уровней от 4.1 до 7.0: 4.1, 4.1, 4.6, 4.9, 5.3, 5.4, 5.7, 5.8, 6.1,
  // 6.2, 6.4, 6.5, 6.5, 6.6, 6.8, 6.9, 6.9, 7.0. Для каждого — свой рисунок поворотов/длин отрезков.
  // entry (3)
  { N: 6, bucket: 'entry', counts: [4, 4, 4, 3, 3], minSteps: 8, maxSteps: 10, minTurns: 2, maxTurns: 2, edgeMargin: 2, minLen: 7, minDiff: 4.1, maxDiff: 4.2 },
  { N: 6, bucket: 'entry', counts: [4, 3, 4, 3, 4], minSteps: 8, maxSteps: 10, minTurns: 2, maxTurns: 2, edgeMargin: 1, minLen: 7, minDiff: 4.1, maxDiff: 4.2 },
  { N: 6, bucket: 'entry', counts: [3, 4, 4, 4, 3], minSteps: 8, maxSteps: 10, minTurns: 4, maxTurns: 4, edgeMargin: 2, minLen: 7, minDiff: 4.5, maxDiff: 4.7 },
  // easy (4)
  { N: 6, bucket: 'easy', counts: [4, 4, 3, 4, 3], minSteps: 11, maxSteps: 11, minTurns: 4, maxTurns: 4, edgeMargin: 2, minLen: 8, downW: 2.6, sideW: 1.4, upW: 0.55, minDiff: 4.8, maxDiff: 5.0 },
  { N: 6, bucket: 'easy', counts: [3, 4, 3, 4, 4], minSteps: 12, maxSteps: 12, minTurns: 4, maxTurns: 4, edgeMargin: 1, minLen: 8, downW: 2.5, sideW: 1.5, upW: 0.6, minDiff: 5.2, maxDiff: 5.4 },
  { N: 6, bucket: 'easy', counts: [4, 3, 3, 4, 4], minSteps: 11, maxSteps: 11, minTurns: 6, maxTurns: 6, edgeMargin: 2, minLen: 9, downW: 2.5, sideW: 1.5, upW: 0.6, minDiff: 5.3, maxDiff: 5.5 },
  { N: 6, bucket: 'easy', counts: [4, 4, 4, 3, 3], minSteps: 12, maxSteps: 12, minTurns: 6, maxTurns: 6, edgeMargin: 2, minLen: 9, downW: 2.4, sideW: 1.5, upW: 0.65, minDiff: 5.6, maxDiff: 5.8 },
  // medium (5)
  { N: 6, bucket: 'medium', counts: [4, 3, 4, 3, 4], minSteps: 11, maxSteps: 11, minTurns: 8, maxTurns: 8, edgeMargin: 2, minLen: 9, downW: 2.0, sideW: 1.75, upW: 0.7, minDiff: 5.75, maxDiff: 5.85 },
  { N: 6, bucket: 'medium', counts: [4, 4, 3, 4, 3], minSteps: 13, maxSteps: 13, minTurns: 6, maxTurns: 6, edgeMargin: 1, minLen: 9, downW: 2.3, sideW: 1.6, upW: 0.7, minDiff: 6.05, maxDiff: 6.15 },
  { N: 6, bucket: 'medium', counts: [3, 4, 4, 4, 3], minSteps: 12, maxSteps: 12, minTurns: 8, maxTurns: 8, edgeMargin: 2, minLen: 9, downW: 2.0, sideW: 1.75, upW: 0.7, minDiff: 6.15, maxDiff: 6.25 },
  { N: 6, bucket: 'medium', counts: [3, 4, 3, 4, 4], minSteps: 14, maxSteps: 14, minTurns: 6, maxTurns: 6, edgeMargin: 2, minLen: 10, downW: 2.2, sideW: 1.65, upW: 0.7, minDiff: 6.35, maxDiff: 6.45 },
  { N: 6, bucket: 'medium', counts: [4, 3, 3, 4, 4], minSteps: 13, maxSteps: 13, minTurns: 8, maxTurns: 8, edgeMargin: 2, minLen: 10, downW: 2.0, sideW: 1.8, upW: 0.75, minDiff: 6.45, maxDiff: 6.55 },
  // hard (4)
  { N: 6, bucket: 'hard', counts: [4, 4, 4, 3, 3], minSteps: 13, maxSteps: 13, minTurns: 8, maxTurns: 8, edgeMargin: 1, minLen: 10, downW: 2.0, sideW: 1.8, upW: 0.75, minDiff: 6.45, maxDiff: 6.55 },
  { N: 6, bucket: 'hard', counts: [4, 3, 4, 3, 4], minSteps: 12, maxSteps: 12, minTurns: 10, maxTurns: 10, edgeMargin: 2, minLen: 10, downW: 1.8, sideW: 1.8, upW: 0.8, minDiff: 6.55, maxDiff: 6.65 },
  { N: 6, bucket: 'hard', counts: [4, 4, 3, 4, 3], minSteps: 15, maxSteps: 15, minTurns: 6, maxTurns: 6, edgeMargin: 2, minLen: 10, downW: 2.0, sideW: 1.75, upW: 0.7, minDiff: 6.7, maxDiff: 6.85 },
  // expert (3)
  { N: 6, bucket: 'expert', counts: [3, 4, 4, 4, 3], minSteps: 14, maxSteps: 14, minTurns: 8, maxTurns: 8, edgeMargin: 2, minLen: 11, downW: 2.0, sideW: 1.8, upW: 0.75, minDiff: 6.85, maxDiff: 6.95 },
  { N: 6, bucket: 'expert', counts: [3, 4, 3, 4, 4], minSteps: 14, maxSteps: 14, minTurns: 8, maxTurns: 8, edgeMargin: 1, minLen: 11, downW: 2.0, sideW: 1.8, upW: 0.75, minDiff: 6.85, maxDiff: 6.95 },
  { N: 6, bucket: 'expert', counts: [4, 3, 3, 4, 4], minSteps: 13, maxSteps: 13, minTurns: 10, maxTurns: 10, edgeMargin: 2, minLen: 10, downW: 1.8, sideW: 1.8, upW: 0.8, minDiff: 6.95, maxDiff: 7.05 },
];
const DIFF_6_MIN = 4.1;
const DIFF_6_MAX = 6.9;

// ---------- 4. Новые 18 уровней 8×8: реколор + расщепление, равномерные счётчики [6,6,6,7,7] ----------
// Базы 234–258 (классические 8×8). Сначала свободные (не использованные старыми 6 split-уровнями),
// затем (если понадобится) — остальные.
const USED_OLD_BASES = [235, 238, 242, 247, 250, 255];
const NEW_8X8_BASES = [234, 236, 237, 239, 240, 241, 243, 244, 245, 246, 248, 249, 251, 252, 253, 254, 256, 257, 258, ...USED_OLD_BASES];
// Цели по счётчикам на половину (4 старых цвета); после расщепления старшего цвета на X и P
// (k = 6 или 7) получается ровно [6,6,6,7,7], т.е. в поле 12/12/12/14/14.
const TARGETS_8X8 = (() => {
  const baseTargets = [
    [12, 7, 7, 6],
    [13, 6, 6, 7],
    [14, 6, 6, 6],
  ];
  const set = new Map();
  const rec = (cur, rest) => {
    if (!rest.length) {
      set.set(cur.join(','), cur.slice());
      return;
    }
    for (let i = 0; i < rest.length; i++) rec([...cur, rest[i]], [...rest.slice(0, i), ...rest.slice(i + 1)]);
  };
  for (const t of baseTargets) rec([], t);
  return [...set.values()];
})();

/** Сложность 6×6 по формуле scripts/assemble-levels.mjs (computeDifficulty). */
function difficulty6(steps, turns) {
  let s = 3.2 + 0.35 * Math.max(0, steps - 10) + 0.22 * turns + 0.5;
  if (steps > 16) s += 0.1 * (steps - 16);
  return Math.round(Math.max(1, Math.min(10, s)) * 10) / 10;
}

/** Сложность 8×8 по той же формуле (для метки bucket у новых 8×8). */
function difficulty8(steps, turns) {
  return Math.round(Math.max(1, Math.min(10, 5.4 + 0.25 * Math.max(0, steps - 12) + 0.22 * turns + 0.5)) * 10) / 10;
}

const rng = mulberry32(SEED);
const boards = new Map();
const getBoard = (N) => {
  if (!boards.has(N)) boards.set(N, makeBoard(N));
  return boards.get(N);
};

/** Генерирует кандидата под спецификацию (без проверки единственности). */
function buildCandidate(board, spec) {
  const { N } = board;
  const cut = randomCut(board, rng, {
    edgeMargin: spec.edgeMargin,
    minLen: spec.minLen,
    cutAttempts: 300,
    downW: spec.downW,
    sideW: spec.sideW,
    upW: spec.upW,
  });
  if (!cut) return null;
  const { countA, countB } = board.splitSides(cut);
  if (countA !== board.CELLS / 2 || countB !== board.CELLS / 2) return null;
  const cellsA = [];
  const cellsB = [];
  for (let cell = 0; cell < board.CELLS; cell++) (board.side[cell] === 0 ? cellsA : cellsB).push(cell);
  const colA = blobColoring(cellsA, spec.counts, rng, N);
  const colB = blobColoring(cellsB, spec.counts, rng, N);
  const grid = new Array(board.CELLS);
  for (const cell of cellsA) grid[cell] = LETTERS[colA.get(cell)];
  for (const cell of cellsB) grid[cell] = LETTERS[colB.get(cell)];
  const rows = [];
  for (let r = 0; r < N; r++) rows.push(grid.slice(r * N, (r + 1) * N).join(''));
  const startV = cut[0];
  const endV = cut[cut.length - 1];
  const solution = cut.map((v) => [board.vx(v), board.vy(v)]);
  return { rows, solution, startV, endV, sx: board.vx(startV), ex: board.vx(endV) };
}

/**
 * Кандидат для новых 6×6: сначала режем и проверяем steps/turns/сложность (дешёво),
 * и только потом раскрашиваем половины (blobColoring) — ускоряет перебор узких полос сложности.
 */
function buildCandidate6Filtered(board, spec) {
  const N = board.N;
  const cut = randomCut(board, rng, {
    edgeMargin: spec.edgeMargin,
    minLen: spec.minLen,
    cutAttempts: 300,
    downW: spec.downW,
    sideW: spec.sideW,
    upW: spec.upW,
  });
  if (!cut) return null;
  const solution = cut.map((v) => [board.vx(v), board.vy(v)]);
  const steps = solution.length - 1;
  const turns = pathTurns(solution);
  if (steps < spec.minSteps || steps > spec.maxSteps) return null;
  if (turns < spec.minTurns || turns > spec.maxTurns) return null;
  const diff = difficulty6(steps, turns);
  if (diff < (spec.minDiff ?? DIFF_6_MIN) || diff > (spec.maxDiff ?? DIFF_6_MAX)) return null;
  // randomCut уже вызвал splitSides для этого разреза — board.side актуален
  const cellsA = [];
  const cellsB = [];
  for (let cell = 0; cell < board.CELLS; cell++) (board.side[cell] === 0 ? cellsA : cellsB).push(cell);
  const colA = blobColoring(cellsA, spec.counts, rng, N);
  const colB = blobColoring(cellsB, spec.counts, rng, N);
  const grid = new Array(board.CELLS);
  for (const cell of cellsA) grid[cell] = LETTERS[colA.get(cell)];
  for (const cell of cellsB) grid[cell] = LETTERS[colB.get(cell)];
  const rows = [];
  for (let r = 0; r < N; r++) rows.push(grid.slice(r * N, (r + 1) * N).join(''));
  return { rows, solution, startV: cut[0], endV: cut[cut.length - 1], sx: board.vx(cut[0]), ex: board.vx(cut[cut.length - 1]), steps, turns, diff };
}

/** Проверка единственности: DFS + контрольный DP для 4×4/6×6. */
function isUnique46(board, cand, timings) {
  const { N } = board;
  const flat = cand.rows.join('');
  const grid = flat.split('');
  const t0 = Date.now();
  const dfs = countSolutions(board, grid, cand.startV, cand.endV, new Set(), 2);
  timings.dfsMs += Date.now() - t0;
  if (dfs.aborted || dfs.found.length !== 1) return false;
  const t1 = Date.now();
  const dp = dpCount(flat, N, cand.sx, cand.ex, { cap: 2 });
  timings.dpMs += Date.now() - t1;
  return dp.count === 1;
}

/** Собирает объект уровня из rows + solution с пересчётом meta.counts. */
function makeLevel(rows, solution, orientation) {
  const N = rows.length;
  const totals = {};
  for (const row of rows) for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
  const counts = {};
  for (const ch of LETTERS) if (totals[ch]) counts[ch] = totals[ch] / 2;
  return {
    size: N,
    orientation,
    mode: 'classic',
    colors: LETTERS.filter((ch) => totals[ch]),
    rows,
    start: [solution[0][0], solution[0][1]],
    end: [solution[solution.length - 1][0], solution[solution.length - 1][1]],
    solution,
    meta: {
      steps: solution.length - 1,
      turns: pathTurns(solution),
      counts,
    },
  };
}

/** Транспонирует уровень (orientation v → h). */
function transposeLevel(level) {
  const N = level.size;
  const rows = Array.from({ length: N }, (_, r) => level.rows.map((row) => row[r]).join(''));
  const solution = level.solution.map(([x, y]) => [y, x]);
  const orientation = level.orientation === 'h' ? 'v' : 'h';
  const out = makeLevel(rows, solution, orientation);
  return { ...level, rows: out.rows, solution: out.solution, orientation, start: out.start, end: out.end };
}

function neighbors8(i) {
  const r = Math.floor(i / 8);
  const c = i % 8;
  const out = [];
  if (r > 0) out.push(i - 8);
  if (r < 7) out.push(i + 8);
  if (c > 0) out.push(i - 1);
  if (c < 7) out.push(i + 1);
  return out;
}

/** Приводит классический 8×8 к вертикальному виду (разрез сверху вниз) и считает счётчики половин. */
function baseInfo8(base) {
  const board = makeBoard(8);
  const isH = (base.orientation ?? 'v') === 'h';
  const rowsV = isH ? Array.from({ length: 8 }, (_, r) => base.rows.map((row) => row[r]).join('')) : base.rows.slice();
  const solV = isH ? base.solution.map(([x, y]) => [y, x]) : base.solution.map(([x, y]) => [x, y]);
  const pathV = solV.map(([x, y]) => board.vid(x, y));
  board.splitSides(pathV);
  const side = board.side.slice();
  const grid = rowsV.join('').split('');
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 64; i++) if (side[i] === 0) counts[LET_INDEX[grid[i]]]++;
  return { baseId: base.id, side, grid, counts, solution: solV, sx: solV[0][0], ex: solV[solV.length - 1][0] };
}
const LET_INDEX = { R: 0, Y: 1, T: 2, B: 3 };

/**
 * Одна попытка реколора 4-цветной базы к целевым счётчикам target (на половину).
 * Ходы — парные: по одной клетке цвета-донора на каждой стороне разреза перекрашиваются
 * в цвет-получатель; после каждого хода DP проверяет единственность (иначе ход откатывается).
 * Клетки выбираются у границы пятна получателя (растим пятно), чтобы раскраска оставалась «пятнистой».
 */
function recolorAttempt(info, target, maxTriesPerMove = 36) {
  const { side, solution, sx, ex } = info;
  const grid = info.grid.slice();
  const counts = info.counts.slice();
  let dpCalls = 0;
  const isUnique = () => {
    dpCalls++;
    return dpCount(grid.join(''), 8, sx, ex, { cap: 2 }).count === 1;
  };
  let guard = 0;
  while (counts.join(',') !== target.join(',') && guard++ < 200) {
    const surplus = [];
    const deficit = [];
    for (let c = 0; c < 4; c++) {
      if (counts[c] > target[c]) surplus.push(c);
      if (counts[c] < target[c]) deficit.push(c);
    }
    let moved = false;
    for (let attempt = 0; attempt < maxTriesPerMove && !moved; attempt++) {
      const src = surplus[Math.floor(rng() * surplus.length)];
      const dst = deficit[Math.floor(rng() * deficit.length)];
      const pickCell = (sd) => {
        const all = [];
        for (let i = 0; i < 64; i++) if (side[i] === sd && grid[i] === LETTERS[src]) all.push(i);
        if (!all.length) return undefined;
        const adj = all.filter((i) => neighbors8(i).some((j) => grid[j] === LETTERS[dst]));
        const pool = adj.length ? adj : all;
        return pool[Math.floor(rng() * pool.length)];
      };
      const c0 = pickCell(0);
      const c1 = pickCell(1);
      if (c0 === undefined || c1 === undefined) continue;
      grid[c0] = LETTERS[dst];
      grid[c1] = LETTERS[dst];
      if (isUnique()) {
        counts[src]--;
        counts[dst]++;
        moved = true;
      } else {
        grid[c0] = LETTERS[src];
        grid[c1] = LETTERS[src];
      }
    }
    if (!moved) return { ok: false, dpCalls };
  }
  if (counts.join(',') !== target.join(',')) return { ok: false, dpCalls };
  return { ok: true, grid, counts, dpCalls };
}

/**
 * Расщепляет цвет X (индекс 0..3) на X и P: по k клеток на каждой стороне разреза
 * (связные пятна, старт — у линии разреза). Возвращает { rows (вертикальные), P-пятна }.
 */
function splitColor8(grid, side, xIdx, k) {
  const X = LETTERS[xIdx];
  const g = grid.slice();
  const patches = [];
  for (const sd of [0, 1]) {
    const sideCells = [];
    for (let i = 0; i < 64; i++) if (side[i] === sd && g[i] === X) sideCells.push(i);
    const set = new Set(sideCells);
    const adjCut = sideCells.filter((i) => neighbors8(i).some((j) => side[j] !== sd));
    const starts = adjCut.length ? adjCut : sideCells;
    const start = starts[Math.floor(rng() * starts.length)];
    const patch = new Set([start]);
    let guard = 0;
    while (patch.size < k && guard++ < 500) {
      const frontier = [];
      for (const i of patch) for (const j of neighbors8(i)) if (set.has(j) && !patch.has(j)) frontier.push(j);
      if (!frontier.length) break;
      patch.add(frontier[Math.floor(rng() * frontier.length)]);
    }
    while (patch.size < k) {
      const rest = sideCells.filter((i) => !patch.has(i));
      patch.add(rest[Math.floor(rng() * rest.length)]);
    }
    for (const i of patch) g[i] = 'P';
    patches.push([...patch]);
  }
  const rows = [];
  for (let r = 0; r < 8; r++) rows.push(g.slice(r * 8, (r + 1) * 8).join(''));
  return { rows, patchA: patches[0], patchB: patches[1] };
}

// ---------- Основной цикл ----------
const t0 = Date.now();
const accepted = [];
const seenCanon = new Set();
const seenExact = new Set();
const timings = { dfsMs: 0, dpMs: 0 };
let orientationTick = 0;

// ===== Этап A. Исходные 14 уровней (тот же код и порядок RNG, что и в первой версии) =====
const specs = SPECS.map((s) => ({ ...s, need: 1 }));

for (const spec of specs) {
  const board = getBoard(spec.N);
  let found = 0;
  let tries = 0;
  const specT0 = Date.now();
  const maxTries = 60000;
  while (found < spec.need && tries < maxTries) {
    tries++;
    const cand = buildCandidate(board, spec);
    if (!cand) continue;
    const steps = cand.solution.length - 1;
    const turns = pathTurns(cand.solution);
    if (steps < spec.minSteps || steps > spec.maxSteps) continue;
    if (turns < spec.minTurns || turns > spec.maxTurns) continue;
    const exact = `${spec.N}:${cand.rows.join('/')}`;
    if (seenExact.has(exact)) continue;
    const canon = `${spec.N}:${canonicalGrid(cand.rows, { relabel: true })}`;
    const canonColor = `${spec.N}:${canonicalGrid(cand.rows, { relabel: false })}`;
    if (seenCanon.has(canon) || seenCanon.has(canonColor)) continue;
    if (!isUnique46(board, cand, timings)) continue;
    const orientation = orientationTick++ % 2 === 0 ? 'v' : 'h';
    let level = makeLevel(cand.rows, cand.solution, 'v');
    if (orientation === 'h') level = transposeLevel(level);
    // контрольная независимая проверка (структура, цвета, решение, единственность, meta)
    const v = verifyLevel(level);
    if (!v.ok) {
      console.error('verify failed:', v.issues.join('; '));
      continue;
    }
    seenExact.add(exact);
    seenCanon.add(canon);
    seenCanon.add(canonColor);
    accepted.push({ ...level, bucket: spec.bucket, countsPerHalf: spec.counts, tag: 'blob' });
    found++;
    console.log(
      `[old ${spec.N}×${spec.N} ${spec.bucket}] #${accepted.length} ${level.orientation} steps=${level.meta.steps} turns=${level.meta.turns} ` +
        `counts=${JSON.stringify(level.meta.counts)} tries=${tries} ` +
        `dfs=${(timings.dfsMs / 1000).toFixed(1)}s dp=${(timings.dpMs / 1000).toFixed(1)}s total=${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
  }
  if (found < spec.need) console.warn(`  ! недобор ${spec.N}×${spec.N} ${spec.bucket}: ${found}/${spec.need} (tries=${tries}, ${((Date.now() - specT0) / 1000).toFixed(1)}s)`);
}

// ===== Этап B. Исходные 6 уровней 8×8: расщепление цвета в классических 8×8 =====
{
  const all = JSON.parse(fs.readFileSync(LEVELS_FILE, 'utf8')).levels;
  const byId = new Map(all.map((l) => [l.id, l]));
  for (const spec of SPLIT_8X8) {
    const base = byId.get(spec.base);
    if (!base || base.size !== 8) throw new Error(`Базовый уровень #${spec.base} не найден или не 8×8`);
    const info = baseInfo8(base);
    const N = 8;
    const sideSnap = info.side;
    const grid = info.grid;
    const X = spec.color;
    const halfX = grid.filter((ch, i) => ch === X && sideSnap[i] === 0).length;
    if (halfX !== grid.filter((ch, i) => ch === X && sideSnap[i] === 1).length) throw new Error(`#${spec.base}: цвет ${X} не делится поровну`);
    if (spec.k < 1 || spec.k > halfX - 1) throw new Error(`#${spec.base}: k=${spec.k} не подходит для ${X} (половина ${halfX})`);
    const cellsOf = (side) => {
      const xs = [];
      for (let i = 0; i < 64; i++) if (sideSnap[i] === side && grid[i] === X) xs.push(i);
      return xs;
    };
    /** Связное пятно из k клеток цвета X на одной стороне; старт — у линии разреза (или у края). */
    const growPatch = (sideCells, side) => {
      const sideSet = new Set(sideCells);
      const adjOther = [];
      for (const i of sideCells) {
        if (neighbors8(i).some((j) => sideSnap[j] !== side)) adjOther.push(i);
      }
      const starts = adjOther.length ? adjOther : sideCells;
      const start = starts[Math.floor(rng() * starts.length)];
      const patch = new Set([start]);
      let guard = 0;
      while (patch.size < spec.k && guard++ < 500) {
        const frontier = [];
        for (const i of patch) for (const j of neighbors8(i)) if (sideSet.has(j) && !patch.has(j)) frontier.push(j);
        if (frontier.length === 0) break;
        patch.add(frontier[Math.floor(rng() * frontier.length)]);
      }
      while (patch.size < spec.k) {
        const rest = sideCells.filter((i) => !patch.has(i));
        patch.add(rest[Math.floor(rng() * rest.length)]);
      }
      return [...patch];
    };
    const patchA = growPatch(cellsOf(0), 0);
    const patchB = growPatch(cellsOf(1), 1);
    const newGrid = grid.slice();
    for (const i of [...patchA, ...patchB]) newGrid[i] = 'P';
    const rows = [];
    for (let r = 0; r < N; r++) rows.push(newGrid.slice(r * N, (r + 1) * N).join(''));
    // ориентация как у базового уровня; transposeLevel пересчитывает rows/solution/start/end/orientation
    const baseIsH = (base.orientation ?? 'v') === 'h';
    let level = makeLevel(rows, info.solution, 'v');
    if (baseIsH) level = transposeLevel(level);
    const canon = `8:${canonicalGrid(level.rows, { relabel: true })}`;
    const canonColor = `8:${canonicalGrid(level.rows, { relabel: false })}`;
    if (seenCanon.has(canon) || seenCanon.has(canonColor)) throw new Error(`дубль канона для #${spec.base}`);
    const v = verifyLevel(level);
    if (!v.ok) throw new Error(`verify #${spec.base}: ${v.issues.join('; ')}`);
    seenCanon.add(canon);
    seenCanon.add(canonColor);
    seenExact.add(`8:${level.rows.join('/')}`);
    accepted.push({
      ...level,
      bucket: spec.bucket,
      tag: 'split-8x8',
      baseId: base.id,
      splitColor: X,
      patchA,
      patchB,
    });
    console.log(
      `[old 8×8 ${spec.bucket} split #${base.id} ${X}→P k=${spec.k}] #${accepted.length} ${level.orientation} steps=${level.meta.steps} turns=${level.meta.turns} ` +
        `counts=${JSON.stringify(level.meta.counts)} solutions=${v.solutions} total=${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
  }
}

// сортировка исходных 14: по размеру, затем по сложности пути (steps + turns/2), затем по числу поворотов
const score = (l) => l.meta.steps + l.meta.turns * 0.5;
accepted.sort((a, b) => a.size - b.size || score(a) - score(b) || a.meta.turns - b.meta.turns);
const oldAccepted = accepted.slice();
for (const l of oldAccepted) delete l.id;

// ===== Этап C. Новые 18 уровней 6×6: равномерные счётчики [4,4,4,3,3] на половину =====
const new6 = [];
{
  const board = getBoard(6);
  let idx = 0;
  for (const spec of NEW_6X6_SPECS) {
    let tries = 0;
    const specT0 = Date.now();
    const maxTries = 120000;
    let level = null;
    while (!level && tries < maxTries) {
      tries++;
      const cand = buildCandidate6Filtered(board, spec);
      if (!cand) continue;
      const exact = `6:${cand.rows.join('/')}`;
      if (seenExact.has(exact)) continue;
      const canon = `6:${canonicalGrid(cand.rows, { relabel: true })}`;
      const canonColor = `6:${canonicalGrid(cand.rows, { relabel: false })}`;
      if (seenCanon.has(canon) || seenCanon.has(canonColor)) continue;
      if (!isUnique46(board, cand, timings)) continue;
      const orientation = idx % 2 === 0 ? 'v' : 'h';
      let lv = makeLevel(cand.rows, cand.solution, 'v');
      if (orientation === 'h') lv = transposeLevel(lv);
      const v = verifyLevel(lv);
      if (!v.ok) {
        console.error('verify failed:', v.issues.join('; '));
        continue;
      }
      seenExact.add(exact);
      seenCanon.add(canon);
      seenCanon.add(canonColor);
      level = { ...lv, bucket: spec.bucket, countsPerHalf: spec.counts, tag: 'blob' };
    }
    if (!level) throw new Error(`не удалось сгенерировать новый 6×6 (${spec.bucket}) за ${tries} попыток`);
    new6.push(level);
    console.log(
      `[new 6×6 ${spec.bucket} #${new6.length}] ${level.orientation} steps=${level.meta.steps} turns=${level.meta.turns} diff=${difficulty6(level.meta.steps, level.meta.turns)} ` +
        `counts=${JSON.stringify(level.meta.counts)} tries=${tries} ${((Date.now() - specT0) / 1000).toFixed(1)}s total=${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
    idx++;
  }
}

// ===== Этап D. Новые 18 уровней 8×8: реколор + расщепление (равномерные счётчики [6,6,6,7,7]) =====
// (FIVE_SKIP_NEW8=1 — только для отладки: пропустить этап D и вывести 32 уровня)
const new8 = [];
if (!process.env.FIVE_SKIP_NEW8) {
  const all = JSON.parse(fs.readFileSync(LEVELS_FILE, 'utf8')).levels;
  const byId = new Map(all.map((l) => [l.id, l]));
  const usedBaseCount = new Map();
  let pass = 0;
  while (new8.length < NEW_8X8_NEED && pass < 4) {
    for (const baseId of NEW_8X8_BASES) {
      if (new8.length >= NEW_8X8_NEED) break;
      const base = byId.get(baseId);
      if (!base || base.size !== 8) throw new Error(`Базовый уровень #${baseId} не найден или не 8×8`);
      // на первом проходе каждый базовый уровень берём один раз; на следующих — можно повторно (не более 2 раз)
      if (pass === 0 && usedBaseCount.has(baseId)) continue;
      if ((usedBaseCount.get(baseId) ?? 0) >= 2) continue;
      const info = baseInfo8(base);
      // цели, ближайшие к счётчикам базы (минимум ходов), затем остальные
      const cands = TARGETS_8X8.map((t, i) => ({ t, moves: t.reduce((s, v, c) => s + Math.max(0, v - info.counts[c]), 0), i }))
        .sort((a, b) => a.moves - b.moves || a.i - b.i);
      const targetSlice = cands.slice(0, pass === 0 ? 2 : 4);
      const attemptsPerTarget = pass === 0 ? 2 : 3;
      const t1 = Date.now();
      let done = false;
      for (const candTarget of targetSlice) {
        for (let a = 0; a < attemptsPerTarget && !done; a++) {
          const r = recolorAttempt(info, candTarget.t);
          if (!r.ok) continue;
          // цвет с максимальным счётчиком (12/13/14) расщепляем на X и P
          let xIdx = 0;
          for (let c = 1; c < 4; c++) if (r.counts[c] > r.counts[xIdx]) xIdx = c;
          const m = r.counts[xIdx];
          const k = m === 14 ? 7 : 6; // 12→6+6, 13→6+7, 14→7+7
          const sp = splitColor8(r.grid, info.side, xIdx, k);
          const idx = new8.length;
          // ориентации новых 18: 10 вертикальных и 8 горизонтальных (вместе со старыми 2v+4h → 12v+12h)
          const orientation = idx % 9 < 5 ? 'v' : 'h';
          let lv = makeLevel(sp.rows, info.solution, 'v');
          if (orientation === 'h') lv = transposeLevel(lv);
          const canon = `8:${canonicalGrid(lv.rows, { relabel: true })}`;
          const canonColor = `8:${canonicalGrid(lv.rows, { relabel: false })}`;
          const exact = `8:${lv.rows.join('/')}`;
          if (seenCanon.has(canon) || seenCanon.has(canonColor) || seenExact.has(exact)) continue;
          const v = verifyLevel(lv);
          if (!v.ok) {
            console.error('verify failed:', v.issues.join('; '));
            continue;
          }
          // равномерность: на половину ровно [6,6,6,7,7]
          const halfCounts = LETTERS.map((ch) => lv.meta.counts[ch]).sort((x, y) => x - y);
          if (halfCounts.join(',') !== '6,6,6,7,7') throw new Error(`#base ${baseId}: счётчики не равномерны: ${halfCounts.join('/')}`);
          seenCanon.add(canon);
          seenCanon.add(canonColor);
          seenExact.add(exact);
          const diff8 = difficulty8(lv.meta.steps, lv.meta.turns);
          new8.push({
            ...lv,
            bucket: diff8 <= 7.7 ? 'entry' : diff8 <= 8.7 ? 'medium' : diff8 <= 9.6 ? 'hard' : 'expert',
            tag: 'recolor-split-8x8',
            baseId,
            splitColor: LETTERS[xIdx],
            recolorTarget: candTarget.t,
            recolorMoves: candTarget.moves,
            dpCalls: r.dpCalls,
            patchA: sp.patchA,
            patchB: sp.patchB,
          });
          usedBaseCount.set(baseId, (usedBaseCount.get(baseId) ?? 0) + 1);
          console.log(
            `[new 8×8 #${new8.length} base #${baseId} ${info.counts.join('/')}→${candTarget.t.join('/')} ${LETTERS[xIdx]}→P k=${k}] ${lv.orientation} ` +
              `steps=${lv.meta.steps} turns=${lv.meta.turns} counts=${JSON.stringify(lv.meta.counts)} moves=${candTarget.moves} ` +
              `dpCalls=${r.dpCalls} solutions=${v.solutions} ${((Date.now() - t1) / 1000).toFixed(1)}s total=${((Date.now() - t0) / 1000).toFixed(1)}s`,
          );
          done = true;
        }
        if (done) break;
      }
      if (!done) console.log(`  … база #${baseId} не поддалась на проходе ${pass + 1} (${((Date.now() - t1) / 1000).toFixed(1)}s)`);
    }
    pass++;
  }
  if (new8.length < NEW_8X8_NEED) throw new Error(`не удалось сгенерировать 18 новых 8×8: получено ${new8.length}`);
}

// ---------- Итог ----------
// Порядок: сначала НЕИЗМЕНЁННЫЕ 14 уровней (сначала 4×4, затем 6×6, затем 8×8 — как в первой версии),
// затем новые 18 6×6 по сложности, затем новые 18 8×8 по сложности.
const sortNew = (arr) => arr.slice().sort((a, b) => score(a) - score(b) || a.meta.turns - b.meta.turns);
const finalLevels = [...oldAccepted, ...sortNew(new6), ...sortNew(new8)];
if (!process.env.FIVE_SKIP_NEW8 && finalLevels.length !== NEW_TOTAL) throw new Error(`ожидалось ${NEW_TOTAL} уровней, получено ${finalLevels.length}`);

const payload = {
  mode: 'five-colors',
  seed: SEED,
  generatedAt: new Date().toISOString(),
  // порядок: 14 исходных (id 259–272 в копии) → 18 новых 6×6 → 18 новых 8×8; id присваивает append-five-colors.mjs
  levels: finalLevels,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload, null, 1));
const bySize = {};
for (const l of finalLevels) bySize[l.size] = (bySize[l.size] || 0) + 1;
console.log(`\nГотово: ${finalLevels.length} уровней с 5 цветами (${JSON.stringify(bySize)}) → ${OUT} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
