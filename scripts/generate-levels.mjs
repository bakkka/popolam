// Генератор уровней для «Пополам».
// Уровень = поле N×N, раскраска, засечки старта/финиша и единственный разрез.
// Запуск: npm run generate:levels

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../src/data/levels.json');
const LETTERS = ['R', 'Y', 'T', 'B'];

// ---------- Детерминированный RNG ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Геометрия N×N ----------
function makeBoard(N) {
  const V = N + 1; // координаты вершин 0..N
  const VC = V * V; // число вершин решётки
  const CELLS = N * N;

  const vid = (x, y) => y * V + x;
  const vx = (v) => v % V;
  const vy = (v) => Math.floor(v / V);

  const isBoundary = new Uint8Array(VC);
  const isInner = new Uint8Array(VC);
  for (let v = 0; v < VC; v++) {
    const x = vx(v);
    const y = vy(v);
    const corner = (x === 0 || x === N) && (y === 0 || y === N);
    isBoundary[v] = (x === 0 || x === N || y === 0 || y === N) && !corner ? 1 : 0;
    isInner[v] = x > 0 && x < N && y > 0 && y < N ? 1 : 0;
  }

  const vNbrs = Array.from({ length: VC }, () => []);
  for (let v = 0; v < VC; v++) {
    const x = vx(v);
    const y = vy(v);
    if (x > 0) vNbrs[v].push(vid(x - 1, y));
    if (x < N) vNbrs[v].push(vid(x + 1, y));
    if (y > 0) vNbrs[v].push(vid(x, y - 1));
    if (y < N) vNbrs[v].push(vid(x, y + 1));
  }

  // Рёбра между клетками: [соседняя клетка, ключ ребра решётки]
  const cellAdj = Array.from({ length: CELLS }, () => []);
  const edgeKey = (a, b) => Math.min(a, b) * VC + Math.max(a, b);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = r * N + c;
      if (c + 1 < N) {
        const a = vid(c + 1, r);
        const b = vid(c + 1, r + 1);
        const e = edgeKey(a, b);
        cellAdj[cell].push([cell + 1, e]);
        cellAdj[cell + 1].push([cell, e]);
      }
      if (r + 1 < N) {
        const a = vid(c, r + 1);
        const b = vid(c + 1, r + 1);
        const e = edgeKey(a, b);
        cellAdj[cell].push([cell + N, e]);
        cellAdj[cell + N].push([cell, e]);
      }
    }
  }

  const blocked = new Uint8Array(VC * VC);
  const side = new Int8Array(CELLS);
  const queue = new Int16Array(CELLS);

  function splitSides(path) {
    blocked.fill(0);
    for (let i = 0; i + 1 < path.length; i++) {
      blocked[Math.min(path[i], path[i + 1]) * VC + Math.max(path[i], path[i + 1])] = 1;
    }
    side.fill(-1);
    let head = 0;
    let tail = 0;
    side[0] = 0;
    queue[tail++] = 0;
    let countA = 0;
    while (head < tail) {
      const cell = queue[head++];
      countA++;
      const adj = cellAdj[cell];
      for (let k = 0; k < adj.length; k++) {
        const to = adj[k][0];
        if (side[to] === -1 && !blocked[adj[k][1]]) {
          side[to] = 0;
          queue[tail++] = to;
        }
      }
    }
    let countB = 0;
    for (let i = 0; i < CELLS; i++) {
      if (side[i] === -1) {
        side[i] = 1;
        countB++;
      }
    }
    return { countA, countB };
  }

  return {
    N, V, VC, CELLS,
    vid, vx, vy, isBoundary, isInner, vNbrs, cellAdj, side, splitSides,
  };
}

// ---------- Случайный разрез сверху вниз ----------
function randomCut(board, rng) {
  const { N, vid, isInner, vNbrs } = board;
  const starts = [];
  if (N <= 4) for (let x = 1; x <= N - 1; x++) starts.push(x);
  else for (let x = 2; x <= N - 2; x++) starts.push(x);

  for (let attempt = 0; attempt < 500; attempt++) {
    const sx = starts[Math.floor(rng() * starts.length)];
    const path = [vid(sx, 0), vid(sx, 1)];
    const used = new Set(path);

    let success = false;
    for (let step = 0; step < 90; step++) {
      const cur = path[path.length - 1];
      const x = board.vx(cur);
      const y = board.vy(cur);

      if (y === N - 1 && path.length >= N + 4 && rng() < 0.55) {
        path.push(vid(x, N));
        success = true;
        break;
      }

      const opts = [];
      const ws = [];
      for (const nb of vNbrs[cur]) {
        if (!isInner[nb] || used.has(nb)) continue;
        const ny = board.vy(nb);
        const w = ny > y ? 3.0 : ny === y ? 1.15 : 0.5;
        opts.push(nb);
        ws.push(w);
      }
      if (opts.length === 0) break;
      let total = 0;
      for (const w of ws) total += w;
      let r = rng() * total;
      let chosen = opts[0];
      for (let i = 0; i < opts.length; i++) {
        r -= ws[i];
        if (r <= 0) {
          chosen = opts[i];
          break;
        }
      }
      used.add(chosen);
      path.push(chosen);
    }
    if (!success) continue;

    const { countA, countB } = board.splitSides(path);
    if (countA === board.CELLS / 2 && countB === board.CELLS / 2) return path;
  }
  return null;
}

// ---------- Раскраска половины «пятнами» ----------
function blobColoring(cells, counts, rng, N) {
  const k = counts.length;
  const centers = [];
  const chosen = new Set();
  while (centers.length < k) {
    const c = cells[Math.floor(rng() * cells.length)];
    if (!chosen.has(c)) {
      chosen.add(c);
      centers.push(c);
    }
  }
  const edges = [];
  for (const cell of cells) {
    const cr = Math.floor(cell / N);
    const cc = cell % N;
    for (let color = 0; color < k; color++) {
      const mr = Math.floor(centers[color] / N);
      const mc = centers[color] % N;
      const d1 = Math.abs(cr - mr) + Math.abs(cc - mc);
      const d2 = Math.hypot(cr - mr, cc - mc);
      edges.push([0.5 * d1 + 0.5 * d2 + rng() * 1.1, cell, color]);
    }
  }
  edges.sort((a, b) => a[0] - b[0]);
  const rem = counts.slice();
  const res = new Map();
  for (const [, cell, color] of edges) {
    if (res.has(cell)) continue;
    if (rem[color] > 0) {
      res.set(cell, color);
      rem[color]--;
    }
  }
  return res;
}

// ---------- Перебор всех разрезов с фиксированными засечками ----------
function countSolutions(board, grid, startV, endV, cap = 2) {
  const { N, VC, isInner, vNbrs, side, splitSides } = board;
  const visited = new Uint8Array(VC);
  const path = [];
  const found = [];
  const total = grid.length;
  const counts = new Map();
  for (const ch of grid) counts.set(ch, (counts.get(ch) || 0) + 1);
  const half = new Map();
  for (const [ch, n] of counts) half.set(ch, n / 2);

  // Проверяем разрез: цвета в двух половинах должны совпасть
  const sideCounts = new Map();
  function checkPath() {
    const { countA, countB } = splitSides(path);
    if (countA !== total / 2 || countB !== total / 2) return;
    sideCounts.clear();
    for (let cell = 0; cell < total; cell++) {
      if (side[cell] !== 0) continue;
      const ch = grid[cell];
      const prev = sideCounts.get(ch) || 0;
      if (prev + 1 > half.get(ch)) return;
      sideCounts.set(ch, prev + 1);
    }
    for (const [ch, need] of half) {
      if ((sideCounts.get(ch) || 0) !== need) return;
    }
    found.push(path.slice());
  }

  function dfs(cur) {
    if (found.length >= cap) return;
    if (path.length >= 4) {
      for (const nb of vNbrs[cur]) {
        if (nb === endV && !visited[nb]) {
          path.push(nb);
          checkPath();
          path.pop();
          if (found.length >= cap) return;
        }
      }
    }
    for (const nb of vNbrs[cur]) {
      if (!isInner[nb] || visited[nb]) continue;
      visited[nb] = 1;
      path.push(nb);
      dfs(nb);
      path.pop();
      visited[nb] = 0;
      if (found.length >= cap) return;
    }
  }

  path.push(startV);
  visited[startV] = 1;
  for (const first of vNbrs[startV]) {
    if (!isInner[first] || visited[first]) continue;
    visited[first] = 1;
    path.push(first);
    dfs(first);
    path.pop();
    visited[first] = 0;
    if (found.length >= cap) break;
  }
  return found;
}

// ---------- Генерация одного уровня ----------
function pathTurns(path) {
  let turns = 0;
  for (let i = 1; i + 1 < path.length; i++) {
    const ax = path[i][0] - path[i - 1][0];
    const ay = path[i][1] - path[i - 1][1];
    const bx = path[i + 1][0] - path[i][0];
    const by = path[i + 1][1] - path[i][1];
    if (ax !== bx || ay !== by) turns++;
  }
  return turns;
}

function generateLevel(board, rng, spec, maxAttempts = 3000) {
  const { N, VC, vNbrs, vx, vy } = board;
  const k = spec.colors;
  let attempts = 0;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    attempts++;
    const cut = randomCut(board, rng);
    if (!cut) continue;
    board.splitSides(cut);
    const side = board.side;
    const cellsA = [];
    const cellsB = [];
    for (let cell = 0; cell < board.CELLS; cell++) {
      (side[cell] === 0 ? cellsA : cellsB).push(cell);
    }
    const counts = spec.counts.slice(0, k);
    const colA = blobColoring(cellsA, counts, rng, N);
    const colB = blobColoring(cellsB, counts, rng, N);
    const grid = new Array(board.CELLS);
    for (const cell of cellsA) grid[cell] = LETTERS[colA.get(cell)];
    for (const cell of cellsB) grid[cell] = LETTERS[colB.get(cell)];

    const startV = cut[0];
    const endV = cut[cut.length - 1];
    const sols = countSolutions(board, grid, startV, endV, 2);
    if (sols.length !== 1) continue;

    const rows = [];
    for (let r = 0; r < N; r++) rows.push(grid.slice(r * N, (r + 1) * N).join(''));
    const solution = sols[0].map((v) => [vx(v), vy(v)]);
    const colorsUsed = Array.from(new Set(grid));
    const orientation = spec.orientation === 'h' ? 'h' : 'v';

    // Горизонтальный разрез получаем транспонированием вертикального:
    // единственность решения при этом сохраняется.
    let outRows = rows;
    let outSolution = solution;
    if (orientation === 'h') {
      outRows = Array.from({ length: N }, (_, r) => rows.map((row) => row[r]).join(''));
      outSolution = solution.map(([x, y]) => [y, x]);
    }

    return {
      size: N,
      orientation,
      colors: colorsUsed,
      rows: outRows,
      start: [outSolution[0][0], outSolution[0][1]],
      end: [outSolution[outSolution.length - 1][0], outSolution[outSolution.length - 1][1]],
      solution: outSolution,
      meta: {
        attempts,
        steps: outSolution.length - 1,
        turns: pathTurns(outSolution),
        counts: Object.fromEntries(counts.map((n, i) => [LETTERS[i], n])),
      },
    };
  }
  return null;
}

// ---------- Основной сценарий ----------
const SEED = Number(process.argv[2] || 20261227);
const rng = mulberry32(SEED);
const configs = [
  // первые 5 — 4×4, 3 цвета
  ...Array.from({ length: 5 }, (_, i) => ({
    N: 4,
    colors: 3,
    counts: [3, 3, 2],
    orientation: i % 2 === 0 ? 'v' : 'h',
  })),
  // 5–10 — 4×4, 4 цвета
  ...Array.from({ length: 5 }, (_, i) => ({
    N: 4,
    colors: 4,
    counts: [2, 2, 2, 2],
    orientation: i % 2 === 0 ? 'v' : 'h',
  })),
  // 11–40 — 6×6, 4 цвета
  ...Array.from({ length: 30 }, (_, i) => ({
    N: 6,
    colors: 4,
    counts: [[5, 5, 4, 4], [6, 4, 4, 4], [6, 5, 4, 3]][i % 3],
    orientation: i % 2 === 0 ? 'v' : 'h',
  })),
];

const boards = new Map();
const getBoard = (N) => {
  if (!boards.has(N)) boards.set(N, makeBoard(N));
  return boards.get(N);
};

const levels = [];
const t0 = Date.now();
for (let i = 0; i < configs.length; i++) {
  const cfg = configs[i];
  const board = getBoard(cfg.N);
  const level = generateLevel(board, rng, cfg, 2500);
  if (!level) {
    console.error(`Не удалось сгенерировать уровень ${i + 1} (${cfg.N}×${cfg.N})`);
    process.exit(1);
  }
  level.id = i + 1;
  levels.push(level);
  console.log(
    `#${String(i + 1).padStart(2, '0')} ${cfg.N}×${cfg.N} colors=${cfg.colors} ` +
      `steps=${level.meta.steps} turns=${level.meta.turns} attempts=${level.meta.attempts} ` +
      `(${((Date.now() - t0) / 1000).toFixed(1)}s)`
  );
}

// Внутри блоков одного размера сортируем по длине и числу поворотов:
// сначала более короткие и прямые разрезы.
for (let from = 0; from < levels.length; ) {
  const size = levels[from].size;
  let to = from;
  while (to < levels.length && levels[to].size === size) to++;
  const chunk = levels.slice(from, to);
  chunk.sort((a, b) => a.meta.steps + a.meta.turns * 0.5 - (b.meta.steps + b.meta.turns * 0.5));
  for (let k = 0; k < chunk.length; k++) levels[from + k] = chunk[k];
  from = to;
}
levels.forEach((lvl, i) => (lvl.id = i + 1));

const payload = {
  version: 1,
  seed: SEED,
  generatedAt: new Date().toISOString(),
  levels,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload));
console.log(
  `\nГотово: ${levels.length} уровней → ${path.relative(process.cwd(), OUT)} ` +
    `(${((Date.now() - t0) / 1000).toFixed(1)}s)`
);
