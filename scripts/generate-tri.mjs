// Генератор уровней режима «Натрое» (mode: 'tri') → src/data/levels-tri.json
//
// «Натрое»: на поле две пары засечек (линия 1 и линия 2). Игрок ведёт обе линии по рёбрам
// сетки; линии не пересекаются и не делят общие узлы. Вместе они разрезают поле на 3 связные
// области; в каждой области каждого цвета должно быть поровну (1/3 от общего числа).
//
// Как устроен перебор (точный, не эвристика):
//  1. Для каждой пары засечек перечисляются ВСЕ простые пути по внутренним узлам решётки
//     (для 6×6 между парой засечек это ~4–9 тысяч путей — доли секунды).
//  2. Путь может участвовать в решении, только если одна из его сторон — ровно треть поля
//     (N²/3 клеток): тогда он «отрезает» одну область. Такие пути называем третьими.
//  3. Для раскраски треть пути «сбалансирован», если в его области ровно по 1/3 каждого цвета.
//  4. Решение = пара (путь линии 1, путь линии 2) без общих узлов и с непересекающимися
//     областями; корректность каждой пары дополнительно проверяется BFS по трём областям.
//  5. Раскраска строится так, чтобы выбранная пара путей была решением; уровень принимается,
//     только если решение РОВНО ОДНО (meta.solutions === 1) и он не дублирует уже собранные
//     (канонический ключ: строки поля + две линии с точностью до порядка и направления).
//
// Состав файла:
//  • id 1001–1006 — первые 6 демо-уровней: сохраняются из текущего levels-tri.json без изменений;
//  • id 1007–1056 — 50 новых уровней 6×6 (2, 3 и 4 цвета), генерируются детерминированно
//    (seed) по плану: 20 разных конфигураций засечек (полосы, диагонали, угловые и встречные
//    разрезы) × распределения цветов; затем сортируются по сложности (meta/difficulty).
//
// Запуск: node scripts/generate-tri.mjs [--seed 20261229]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../src/data/levels-tri.json');
const BASE_MAX_ID = 1006;
const BASE_COUNT = 6;
const NEW_COUNT = 50;

const args = process.argv.slice(2);
const seedArg = args.indexOf('--seed');
let seed = seedArg >= 0 ? Number(args[seedArg + 1]) >>> 0 : 20261229;
function rng() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (k) => Math.floor(rng() * k);
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function popcount(x) {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Перечисляет все простые пути start → end: концы на границе, промежуточные узлы строго внутри. */
function enumeratePaths(n, start, end) {
  const W = n + 1;
  const isBoundary = (x, y) => x === 0 || x === n || y === 0 || y === n;
  const vIdx = (x, y) => y * W + x;
  const used = new Uint8Array(W * W);
  const paths = [];
  const cur = [[start[0], start[1]]];
  const hEdgeCount = n * (n + 1);
  const edgeId = (ax, ay, bx, by) => {
    if (ay === by) return ay * n + Math.min(ax, bx);
    return hEdgeCount + ax * n + Math.min(ay, by);
  };
  const N = n * n;
  const side = new Int8Array(N);
  const queue = new Int32Array(N);
  const blocked = new Uint8Array(hEdgeCount + n * (n + 1));

  const computeSide = (pts) => {
    blocked.fill(0);
    for (let i = 0; i + 1 < pts.length; i++) blocked[edgeId(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])] = 1;
    side.fill(-1);
    let head = 0;
    let tail = 0;
    side[0] = 0;
    queue[tail++] = 0;
    while (head < tail) {
      const cell = queue[head++];
      const r = Math.floor(cell / n);
      const c = cell % n;
      // сосед справа: вертикальное ребро (c+1, r)-(c+1, r+1)
      if (c + 1 < n && side[cell + 1] === -1 && !blocked[edgeId(c + 1, r, c + 1, r + 1)]) {
        side[cell + 1] = 0;
        queue[tail++] = cell + 1;
      }
      // сосед слева: вертикальное ребро (c, r)-(c, r+1)
      if (c - 1 >= 0 && side[cell - 1] === -1 && !blocked[edgeId(c, r, c, r + 1)]) {
        side[cell - 1] = 0;
        queue[tail++] = cell - 1;
      }
      // сосед снизу: горизонтальное ребро (c, r+1)-(c+1, r+1)
      if (r + 1 < n && side[cell + n] === -1 && !blocked[edgeId(c, r + 1, c + 1, r + 1)]) {
        side[cell + n] = 0;
        queue[tail++] = cell + n;
      }
      // сосед сверху: горизонтальное ребро (c, r)-(c+1, r)
      if (r - 1 >= 0 && side[cell - n] === -1 && !blocked[edgeId(c, r, c + 1, r)]) {
        side[cell - n] = 0;
        queue[tail++] = cell - n;
      }
    }
    let lo = 0;
    let hi = 0;
    let size0 = 0;
    for (let i = 0; i < N; i++) {
      if (side[i] === 0) {
        size0++;
        if (i < 32) lo |= 1 << i;
        else hi |= 1 << (i - 32);
      }
    }
    return { lo, hi, size0 };
  };

  const dfs = (x, y, vmask) => {
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx > n || ny < 0 || ny > n) continue;
      if (nx === end[0] && ny === end[1]) {
        cur.push([nx, ny]);
        const pts = cur.map((p) => [p[0], p[1]]);
        const info = computeSide(pts);
        paths.push({ pts, vmask, ...info });
        cur.pop();
        continue;
      }
      if (isBoundary(nx, ny)) continue;
      const k = vIdx(nx, ny);
      if (used[k]) continue;
      used[k] = 1;
      cur.push([nx, ny]);
      const bit = 1 << ((ny - 1) * (n - 1) + (nx - 1));
      dfs(nx, ny, vmask | bit);
      cur.pop();
      used[k] = 0;
    }
  };
  used[vIdx(start[0], start[1])] = 1;
  dfs(start[0], start[1], 0);
  used[vIdx(start[0], start[1])] = 0;
  return paths;
}

/** BFS по клеткам с двумя разрезами (по маскам сторон sideA/sideB): список областей (lo, hi, size). */
function regionsOfTwoCuts(n, aLo, aHi, bLo, bHi) {
  const N = n * n;
  const comp = new Int8Array(N).fill(-1);
  const bit = (lo, hi, i) => (i < 32 ? (lo >>> i) & 1 : (hi >>> (i - 32)) & 1);
  const regions = [];
  for (let s = 0; s < N; s++) {
    if (comp[s] !== -1) continue;
    const id = regions.length;
    let lo = 0;
    let hi = 0;
    const q = [s];
    comp[s] = id;
    for (let h = 0; h < q.length; h++) {
      const cell = q[h];
      const r = Math.floor(cell / n);
      const c = cell % n;
      if (cell < 32) lo |= 1 << cell;
      else hi |= 1 << (cell - 32);
      const tryCell = (nc, nr) => {
        if (nc < 0 || nc >= n || nr < 0 || nr >= n) return;
        const k = nr * n + nc;
        if (comp[k] !== -1) return;
        const sa = bit(aLo, aHi, cell) !== bit(aLo, aHi, k);
        const sb = bit(bLo, bHi, cell) !== bit(bLo, bHi, k);
        if (sa || sb) return; // между клетками проходит разрез
        comp[k] = id;
        q.push(k);
      };
      tryCell(c + 1, r);
      tryCell(c - 1, r);
      tryCell(c, r + 1);
      tryCell(c, r - 1);
    }
    regions.push({ lo, hi, size: q.length });
  }
  return regions;
}

function cellsOfMask(n, lo, hi) {
  const out = [];
  for (let i = 0; i < n * n; i++) {
    if (i < 32 ? (lo >>> i) & 1 : (hi >>> (i - 32)) & 1) out.push(i);
  }
  return out;
}

/** Число поворотов линии (смена направления между соседними отрезками). */
function turnsOf(pts) {
  let turns = 0;
  for (let i = 2; i < pts.length; i++) {
    const d1x = pts[i - 1][0] - pts[i - 2][0];
    const d1y = pts[i - 1][1] - pts[i - 2][1];
    const d2x = pts[i][0] - pts[i - 1][0];
    const d2y = pts[i][1] - pts[i - 1][1];
    if (d1x !== d2x || d1y !== d2y) turns++;
  }
  return turns;
}

// ------------------------------------------------------------------
// Конфигурации засечек 6×6 (20 штук): полосы, диагонали, угловые и встречные разрезы.
// Найдены полным перебором пар засечек: у каждой есть несколько допустимых пар
// непересекающихся третьих путей (pool > 0).
// ------------------------------------------------------------------
const CONFIGS_6 = [
  { type: 'diag-bt', a: { start: [2, 0], end: [3, 6] }, b: { start: [3, 0], end: [4, 6] } },
  { type: 'vert', a: { start: [2, 0], end: [2, 6] }, b: { start: [4, 0], end: [4, 6] } },
  { type: 'horiz', a: { start: [0, 2], end: [6, 2] }, b: { start: [0, 4], end: [6, 4] } },
  { type: 'diag-lr', a: { start: [0, 2], end: [6, 3] }, b: { start: [0, 3], end: [6, 4] } },
  { type: 'corner-br-lr', a: { start: [1, 0], end: [6, 3] }, b: { start: [0, 3], end: [6, 4] } },
  { type: 'corner-bt-br', a: { start: [2, 0], end: [3, 6] }, b: { start: [3, 0], end: [6, 5] } },
  { type: 'corner-bl-bt', a: { start: [3, 0], end: [0, 5] }, b: { start: [4, 0], end: [3, 6] } },
  { type: 'corner-bt-rt', a: { start: [3, 0], end: [2, 6] }, b: { start: [6, 1], end: [3, 6] } },
  { type: 'corner-bt-lt', a: { start: [3, 0], end: [4, 6] }, b: { start: [0, 1], end: [3, 6] } },
  { type: 'corner-bl-lr', a: { start: [5, 0], end: [0, 3] }, b: { start: [6, 3], end: [0, 4] } },
  { type: 'corner-lr-lt', a: { start: [0, 2], end: [6, 3] }, b: { start: [0, 3], end: [5, 6] } },
  { type: 'corner-lr-rt', a: { start: [6, 2], end: [0, 3] }, b: { start: [6, 3], end: [1, 6] } },
  { type: 'cut-br', a: { start: [1, 0], end: [6, 5] }, b: { start: [2, 0], end: [6, 4] } },
  { type: 'cut-bl', a: { start: [4, 0], end: [0, 4] }, b: { start: [5, 0], end: [0, 5] } },
  { type: 'cut-lt', a: { start: [0, 1], end: [5, 6] }, b: { start: [0, 2], end: [4, 6] } },
  { type: 'cut-rt', a: { start: [6, 1], end: [1, 6] }, b: { start: [6, 2], end: [2, 6] } },
  { type: 'opp-br-lt', a: { start: [1, 0], end: [6, 5] }, b: { start: [0, 2], end: [4, 6] } },
  { type: 'opp-bl-rt', a: { start: [4, 0], end: [0, 4] }, b: { start: [6, 1], end: [1, 6] } },
  { type: 'slant-bt', a: { start: [1, 0], end: [3, 6] }, b: { start: [4, 0], end: [4, 6] } },
  { type: 'slant2-bt', a: { start: [1, 0], end: [4, 6] }, b: { start: [2, 0], end: [5, 6] } },
];

// План раскраски 50 новых уровней: по мере роста номера — больше цветов и «неровные» доли.
function buildPlan() {
  const plan = [];
  const twoColors = [
    { colors: ['T', 'R'], dist: [6, 6] },
    { colors: ['Y', 'B'], dist: [6, 6] },
    { colors: ['R', 'T'], dist: [7, 5] },
    { colors: ['T', 'B'], dist: [7, 5] },
  ];
  const threeUniform = [
    { colors: ['R', 'Y', 'T'], dist: [4, 4, 4] },
    { colors: ['R', 'Y', 'T'], dist: [4, 4, 4] },
    { colors: ['R', 'Y', 'B'], dist: [4, 4, 4] },
    { colors: ['Y', 'T', 'B'], dist: [4, 4, 4] },
  ];
  const threeSkew = [
    { colors: ['R', 'Y', 'T'], dist: [5, 4, 3] },
    { colors: ['R', 'Y', 'T'], dist: [5, 5, 2] },
    { colors: ['R', 'Y', 'B'], dist: [5, 4, 3] },
    { colors: ['Y', 'T', 'B'], dist: [4, 5, 3] },
    { colors: ['R', 'T', 'B'], dist: [5, 4, 3] },
  ];
  const fourUniform = [{ colors: ['R', 'Y', 'T', 'B'], dist: [3, 3, 3, 3] }];
  const fourSkew = [
    { colors: ['R', 'Y', 'T', 'B'], dist: [4, 3, 3, 2] },
    { colors: ['R', 'Y', 'T', 'B'], dist: [4, 4, 2, 2] },
    { colors: ['R', 'Y', 'T', 'B'], dist: [5, 3, 2, 2] },
  ];
  for (let s = 0; s < NEW_COUNT; s++) {
    let set;
    if (s < 8) set = twoColors[s % twoColors.length];
    else if (s < 22) set = threeUniform[s % threeUniform.length];
    else if (s < 38) set = threeSkew[s % threeSkew.length];
    else if (s < 45) set = fourUniform[0];
    else set = fourSkew[(s - 45) % fourSkew.length];
    plan.push(set);
  }
  return plan;
}

function pairSig(cut) {
  const fwd = JSON.stringify(cut.start) + '>' + JSON.stringify(cut.solution);
  const revSol = [...cut.solution].reverse();
  const rev = JSON.stringify(cut.end) + '>' + JSON.stringify(revSol);
  return fwd < rev ? fwd : rev;
}
/** Канонический ключ уровня: поле + две линии (без учёта порядка линий и направления). */
function canonicalKey(level) {
  const sigs = level.cuts.map(pairSig).sort();
  return level.rows.join('/') + '|' + sigs.join('|');
}

// ------------------------------------------------------------------
// 1) Сохраняем первые 6 уровней без изменений
// ------------------------------------------------------------------
const prevFile = JSON.parse(fs.readFileSync(OUT, 'utf8'));
const baseLevels = prevFile.levels.filter((l) => l.id >= 1001 && l.id <= BASE_MAX_ID).map((l) => JSON.parse(JSON.stringify(l)));
if (baseLevels.length !== BASE_COUNT) {
  console.error(`Ожидались базовые уровни 1001–${BASE_MAX_ID} (${BASE_COUNT} шт.) в ${OUT}; найден ${baseLevels.length}`);
  process.exit(1);
}
baseLevels.sort((a, b) => a.id - b.id);

const usedCanonical = new Set();
const usedRows = new Map(); // rowsKey -> id
for (const l of baseLevels) {
  usedCanonical.add(canonicalKey(l));
  usedRows.set(l.rows.join('/'), l.id);
}

// ------------------------------------------------------------------
// 2) Готовим конфигурации: третьи пути один раз на конфигурацию
// ------------------------------------------------------------------
const n = 6;
const N = n * n;
const m = N / 3;
const allLo = 0xffffffff;
const allHi = (1 << (N - 32)) - 1;

console.log('Конфигурации засечек 6×6:');
const cfgs = CONFIGS_6.map((cfg, index) => {
  const P1 = enumeratePaths(n, cfg.a.start, cfg.a.end);
  const P2 = enumeratePaths(n, cfg.b.start, cfg.b.end);
  const third = (paths) => {
    const out = [];
    for (const p of paths) {
      if (p.size0 === m) out.push({ ...p, earLo: p.lo, earHi: p.hi });
      else if (N - p.size0 === m) out.push({ ...p, earLo: allLo & ~p.lo, earHi: allHi & ~p.hi });
    }
    return out;
  };
  const third1 = third(P1);
  const third2 = third(P2);
  const pool = [];
  for (const a of third1) {
    for (const b of third2) {
      if (a.vmask & b.vmask) continue;
      if (a.earLo & b.earLo || a.earHi & b.earHi) continue;
      const regs = regionsOfTwoCuts(n, a.lo, a.hi, b.lo, b.hi);
      if (regs.length !== 3 || !regs.every((r) => r.size === m)) continue;
      pool.push({ a, b, regs });
    }
  }
  console.log(`  [${index}] ${cfg.type}: путей ${P1.length}/${P2.length}, третьих ${third1.length}/${third2.length}, допустимых пар ${pool.length}`);
  if (!pool.length) {
    console.error(`Конфигурация ${cfg.type} не имеет допустимых пар!`);
    process.exit(1);
  }
  return { cfg, index, third1, third2, pool };
});

// ------------------------------------------------------------------
// 3) Генерация 50 новых уровней по плану (конфигурации перемешиваются детерминированно)
// ------------------------------------------------------------------
const plan = buildPlan();
const cfgOrder = shuffle(cfgs.map((c) => c.index));
const rows = []; // кандидаты с сырой оценкой
let attemptsTotal = 0;

function generateOne(cfg, colorSet) {
  const { third1, third2, pool, cfg: cc } = cfg;
  const colors = colorSet.colors;
  const dist = colorSet.dist;
  const k = colors.length;
  const maxAttempts = 4000;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    attemptsTotal++;
    const seedPair = pool[randInt(pool.length)];
    const { a: A, b: B, regs: regions } = seedPair;
    const cellColor = new Array(N).fill(-1);
    for (const reg of regions) {
      const cells = shuffle(cellsOfMask(n, reg.lo, reg.hi).slice());
      let at = 0;
      for (let ci = 0; ci < k; ci++) {
        for (let t = 0; t < dist[ci]; t++) cellColor[cells[at++]] = ci;
      }
    }
    const cLo = new Array(k).fill(0);
    const cHi = new Array(k).fill(0);
    for (let i = 0; i < N; i++) {
      const ci = cellColor[i];
      if (i < 32) cLo[ci] |= 1 << i;
      else cHi[ci] |= 1 << (i - 32);
    }
    const isBalanced = (lo, hi) => {
      for (let ci = 0; ci < k; ci++) {
        if (popcount(lo & cLo[ci]) + popcount(hi & cHi[ci]) !== dist[ci]) return false;
      }
      return true;
    };
    const rowKey = (() => {
      let s = '';
      for (let r = 0; r < n; r++) {
        if (r) s += '/';
        for (let c = 0; c < n; c++) s += colors[cellColor[r * n + c]];
      }
      return s;
    })();
    if (usedRows.has(rowKey)) continue;
    // точный подсчёт решений
    const A_bal = third1.filter((p) => isBalanced(p.earLo, p.earHi));
    const B_bal = third2.filter((p) => isBalanced(p.earLo, p.earHi));
    let count = 0;
    let solA = null;
    let solB = null;
    outer: for (const a of A_bal) {
      for (const b of B_bal) {
        if (a.vmask & b.vmask) continue;
        if (a.earLo & b.earLo || a.earHi & b.earHi) continue;
        const regs = regionsOfTwoCuts(n, a.lo, a.hi, b.lo, b.hi);
        if (regs.length !== 3) continue;
        if (!regs.every((r) => r.size === m && isBalanced(r.lo, r.hi))) continue;
        count++;
        solA = a;
        solB = b;
        if (count > 1) break outer;
      }
    }
    if (count !== 1) continue;
    const level = {
      id: 0,
      mode: 'tri',
      size: n,
      colors: colors.slice(),
      rows: rowKey.split('/'),
      start: cc.a.start.slice(),
      end: cc.a.end.slice(),
      solution: solA.pts.map((p) => p.slice()),
      cuts: [
        { start: cc.a.start.slice(), end: cc.a.end.slice(), solution: solA.pts.map((p) => p.slice()) },
        { start: cc.b.start.slice(), end: cc.b.end.slice(), solution: solB.pts.map((p) => p.slice()) },
      ],
    };
    const ckey = canonicalKey(level);
    if (usedCanonical.has(ckey)) continue;
    usedCanonical.add(ckey);
    usedRows.set(rowKey, 0);
    const paths = [level.cuts[0].solution, level.cuts[1].solution];
    const lengths = paths.map((p) => p.length - 1);
    const turns = paths.map(turnsOf);
    const straight = turns.filter((t) => t === 0).length;
    const uniform = dist.every((d) => d === dist[0]);
    // сырая оценка сложности: цвета, длины, повороты, «ровность» долей
    let raw = 0;
    raw += colors.length === 2 ? -0.9 : colors.length === 4 ? 0.9 : 0;
    raw += uniform ? 0 : 0.35;
    raw += (lengths[0] + lengths[1] - 14) * 0.06;
    raw += (turns[0] + turns[1] - 4) * 0.05;
    raw -= straight * 0.25;
    rows.push({
      level,
      raw,
      third: Object.fromEntries(colors.map((ch, ci) => [ch, dist[ci]])),
      lengths,
      turns,
      notchType: cc.type,
      cfgIndex: cfg.index,
      attempt: attempt + 1,
    });
    return true;
  }
  return false;
}

const started = Date.now();
for (let s = 0; s < NEW_COUNT; s++) {
  const cfg = cfgs[cfgOrder[s % cfgs.length]];
  const ok = generateOne(cfg, plan[s]);
  if (!ok) {
    console.error(`Не удалось сгенерировать уровень для слота ${s} (${cfg.cfg.type})`);
    process.exit(1);
  }
}
console.log(`Сгенерировано ${rows.length} кандидатов за ${Date.now() - started} мс (попыток: ${attemptsTotal})`);

// ------------------------------------------------------------------
// 4) Сложность: линейно растягиваем сырую оценку в диапазон 4.0 … 7.2 и сортируем
// ------------------------------------------------------------------
const raws = rows.map((r) => r.raw);
const minRaw = Math.min(...raws);
const maxRaw = Math.max(...raws);
for (const r of rows) {
  const norm = maxRaw > minRaw ? (r.raw - minRaw) / (maxRaw - minRaw) : 0.5;
  r.difficulty = Math.round((4.0 + norm * 3.2) * 10) / 10;
}
rows.sort((a, b) => a.difficulty - b.difficulty || a.raw - b.raw || a.cfgIndex - b.cfgIndex || a.level.rows.join('').localeCompare(b.level.rows.join('')));

const newLevels = rows.map((r, i) => {
  const lvl = { ...r.level, id: BASE_MAX_ID + 1 + i, difficulty: r.difficulty };
  lvl.meta = {
    solutions: 1,
    parts: 3,
    third: r.third,
    pathLengths: r.lengths,
    turns: r.turns,
    notchType: r.notchType,
  };
  return lvl;
});
// Ставим difficulty в верхнеуровневом поле перед meta для читаемости JSON
const orderedNew = newLevels.map((l) => {
  const { id, mode, size, colors, rows: rr, start, end, solution, cuts, difficulty, meta } = l;
  return { id, mode, size, colors, rows: rr, start, end, solution, cuts, difficulty, meta };
});
void n;

const out = {
  version: 1,
  kind: 'tri',
  generatedAt: new Date().toISOString(),
  description: '«Натрое»: две непересекающиеся линии делят поле на три части; в каждой части каждого цвета поровну (1/3).',
  levels: [...baseLevels, ...orderedNew],
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n', 'utf8');

console.log(`\nЗаписано ${out.levels.length} уровней → ${path.relative(path.resolve(__dirname, '..'), OUT)}`);
console.log('  id 1001–1006: базовые демо-уровни (не изменялись)');
const byColors = {};
for (const l of orderedNew) byColors[l.colors.length] = (byColors[l.colors.length] ?? 0) + 1;
const byType = {};
for (const l of orderedNew) byType[l.meta.notchType] = (byType[l.meta.notchType] ?? 0) + 1;
console.log(`  новые 1007–${BASE_MAX_ID + NEW_COUNT}: по цветам ${JSON.stringify(byColors)}; конфигураций засечек: ${Object.keys(byType).length}`);
console.log(`  сложность: ${orderedNew[0].difficulty} … ${orderedNew[orderedNew.length - 1].difficulty}`);
for (const l of orderedNew) {
  console.log(`  #${l.id} сложн.=${l.difficulty} цветов=${l.colors.length} ${l.meta.notchType} длины=${l.meta.pathLengths.join('+')} повороты=${l.meta.turns.join('+')}`);
}
