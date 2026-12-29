// Дополнительная независимая перепроверка всех уровней 8×8 алгоритмом DFS по простым путям
// (countSolutions с запретными швами монолитов) — в дополнение к основному DP (dpCount).
// Для каждого уровня ищет до 2 решений; если поиск завершился за отведённый лимит узлов,
// результат должен быть ровно 1 (подтверждение единственности вторым алгоритмом).
// Запуск: node scripts/crosscheck-8x8.mjs [maxNodes]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBoard, blockEdgeSet, countSolutions } from './lib/puzzle.mjs';
import { normalizeVertical } from './lib/verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MAX_NODES = Number(process.argv[2] || 12_000_000);
const levels = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/levels.json'), 'utf8')).levels.filter((l) => l.size === 8);

let confirmed = 0;
let aborted = 0;
const bad = [];
const t0 = Date.now();
for (const lvl of levels) {
  const N = lvl.size;
  const board = makeBoard(N);
  const nv = normalizeVertical(lvl);
  const forbidden = blockEdgeSet(board, nv.blocks);
  const sv = board.vid(nv.start[0], nv.start[1]);
  const ev = board.vid(nv.end[0], nv.end[1]);
  const ts = Date.now();
  const res = countSolutions(board, nv.grid, sv, ev, forbidden, 2, { maxNodes: MAX_NODES });
  const ms = Date.now() - ts;
  if (res.aborted) {
    aborted++;
    console.log(`… #${lvl.id} ${N}×${N} ${lvl.mode ?? 'classic'}: DFS не завершился за ${MAX_NODES} узлов (${ms} ms)`);
    continue;
  }
  if (res.found.length !== 1) {
    bad.push(lvl.id);
    console.log(`✗ #${lvl.id}: DFS нашёл решений: ${res.found.length}`);
  } else {
    confirmed++;
    console.log(`✓ #${lvl.id} ${N}×${N} ${lvl.mode ?? 'classic'}: DFS подтвердил единственность (${res.nodes} узлов, ${ms} ms)`);
  }
}
console.log(`\nИтог: подтверждено DFS ${confirmed}/${levels.length}, не завершилось ${aborted}, расхождений ${bad.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
if (bad.length) process.exitCode = 1;
