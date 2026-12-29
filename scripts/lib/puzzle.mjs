// Общая библиотека для генерации и аудита уровней «Пополам».
// Геометрия поля, перебор разрезов (DFS по путям), построчный connectivity-DP,
// раскраска, монолиты (запретные швы), вспомогательные функции.
//
// Система координат: вершины решётки (x, y), 0..N; клетки (r, c) = (y, x), индекс r*N+c.
// Разрез — простой путь по внутренним вершинам решётки от засечки start (на границе)
// до засечки end (на границе). Внутренние вершины пути не лежат на границе поля.

/** Буквы цветов: R, Y, T, B — классические четыре, P — пятый (фиолетовый), используется в 5-цветных уровнях. */
export const LETTERS = ['R', 'Y', 'T', 'B', 'P'];
export const MAX_COLORS = 5;

// ---------- Детерминированный RNG ----------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- Геометрия N×N ----------
export function makeBoard(N) {
  const V = N + 1;
  const VC = V * V;
  const CELLS = N * N;
  const vid = (x, y) => y * V + x;
  const vx = (v) => v % V;
  const vy = (v) => Math.floor(v / V);
  const edgeKey = (a, b) => Math.min(a, b) * VC + Math.max(a, b);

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

  const cellAdj = Array.from({ length: CELLS }, () => []);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = r * N + c;
      if (c + 1 < N) {
        const e = edgeKey(vid(c + 1, r), vid(c + 1, r + 1));
        cellAdj[cell].push([cell + 1, e]);
        cellAdj[cell + 1].push([cell, e]);
      }
      if (r + 1 < N) {
        const e = edgeKey(vid(c, r + 1), vid(c + 1, r + 1));
        cellAdj[cell].push([cell + N, e]);
        cellAdj[cell + N].push([cell, e]);
      }
    }
  }

  const blocked = new Uint8Array(VC * VC);
  const side = new Int8Array(CELLS);
  const queue = new Int16Array(CELLS);

  /** Разбивает клетки разрезом cutPath (массив vid) на стороны 0 (слева/сверху от cell 0) и 1. */
  function splitSides(cutPath) {
    blocked.fill(0);
    for (let i = 0; i + 1 < cutPath.length; i++) blocked[edgeKey(cutPath[i], cutPath[i + 1])] = 1;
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

  return { N, V, VC, CELLS, vid, vx, vy, edgeKey, isBoundary, isInner, vNbrs, cellAdj, side, splitSides };
}

/** Число поворотов ломаной p = [[x,y], ...]. */
export function pathTurns(p) {
  let turns = 0;
  for (let i = 1; i + 1 < p.length; i++) {
    const ax = p[i][0] - p[i - 1][0];
    const ay = p[i][1] - p[i - 1][1];
    const bx = p[i + 1][0] - p[i][0];
    const by = p[i + 1][1] - p[i][1];
    if (ax !== bx || ay !== by) turns++;
  }
  return turns;
}

/** Случайный разрез сверху вниз (start на верхней границе, end на нижней). */
export function randomCut(board, rng, opts = {}) {
  const { N, vid, isInner, vNbrs } = board;
  const starts = [];
  const edgeMargin = opts.edgeMargin ?? (N <= 4 ? 1 : 2);
  for (let x = edgeMargin; x <= N - edgeMargin; x++) starts.push(x);
  const downW = opts.downW ?? 3.0;
  const sideW = opts.sideW ?? 1.15;
  const upW = opts.upW ?? 0.5;
  const minLen = opts.minLen ?? N + 4;

  for (let attempt = 0; attempt < (opts.cutAttempts ?? 500); attempt++) {
    const sx = starts[Math.floor(rng() * starts.length)];
    const path = [vid(sx, 0), vid(sx, 1)];
    const used = new Set(path);
    let success = false;
    for (let step = 0; step < 90; step++) {
      const cur = path[path.length - 1];
      const x = board.vx(cur);
      const y = board.vy(cur);
      if (y === N - 1 && path.length >= minLen && rng() < 0.55) {
        path.push(vid(x, N));
        success = true;
        break;
      }
      const candidates = [];
      const ws = [];
      for (const nb of vNbrs[cur]) {
        if (!isInner[nb] || used.has(nb)) continue;
        const ny = board.vy(nb);
        const w = ny > y ? downW : ny === y ? sideW : upW;
        candidates.push(nb);
        ws.push(w);
      }
      if (candidates.length === 0) break;
      let total = 0;
      for (const w of ws) total += w;
      let r = rng() * total;
      let chosen = candidates[0];
      for (let i = 0; i < candidates.length; i++) {
        r -= ws[i];
        if (r <= 0) {
          chosen = candidates[i];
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

/**
 * Случайный разрез с фиксированными засечками: start (sx,0) → end (ex,N).
 * Возвращает путь из вершин vid или null.
 */
export function randomCutFixed(board, rng, sx, ex, opts = {}) {
  const { N, vid, isInner, vNbrs } = board;
  const downW = opts.downW ?? 3.0;
  const sideW = opts.sideW ?? 1.15;
  const upW = opts.upW ?? 0.5;
  const minLen = opts.minLen ?? 10;
  const endBias = opts.endBias ?? true;
  for (let attempt = 0; attempt < (opts.cutAttempts ?? 600); attempt++) {
    const path = [vid(sx, 0), vid(sx, 1)];
    const used = new Set(path);
    let success = false;
    for (let step = 0; step < 100; step++) {
      const cur = path[path.length - 1];
      const x = board.vx(cur);
      const y = board.vy(cur);
      if (y === N - 1 && x === ex && path.length >= minLen && rng() < 0.55) {
        path.push(vid(ex, N));
        success = true;
        break;
      }
      const candidates = [];
      const ws = [];
      for (const nb of vNbrs[cur]) {
        if (!isInner[nb] || used.has(nb)) continue;
        const nx = board.vx(nb);
        const ny = board.vy(nb);
        let w = ny > y ? downW : ny === y ? sideW : upW;
        if (ny === N - 1) w *= 2.2;
        if (ny === N - 1 && nx !== ex) w *= 0.25;
        if (endBias && ny === y) w *= (nx > x) === (ex > x) ? 1.5 : 0.7;
        candidates.push(nb);
        ws.push(w);
      }
      if (candidates.length === 0) break;
      let total = 0;
      for (const w of ws) total += w;
      let r = rng() * total;
      let chosen = candidates[0];
      for (let i = 0; i < candidates.length; i++) {
        r -= ws[i];
        if (r <= 0) {
          chosen = candidates[i];
          break;
        }
      }
      used.add(chosen);
      path.push(chosen);
    }
    if (!success) continue;
    const { countA, countB } = board.splitSides(path);
    if (countA !== board.CELLS / 2 || countB !== board.CELLS / 2) continue;
    return path;
  }
  return null;
}

/** Раскраска половины «пятнами»: k цветов с заданным количеством клеток counts[color]. */
export function blobColoring(cells, counts, rng, N) {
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

// ---------- Запретные рёбра монолитов ----------
/** block — массив индексов клеток (r*N+c). Возвращает Set ключей запретных рёбер решётки. */
export function blockEdgeSet(board, blocks) {
  const forbidden = new Set();
  const { N, vid, edgeKey } = board;
  for (const block of blocks) {
    const set = new Set(block);
    for (const idx of block) {
      const r = Math.floor(idx / N);
      const c = idx % N;
      if (c + 1 < N && set.has(idx + 1)) forbidden.add(edgeKey(vid(c + 1, r), vid(c + 1, r + 1)));
      if (r + 1 < N && set.has(idx + N)) forbidden.add(edgeKey(vid(c, r + 1), vid(c + 1, r + 1)));
    }
  }
  return forbidden;
}

// ---------- Перебор решений №1: DFS по простым путям (быстрый для 4×4 и 6×6) ----------
/**
 * Ищет до cap простых путей от startV до endV (обе — граничные вершины),
 * не пересекающих forbidden-рёбра и разделяющих поле на равные половины по цветам.
 * Возвращает { found, nodes, aborted }.
 */
export function countSolutions(board, grid, startV, endV, forbidden = new Set(), cap = 2, opts = {}) {
  const { VC, isInner, vNbrs, side, splitSides, edgeKey, CELLS } = board;
  const visited = new Uint8Array(VC);
  const cutPath = [];
  const found = [];
  const counts = new Map();
  for (const ch of grid) counts.set(ch, (counts.get(ch) || 0) + 1);
  const half = new Map();
  for (const [ch, n] of counts) half.set(ch, n / 2);
  const sideCounts = new Map();
  const minVertices = opts.minVertices ?? 4;
  let nodes = 0;
  const maxNodes = opts.maxNodes ?? Infinity;
  let aborted = false;

  function checkPath() {
    const { countA, countB } = splitSides(cutPath);
    if (countA !== CELLS / 2 || countB !== CELLS / 2) return false;
    sideCounts.clear();
    for (let cell = 0; cell < CELLS; cell++) {
      if (side[cell] !== 0) continue;
      const ch = grid[cell];
      const prev = sideCounts.get(ch) || 0;
      if (prev + 1 > half.get(ch)) return false;
      sideCounts.set(ch, prev + 1);
    }
    for (const [ch, need] of half) if ((sideCounts.get(ch) || 0) !== need) return false;
    return true;
  }

  function dfs(cur) {
    if (found.length >= cap || aborted) return;
    if (++nodes > maxNodes) {
      aborted = true;
      return;
    }
    if (cutPath.length >= minVertices && vNbrs[cur].includes(endV) && !visited[endV] && !forbidden.has(edgeKey(cur, endV))) {
      cutPath.push(endV);
      if (checkPath()) found.push(cutPath.slice());
      cutPath.pop();
      if (found.length >= cap) return;
    }
    for (const nb of vNbrs[cur]) {
      if (!isInner[nb] || visited[nb]) continue;
      if (forbidden.has(edgeKey(cur, nb))) continue;
      visited[nb] = 1;
      cutPath.push(nb);
      dfs(nb);
      cutPath.pop();
      visited[nb] = 0;
      if (found.length >= cap || aborted) return;
    }
  }

  cutPath.push(startV);
  visited[startV] = 1;
  for (const first of vNbrs[startV]) {
    if (!isInner[first] || visited[first]) continue;
    if (forbidden.has(edgeKey(startV, first))) continue;
    visited[first] = 1;
    cutPath.push(first);
    dfs(first);
    cutPath.pop();
    visited[first] = 0;
    if (found.length >= cap || aborted) break;
  }
  return { found, nodes, aborted };
}

// ---------- Перебор решений №2: построчный connectivity-DP (точен для 8×8) ----------
/**
 * Считает (до cap) количество разбиений поля на две связные половины равного размера
 * и равного количества каждого цвета, у которых граница — простой разрез от верхней
 * засечки sx до нижней засечки ex (граничные клетки столбца 0 — слева, столбца N-1 — справа).
 *
 * Эквивалентность: разрез ↔ разбиение клеток на L (содержит столбец 0, верхний и нижний
 * префиксы длины sx и ex) и R (содержит столбец N-1), L и R связны, нет «щепки» (в каждом
 * узле 2×2 не чередуются L/R). Такое разбиение однозначно задаёт простой путь разреза
 * по внутренним вершинам от (sx,0) до (ex,N) — и наоборот.
 *
 * opts.blocks — массив монолитов (массивов индексов клеток); клетки одного монолита
 * обязаны попасть в одну половину (эквивалент запрета пересекать внутренние швы).
 * opts.anyNotch — не фиксировать засечки (для отладки/анализа).
 * opts.trace — вернуть до cap решений в виде массива строк L/R.
 */
export function dpCount(grid, N, sx, ex, opts = {}) {
  const CELLS = N * N;
  const cap = opts.cap ?? 2;
  const anyNotch = Boolean(opts.anyNotch);
  const blocks = opts.blocks ?? [];
  if (!anyNotch && (sx < 1 || sx > N - 1 || ex < 1 || ex > N - 1)) return { count: 0, solutions: [] };

  // цвета: индексы по первому вхождению (до 5 цветов: R, Y, T, B, P)
  const colorIdx = new Map();
  const col = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    const ch = grid[i];
    let ci = colorIdx.get(ch);
    if (ci === undefined) {
      ci = colorIdx.size;
      colorIdx.set(ch, ci);
    }
    col[i] = ci;
  }
  if (colorIdx.size > MAX_COLORS) return { count: 0, solutions: [] };
  const total = [0, 0, 0, 0, 0];
  for (let i = 0; i < CELLS; i++) total[col[i]]++;
  if (total.some((n) => n % 2 !== 0)) return { count: 0, solutions: [] };
  const need = total.map((n) => n / 2);

  const suffix = Array.from({ length: N + 1 }, () => [0, 0, 0, 0, 0]);
  for (let r = N - 1; r >= 0; r--) {
    for (let c = 0; c < MAX_COLORS; c++) suffix[r][c] = suffix[r + 1][c];
    for (let c = 0; c < N; c++) suffix[r][col[r * N + c]]++;
  }

  // ограничения монолитов по строкам
  const rowPairs = Array.from({ length: N }, () => []); // [c1,c2] — одинаковые стороны в строке r
  const vertCols = Array.from({ length: N }, () => []); // столбцы c: сторона (r-1,c) === (r,c)
  for (const block of blocks) {
    const set = new Set(block);
    for (const idx of block) {
      const r = Math.floor(idx / N);
      const c = idx % N;
      if (c + 1 < N && set.has(idx + 1)) rowPairs[r].push([c, c + 1]);
      if (r + 1 < N && set.has(idx + N)) vertCols[r + 1].push(c);
    }
  }
  function maskRowOk(r, m) {
    for (const [c1, c2] of rowPairs[r]) if (((m >> c1) & 1) !== ((m >> c2) & 1)) return false;
    return true;
  }
  function vertOk(r, oldMask, newMask) {
    for (const c of vertCols[r]) if (((oldMask >> c) & 1) !== ((newMask >> c) & 1)) return false;
    return true;
  }

  // Кодирование меток компонент: 3 бита на клетку (0..7), начиная с бита 8.
  function encodeLabels(mask, labels) {
    let code = mask;
    for (let c = 0; c < labels.length; c++) code += labels[c] * Math.pow(2, 8 + 3 * c);
    return code;
  }
  // Код количеств: по 6 бит на цвет (0..63), до 5 цветов → 30 бит (безопасно для bitwise-сдвигов).
  function encodeCounts(c) {
    return c[0] + c[1] * 64 + c[2] * 4096 + c[3] * 262144 + c[4] * 16777216;
  }

  let dp = new Map(); // lc -> Map(countCode -> ways)
  function add(map, lc, cc, w) {
    let m = map.get(lc);
    if (!m) {
      m = new Map();
      map.set(lc, m);
    }
    const prev = m.get(cc) || 0;
    const nw = Math.min(cap, prev + w);
    if (nw !== prev) m.set(cc, nw);
  }

  // Верхняя строка: префикс длины k (k = sx)
  const kFrom = anyNotch ? 1 : sx;
  const kTo = anyNotch ? N - 1 : sx;
  for (let k = kFrom; k <= kTo; k++) {
    const mask = (1 << k) - 1;
    if (!maskRowOk(0, mask)) continue;
    const cnt = [0, 0, 0, 0, 0];
    for (let c = 0; c < k; c++) cnt[col[c]]++;
    let ok = true;
    for (let x = 0; x < MAX_COLORS; x++) if (cnt[x] > need[x] || need[x] - cnt[x] > suffix[1][x]) ok = false;
    if (!ok) continue;
    add(dp, encodeLabels(mask, new Int8Array(N)), encodeCounts(cnt), 1);
  }

  const transCache = new Map();
  const parent = new Int8Array(2 * N);
  function find(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  function union(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }

  function transition(lc, oldMask, newMask, newMaskSide) {
    const oldLabels = new Int8Array(N);
    let tmp = (lc - oldMask) / 256;
    for (let c = 0; c < N; c++) {
      oldLabels[c] = Math.floor(tmp % 8);
      tmp = Math.floor(tmp / 8);
    }
    for (let i = 0; i < 2 * N; i++) parent[i] = i;
    const firstOf = new Map();
    for (let c = 0; c < N; c++) {
      const sd = (oldMask >> c) & 1;
      const key = sd * 8 + oldLabels[c];
      if (firstOf.has(key)) union(c, firstOf.get(key));
      else firstOf.set(key, c);
    }
    for (let c = 0; c + 1 < N; c++) if (newMaskSide[c] === newMaskSide[c + 1]) union(N + c, N + c + 1);
    for (let c = 0; c < N; c++) if (((oldMask >> c) & 1) === newMaskSide[c]) union(c, N + c);
    const rootsWithNew = new Set();
    for (let c = 0; c < N; c++) rootsWithNew.add(find(N + c));
    for (const [, first] of firstOf) if (!rootsWithNew.has(find(first))) return null;
    for (let c = 0; c + 1 < N; c++) {
      const a = (oldMask >> c) & 1;
      const b = (oldMask >> (c + 1)) & 1;
      const d = newMaskSide[c];
      const e = newMaskSide[c + 1];
      if (a === e && b === d && a !== b) return null;
    }
    const mapL = new Map();
    const mapR = new Map();
    let nl = 0;
    let nr = 0;
    const labels = new Int8Array(N);
    for (let c = 0; c < N; c++) {
      const root = find(N + c);
      if (newMaskSide[c] === 1) {
        if (!mapL.has(root)) mapL.set(root, nl++);
        labels[c] = mapL.get(root);
      } else {
        if (!mapR.has(root)) mapR.set(root, nr++);
        labels[c] = mapR.get(root);
      }
    }
    return encodeLabels(newMask, labels);
  }

  const sideBuf = new Uint8Array(N);
  for (let r = 1; r < N; r++) {
    const next = new Map();
    const rowColors = col.subarray(r * N, (r + 1) * N);
    const rowMasks = [];
    for (let m = 0; m < 1 << N; m++) {
      if ((m & 1) === 0 || (m & (1 << (N - 1))) !== 0) continue;
      if (r === N - 1 && !anyNotch && m !== (1 << ex) - 1) continue;
      if (!maskRowOk(r, m)) continue;
      rowMasks.push(m);
    }
    for (const [lc, cmap] of dp) {
      const oldMask = lc % 256;
      for (const newMask of rowMasks) {
        if (!vertOk(r, oldMask, newMask)) continue;
        const cacheKey = lc * 256 + newMask;
        let res = transCache.get(cacheKey);
        if (res === undefined) {
          for (let c = 0; c < N; c++) sideBuf[c] = (newMask >> c) & 1;
          const t = transition(lc, oldMask, newMask, sideBuf);
          if (t === null) {
            transCache.set(cacheKey, 0);
            continue;
          }
          res = t;
          transCache.set(cacheKey, res);
        }
        if (res === 0) continue;
        const dc = [0, 0, 0, 0, 0];
        for (let c = 0; c < N; c++) {
          if ((newMask >> c) & 1) {
            const cc = rowColors[c];
            if (cc < MAX_COLORS) dc[cc]++;
          }
        }
        for (const [ccode, ways] of cmap) {
          const c0 = (ccode & 63) + dc[0];
          const c1 = ((ccode >> 6) & 63) + dc[1];
          const c2 = ((ccode >> 12) & 63) + dc[2];
          const c3 = ((ccode >> 18) & 63) + dc[3];
          const c4 = ((ccode >> 24) & 63) + dc[4];
          if (c0 > need[0] || c1 > need[1] || c2 > need[2] || c3 > need[3] || c4 > need[4]) continue;
          if (
            need[0] - c0 > suffix[r + 1][0] ||
            need[1] - c1 > suffix[r + 1][1] ||
            need[2] - c2 > suffix[r + 1][2] ||
            need[3] - c3 > suffix[r + 1][3] ||
            need[4] - c4 > suffix[r + 1][4]
          )
            continue;
          add(next, res, encodeCounts([c0, c1, c2, c3, c4]), ways);
        }
      }
    }
    dp = next;
  }

  const targetCode = encodeCounts(need);
  let count = 0;
  for (const [lc, cmap] of dp) {
    const w = cmap.get(targetCode);
    if (!w) continue;
    const mask = lc % 256;
    let tmp = (lc - mask) / 256;
    let single = true;
    for (let c = 0; c < N; c++) {
      if (Math.floor(tmp % 8) !== 0) {
        single = false;
        break;
      }
      tmp = Math.floor(tmp / 8);
    }
    if (single) count = Math.min(cap, count + w);
  }
  return { count };
}

// ---------- Канонический ключ уровня (для поиска дублей/зеркал) ----------
export function transformRows(rows, t) {
  const N = rows.length;
  const out = [];
  for (let r = 0; r < N; r++) {
    let s = '';
    for (let c = 0; c < N; c++) {
      let rr;
      let cc;
      switch (t) {
        case 0: rr = r; cc = c; break;
        case 1: rr = c; cc = N - 1 - r; break;
        case 2: rr = N - 1 - r; cc = N - 1 - c; break;
        case 3: rr = N - 1 - c; cc = r; break;
        case 4: rr = r; cc = N - 1 - c; break;
        case 5: rr = N - 1 - r; cc = c; break;
        case 6: rr = c; cc = r; break;
        default: rr = N - 1 - c; cc = N - 1 - r; break;
      }
      s += rows[rr][cc];
    }
    out.push(s);
  }
  return out;
}

/** Канонический вид поля: минимум по 8 симметриям квадрата и переименованию цветов. */
export function canonicalGrid(rows, { relabel = true } = {}) {
  let best = null;
  for (let t = 0; t < 8; t++) {
    const g = transformRows(rows, t).join('');
    let s;
    if (relabel) {
      const map = new Map();
      s = '';
      for (const ch of g) {
        if (!map.has(ch)) map.set(ch, String.fromCharCode(65 + map.size));
        s += map.get(ch);
      }
    } else s = g;
    if (best === null || s < best) best = s;
  }
  return best;
}
