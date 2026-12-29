// Генератор 5-цветных уровней «Пополам» (пятый цвет — P, фиолетовый).
//
// Два способа получения уровней (оба дают ДОКАЗАННУЮ единственность решения):
//
// 1) 4×4 и 6×6 — «пятна на halves»:
//    случайный вертикальный разрез (start сверху, end снизу) делит поле ровно пополам;
//    каждая половина раскрашивается пятнами в 5 цветов с одинаковым набором количеств
//    (counts на половину). Тогда каждого цвета в поле чётное число (2×counts[c]), а задуманный
//    разрез делит каждый цвет поровну. Единственность проверяется точным DFS по простым путям
//    (countSolutions, cap 2) и контрольным построчным connectivity-DP (dpCount, cap 2).
//
// 2) 8×8 — «расщепление цвета» (split):
//    берётся классический 4-цветной уровень 8×8 с единственным решением (id 234–258) и часть
//    клеток одного цвета X на каждой стороне разреза (по k штук, связными пятнами у линии)
//    перекрашивается в новый цвет P. Для любого разреза нового поля: P делится k/k, значит
//    X+P вместе делятся (m−k+k)/(m−k+k)=m/m, то есть разрез был бы решением и исходного
//    4-цветного поля. А оно единственно → у 5-цветного поля ровно одно решение (исходное).
//    Дополнительно это подтверждается точным DP (verifyLevel → solutions = 1).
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

// ---------- 1. Спецификации 4×4 и 6×6 ----------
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

// ---------- 2. Спецификации 8×8 (расщепление цвета в классических 8×8) ----------
// base — id исходного 4-цветного уровня 8×8 (234–258), color — какой цвет расщепляем, k — клеток на половину.
const SPLIT_8X8 = [
  { base: 235, color: 'Y', k: 4, bucket: 'entry' },
  { base: 238, color: 'Y', k: 5, bucket: 'entry' },
  { base: 242, color: 'T', k: 5, bucket: 'medium' },
  { base: 247, color: 'R', k: 5, bucket: 'medium' },
  { base: 250, color: 'T', k: 5, bucket: 'hard' },
  { base: 255, color: 'Y', k: 5, bucket: 'hard' },
];

const COUNT_OVERRIDE = process.argv[4] ? process.argv[4].split(',').map(Number) : null;
const RUN_SPLIT = process.argv[5] !== 'nosplit';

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

/** Транспонирует уровень (orientation h → v или наоборот). */
function transposeLevel(level) {
  const N = level.size;
  const rows = Array.from({ length: N }, (_, r) => level.rows.map((row) => row[r]).join(''));
  const solution = level.solution.map(([x, y]) => [y, x]);
  const orientation = level.orientation === 'h' ? 'v' : 'h';
  const out = makeLevel(rows, solution, orientation);
  return { ...level, rows: out.rows, solution: out.solution, orientation, start: out.start, end: out.end };
}

// ---------- Основной цикл ----------
const t0 = Date.now();
const accepted = [];
const seenCanon = new Set();
const seenExact = new Set();
const timings = { dfsMs: 0, dpMs: 0 };
let orientationTick = 0;

const specs = SPECS.map((s, i) => ({ ...s, need: COUNT_OVERRIDE && Number.isFinite(COUNT_OVERRIDE[i]) ? COUNT_OVERRIDE[i] : 1 }));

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
      `[${spec.N}×${spec.N} ${spec.bucket}] #${accepted.length} ${level.orientation} steps=${level.meta.steps} turns=${level.meta.turns} ` +
        `counts=${JSON.stringify(level.meta.counts)} tries=${tries} ` +
        `dfs=${(timings.dfsMs / 1000).toFixed(1)}s dp=${(timings.dpMs / 1000).toFixed(1)}s total=${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
  }
  if (found < spec.need) console.warn(`  ! недобор ${spec.N}×${spec.N} ${spec.bucket}: ${found}/${spec.need} (tries=${tries}, ${((Date.now() - specT0) / 1000).toFixed(1)}s)`);
}

// ---------- 8×8: расщепление цвета в классических 8×8 ----------
if (RUN_SPLIT) {
  const all = JSON.parse(fs.readFileSync(LEVELS_FILE, 'utf8')).levels;
  const byId = new Map(all.map((l) => [l.id, l]));
  for (const spec of SPLIT_8X8) {
    const base = byId.get(spec.base);
    if (!base || base.size !== 8) throw new Error(`Базовый уровень #${spec.base} не найден или не 8×8`);
    const N = 8;
    const board = makeBoard(N);
    // база приводится к вертикальному виду (разрез сверху вниз), в конце при необходимости транспонируется обратно
    const baseIsH = (base.orientation ?? 'v') === 'h';
    const baseRowsV = baseIsH ? Array.from({ length: N }, (_, r) => base.rows.map((row) => row[r]).join('')) : base.rows;
    const baseSolV = baseIsH ? base.solution.map(([x, y]) => [y, x]) : base.solution.map(([x, y]) => [x, y]);
    // стороны базового разреза
    const pathV = baseSolV.map(([x, y]) => board.vid(x, y));
    board.splitSides(pathV);
    const sideSnap = board.side.slice();
    const grid = baseRowsV.join('').split('');
    const X = spec.color;
    const halfX = grid.filter((ch, i) => ch === X && sideSnap[i] === 0).length;
    if (halfX !== grid.filter((ch, i) => ch === X && sideSnap[i] === 1).length) throw new Error(`#${spec.base}: цвет ${X} не делится поровну`);
    if (spec.k < 1 || spec.k > halfX - 1) throw new Error(`#${spec.base}: k=${spec.k} не подходит для ${X} (половина ${halfX})`);
    // связные клетки цвета X на каждой стороне
    const cellsOf = (side) => {
      const xs = [];
      for (let i = 0; i < 64; i++) if (sideSnap[i] === side && grid[i] === X) xs.push(i);
      return xs;
    };
    const cellsA = cellsOf(0);
    const cellsB = cellsOf(1);
    const neighbors = (i) => {
      const r = Math.floor(i / N);
      const c = i % N;
      const out = [];
      if (r > 0) out.push(i - N);
      if (r < N - 1) out.push(i + N);
      if (c > 0) out.push(i - 1);
      if (c < N - 1) out.push(i + 1);
      return out;
    };
    /** Связное пятно из k клеток цвета X на одной стороне; старт — у линии разреза (или у края). */
    const growPatch = (sideCells, side) => {
      const sideSet = new Set(sideCells);
      // клетки, примыкающие к другой стороне (через разрез) — «через забор»
      const adjOther = [];
      for (const i of sideCells) {
        if (neighbors(i).some((j) => sideSnap[j] !== side)) adjOther.push(i);
      }
      const starts = adjOther.length ? adjOther : sideCells;
      const start = starts[Math.floor(rng() * starts.length)];
      const patch = new Set([start]);
      let guard = 0;
      while (patch.size < spec.k && guard++ < 500) {
        const frontier = [];
        for (const i of patch) for (const j of neighbors(i)) if (sideSet.has(j) && !patch.has(j)) frontier.push(j);
        if (frontier.length === 0) break;
        patch.add(frontier[Math.floor(rng() * frontier.length)]);
      }
      // если связное пятно короче k — добираем случайными клетками цвета X на этой стороне
      while (patch.size < spec.k) {
        const rest = sideCells.filter((i) => !patch.has(i));
        patch.add(rest[Math.floor(rng() * rest.length)]);
      }
      return [...patch];
    };
    const patchA = growPatch(cellsA, 0);
    const patchB = growPatch(cellsB, 1);
    const newGrid = grid.slice();
    for (const i of [...patchA, ...patchB]) newGrid[i] = 'P';
    const rows = [];
    for (let r = 0; r < N; r++) rows.push(newGrid.slice(r * N, (r + 1) * N).join(''));
    // ориентация как у базового уровня; transposeLevel пересчитывает rows/solution/start/end/orientation
    let level = makeLevel(rows, baseSolV, 'v');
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
      `[8×8 ${spec.bucket} split #${base.id} ${X}→P k=${spec.k}] #${accepted.length} ${level.orientation} steps=${level.meta.steps} turns=${level.meta.turns} ` +
        `counts=${JSON.stringify(level.meta.counts)} solutions=${v.solutions} total=${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
  }
}

// сортировка: по размеру, затем по сложности пути (steps + turns/2), затем по числу поворотов
const score = (l) => l.meta.steps + l.meta.turns * 0.5;
accepted.sort((a, b) => a.size - b.size || score(a) - score(b) || a.meta.turns - b.meta.turns);
for (const l of accepted) delete l.id;

const payload = {
  mode: 'five-colors',
  seed: SEED,
  generatedAt: new Date().toISOString(),
  levels: accepted,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload, null, 1));
console.log(`\nГотово: ${accepted.length} уровней с 5 цветами → ${OUT} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
