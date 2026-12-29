// Генератор уровней-монолитов 4×4 и 6×6 для «Пополам» (mode: "blocks").
// Порт и развитие PopolamNewLevelType/gen-blocks.mjs:
//   • исправлен подсчёт поворотов (считался по vid-вершинам, а не по координатам);
//   • исправлены blockShapes у транспонированных (orientation h) уровней;
//   • добавлены 3-цветные раскраски, разные формы плит (1×2, 2×1, 2×2, 1×3, 3×1),
//     якоря (плита = половина цвета) и несущие плиты (без плит решение не единственно);
//   • каждый уровень проверяется verifyLevel (DP + независимый DFS с запретными швами).
//
// Запуск: node scripts/generate-blocks.mjs [seed] [outFile]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LETTERS,
  makeBoard,
  randomCut,
  blobColoring,
  countSolutions,
  blockEdgeSet,
  pathTurns,
  mulberry32,
  dpCount,
  canonicalGrid,
  transformRows,
} from './lib/puzzle.mjs';
import { verifyLevel } from './lib/verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED = Number(process.argv[2] || 20261230);
const OUT = path.resolve(process.argv[3] || path.join(__dirname, 'generated/blocks-4-6.json'));

const SHAPES_4 = [[1, 2], [2, 1], [1, 3], [3, 1]];
const SHAPES_6 = [[1, 2], [2, 1], [2, 2], [1, 3], [3, 1]];

// ---------- Кандидаты в монолиты ----------
function candidateBlocks(board, grid, side, shapes) {
  const { N } = board;
  const total = new Map();
  for (const ch of grid) total.set(ch, (total.get(ch) || 0) + 1);
  const out = [];
  for (const [h, w] of shapes) {
    for (let r = 0; r + h <= N; r++) {
      for (let c = 0; c + w <= N; c++) {
        const cells = [];
        let ch = null;
        let sd = null;
        let ok = true;
        for (let dr = 0; dr < h && ok; dr++) {
          for (let dc = 0; dc < w; dc++) {
            const idx = (r + dr) * N + (c + dc);
            if (ch === null) ch = grid[idx];
            else if (grid[idx] !== ch) ok = false;
            if (sd === null) sd = side[idx];
            else if (side[idx] !== sd) ok = false;
            cells.push(idx);
          }
        }
        if (!ok) continue;
        const size = h * w;
        const half = (total.get(ch) || 0) / 2;
        if (size > half) continue; // блок должен целиком помещаться в половину цвета
        if (new Set(cells.map((i) => grid[i])).size !== 1) continue;
        out.push({ cells, h, w, color: ch, size, anchor: size === half });
      }
    }
  }
  return out;
}

/** Случайный жадный набор непересекающихся блоков. */
function pickBlocks(cands, rng, opts, cellCount) {
  const maxBlocks = opts.maxBlocks;
  const maxCells = Math.floor(cellCount * (opts.maxCoverage ?? 0.45));
  for (let round = 0; round < 40; round++) {
    const chosen = [];
    const used = new Set();
    let covered = 0;
    while (chosen.length < maxBlocks) {
      const avail = cands.filter((b) => b.cells.every((i) => !used.has(i)) && covered + b.size <= maxCells);
      if (!avail.length) break;
      const weights = avail.map(
        (b) =>
          (b.anchor ? 10 : 1) *
          (b.size === 4 ? 3 : b.size === 3 ? 1.8 : 1) *
          (b.h === b.w ? 1.3 : 1) *
          (opts.shapeWeights?.[`${b.h}x${b.w}`] ?? 1),
      );
      let sum = 0;
      for (const w of weights) sum += w;
      let r = rng() * sum;
      let pick = avail[0];
      for (let i = 0; i < avail.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          pick = avail[i];
          break;
        }
      }
      chosen.push(pick);
      for (const i of pick.cells) used.add(i);
      covered += pick.size;
      if (chosen.length >= (opts.minBlocks ?? 1) && rng() < (opts.earlyStop ?? 0.35)) break;
    }
    if (chosen.length < (opts.minBlocks ?? 1)) continue;
    const anchors = chosen.filter((b) => b.anchor).length;
    if (anchors < (opts.minAnchors ?? 0)) continue;
    if (opts.maxAnchors !== undefined && anchors > opts.maxAnchors) continue;
    if (opts.requireShape && !chosen.some((b) => `${b.h}x${b.w}` === opts.requireShape)) continue;
    if (opts.requireAnchorShape && !chosen.some((b) => b.anchor && `${b.h}x${b.w}` === opts.requireAnchorShape)) continue;
    if (opts.requireNonAnchor && !chosen.some((b) => !b.anchor)) continue;
    if (opts.requireDistinctColors && new Set(chosen.map((b) => b.color)).size < opts.requireDistinctColors) continue;
    return chosen;
  }
  return null;
}

/** Генерация одного монолитного уровня по спецификации. */
function generateBlockLevel(board, rng, spec) {
  const { N, CELLS, vx, vy } = board;
  const k = spec.colors;
  const deadline = Date.now() + (spec.timeBudgetMs ?? 15000);
  const counts = spec.counts.slice(0, k);
  const cutOpts = {
    downW: spec.downW ?? 2.6,
    sideW: spec.sideW ?? 1.35,
    upW: spec.upW ?? 0.55,
    edgeMargin: N <= 4 ? 1 : 2,
    cutAttempts: 400,
  };
  let best = null; // блоки отсекают альтернативный разрез (load-bearing)
  let fallback = null; // разрез единственный уже без блоков
  let tries = 0;

  for (let attempt = 0; attempt < (spec.maxAttempts ?? 200000); attempt++) {
    if ((attempt & 7) === 0 && Date.now() > deadline) break;
    tries++;
    const cut = randomCut(board, rng, cutOpts);
    if (!cut) continue;
    board.splitSides(cut);
    const sideCut = board.side.slice();
    const cellsA = [];
    const cellsB = [];
    for (let cell = 0; cell < CELLS; cell++) (sideCut[cell] === 0 ? cellsA : cellsB).push(cell);
    const colA = blobColoring(cellsA, counts, rng, N);
    const colB = blobColoring(cellsB, counts, rng, N);
    const grid = new Array(CELLS);
    for (const cell of cellsA) grid[cell] = LETTERS[colA.get(cell)];
    for (const cell of cellsB) grid[cell] = LETTERS[colB.get(cell)];

    const startV = cut[0];
    const endV = cut[cut.length - 1];
    const baseSols = countSolutions(board, grid, startV, endV, new Set(), 2, { maxNodes: 400000 });
    if (baseSols.aborted) continue;
    const baseCount = baseSols.found.length;
    if (baseCount < (spec.minBase ?? 1)) continue;

    const points = cut.map((v) => [vx(v), vy(v)]);
    const steps = points.length - 1;
    const turns = pathTurns(points);
    if (steps < (spec.minSteps ?? 6) || turns < (spec.minTurns ?? 3)) continue;
    // Ограничители «змеек»: на 6×6 по умолчанию не длиннее 16 отрезков и 12 поворотов.
    const maxSteps = spec.maxSteps ?? (N === 6 ? 16 : 99);
    const maxTurns = spec.maxTurns ?? (N === 6 ? 12 : 99);
    if (steps > maxSteps || turns > maxTurns) continue;

    const cands = candidateBlocks(board, grid, sideCut, spec.shapes);
    if (!cands.length) continue;

    if (baseCount === 1) {
      if (spec.allowFallback === false) continue;
      const blocks = pickBlocks(cands, rng, { ...spec, maxBlocks: Math.min(spec.maxBlocks, 3) }, CELLS);
      if (!blocks) continue;
      const anchors = blocks.filter((b) => b.anchor).length;
      const covered = blocks.reduce((s, b) => s + b.size, 0);
      let score = anchors * 60 + blocks.length * 14 + Math.min(steps, 16) * 2 + turns * 3 - covered * 1.5;
      if (spec.preferUniqueBase) score += 80;
      if (spec.requireShape && blocks.some((b) => `${b.h}x${b.w}` === spec.requireShape)) score += 25;
      if (!fallback || score > fallback.score) {
        fallback = { score, grid: grid.slice(), solPath: cut, blocks, baseCount, steps, turns, attempts: tries };
      }
      if (fallback && fallback.score >= (spec.stopScore ?? 1e9)) break;
      continue;
    }

    // baseCount >= 2: ищем блоки, которые отсекают все альтернативные разрезы
    for (let pickTry = 0; pickTry < 14; pickTry++) {
      const blocks = pickBlocks(cands, rng, spec, CELLS);
      if (!blocks) continue;
      const forbidden = blockEdgeSet(board, blocks.map((b) => b.cells));
      const sols = countSolutions(board, grid, startV, endV, forbidden, 2, { maxNodes: 600000 });
      if (sols.aborted || sols.found.length !== 1) continue;
      const anchors = blocks.filter((b) => b.anchor).length;
      const covered = blocks.reduce((s, b) => s + b.size, 0);
      let score = 200 + anchors * 60 + blocks.length * 14 + Math.min(steps, 16) * 2 + turns * 3 - covered * 1.5;
      if (spec.requireShape && blocks.some((b) => `${b.h}x${b.w}` === spec.requireShape)) score += 25;
      if (spec.preferUniqueBase) score -= 60;
      if (!best || score > best.score) {
        best = { score, grid: grid.slice(), solPath: cut, blocks, baseCount: 2, steps, turns, attempts: tries };
      }
      break;
    }
    if (best && best.score >= (spec.stopScore ?? 1e9)) break;
  }
  const chosen = spec.preferUniqueBase ? fallback ?? best : best ?? (spec.allowFallback === false ? null : fallback);
  if (!chosen) return null;

  // Выходная ориентация
  const N_ = N;
  let rows = [];
  for (let r = 0; r < N_; r++) rows.push(chosen.grid.slice(r * N_, (r + 1) * N_).join(''));
  let solution = chosen.solPath.map((v) => [vx(v), vy(v)]);
  let blocks = chosen.blocks.map((b) => b.cells.slice());
  let shapes = chosen.blocks.map((b) => ({ h: b.h, w: b.w }));
  const orientation = spec.orientation === 'h' ? 'h' : 'v';
  if (orientation === 'h') {
    rows = transformRows(rows, 6);
    solution = solution.map(([x, y]) => [y, x]);
    blocks = blocks.map((cells) => cells.map((i) => (i % N_) * N_ + Math.floor(i / N_)));
    shapes = shapes.map((s) => ({ h: s.w, w: s.h }));
  }
  const totals = {};
  for (const row of rows) for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
  const countsMeta = {};
  for (const ch of LETTERS) if (totals[ch]) countsMeta[ch] = totals[ch] / 2;
  const anchorBlocks = blocks.filter((blk) => blk.length === totals[rows.join('')[blk[0]]] / 2).length;
  const baseCount = chosen.baseCount;
  return {
    id: 0,
    size: N_,
    orientation,
    mode: 'blocks',
    colors: LETTERS.filter((ch) => totals[ch]),
    rows,
    start: [solution[0][0], solution[0][1]],
    end: [solution[solution.length - 1][0], solution[solution.length - 1][1]],
    solution,
    blocks,
    meta: {
      attempts: chosen.attempts,
      steps: solution.length - 1,
      turns: pathTurns(solution),
      counts: countsMeta,
      baseSolutions: baseCount >= 2 ? '2+' : 1,
      loadBearing: baseCount >= 2,
      anchorBlocks,
      blockShapes: shapes.map((s) => `${s.h}x${s.w}`),
    },
  };
}

// ---------- Спецификации новых монолитов 4×4 и 6×6 ----------
export function makeSpecs() {
  const base4 = { N: 4, shapes: SHAPES_4, timeBudgetMs: 4000, maxAttempts: 40000 };
  const base6 = { N: 6, shapes: SHAPES_6, timeBudgetMs: 9000, maxAttempts: 120000 };
  return [
    // --- 4×4 (8 уровней) ---
    { ...base4, tag: '4-anchor-1x3', colors: 3, counts: [3, 3, 2], orientation: 'v', minBlocks: 1, maxBlocks: 1, minAnchors: 1, requireAnchorShape: '3x1', minBase: 1, preferUniqueBase: true, minSteps: 8, minTurns: 4 },
    { ...base4, tag: '4-load-1x2-3c', colors: 3, counts: [3, 3, 2], orientation: 'h', minBlocks: 1, maxBlocks: 1, minBase: 2, allowFallback: true, minSteps: 8, minTurns: 4 },
    { ...base4, tag: '4-4c-anchor-1x2', colors: 4, counts: [2, 2, 2, 2], orientation: 'v', minBlocks: 1, maxBlocks: 1, minAnchors: 1, requireAnchorShape: '1x2', minBase: 1, preferUniqueBase: true, minSteps: 8, minTurns: 4 },
    { ...base4, tag: '4-4c-load-2x1', colors: 4, counts: [2, 2, 2, 2], orientation: 'h', minBlocks: 1, maxBlocks: 1, minAnchors: 1, requireAnchorShape: '2x1', minBase: 2, allowFallback: true, minSteps: 8, minTurns: 4 },
    { ...base4, tag: '4-3c-two-blocks', colors: 3, counts: [3, 3, 2], orientation: 'h', minBlocks: 2, maxBlocks: 2, minAnchors: 1, minBase: 2, allowFallback: true, minSteps: 7, minTurns: 4 },
    { ...base4, tag: '4-4c-two-anchors', colors: 4, counts: [2, 2, 2, 2], orientation: 'v', minBlocks: 2, maxBlocks: 2, minAnchors: 2, maxAnchors: 2, minBase: 1, preferUniqueBase: true, minSteps: 9, minTurns: 6 },
    { ...base4, tag: '4-3c-422-1x2', colors: 3, counts: [4, 2, 2], orientation: 'v', minBlocks: 1, maxBlocks: 2, minAnchors: 1, minBase: 2, allowFallback: true, minSteps: 8, minTurns: 6 },
    { ...base4, tag: '4-4c-hard-load', colors: 4, counts: [2, 2, 2, 2], orientation: 'h', minBlocks: 1, maxBlocks: 1, minAnchors: 1, minBase: 2, allowFallback: false, minSteps: 9, minTurns: 6 },

    // --- 6×6 (18 уровней) ---
    { ...base6, tag: '6-4c-2x2-anchor', colors: 4, counts: [5, 5, 4, 4], orientation: 'v', minBlocks: 1, maxBlocks: 2, minAnchors: 1, requireAnchorShape: '2x2', minBase: 2, allowFallback: true, minSteps: 10, minTurns: 6 },
    { ...base6, tag: '6-4c-2x2-1x2', colors: 4, counts: [6, 4, 4, 4], orientation: 'h', minBlocks: 2, maxBlocks: 2, minAnchors: 1, requireShape: '1x2', minBase: 2, allowFallback: true, minSteps: 10, minTurns: 6 },
    { ...base6, tag: '6-4c-3x1-2x1', colors: 4, counts: [6, 5, 4, 3], orientation: 'v', minBlocks: 2, maxBlocks: 2, minAnchors: 1, requireAnchorShape: '3x1', minBase: 2, allowFallback: true, minSteps: 11, minTurns: 6 },
    { ...base6, tag: '6-4c-three-shapes', colors: 4, counts: [7, 5, 4, 2], orientation: 'h', minBlocks: 3, maxBlocks: 3, minAnchors: 1, minBase: 2, allowFallback: true, minSteps: 11, minTurns: 8 },
    { ...base6, tag: '6-3c-864-anchor', colors: 3, counts: [8, 6, 4], orientation: 'v', minBlocks: 1, maxBlocks: 2, minAnchors: 1, requireAnchorShape: '2x2', minBase: 1, preferUniqueBase: true, minSteps: 10, minTurns: 6 },
    { ...base6, tag: '6-3c-963-3x1', colors: 3, counts: [9, 6, 3], orientation: 'h', minBlocks: 2, maxBlocks: 2, minAnchors: 1, requireAnchorShape: '3x1', minBase: 2, allowFallback: true, minSteps: 11, minTurns: 6 },
    { ...base6, tag: '6-4c-5544-wiggle', colors: 4, counts: [5, 5, 4, 4], orientation: 'h', minBlocks: 3, maxBlocks: 3, minAnchors: 1, requireShape: '2x1', minBase: 2, allowFallback: true, minSteps: 12, minTurns: 8, downW: 2.0, sideW: 1.6, upW: 0.7 },
    { ...base6, tag: '6-4c-6444-uniquebase', colors: 4, counts: [6, 4, 4, 4], orientation: 'v', minBlocks: 2, maxBlocks: 2, minBase: 1, preferUniqueBase: true, minSteps: 11, minTurns: 8, downW: 2.1, sideW: 1.55, upW: 0.65 },
    { ...base6, tag: '6-3c-765-two', colors: 3, counts: [7, 6, 5], orientation: 'v', minBlocks: 2, maxBlocks: 2, minBase: 2, allowFallback: true, minSteps: 11, minTurns: 8, downW: 2.1, sideW: 1.55, upW: 0.65 },
    { ...base6, tag: '6-4c-6543-big', colors: 4, counts: [6, 5, 4, 3], orientation: 'h', minBlocks: 3, maxBlocks: 3, minAnchors: 1, requireShape: '2x2', minBase: 2, allowFallback: true, minSteps: 12, minTurns: 8, downW: 2.0, sideW: 1.6, upW: 0.7 },
    { ...base6, tag: '6-4c-8433-two-anchors', colors: 4, counts: [8, 4, 3, 3], orientation: 'v', minBlocks: 2, maxBlocks: 2, minAnchors: 2, maxAnchors: 2, requireAnchorShape: '3x1', minBase: 2, allowFallback: true, minSteps: 11, minTurns: 8, downW: 2.1, sideW: 1.55, upW: 0.65 },
    { ...base6, tag: '6-4c-7542-uniquebase', colors: 4, counts: [7, 5, 4, 2], orientation: 'v', minBlocks: 2, maxBlocks: 2, minBase: 1, preferUniqueBase: true, minSteps: 12, minTurns: 8, downW: 2.0, sideW: 1.6, upW: 0.7 },
    { ...base6, tag: '6-3c-864-h-three', colors: 3, counts: [8, 6, 4], orientation: 'h', minBlocks: 3, maxBlocks: 3, minAnchors: 1, requireAnchorShape: '2x2', minBase: 2, allowFallback: true, minSteps: 12, minTurns: 8, downW: 2.0, sideW: 1.6, upW: 0.7 },
    { ...base6, tag: '6-3c-774-anchor-v', colors: 3, counts: [7, 7, 4], orientation: 'v', minBlocks: 2, maxBlocks: 2, minAnchors: 1, requireAnchorShape: '2x2', minBase: 2, allowFallback: true, minSteps: 11, minTurns: 8, downW: 2.1, sideW: 1.55, upW: 0.65 },
    { ...base6, tag: '6-4c-5544-three-hard', colors: 4, counts: [5, 5, 4, 4], orientation: 'v', minBlocks: 3, maxBlocks: 3, requireShape: '2x2', minBase: 2, allowFallback: true, minSteps: 13, minTurns: 8, downW: 1.9, sideW: 1.65, upW: 0.75 },
    { ...base6, tag: '6-4c-6543-v-hard', colors: 4, counts: [6, 5, 4, 3], orientation: 'v', minBlocks: 2, maxBlocks: 2, minAnchors: 1, minBase: 2, allowFallback: true, minSteps: 13, minTurns: 10, downW: 1.7, sideW: 1.75, upW: 0.85 },
    { ...base6, tag: '6-3c-774-anchor', colors: 3, counts: [7, 7, 4], orientation: 'h', minBlocks: 2, maxBlocks: 2, minAnchors: 1, requireAnchorShape: '2x2', minBase: 2, allowFallback: true, minSteps: 12, minTurns: 8, downW: 2.0, sideW: 1.6, upW: 0.7 },
    { ...base6, tag: '6-4c-8433-h-hard', colors: 4, counts: [8, 4, 3, 3], orientation: 'h', minBlocks: 3, maxBlocks: 3, minAnchors: 1, minBase: 2, allowFallback: true, minSteps: 13, minTurns: 10, downW: 1.7, sideW: 1.75, upW: 0.85 },
  ];
}

export { generateBlockLevel, makeBoard as makePuzzleBoard };

function main() {
  const boards = new Map();
  const getBoard = (N) => {
    if (!boards.has(N)) boards.set(N, makeBoard(N));
    return boards.get(N);
  };
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.slice('--only='.length).split(',') : null;
  const specs = makeSpecs().filter((s) => !only || only.includes(s.tag));
  const levels = [];
  const t0 = Date.now();
  specs.forEach((spec, i) => {
    const ts = Date.now();
    const rng = mulberry32((SEED + i * 7919 + spec.N * 101 + spec.colors * 13) >>> 0);
    const board = getBoard(spec.N);
    const level = generateBlockLevel(board, rng, spec);
    if (!level) {
      console.error(`✗ не удалось сгенерировать ${spec.tag} (${spec.N}×${spec.N})`);
      return;
    }
    level.tag = spec.tag;
    const check = verifyLevel(level, { dfs: true, dfsMaxNodes: 3_000_000 });
    if (!check.ok) {
      console.error(`✗ проверка ${spec.tag} провалена: ${check.issues.join('; ')}`);
      return;
    }
    const canon = canonicalGrid(level.rows);
    level._canon = canon;
    levels.push(level);
    console.log(
      `✓ ${spec.tag.padEnd(24)} ${level.size}×${level.size} ${level.orientation} ${level.colors.join('')} ` +
        `blocks=${level.blocks.length} [${level.meta.blockShapes.join(',')}] anchors=${level.meta.anchorBlocks} ` +
        `load=${level.meta.loadBearing} base=${level.meta.baseSolutions} steps=${level.meta.steps} turns=${level.meta.turns} ` +
        `for=${Date.now() - ts}ms`,
    );
  });
  // уникальность по каноническому виду
  const seen = new Set();
  for (const l of levels) {
    if (seen.has(l._canon)) console.warn(`⚠ дубль канонического вида среди монолитов: ${l.tag}`);
    seen.add(l._canon);
    delete l._canon;
  }
  const payload = { mode: 'blocks', seed: SEED, generatedAt: new Date().toISOString(), levels };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 1));
  console.log(`\nГотово: ${levels.length}/${specs.length} монолитов 4×4/6×6 за ${((Date.now() - t0) / 1000).toFixed(1)}s → ${OUT}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
