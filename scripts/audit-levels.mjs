// Аудит набора уровней «Пополам»: корректность, единственность, дубли, баланс,
// совместимость с заданиями и экономикой. Пишет отчёт в консоль и JSON.
// Запуск: node scripts/audit-levels.mjs [--baseline]
//   --baseline — аудит только baseline (scripts/baseline/levels-1-195.json) для отчёта «что было».

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalGrid, pathTurns } from './lib/puzzle.mjs';
import { verifyLevel } from './lib/verify.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const USE_BASELINE = process.argv.includes('--baseline');
const LEVELS_FILE = USE_BASELINE
  ? path.join(__dirname, 'baseline/levels-1-195.json')
  : path.join(ROOT, 'src/data/levels.json');
const META_FILE = path.join(ROOT, 'src/data/challenges-levels-meta.json');
const BASELINE_FILE = path.join(__dirname, 'baseline/levels-1-195.json');

const data = JSON.parse(fs.readFileSync(LEVELS_FILE, 'utf8'));
const levels = data.levels;
const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')).levels;

const issuesAll = [];
const rows = [];
const t0 = Date.now();
for (const l of levels) {
  if (l.mode === 'tri') {
    // «Натрое»: две линии и три равные части; единственность подтверждена генератором (meta.solutions=1).
    const ok = Array.isArray(l.cuts) && l.cuts.length === 2 && l.meta?.solutions === 1 && (l.size === 3 || l.size === 6);
    rows.push({
      id: l.id,
      size: l.size,
      colors: l.colors.length,
      solutions: l.meta?.solutions ?? 1,
      turns: pathTurns(l.solution),
      steps: l.solution.length - 1,
      ok,
      issues: ok ? [] : ['некорректный tri-уровень'],
      difficulty: l.difficulty ?? null,
      chapter: l.chapter ?? null,
      orientation: 'tri',
    });
    if (!ok) issuesAll.push({ id: l.id, issues: ['некорректный tri-уровень'] });
    continue;
  }
  const v = verifyLevel(l, { dfs: l.size <= 6, dfsMaxNodes: 2_000_000 });
  rows.push({ ...v, difficulty: l.difficulty ?? null, chapter: l.chapter ?? null, orientation: l.orientation ?? 'v' });
  if (!v.ok) issuesAll.push({ id: l.id, issues: v.issues });
}
const auditMs = Date.now() - t0;

const byId = new Map(levels.map((l) => [l.id, l]));
const rowById = new Map(rows.map((r) => [r.id, r]));

// ---------- дубли ----------
function findDuplicates(keyFn) {
  const m = new Map();
  for (const l of levels) {
    const k = keyFn(l);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(l.id);
  }
  return [...m.values()].filter((v) => v.length > 1);
}
const dupCanon = findDuplicates((l) => `${l.size}:${canonicalGrid(l.rows, { relabel: true })}`);
const dupCanonColor = findDuplicates((l) => `${l.size}:${canonicalGrid(l.rows, { relabel: false })}`);
const dupExact = findDuplicates((l) => l.rows.join('/'));

// ---------- задания ----------
const challengeChecks = [];
function countWhere(test) {
  return levels.filter(test).length;
}
const challenges = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/challenges.json'), 'utf8'));
const c4c3 = levels.filter((l) => l.size === 4 && new Set(l.rows.join('')).size === 3);
const c4c3classic = c4c3.filter((l) => (l.mode ?? 'classic') === 'classic');
const threeColorChallenge = challenges.find((c) => c.id === 'path_three_color');
challengeChecks.push({
  id: 'path_three_color',
  need: 'условие: все 5 полей 4×4 с 3 цветами; классических 4×4 3ц — ровно 2 и все R,Y,T',
  value: `${c4c3.length} всего / ${c4c3classic.length} классических; min=${threeColorChallenge?.condition?.min}`,
  ok:
    c4c3.length === 5 &&
    c4c3classic.length === 2 &&
    c4c3classic.every((l) => !l.colors.includes('B') && l.colors.length === 3) &&
    threeColorChallenge?.condition?.min === 5,
});
const firstBig = challenges.find((c) => c.id === 'path_first_big');
const firstBigIds = firstBig?.condition?.filter?.ids ?? [];
const firstSixId = levels.find((l) => l.size === 6)?.id;
challengeChecks.push({
  id: 'path_first_big',
  need: 'задание «Первое большое поле» указывает на первое поле 6×6',
  value: `ids=${JSON.stringify(firstBigIds)} (первое 6×6 — id ${firstSixId})`,
  ok: firstBigIds.length === 1 && firstBigIds[0] === firstSixId && byId.get(firstSixId)?.size === 6,
});
const straight = levels.filter((l) => (rowById.get(l.id).turns ?? 99) <= 0);
challengeChecks.push({ id: 'mech_straight_line', need: 'есть поле с 0 поворотов (условие min 1; теперь сюда входят и «Натрое»)', value: straight.length, ok: straight.length >= 1 });
const le2 = levels.filter((l) => (rowById.get(l.id).turns ?? 99) <= 2);
challengeChecks.push({ id: 'mech_turns_le2_all', need: 'не менее 4 полей с ≤2 поворотами (условие min 4)', value: le2.length, ok: le2.length >= 4, note: le2.map((l) => l.id).join(',') });
const ge8turns = countWhere((l) => (rowById.get(l.id).turns ?? 0) >= 8);
challengeChecks.push({ id: 'path_turns_eight', need: '≥ 10 полей с поворотами ≥ 8 (min_turns: 8)', value: ge8turns, ok: ge8turns >= 10 });
const ge14steps = countWhere((l) => (rowById.get(l.id).steps ?? 0) >= 14);
challengeChecks.push({ id: 'path_long_route', need: '≥ 20 полей с отрезками ≥ 14 (min_steps: 14)', value: ge14steps, ok: ge14steps >= 20 });
const lastClassic6 = levels.filter((l) => l.size === 6 && l.mode !== 'tri' && l.mode !== 'blocks').at(-1);
const bossId = lastClassic6?.id ?? -1;
const boss = rowById.get(bossId);
const bossChallenges = ['speed_boss_75', 'speed_boss_50', 'mech_one_gesture_190', 'legend_exam_190'].map((id) => challenges.find((c) => c.id === id));
const bossFiltersOk = bossChallenges.every((c) => JSON.stringify(c?.condition?.filter?.ids) === `[${bossId}]`);
challengeChecks.push({
  id: `boss_${bossId}`,
  need: `уровень ${bossId} (последнее классическое 6×6) существует, решение единственно; босс-задания ссылаются на ${bossId}`,
  value: `${boss ? boss.size + '×' + boss.size + ', solutions=' + boss.solutions : 'нет'}; filtersOk=${bossFiltersOk}`,
  ok: Boolean(boss && boss.ok) && boss.mode !== 'tri' && bossFiltersOk,
});
const rank = (l) => (l.size === 4 ? (l.mode === 'blocks' ? 2 : 1) : l.mode === 'tri' ? (l.size === 3 ? 3 : 4) : l.size === 6 ? (l.mode === 'blocks' ? 5 : 4) : 6);
let orderOk = true;
let orderBad = '';
for (let i = 1; i < levels.length; i++) {
  if (rank(levels[i - 1]) > rank(levels[i])) { orderOk = false; orderBad = `${levels[i - 1].id}→${levels[i].id}`; break; }
  if (rank(levels[i - 1]) === rank(levels[i]) && (levels[i].difficulty ?? 0) < (levels[i - 1].difficulty ?? 0) - 1e-9) {
    orderOk = false; orderBad = `сложность ${levels[i - 1].id}→${levels[i].id}`; break;
  }
}
challengeChecks.push({
  id: 'order_progression',
  need: '4×4 классика → 4×4 монолиты → 3×3 «Натрое» → 6×6 классика/«Натрое» → 6×6 монолиты → 8×8; сложность внутри блока не убывает',
  value: orderOk ? 'ok' : orderBad,
  ok: orderOk,
});
const allUnique = rows.every((r) => r.solutions === 1);
challengeChecks.push({ id: 'all_unique', need: 'у всех уровней ровно 1 решение', value: rows.filter((r) => r.solutions === 1).length + '/' + rows.length, ok: allUnique });

// ---------- совместимость baseline 1–195 ----------
let baselineDiff = [];
let metaDiff = [];
if (!USE_BASELINE) {
  const sig = (l) => JSON.stringify([l.size, l.orientation ?? 'v', l.mode ?? 'classic', l.rows, l.start, l.end, l.solution, l.blocks ?? null]);
  const finalBySig = new Map(levels.map((l) => [sig(l), l]));
  // Сокращённые 4×4 из baseline (оставлены только raw 3, 41, 55 — обычные 4×4, и raw 191 — монолит 4×4).
  const KEPT_BASELINE_4X4 = new Set([3, 41, 55, 191]);
  let removedBaseline4x4 = 0;
  for (const b of baseline) {
    if (b.size === 4 && !KEPT_BASELINE_4X4.has(b.id)) {
      removedBaseline4x4++;
      continue;
    }
    const a = finalBySig.get(sig(b));
    if (!a) {
      baselineDiff.push(`старый #${b.id} отсутствует или структурно изменён`);
      continue;
    }
    const ma = a.meta ?? {};
    const mb = b.meta ?? {};
    for (const field of ['steps', 'turns', 'blockShapes', 'anchorBlocks', 'baseSolutions', 'loadBearing', 'counts']) {
      if (JSON.stringify(ma[field] ?? null) !== JSON.stringify(mb[field] ?? null)) metaDiff.push(`#${a.id}.meta.${field} (старый #${b.id}): ${JSON.stringify(mb[field])} → ${JSON.stringify(ma[field])}`);
    }
  }
  if (finalBySig.size !== levels.length) baselineDiff.push('в наборе есть дублирующиеся пазлы');
  const cm = JSON.parse(fs.readFileSync(META_FILE, 'utf8'));
  const cmById = new Map(cm.map((m) => [m.id, m]));
  for (const l of levels) {
    const m = cmById.get(l.id);
    const r = rowById.get(l.id);
    const expect = { id: l.id, size: l.size, colors: new Set(l.rows.join('')).size, turns: r.turns, steps: r.steps };
    if (!m) metaDiff.push(`challenges-levels-meta: нет #${l.id}`);
    else if (m.size !== expect.size || m.colors !== expect.colors || m.turns !== expect.turns || m.steps !== expect.steps) metaDiff.push(`challenges-levels-meta #${l.id}: ${JSON.stringify(m)} ≠ ${JSON.stringify(expect)}`);
  }
  if (cm.length !== levels.length) metaDiff.push(`challenges-levels-meta: ${cm.length} записей при ${levels.length} уровнях`);
  if (removedBaseline4x4) metaDiff.push(`намеренно сокращено 4×4 из baseline: ${removedBaseline4x4} (оставлены raw 3/41/55 — обычные 4×4 и raw 191 — монолит)`);
}

// ---------- экономика ----------
const coinRules = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/game/coin-rules.json'), 'utf8'));
const economy = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/economy.json'), 'utf8'));
const econChecks = [];
for (const [size, mult] of Object.entries({ 4: 1, 6: 2, 8: 4 })) {
  econChecks.push({ name: `coin-rules sizeMultiplier[${size}]`, ok: coinRules.levels.sizeMultiplier[size] === mult, value: coinRules.levels.sizeMultiplier[size] });
  econChecks.push({ name: `economy sizeMultiplier[${size}]`, ok: economy.levelRewards.sizeMultiplier[size] === mult, value: economy.levelRewards.sizeMultiplier[size] });
  for (const stars of [1, 2, 3]) {
    const expect = coinRules.levels.starsCoins[String(stars)] * mult;
    econChecks.push({ name: `levelCoinValue(${size}, ${stars}) = ${expect}`, ok: economy.levelRewards.effectiveBySize[size]?.[String(stars)] === expect, value: economy.levelRewards.effectiveBySize[size]?.[String(stars)] });
  }
}

// ---------- статистика ----------
const stats = {
  total: levels.length,
  bySize: {},
  bySizeMode: {},
  byColors: {},
  turns: {},
  steps: {},
  orientation: {},
  chapters: {},
  anchors: 0,
  loadBearing: 0,
  blocksTotal: 0,
  blockShapes: {},
  classicBlocks: 0,
  nonBitmap: 0,
  difficulty: {},
};
for (const l of levels) {
  const r = rowById.get(l.id);
  const mode = l.mode === 'blocks' ? 'blocks' : 'classic';
  const colors = new Set(l.rows.join('')).size;
  stats.bySize[l.size] = (stats.bySize[l.size] || 0) + 1;
  const k = `${l.size}×${l.size} ${colors}ц ${mode}`;
  stats.bySizeMode[k] = (stats.bySizeMode[k] || 0) + 1;
  stats.byColors[colors] = (stats.byColors[colors] || 0) + 1;
  stats.turns[r.turns] = (stats.turns[r.turns] || 0) + 1;
  stats.steps[r.steps] = (stats.steps[r.steps] || 0) + 1;
  stats.orientation[`${l.size}${mode === 'blocks' ? 'b' : ''} ${l.orientation ?? 'v'}`] = (stats.orientation[`${l.size}${mode === 'blocks' ? 'b' : ''} ${l.orientation ?? 'v'}`] || 0) + 1;
  const ch = l.chapter ?? '—';
  if (!stats.chapters[ch]) stats.chapters[ch] = { count: 0, sizes: {}, modes: {}, colors: {}, stepsMin: 99, stepsMax: 0, turnsMin: 99, turnsMax: 0, diffMin: 99, diffMax: 0, stepsSum: 0, turnsSum: 0 };
  const c = stats.chapters[ch];
  c.count++;
  c.sizes[l.size] = (c.sizes[l.size] || 0) + 1;
  c.modes[mode] = (c.modes[mode] || 0) + 1;
  c.colors[colors] = (c.colors[colors] || 0) + 1;
  c.stepsMin = Math.min(c.stepsMin, r.steps);
  c.stepsMax = Math.max(c.stepsMax, r.steps);
  c.turnsMin = Math.min(c.turnsMin, r.turns);
  c.turnsMax = Math.max(c.turnsMax, r.turns);
  c.stepsSum += r.steps;
  c.turnsSum += r.turns;
  if (l.difficulty != null) {
    c.diffMin = Math.min(c.diffMin, l.difficulty);
    c.diffMax = Math.max(c.diffMax, l.difficulty);
    const bucket = Math.floor(l.difficulty);
    stats.difficulty[bucket] = (stats.difficulty[bucket] || 0) + 1;
  }
  if (mode === 'blocks') {
    stats.blocksTotal += (l.blocks ?? []).length;
    stats.anchors += r.anchors ?? 0;
    if (r.baseSolutions > 1) stats.loadBearing++;
    for (const s of r.blockShapes ?? []) stats.blockShapes[s] = (stats.blockShapes[s] || 0) + 1;
  }
}
for (const c of Object.values(stats.chapters)) {
  if (c.count) {
    c.stepsAvg = Math.round((c.stepsSum / c.count) * 10) / 10;
    c.turnsAvg = Math.round((c.turnsSum / c.count) * 10) / 10;
    delete c.stepsSum;
    delete c.turnsSum;
  }
}

const out = {
  mode: USE_BASELINE ? 'baseline' : 'final',
  total: levels.length,
  auditMs,
  invalid: issuesAll,
  duplicates: { canonicalRelabel: dupCanon, canonicalColor: dupCanonColor, exact: dupExact },
  challengeChecks,
  baselineDiff,
  metaDiff,
  econChecks,
  stats,
  rows,
};

if (USE_BASELINE) {
  console.log(`=== АУДИТ BASELINE (${levels.length} уровней) за ${auditMs} мс ===`);
} else {
  console.log(`=== АУДИТ ФИНАЛЬНОГО НАБОРА (${levels.length} уровней) за ${auditMs} мс ===`);
}
console.log(`Некорректных/неоднозначных уровней: ${issuesAll.length}`);
for (const i of issuesAll) console.log(`  #${i.id}: ${i.issues.join('; ')}`);
console.log('Дубли (канон. с переименованием цветов):', dupCanon.length ? JSON.stringify(dupCanon) : 'нет');
console.log('Дубли (канон. с сохранением цветов):', dupCanonColor.length ? JSON.stringify(dupCanonColor) : 'нет');
console.log('Точные дубли:', dupExact.length ? JSON.stringify(dupExact) : 'нет');
console.log('Проверки заданий:');
for (const c of challengeChecks) console.log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.id}: ${c.value} (${c.need})${c.note ? ' [' + c.note + ']' : ''}`);
if (!USE_BASELINE) {
  console.log(`Изменения относительно baseline 1–195: структурных — ${baselineDiff.length}, метаданных — ${metaDiff.length}`);
  for (const d of baselineDiff) console.log('  STRUCT ' + d);
  for (const d of metaDiff) console.log('  META ' + d);
  console.log('Экономика:');
  for (const e of econChecks) console.log(`  ${e.ok ? 'ok  ' : 'FAIL'} ${e.name} = ${e.value}`);
}
console.log('Статистика:', JSON.stringify(stats, null, 1));

const outFile = path.join(__dirname, 'generated', USE_BASELINE ? 'audit-baseline.json' : 'audit-final.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log('→', path.relative(ROOT, outFile));

// metaDiff — ожидаемые исправления метаданных baseline (turns/blockShapes у 191–195),
// поэтому на итоговый код возврата не влияет; структурные отличия baseline — влияют.
const failed = issuesAll.length || dupCanon.length || dupCanonColor.length || dupExact.length || challengeChecks.some((c) => !c.ok) || (!USE_BASELINE && (baselineDiff.length || econChecks.some((e) => !e.ok)));
if (failed) process.exitCode = 1;
