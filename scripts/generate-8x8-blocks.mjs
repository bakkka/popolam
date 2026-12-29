// Генератор уровней-монолитов 8×8 «Пополам» (mode: "blocks").
//
// Берёт уже проверенные классические уровни 8×8 (scripts/generated/classic-8x8.json,
// у каждого доказана единственность решения точным DP) и превращает часть из них
// в монолиты: добавляет 1–3 прямоугольные плиты (1×2, 2×1, 2×2, 1×3, 3×1, 2×3, 3×2),
// целиком лежащие внутри одной половины задуманного разреза и одноцветные.
// Так как плиты только запрещают пересекать внутренние швы, единственность решения
// сохраняется; каждый уровень дополнительно проверяется DP с ограничениями монолитов
// (dpCount с blocks) и verifyLevel. Оставшиеся классические уровни пишутся в
// classic-8x8-rest.json (они дополняются уровнями из classic-8x8-extra.json).
//
// Запуск: node scripts/generate-8x8-blocks.mjs [seed]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LETTERS, makeBoard, mulberry32, shuffle, pathTurns, dpCount, canonicalGrid } from './lib/puzzle.mjs';
import { verifyLevel } from './lib/verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED = Number(process.argv[2] || 20261234);
const SRC = path.join(__dirname, 'generated/classic-8x8.json');
const OUT_BLOCKS = path.join(__dirname, 'generated/blocks-8x8.json');
const OUT_REST = path.join(__dirname, 'generated/classic-8x8-rest.json');

// Все прямоугольные формы, допустимые в игре (h×w).
const SHAPES = [
  [1, 2],
  [2, 1],
  [2, 2],
  [1, 3],
  [3, 1],
  [2, 3],
  [3, 2],
  [1, 4],
  [4, 1],
  [1, 6],
  [6, 1],
];

export function enumerateBlocks(rows, side) {
  const N = rows.length;
  const grid = rows.join('');
  const totals = {};
  for (const ch of grid) totals[ch] = (totals[ch] ?? 0) + 1;
  const out = [];
  for (const [h, w] of SHAPES) {
    for (let r = 0; r + h <= N; r++) {
      for (let c = 0; c + w <= N; c++) {
        const cells = [];
        let ch = null;
        let sd = null;
        let ok = true;
        for (let dr = 0; dr < h && ok; dr++) {
          for (let dc = 0; dc < w; dc++) {
            const idx = (r + dr) * N + c + dc;
            if (ch === null) ch = grid[idx];
            else if (grid[idx] !== ch) ok = false;
            if (sd === null) sd = side[idx];
            else if (side[idx] !== sd) ok = false;
            cells.push(idx);
          }
        }
        if (!ok) continue;
        out.push({
          cells,
          h,
          w,
          color: ch,
          shape: `${h}x${w}`,
          size: h * w,
          anchor: h * w === totals[ch] / 2,
        });
      }
    }
  }
  return out;
}

function chooseBlocks(pool, wantedShapes, rng) {
  // wantedShapes: массив предпочтительных форм; если не хватает — добираем любые.
  const used = new Set();
  const chosen = [];
  const fits = (b) => b.cells.every((i) => !used.has(i));
  for (const shape of wantedShapes) {
    const cands = pool.filter((b) => b.shape === shape && fits(b));
    if (!cands.length) continue;
    const pick = cands[Math.floor(rng() * cands.length)];
    chosen.push(pick);
    pick.cells.forEach((i) => used.add(i));
  }
  // Если в уровне естественным образом есть плита-якорь (ровно половина цвета),
  // добавляем её к набору — единственность от этого не страдает.
  if (!chosen.some((b) => b.anchor)) {
    const anchors = pool.filter((b) => b.anchor && fits(b));
    if (anchors.length) {
      const pick = anchors[Math.floor(rng() * anchors.length)];
      chosen.push(pick);
      pick.cells.forEach((i) => used.add(i));
    }
  }
  return chosen;
}

function toMonolith(base, chosenBlocks, tag, tries) {
  const N = base.size;
  const flat = base.rows.join('');
  const totals = {};
  for (const ch of flat) totals[ch] = (totals[ch] ?? 0) + 1;
  const counts = {};
  for (const ch of LETTERS) if (totals[ch]) counts[ch] = totals[ch] / 2;
  const blocks = chosenBlocks.map((b) => b.cells.slice());
  const shapes = chosenBlocks.map((b) => b.shape);
  const anchors = chosenBlocks.filter((b) => b.anchor).length;
  const sol = base.solution;
  return {
    id: 0,
    size: N,
    orientation: base.orientation ?? 'v',
    mode: 'blocks',
    colors: LETTERS.filter((ch) => totals[ch]),
    rows: base.rows.slice(),
    start: sol[0].slice(),
    end: sol[sol.length - 1].slice(),
    solution: sol.map((p) => p.slice()),
    blocks,
    meta: {
      attempts: tries,
      steps: sol.length - 1,
      turns: pathTurns(sol),
      counts,
      baseSolutions: 1,
      loadBearing: false,
      anchorBlocks: anchors,
      blockShapes: shapes,
    },
    _tag: tag,
    _bucket: base.bucket,
  };
}

// Задания: [бакет, список желаемых форм плит]
const JOBS = [
  ['entry', ['2x2']],
  ['entry', ['1x2', '2x1']],
  ['entry', ['2x2', '1x3']],
  ['medium', ['2x2']],
  ['medium', ['2x3', '1x2']],
  ['medium', ['1x3', '3x1']],
  ['medium', ['2x2', '2x1', '1x2']],
  ['hard', ['2x2', '3x1']],
  ['hard', ['2x3', '1x2']],
  ['hard', ['1x3', '3x1', '2x1']],
  ['expert', ['2x2', '2x3']],
  ['expert', ['1x3', '3x1', '2x1']],
];

function main() {
  const rng = mulberry32(SEED);
  const src = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  // Берём только уровни, прошедшие полную проверку (защита от битых кандидатов).
  const bases = src.levels.filter((l) => verifyLevel(l, { dfs: false, checkMeta: false }).ok);
  const usedBase = new Set();
  const monoliths = [];
  const board8 = makeBoard(8);

  for (let ji = 0; ji < JOBS.length; ji++) {
    const [bucket, wanted] = JOBS[ji];
    // кандидаты-базы нужного уровня сложности (для medium/hard — с запасом по числу плит)
    let done = false;
    for (let attempt = 0; attempt < 60 && !done; attempt++) {
      const idxs = bases.map((b, i) => i).filter((i) => bases[i].bucket === bucket && !usedBase.has(i));
      if (!idxs.length) break;
      const bi = idxs[Math.floor(rng() * idxs.length)];
      const base = bases[bi];
      board8.splitSides(base.solution.map(([x, y]) => board8.vid(x, y)));
      const side = board8.side.slice();
      const pool = enumerateBlocks(base.rows, side);
      // для больших наборов избегаем слишком крупных плит (2×3, 1×4), если они не просились
      const filtered = pool.filter((b) => wanted.includes(b.shape) || b.size <= 4 || wanted.some((s) => s === '2x3' || s === '3x2'));
      const chosen = chooseBlocks(filtered, wanted, rng);
      // выбираем набор, где все запрошенные формы нашлись (или хотя бы не меньше 1 плиты)
      const allFound = wanted.every((s) => chosen.some((b) => b.shape === s));
      if (chosen.length < wanted.length || (!allFound && attempt < 40)) continue;
      // проверка DP с плитами (и без — для контроля)
      const withB = dpCount(base.rows.join('').split(''), 8, base.start[0], base.end[0], {
        blocks: chosen.map((b) => b.cells),
      });
      if (withB.count !== 1) continue;
      const tag = `8-${bucket}-${wanted.join('+')}`;
      const lvl = toMonolith(base, chosen, tag, attempt + 1);
      const check = verifyLevel(lvl, { dfs: false });
      if (!check.ok) {
        console.error(`  #${ji} проверка не пройдена: ${check.issues.join('; ')}`);
        continue;
      }
      usedBase.add(bi);
      monoliths.push(lvl);
      done = true;
      console.log(
        `✓ #${ji + 1}/${JOBS.length} [${bucket}] ${tag}: ${lvl.blocks.length} плиты [${lvl.meta.blockShapes.join(',')}] ` +
          `anchors=${lvl.meta.anchorBlocks} steps=${lvl.meta.steps} turns=${lvl.meta.turns} (база #${bi + 1})`,
      );
    }
    if (!done) console.error(`✗ задание #${ji + 1} [${bucket}] ${wanted.join('+')} не выполнено`);
  }

  const rest = bases.filter((_, i) => !usedBase.has(i));
  for (const l of rest) {
    delete l.bucket;
  }
  fs.writeFileSync(
    OUT_BLOCKS,
    JSON.stringify({ mode: 'blocks', size: 8, seed: SEED, generatedAt: new Date().toISOString(), levels: monoliths }, null, 1),
  );
  fs.writeFileSync(
    OUT_REST,
    JSON.stringify({ mode: 'classic', size: 8, seed: src.seed, generatedAt: src.generatedAt, levels: rest }, null, 1),
  );
  console.log(`\nГотово: монолитов 8×8 — ${monoliths.length}/${JOBS.length}; классических 8×8 осталось ${rest.length} → ${OUT_BLOCKS}, ${OUT_REST}`);
  const canons = new Set(monoliths.map((m) => canonicalGrid(m.rows)));
  if (canons.size !== monoliths.length) console.warn('⚠ среди монолитов 8×8 есть дубли по каноническому виду');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
