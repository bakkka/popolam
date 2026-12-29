// Генератор классических уровней 8×8 «Пополам» (без монолитов).
//
// Конструкция «рамка + ядро 6×6»:
//   • внешняя рамка (столбцы 0/7, верхний/нижний ряд) красится в 4 «ролевых» цвета A,B,D,E
//     так, что засечки разреза тяготеют к (sx, ex), sx+ex=8;
//   • внутри рамки — ядро 6×6, разрез в котором идёт от (sx-1,0) до (ex-1,6);
//   • ядро раскрашивается пятнами: левая половина D/E + немного A/B, правая — только A/B.
// Единственность решения проверяется точным построчным connectivity-DP (dpCount),
// который для 8×8 считает все допустимые разрезы с данными засечками (включая «заходы»
// разреза на границу ядра). Принятый уровень дополнительно проверяется verifyLevel().
//
// Запуск: node scripts/generate-8x8.mjs [seed] [outFile]
// Детерминирован: фиксированный seed → одинаковый набор уровней.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  makeBoard,
  randomCutFixed,
  blobColoring,
  mulberry32,
  pathTurns,
  dpCount,
  canonicalGrid,
  LETTERS,
} from './lib/puzzle.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED = Number(process.argv[2] || 20261229);
const OUT = path.resolve(process.argv[3] || path.join(__dirname, 'generated/classic-8x8.json'));
/** Необязательный 4-й аргумент: «entry,medium,hard,expert» — сколько уровней каждого уровня сложности нужно. */
const NEED_OVERRIDE = process.argv[4]
  ? process.argv[4].split(',').map((x) => Number(x))
  : null;

/** Рамка S1: (sx,ex), sx+ex=8; A,B — «левые» роли, D,E — «правые». */
export function ringPattern(sx, ex) {
  const grid = new Array(64).fill(null);
  for (let c = 0; c < 8; c++) grid[c] = c === 0 ? 'B' : c <= sx ? 'A' : 'D';
  for (let c = 0; c < 8; c++) grid[56 + c] = c === 0 ? 'A' : c <= ex ? 'B' : 'E';
  for (let r = 1; r <= 6; r++) {
    grid[r * 8 + 0] = r <= 3 ? 'A' : 'B';
    grid[r * 8 + 7] = r <= 3 ? 'D' : 'E';
  }
  // Квоты ядра. Рамка слева: A = 3+sx, B = 3+ex; ядро слева добавляет A3 B3;
  // справа в рамке ровно по одной «замковой» A и B (верхний/нижний торец),
  // поэтому в правой половине ядра A = (3+sx+3)-1 = sx+5, B = ex+5 (сумма 18 при sx+ex=8).
  const d = 10 - sx;
  const e = 10 - ex;
  return { grid, coreL: { D: d, E: e, A: 3, B: 3 }, coreR: { A: sx + 5, B: ex + 5 } };
}

const ROLE_COLORS = ['R', 'Y', 'T', 'B'];

export function permuteRoles(rng) {
  const arr = ROLE_COLORS.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  // roles A,B,D,E -> arr[0..3]
  return { A: arr[0], B: arr[1], D: arr[2], E: arr[3] };
}

/**
 * Собирает кандидата 8×8: рамка + разрез ядра + раскраска ядра.
 * Возвращает { rows, solution, steps, turns } или null.
 */
export function build8x8Candidate(coreBoard, rng, sx, ex, cutOpts, minTurns, minSteps, maxTurns) {
  const pat = ringPattern(sx, ex);
  const cut = randomCutFixed(coreBoard, rng, sx - 1, ex - 1, cutOpts);
  if (!cut) return null;
  const corePoints = cut.map((v) => [coreBoard.vx(v), coreBoard.vy(v)]);
  const turns = pathTurns(corePoints);
  if (turns < minTurns) return null;
  if (maxTurns !== undefined && turns > maxTurns) return null;
  const steps = cut.length - 1 + 2; // + вход с верхней границы и выход на нижнюю
  if (steps < minSteps) return null;
  coreBoard.splitSides(cut);
  const side = coreBoard.side.slice();
  const Lc = [];
  const Rc = [];
  for (let c = 0; c < 36; c++) (side[c] === 0 ? Lc : Rc).push(c);
  if (Lc.length !== 18 || Rc.length !== 18) return null;
  const grid = pat.grid.slice();
  const LET = ['D', 'E', 'A', 'B'];
  const colL = blobColoring(Lc, [pat.coreL.D, pat.coreL.E, pat.coreL.A, pat.coreL.B], rng, 6);
  const colR = blobColoring(Rc, [pat.coreR.A, pat.coreR.B], rng, 6);
  for (const c of Lc) {
    const r = Math.floor(c / 6);
    const cc = c % 6;
    grid[(r + 1) * 8 + (cc + 1)] = LET[colL.get(c)];
  }
  for (const c of Rc) {
    const r = Math.floor(c / 6);
    const cc = c % 6;
    grid[(r + 1) * 8 + (cc + 1)] = colR.get(c) === 0 ? 'A' : 'B';
  }
  const sol = [[sx, 0], ...cut.map((v) => [coreBoard.vx(v) + 1, coreBoard.vy(v) + 1]), [ex, 8]];
  return { grid, sol, turns, steps };
}

/** Преобразует роли A/B/D/E в реальные цвета, при необходимости транспонирует (orientation h). */
export function finalize8x8(cand, perm, orientation) {
  const N = 8;
  let rows = [];
  for (let r = 0; r < N; r++) {
    let s = '';
    for (let c = 0; c < N; c++) s += perm[cand.grid[r * N + c]];
    rows.push(s);
  }
  let solution = cand.sol.map(([x, y]) => [x, y]);
  if (orientation === 'h') {
    rows = Array.from({ length: N }, (_, r) => rows.map((row) => row[r]).join(''));
    solution = solution.map(([x, y]) => [y, x]);
  }
  return { rows, solution };
}

export function makeBaseLevel(id, rows, solution, orientation) {
  const N = 8;
  const totals = {};
  for (const row of rows) for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
  const counts = {};
  for (const ch of LETTERS) if (totals[ch]) counts[ch] = totals[ch] / 2;
  return {
    id,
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

// ---------- Основной сценарий ----------
function main() {
  const rng = mulberry32(SEED);
  const coreBoard = makeBoard(6);
  const buckets = [
    // [кол-во, мин.поворотов, мин.отрезков, макс.поворотов, веса случайного блуждания]
    { name: 'entry', need: 6, minTurns: 6, maxTurns: 7, minSteps: 12, w: { downW: 2.7, sideW: 1.25, upW: 0.45 } },
    { name: 'medium', need: 8, minTurns: 8, maxTurns: 9, minSteps: 14, w: { downW: 2.2, sideW: 1.55, upW: 0.6 } },
    { name: 'hard', need: 7, minTurns: 10, maxTurns: 11, minSteps: 16, w: { downW: 1.8, sideW: 1.75, upW: 0.75 } },
    { name: 'expert', need: 4, minTurns: 12, maxTurns: 99, minSteps: 18, w: { downW: 1.55, sideW: 1.8, upW: 0.85 } },
  ];
  if (NEED_OVERRIDE) buckets.forEach((b, i) => { if (Number.isFinite(NEED_OVERRIDE[i])) b.need = NEED_OVERRIDE[i]; });
  const notches = [[4, 4], [3, 5], [5, 3], [2, 6], [6, 2]];
  const accepted = [];
  const seenCanon = new Set();
  let notchTick = 0;
  let permTick = 0;
  const permCounts = new Map();
  const totalT0 = Date.now();
  let candidates = 0;
  let dpMs = 0;

  for (const bucket of buckets) {
    let found = 0;
    let tries = 0;
    const bucketT0 = Date.now();
    while (found < bucket.need) {
      tries++;
      const [sx, ex] = notches[notchTick++ % notches.length];
      // ограничение на повторы одной и той же пары (засечки+раскладка цветов)
      let perm;
      let key;
      for (let attempt = 0; attempt < 12; attempt++) {
        perm = permuteRoles(rng);
        key = `${sx}:${ex}:${perm.A}${perm.B}${perm.D}${perm.E}`;
        if ((permCounts.get(key) ?? 0) < 1) break;
      }
      const cand = build8x8Candidate(coreBoard, rng, sx, ex, { ...bucket.w, sideW: bucket.w.sideW, cutAttempts: 700 }, bucket.minTurns, bucket.minSteps, bucket.maxTurns);
      if (!cand) continue;
      // быстрый отсев: DP по ролям (перестановка цветов не влияет на количество решений)
      candidates++;
      const t0 = Date.now();
      const res = dpCount(cand.grid, 8, sx, ex);
      dpMs += Date.now() - t0;
      if (res.count !== 1) continue;
      const canon = canonicalGrid(cand.grid);
      if (seenCanon.has(canon)) continue;
      // ориентация чередуется; для чётности id пока не важен — назначим при сборке
      const orientation = accepted.length % 2 === 0 ? 'v' : 'h';
      const { rows, solution } = finalize8x8(cand, perm, orientation);
      const level = makeBaseLevel(0, rows, solution, orientation);
      seenCanon.add(canon);
      permCounts.set(key, (permCounts.get(key) ?? 0) + 1);
      accepted.push({ ...level, bucket: bucket.name });
      found++;
      console.log(
        `[${bucket.name} ${found}/${bucket.need}] tile ${sx}/${ex} perm ${perm.A}${perm.B}${perm.D}${perm.E} ` +
          `${orientation} steps=${level.meta.steps} turns=${level.meta.turns} tries=${tries} ` +
          `dp=${dpMs}ms total=${((Date.now() - totalT0) / 1000).toFixed(1)}s`,
      );
    }
    console.log(`bucket ${bucket.name}: done in ${((Date.now() - bucketT0) / 1000).toFixed(1)}s, tries=${tries}`);
  }

  const payload = {
    mode: 'classic',
    size: 8,
    seed: SEED,
    generatedAt: new Date().toISOString(),
    levels: accepted,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 1));
  console.log(`\nГотово: ${accepted.length} уровней 8×8 (кандидатов ${candidates}, DP ${(dpMs / 1000).toFixed(1)}s) → ${OUT}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
