// Независимая проверка уровня «Пополам»: структура, решение, монолиты, единственность.
// Использует два независимых алгоритма подсчёта решений:
//   • DP по строкам (dpCount) — точен для любых размеров, поддерживает монолиты;
//   • DFS по простым путям (countSolutions) — быстрый для 4×4/6×6, с запретными швами.
// Для 4×4 и 6×6 оба обязаны совпасть; для 8×8 основной — DP (+ выборочный DFS).

import {
  makeBoard,
  blockEdgeSet,
  countSolutions,
  dpCount,
  pathTurns,
  transformRows,
  canonicalGrid,
} from './puzzle.mjs';

export { canonicalGrid, transformRows };

/** Приводит поле к вертикальному виду (разрез сверху вниз), транспонируя при необходимости. */
export function normalizeVertical(level) {
  const N = level.size;
  const rows = level.rows;
  const grid = rows.join('').split('');
  const b = makeBoard(N);
  // геометрия: start сверху (y=0), end снизу (y=N)
  if (level.orientation === 'h' || level.start[1] !== 0 && level.start[0] === 0) {
    const tRows = transformRows(rows, 6); // transpose
    const tGrid = tRows.join('').split('');
    const blocks = (level.blocks ?? []).map((blk) => blk.map((idx) => (idx % N) * N + Math.floor(idx / N)));
    return {
      rows: tRows,
      grid: tGrid,
      start: [level.start[1], level.start[0]],
      end: [level.end[1], level.end[0]],
      blocks,
      transposed: true,
    };
  }
  return { rows, grid, start: level.start.slice(), end: level.end.slice(), blocks: level.blocks ?? [], transposed: false };
}

/**
 * Полная проверка уровня.
 * opts.dfs — 'auto' (4×4/6×6 — да, 8×8 — нет), true, false.
 * opts.dfsMaxNodes — лимит узлов DFS (по умолчанию 2_000_000).
 * opts.checkMeta — сверять meta уровня (по умолчанию true).
 * opts.requireMeta — считать расхождения meta ошибками (по умолчанию true).
 */
export function verifyLevel(level, opts = {}) {
  const issues = [];
  const N = level.size;
  if (![4, 6, 8].includes(N)) issues.push(`неподдерживаемый размер ${N}`);
  if (!Array.isArray(level.rows) || level.rows.length !== N || level.rows.some((r) => typeof r !== 'string' || r.length !== N))
    issues.push('некорректная сетка rows');
  if (issues.length) return { ok: false, issues, id: level.id };
  const board = makeBoard(N);
  const nv = normalizeVertical(level);
  const origGrid = level.rows.join('').split('');
  const grid = origGrid; // проверки структуры/монолитов — в исходной ориентации
  const total = {};
  for (const ch of grid) total[ch] = (total[ch] ?? 0) + 1;
  const totalsEven = Object.values(total).every((v) => v % 2 === 0);
  if (!totalsEven) issues.push('нечётное общее количество цвета');
  if (N * N % 2 !== 0) issues.push('нечётное число клеток');

  // --- засечки ---
  const { start, end } = nv;
  if (start[1] !== 0 || end[1] !== N) issues.push(`засечки не на верхней/нижней границе: ${start} → ${end}`);
  for (const [name, p] of [['start', level.start], ['end', level.end]]) {
    if (!Array.isArray(p) || p.length !== 2) {
      issues.push(`некорректная засечка ${name}`);
      continue;
    }
    const [x, y] = p;
    const onBoundary = (x === 0 || x === N || y === 0 || y === N) && x >= 0 && x <= N && y >= 0 && y <= N;
    const corner = (x === 0 || x === N) && (y === 0 || y === N);
    if (!onBoundary || corner) issues.push(`засечка ${name} не на границе/в углу: ${p}`);
  }

  // --- решение ---
  const sol = level.solution;
  if (!Array.isArray(sol) || sol.length < 4) issues.push('решение слишком короткое');
  else {
    const seen = new Set();
    let simple = true;
    for (const p of sol) {
      const k = p.join(',');
      if (seen.has(k)) simple = false;
      seen.add(k);
    }
    if (!simple) issues.push('решение посещает вершину повторно');
    for (let i = 0; i + 1 < sol.length; i++) {
      const d = Math.abs(sol[i][0] - sol[i + 1][0]) + Math.abs(sol[i][1] - sol[i + 1][1]);
      if (d !== 1) {
        issues.push(`решение: несоседние точки на шаге ${i}`);
        break;
      }
    }
    for (let i = 1; i + 1 < sol.length; i++) {
      const [x, y] = sol[i];
      if (x <= 0 || x >= N || y <= 0 || y >= N) {
        issues.push(`решение: промежуточная вершина на границе (${x},${y})`);
        break;
      }
    }
    if (sol[0][0] !== level.start[0] || sol[0][1] !== level.start[1]) issues.push('решение начинается не в start');
    const last = sol[sol.length - 1];
    if (last[0] !== level.end[0] || last[1] !== level.end[1]) issues.push('решение заканчивается не в end');
  }

  // --- монолиты ---
  const blocks = level.blocks ?? [];
  const isBlocks = level.mode === 'blocks';
  if (isBlocks && !blocks.length) issues.push('mode=blocks без blocks');
  if (!isBlocks && blocks.length) issues.push('blocks без mode=blocks');
  if (level.mode !== undefined && level.mode !== 'classic' && level.mode !== 'blocks') issues.push(`неизвестный mode ${level.mode}`);
  const usedCells = new Set();
  const blockShapes = [];
  let anchors = 0;
  const sideSnap = new Int8Array(N * N);
  let solHalves = null;
  if (Array.isArray(sol) && sol.length >= 4) {
    const pathV = sol.map(([x, y]) => board.vid(x, y));
    solHalves = board.splitSides(pathV);
    sideSnap.set(board.side);
    if (solHalves.countA !== N * N / 2 || solHalves.countB !== N * N / 2)
      issues.push(`решение делит поле неравно: ${solHalves.countA}/${solHalves.countB}`);
    const cntA = {};
    for (let i = 0; i < N * N; i++) if (sideSnap[i] === 0) cntA[grid[i]] = (cntA[grid[i]] ?? 0) + 1;
    for (const ch of Object.keys(total)) {
      if ((cntA[ch] ?? 0) * 2 !== total[ch]) issues.push(`решение не делит цвет ${ch} поровну: ${cntA[ch] ?? 0}/${total[ch]}`);
    }
    // пересечение швов
    const forbidden = blockEdgeSet(board, blocks);
    for (let i = 0; i + 1 < pathV.length; i++) {
      if (forbidden.has(board.edgeKey(pathV[i], pathV[i + 1]))) {
        issues.push(`решение пересекает шов монолита (шаг ${i})`);
        break;
      }
    }
  }
  blocks.forEach((blk, bi) => {
    if (!Array.isArray(blk) || !blk.length) {
      issues.push(`монолит ${bi} пуст`);
      return;
    }
    const rs = [];
    const cs = [];
    const colors = new Set();
    const sides = new Set();
    for (const idx of blk) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= N * N) {
        issues.push(`монолит ${bi}: индекс вне поля ${idx}`);
        continue;
      }
      if (usedCells.has(idx)) issues.push(`монолит ${bi}: пересечение в клетке ${idx}`);
      usedCells.add(idx);
      rs.push(Math.floor(idx / N));
      cs.push(idx % N);
      colors.add(grid[idx]);
      sides.add(sideSnap[idx]);
    }
    if (new Set(rs).size > 2 || new Set(cs).size > 2)
      // допустимы только прямоугольники; форма может быть 1×k
      void 0;
    const h = Math.max(...rs) - Math.min(...rs) + 1;
    const w = Math.max(...cs) - Math.min(...cs) + 1;
    if (h * w !== blk.length) issues.push(`монолит ${bi} не прямоугольник`);
    if (colors.size !== 1) issues.push(`монолит ${bi} разноцветный`);
    if (sides.size > 1) issues.push(`монолит ${bi} разрезан задуманным разрезом`);
    blockShapes.push(`${h}x${w}`);
    const ch = [...colors][0];
    if (total[ch] && blk.length === total[ch] / 2) anchors++;
  });

  // --- единственность ---
  const sx = start[0];
  const ex = end[0];
  const vBlocks = nv.blocks;
  const vGrid = nv.grid;
  let dp = { count: 0 };
  if (start[1] === 0 && end[1] === N && sx >= 1 && sx <= N - 1 && ex >= 1 && ex <= N - 1) {
    dp = dpCount(vGrid, N, sx, ex, { blocks: vBlocks });
  } else {
    issues.push('не удалось привести засечки к вертикальному виду');
  }
  const dfsMode = opts.dfs ?? (N <= 6 ? true : false);
  let dfs = null;
  if (dfsMode && start[1] === 0 && end[1] === N) {
    const forbidden = blockEdgeSet(board, vBlocks);
    const sv = board.vid(sx, 0);
    const ev = board.vid(ex, N);
    dfs = countSolutions(board, vGrid, sv, ev, forbidden, 2, { maxNodes: opts.dfsMaxNodes ?? 2_000_000 });
  }
  if (dp.count !== 1) issues.push(`решений по DP: ${dp.count} (ожидается 1)`);
  if (dfs && !dfs.aborted && Math.min(2, dfs.found.length) !== dp.count)
    issues.push(`DFS (${dfs.found.length}) и DP (${dp.count}) расходятся`);
  if (dfs && dfs.aborted) issues.push('DFS не завершился (лимит узлов)');

  // --- база без монолитов (для несущих плит) ---
  let baseSolutions = null;
  if (isBlocks && start[1] === 0 && end[1] === N) {
    const baseDp = dpCount(vGrid, N, sx, ex, {});
    baseSolutions = baseDp.count;
  }

  // --- meta ---
  const actualTurns = Array.isArray(sol) ? pathTurns(sol) : null;
  const actualSteps = Array.isArray(sol) ? sol.length - 1 : null;
  if (opts.checkMeta !== false && level.meta) {
    const meta = level.meta;
    if (meta.steps !== actualSteps) issues.push(`meta.steps=${meta.steps}, фактически ${actualSteps}`);
    if (meta.turns !== actualTurns) issues.push(`meta.turns=${meta.turns}, фактически ${actualTurns}`);
    if (meta.counts) {
      for (const ch of Object.keys(total)) {
        if (meta.counts[ch] !== total[ch] / 2) issues.push(`meta.counts[${ch}]=${meta.counts[ch]}, фактически ${total[ch] / 2}`);
      }
    }
    if (isBlocks) {
      const anchorCount = anchors;
      if (meta.anchorBlocks !== undefined && meta.anchorBlocks !== anchorCount)
        issues.push(`meta.anchorBlocks=${meta.anchorBlocks}, фактически ${anchorCount}`);
      if (meta.blockShapes && JSON.stringify(meta.blockShapes) !== JSON.stringify(blockShapes))
        issues.push(`meta.blockShapes=${meta.blockShapes}, фактически ${blockShapes}`);
      if (baseSolutions !== null) {
        const lb = baseSolutions > 1;
        if (meta.loadBearing !== undefined && meta.loadBearing !== lb)
          issues.push(`meta.loadBearing=${meta.loadBearing}, фактически ${lb}`);
        const bs = baseSolutions >= 2 ? '2+' : String(baseSolutions);
        if (meta.baseSolutions !== undefined && String(meta.baseSolutions) !== bs)
          issues.push(`meta.baseSolutions=${meta.baseSolutions}, фактически ${bs}`);
      }
    }
  }

  return {
    ok: issues.length === 0,
    id: level.id,
    size: N,
    mode: level.mode ?? 'classic',
    orientation: level.orientation ?? 'v',
    colors: Object.keys(total).length,
    colorsList: Object.keys(total),
    totals: total,
    halves: Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v / 2])),
    steps: actualSteps,
    turns: actualTurns,
    solutions: dp.count,
    baseSolutions,
    blocks: blocks.length,
    anchors,
    blockShapes,
    dfs: dfs ? { found: Math.min(2, dfs.found.length), nodes: dfs.nodes, aborted: dfs.aborted } : null,
    issues,
  };
}
