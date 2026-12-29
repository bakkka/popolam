// QA нового порядка уровней (4×4 → 4×4 монолиты → 6×6 → 6×6 монолиты → 8×8),
// глав, условий заданий, порогов открытия и миграции старых сохранений.
// Запуск: node scripts/qa-level-order.mjs   (dev-сервер: BASE_URL, по умолчанию http://localhost:5173/)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const levels = readJson('src/data/levels.json').levels;
const meta = readJson('src/data/challenges-levels-meta.json');
const challenges = readJson('src/data/challenges.json');
const migrationSrc = fs.readFileSync(path.join(ROOT, 'src/game/level-migration.ts'), 'utf8');
const LEGACY_MAP = {};
for (const m of migrationSrc.matchAll(/^\s+(\d+): (\d+),$/gm)) LEGACY_MAP[Number(m[1])] = Number(m[2]);

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const matcher = (l) => l.size * 100 + (l.mode === 'blocks' ? 50 : 0);
const blockOf = (l) =>
  l.size === 4 ? (l.mode === 'blocks' ? '4b' : '4c') : l.size === 6 ? (l.mode === 'blocks' ? '6b' : '6c') : '8';

// ---------- 1. Данные: порядок, главы, сложность ----------
{
  check('levels file has 272 levels', levels.length === 272, String(levels.length));
  check('ids are sequential 1..272', levels.every((l, i) => l.id === i + 1));
  const blocks = levels.map(blockOf);
  const expected = [
    ...Array(32).fill('4c'),
    ...Array(10).fill('4b'),
    ...Array(166).fill('6c'),
    ...Array(21).fill('6b'),
    ...Array(43).fill('8'),
  ];
  const firstBad = blocks.findIndex((b, i) => b !== expected[i]);
  check(
    'progression: 32× 4×4 classic → 10× 4×4 monoliths → 166× 6×6 classic → 21× 6×6 monoliths → 43× 8×8',
    firstBad === -1,
    firstBad === -1 ? '' : `first mismatch at id ${firstBad + 1}: ${blocks[firstBad]} (expected ${expected[firstBad]})`,
  );
  // 4×4 не встречается после 42, 6×6 — после 229
  check('no 4×4 levels after id 42', levels.slice(42).every((l) => l.size !== 4));
  check('no 6×6 levels after id 229', levels.slice(229).every((l) => l.size !== 6));
  check('all 8×8 levels are in the final block 230–272', levels.slice(229).every((l) => l.size === 8) && levels.slice(0, 229).every((l) => l.size !== 8));
  // монотонность сложности внутри блоков
  let drops = [];
  for (let i = 1; i < levels.length; i++) {
    if (blockOf(levels[i - 1]) === blockOf(levels[i]) && levels[i].difficulty < levels[i - 1].difficulty - 1e-9) {
      drops.push(`${levels[i - 1].id}→${levels[i].id} (${levels[i - 1].difficulty}→${levels[i].difficulty})`);
    }
  }
  check('difficulty is non-decreasing inside every block', drops.length === 0, drops.slice(0, 5).join(', '));
  // главы
  const ranges = [
    [1, 1, 16],
    [2, 17, 32],
    [3, 33, 42],
    [4, 43, 98],
    [5, 99, 153],
    [6, 154, 208],
    [7, 209, 229],
    [8, 230, 272],
  ];
  const chapterErrors = [];
  for (const l of levels) {
    const range = ranges.find(([, from, to]) => l.id >= from && l.id <= to);
    if (!range || l.chapter !== range[0]) chapterErrors.push(`#${l.id}: chapter ${l.chapter}`);
  }
  check('chapter ranges 1–16 / 17–32 / 33–42 / 43–98 / 99–153 / 154–208 / 209–229 / 230–272', chapterErrors.length === 0, chapterErrors.slice(0, 5).join(', '));
  // особые уровни
  const noBg = levels.filter((l) => l.noBg === true);
  check('exactly one noBg level (old #67) exists at its new id', noBg.length === 1 && noBg[0].id === LEGACY_MAP[67], noBg.map((l) => l.id).join(','));
  check('old #190 (boss 6×6) → new #207', LEGACY_MAP[190] === 207 && levels[206].size === 6 && levels[206].mode !== 'blocks');
  check('old #11 (first 6×6 of old set) moved to new #44', LEGACY_MAP[11] === 44 && levels[43].size === 6);
  const five = levels.filter((l) => l.colors.includes('P'));
  check('14 five-color levels embedded in size blocks (2×4×4, 6×6×6, 6×8×8)', five.length === 14 && five.filter((l) => l.size === 4).length === 2 && five.filter((l) => l.size === 6).length === 6 && five.filter((l) => l.size === 8).length === 6 && five.every((l) => l.colors.length === 5 && ['R', 'Y', 'T', 'B', 'P'].every((c) => l.colors.includes(c)) && l.mode !== 'blocks'), five.map((l) => l.id).join(','));
  check('five-color levels do not break size ordering (4×4 ≤42, 6×6 43–229, 8×8 ≥230)', five.filter((l) => l.size === 4).every((l) => l.id <= 42) && five.filter((l) => l.size === 6).every((l) => l.id >= 44 && l.id <= 208) && five.filter((l) => l.size === 8).every((l) => l.id >= 230));
  // мета для заданий
  check('challenges meta has 272 entries matching ids and content', meta.length === 272 && meta.every((m, i) => m.id === i + 1 && m.size === levels[i].size) && meta.filter((m) => m.colors === 5).length === 14);
  // задания
  const byId = Object.fromEntries(challenges.map((c) => [c.id, c]));
  const firstBig = byId.path_first_big;
  check('challenge path_first_big points to level 43 (first 6×6)', JSON.stringify(firstBig?.condition?.filter?.ids) === '[43]' && levels[42].size === 6 && firstBig.short.includes('43') && firstBig.description.includes('43'), JSON.stringify(firstBig?.condition));
  const bossIds = ['speed_boss_75', 'speed_boss_50', 'mech_one_gesture_190', 'legend_exam_190'];
  check(
    'boss challenges point to level 208 (last classic 6×6)',
    bossIds.every((id) => JSON.stringify(byId[id]?.condition?.filter?.ids) === '[208]') &&
      bossIds.every((id) => byId[id].description.includes('208') || byId[id].short.includes('208')) && byId.chain_one_stroke_course.description.includes('208'),
    bossIds.map((id) => `${id}:${JSON.stringify(byId[id]?.condition?.filter?.ids)}`).join(' '),
  );
  const leftover = challenges.filter((c) => /"ids":\[(11|41|190|200)\]/.test(JSON.stringify(c.condition))).map((c) => c.id);
  check('no challenge still filters old ids 11/41/190/200', leftover.length === 0, leftover.join(','));
  check('all challenge level filters point to valid ids 1..272', challenges.every((c) => !c.condition.filter?.ids || c.condition.filter.ids.every((id) => id >= 1 && id <= 272)));
}

// ---------- 2. Браузер: список уровней, главы, пороги открытия ----------
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function openPage({ progress = null, width = 390, height = 844 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(
    ({ progress }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', sound: false }),
      );
      if (progress) localStorage.setItem('popolam.progress.v1', JSON.stringify(progress));
    },
    { progress },
  );
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  return { context, page, errors };
}

function completedRange(count) {
  const completed = {};
  for (let id = 1; id <= count; id++) completed[String(id)] = { timeMs: 1200, hints: 0, stars: 3 };
  return completed;
}

{
  const { context, page, errors } = await openPage();
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check('home offers level 1 of 272', home.includes('Уровень 1 из 272'), home);
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(100);
  const titles = await page.locator('.chapter-block .chapter-title b').allInnerTexts();
  check(
    '8 chapters in progression order with updated titles',
    titles.length === 8 &&
      titles[0] === 'Первые шаги' &&
      titles[1] === 'Разминка 4×4' &&
      titles[2] === 'Монолиты 4×4' &&
      titles[3].includes('основы') &&
      titles[4].includes('тонкости') &&
      titles[5].includes('мастерство') &&
      titles[6] === 'Монолиты 6×6' &&
      titles[7] === 'Большое поле 8×8',
    titles.join(' | '),
  );
  const chapterSizes = await page.evaluate(() =>
    [...document.querySelectorAll('.chapter-block')].map((b) => b.querySelectorAll('.level-btn').length),
  );
  check('chapter sizes 16/16/10/56/55/55/21/43', JSON.stringify(chapterSizes) === '[16,16,10,56,55,55,21,43]', JSON.stringify(chapterSizes));
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('.level-btn')].map((b) => `${b.dataset.id}:${b.classList.contains('size-4') ? 4 : b.classList.contains('size-6') ? 6 : 8}${b.classList.contains('is-blocks') ? 'b' : 'c'}`),
  );
  const mismatch = order.findIndex((s, i) => {
    const [id, kind] = s.split(':');
    const expectedKind = i < 32 ? '4c' : i < 42 ? '4b' : i < 208 ? '6c' : i < 229 ? '6b' : levels[i].mode === 'blocks' ? '8b' : '8c';
    return Number(id) !== i + 1 || kind !== expectedKind;
  });
  check('levels list shows 272 buttons in the new order (4×4 → 6×6 → 8×8)', order.length === 272 && mismatch === -1, mismatch === -1 ? '' : `first mismatch #${mismatch + 1}: ${order[mismatch]}`);
  const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check('levels modal has no horizontal overflow', ov.sw <= ov.iw + 1, JSON.stringify(ov));
  check('no errors in levels list scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// Пороги открытия после разных количеств пройденных уровней
for (const [count, nextId, label] of [
  [16, 17, '4×4 classic'],
  [32, 33, '4×4 monolith'],
  [42, 43, '6×6 classic'],
  [208, 209, '6×6 monolith'],
  [229, 230, '8×8'],
  [271, 272, 'final 8×8'],
]) {
  const { context, page, errors } = await openPage({ progress: { completed: completedRange(count), meta: { levelOrder: 2 } } });
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check(`after ${count} levels next is #${nextId} (${label})`, home.includes(`Уровень ${nextId} из 272`), home);
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(80);
  const unlocked = await page.locator('.level-btn:not(.locked)').count();
  check(`after ${count} levels exactly ${count + 1} levels unlocked`, unlocked === count + 1, `unlocked=${unlocked}`);
  check(`no errors after ${count} levels`, errors.length === 0, errors.join('; '));
  await context.close();
}

// ---------- 3. Миграция старых сохранений ----------
{
  // 3.1 v2-сохранение старого порядка (без meta.levelOrder)
  const oldIds = [1, 11, 42, 57, 67, 190, 191, 195, 196, 234, 258];
  const completed = {};
  const levelRewards = {};
  for (const oldId of oldIds) {
    completed[String(oldId)] = { timeMs: 1000, hints: 0, stars: 3 };
    levelRewards[String(oldId)] = { stars: 3, coins: 30 };
  }
  const oldStats = {
    schema: 1,
    levels: Object.fromEntries(
      oldIds.map((oldId) => [
        String(oldId),
        { id: oldId, attempts: 1, solveCount: 1, solved: true, bestStars: 3, bestHints: 0, profiles: { '1': 1000 }, styleMask: 1, lineMask: 2, winMask: 1, firstTryDone: true },
      ]),
    ),
    totals: { solves: oldIds.length },
    recentEvents: oldIds.map((oldId) => ({ ts: 1, levelId: oldId, meta: { id: oldId } })),
  };
  const oldSave = {
    version: 2,
    completed,
    meta: { everDemoUsed: false, statsStartedAt: 1, v1Imported: true },
    stats: oldStats,
    tasksUi: { seenCompletions: [] },
    coins: 500,
    coinLedger: [{ id: 1, ts: 1, delta: 30, reason: 'level-first', balance: 500, ref: '190' }],
    levelRewards,
    challengeRewards: {},
  };
  const { context, page, errors } = await openPage({ progress: oldSave });
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  const expectedKeys = oldIds.map((oldId) => String(LEGACY_MAP[oldId])).sort((a, b) => Number(a) - Number(b));
  const gotKeys = Object.keys(migrated.completed || {}).sort((a, b) => Number(a) - Number(b));
  check('v2 old save: completed keys remapped to new ids', JSON.stringify(gotKeys) === JSON.stringify(expectedKeys), `${gotKeys.join(',')} vs ${expectedKeys.join(',')}`);
  check('v2 old save: levelRewards keys remapped', JSON.stringify(Object.keys(migrated.levelRewards || {}).sort((a, b) => a - b)) === JSON.stringify(expectedKeys.sort((a, b) => a - b)), Object.keys(migrated.levelRewards || {}).join(','));
  const solvedKeys = Object.keys(migrated.stats?.levels || {})
    .filter((k) => migrated.stats.levels[k]?.solved === true)
    .sort((a, b) => Number(a) - Number(b));
  const expectedSolved = oldIds.map((oldId) => String(LEGACY_MAP[oldId])).sort((a, b) => Number(a) - Number(b));
  check(
    'v2 old save: stats.levels solved records remapped to new ids',
    JSON.stringify(solvedKeys) === JSON.stringify(expectedSolved) &&
      migrated.stats?.levels?.[String(LEGACY_MAP[190])]?.id === LEGACY_MAP[190] &&
      migrated.stats?.levels?.['190']?.solved === false,
    `solved=${solvedKeys.join(',')} expected=${expectedSolved.join(',')} rec190=${JSON.stringify(migrated.stats?.levels?.['190'])}`,
  );
  check('v2 old save: recentEvents levelIds remapped', migrated.stats?.recentEvents?.[5]?.levelId === LEGACY_MAP[190] && migrated.stats?.recentEvents?.[5]?.meta?.id === LEGACY_MAP[190], JSON.stringify(migrated.stats?.recentEvents?.[5]));
  check('v2 old save: ledger level ref remapped (190 → ' + LEGACY_MAP[190] + ')', migrated.coinLedger?.[0]?.ref === String(LEGACY_MAP[190]), JSON.stringify(migrated.coinLedger?.[0]));
  check('v2 old save: meta.levelOrder = 2', migrated.meta?.levelOrder === 2, String(migrated.meta?.levelOrder));
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check('v2 old save: completion count preserved after migration', home.includes('из 272') && (await page.locator('.home-progress .hp-row b').first().innerText()).includes(`${oldIds.length} из 272`), home);
  // повторная загрузка не переносит ключи ещё раз
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  check('v2 migrated save is not remapped twice on reload', JSON.stringify(Object.keys(again.completed || {}).sort((a, b) => a - b)) === JSON.stringify(expectedKeys.sort((a, b) => a - b)), Object.keys(again.completed || {}).join(','));
  check('no errors in v2 migration scenario', errors.length === 0, errors.join('; '));
  await context.close();
}
{
  // 3.2 старое v1-сохранение (completed без version/stats/meta) — старые id тоже переносятся
  const oldCompleted = { '1': { timeMs: 1000, hints: 0, stars: 3 }, '2': { timeMs: 1000, hints: 0, stars: 2 }, '11': { timeMs: 1500, hints: 1, stars: 2 } };
  const { context, page, errors } = await openPage({ progress: { completed: oldCompleted, demoUnlockAll: false } });
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  const expected = [1, 2, 11].map((id) => String(LEGACY_MAP[id])).sort((a, b) => Number(a) - Number(b));
  const got = Object.keys(migrated.completed || {}).sort((a, b) => Number(a) - Number(b));
  check('legacy v1 save: completed keys remapped and v1 stats imported', JSON.stringify(got) === JSON.stringify(expected) && migrated.meta?.v1Imported === true && migrated.meta?.levelOrder === 2, JSON.stringify({ got, meta: migrated.meta }));
  check('legacy v1 save: stats levels record imported for remapped ids', expected.every((id) => migrated.stats?.levels?.[id]?.solved === true), Object.keys(migrated.stats?.levels || {}).join(','));
  check('legacy v1 save: app reads old progress (3 completed)', (await page.locator('.home-progress .hp-row b').first().innerText()).includes('3 из 272'));
  check('no errors in v1 migration scenario', errors.length === 0, errors.join('; '));
  await context.close();
}
{
  // 3.3 новое сохранение с meta.levelOrder=2 не трогаем
  const { context, page } = await openPage({
    progress: { completed: { '1': { timeMs: 1000, hints: 0, stars: 3 } }, meta: { levelOrder: 2 } },
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  check('new-order save keeps key 1 without remapping', Boolean(saved.completed?.['1']) && Object.keys(saved.completed).length === 1, JSON.stringify(saved.completed));
  await context.close();
}

await browser.close();
console.log(failures ? `\nFAILURES: ${failures}` : '\nALL LEVEL ORDER CHECKS OK');
if (failures) process.exitCode = 1;
