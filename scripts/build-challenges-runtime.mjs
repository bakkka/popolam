// Собирает компактный рантайм-каталог заданий из src/data/challenges.json:
// оставляет только поля, которые реально читает игра (каталог, движок, UI, награды).
// Документация (tracking, edge_cases, progress, reward, tags, notes) остаётся в полном
// challenges.json для аудита и не попадает в JS-бандл.
// Запуск: node scripts/build-challenges-runtime.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'src/data/challenges.json');
const OUT = path.join(ROOT, 'src/data/challenges-runtime.json');

const KEEP = [
  'id',
  'title',
  'short',
  'description',
  'category',
  'categoryTitle',
  'tier',
  'difficulty',
  'hidden',
  'recurrence',
  'schedule',
  'condition',
  'events',
  'coinValueSuggestion',
];

const full = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
const slim = full.map((ch) => {
  const out = {};
  for (const key of KEEP) if (ch[key] !== undefined) out[key] = ch[key];
  return out;
});
fs.writeFileSync(OUT, JSON.stringify(slim) + '\n', 'utf8');
const a = fs.statSync(SOURCE).size;
const b = fs.statSync(OUT).size;
console.log(`challenges-runtime.json: ${slim.length} заданий, ${b} байт (было ${a})`);
