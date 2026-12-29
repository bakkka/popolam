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
function parseMap(name) {
  const start = migrationSrc.indexOf(`export const ${name}`);
  const end = migrationSrc.indexOf('};', start);
  if (start < 0 || end < 0) throw new Error('map not found: ' + name);
  const map = {};
  for (const m of migrationSrc.slice(start, end).matchAll(/^\s+(\d+): (\d+),$/gm)) map[Number(m[1])] = Number(m[2]);
  return map;
}
const LEGACY_MAP = parseMap('LEGACY_LEVEL_ID_MAP');
const V2_MAP = parseMap('V2_LEVEL_ID_MAP');

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const rankOf = (l) =>
  l.mode === 'tri'
    ? l.size === 3
      ? 1
      : 3
    : l.size === 4
      ? l.mode === 'blocks'
        ? 2
        : 1
      : l.size === 6
        ? l.mode === 'blocks'
          ? 4
          : 3
        : 5;

// ---------- 1. Данные: порядок, главы, сложность ----------
{
  check('levels file has 364 levels', levels.length === 364, String(levels.length));
  check('ids are sequential 1..364', levels.every((l, i) => l.id === i + 1));
  const ranks = levels.map(rankOf);
  const expectedRanks = [
    ...Array(34).fill(1), // 4×4 классика (32) + 3×3 «Натрое» (2)
    ...Array(10).fill(2), // 4×4 монолиты
    ...Array(238).fill(3), // 6×6 классика (184) + 6×6 «Натрое» (54)
    ...Array(21).fill(4), // 6×6 монолиты
    ...Array(61).fill(5), // 8×8
  ];
  const firstBad = ranks.findIndex((r, i) => r !== expectedRanks[i]);
  check(
    'progression: 34× 4×4/3×3 (классика + Натрое) → 10× 4×4 монолиты → 238× 6×6 (классика + 5 цветов + Натрое) → 21× 6×6 монолиты → 61× 8×8',
    firstBad === -1,
    firstBad === -1 ? '' : `first mismatch at id ${firstBad + 1}: rank ${ranks[firstBad]} (expected ${expectedRanks[firstBad]})`,
  );
  const count = (pred) => levels.filter(pred).length;
  check('size/mode counts: 3×3=2, 4×4 classic=32, 4×4 blocks=10, 6×6 classic=184, 6×6 tri=54, 6×6 blocks=21, 8×8=61', count((l) => l.size === 3 && l.mode === 'tri') === 2 && count((l) => l.size === 4 && l.mode !== 'blocks') === 32 && count((l) => l.size === 4 && l.mode === 'blocks') === 10 && count((l) => l.size === 6 && l.mode !== 'blocks' && l.mode !== 'tri') === 184 && count((l) => l.size === 6 && l.mode === 'tri') === 54 && count((l) => l.size === 6 && l.mode === 'blocks') === 21 && count((l) => l.size === 8) === 61, `3=${count((l) => l.size === 3)}, 4c=${count((l) => l.size === 4 && l.mode !== 'blocks')}, 4b=${count((l) => l.size === 4 && l.mode === 'blocks')}, 6c=${count((l) => l.size === 6 && l.mode !== 'blocks' && l.mode !== 'tri')}, 6t=${count((l) => l.size === 6 && l.mode === 'tri')}, 6b=${count((l) => l.size === 6 && l.mode === 'blocks')}, 8=${count((l) => l.size === 8)}`);
  check('no 4×4 levels after id 44', levels.slice(44).every((l) => l.size !== 4));
  check('no 3×3 levels outside the first block (ids ≤ 44)', levels.slice(44).every((l) => l.size !== 3));
  check('no 6×6 levels after id 303', levels.slice(303).every((l) => l.size !== 6));
  check('all 8×8 levels are in the final block 304–364', levels.slice(303).every((l) => l.size === 8) && levels.slice(0, 303).every((l) => l.size !== 8));
  let drops = [];
  for (let i = 1; i < levels.length; i++) {
    if (ranks[i] < ranks[i - 1] || (ranks[i] === ranks[i - 1] && levels[i].difficulty < levels[i - 1].difficulty - 1e-9)) {
      drops.push(`${levels[i - 1].id}→${levels[i].id} (${levels[i - 1].difficulty}→${levels[i].difficulty})`);
    }
  }
  check('difficulty is non-decreasing inside every progression block', drops.length === 0, drops.slice(0, 5).join(', '));
  check('level 1 is classic 4×4 (onboarding preserved)', levels[0].size === 4 && levels[0].mode !== 'tri' && levels[0].mode !== 'blocks');
  // главы
  const ranges = [
    [1, 1, 17],
    [2, 18, 34],
    [3, 35, 44],
    [4, 45, 124],
    [5, 125, 203],
    [6, 204, 282],
    [7, 283, 303],
    [8, 304, 364],
  ];
  const chapterErrors = [];
  for (const l of levels) {
    const range = ranges.find(([, from, to]) => l.id >= from && l.id <= to);
    if (!range || l.chapter !== range[0]) chapterErrors.push(`#${l.id}: chapter ${l.chapter}`);
  }
  check('chapter ranges 1–17 / 18–34 / 35–44 / 45–124 / 125–203 / 204–282 / 283–303 / 304–364', chapterErrors.length === 0, chapterErrors.slice(0, 5).join(', '));
  // особые уровни
  const noBg = levels.filter((l) => l.noBg === true);
  check('exactly one noBg level (old #67) exists at its new id', noBg.length === 1 && noBg[0].id === LEGACY_MAP[67], noBg.map((l) => l.id).join(','));
  const old190 = levels.find((l) => l.id === LEGACY_MAP[190]);
  check('old #190 (boss 6×6) maps to an existing 6×6 classic', Boolean(old190) && old190.size === 6 && old190.mode !== 'blocks', String(LEGACY_MAP[190]));
  const old11 = levels.find((l) => l.id === LEGACY_MAP[11]);
  check('old #11 maps to an existing 6×6 classic', Boolean(old11) && old11.size === 6, String(LEGACY_MAP[11]));
  const five = levels.filter((l) => l.colors.includes('P'));
  check('50 five-color levels embedded in size blocks (2×4×4, 24×6×6, 24×8×8)', five.length === 50 && five.filter((l) => l.size === 4).length === 2 && five.filter((l) => l.size === 6).length === 24 && five.filter((l) => l.size === 8).length === 24 && five.every((l) => l.colors.length === 5 && ['R', 'Y', 'T', 'B', 'P'].every((c) => l.colors.includes(c)) && l.mode !== 'blocks'), `total=${five.length}`);
  check('five-color levels do not break size ordering (4×4 ≤44, 6×6 45–282, 8×8 ≥304)', five.filter((l) => l.size === 4).every((l) => l.id <= 44) && five.filter((l) => l.size === 6).every((l) => l.id >= 45 && l.id <= 282) && five.filter((l) => l.size === 8).every((l) => l.id >= 304));
  const tri = levels.filter((l) => l.mode === 'tri');
  check('56 «Натрое» levels: 2× 3×3 and 54× 6×6, two cuts each, unique solution flag', tri.length === 56 && tri.filter((l) => l.size === 3).length === 2 && tri.filter((l) => l.size === 6).length === 54 && tri.every((l) => Array.isArray(l.cuts) && l.cuts.length === 2 && l.meta?.solutions === 1 && l.colors.length >= 2 && l.colors.length <= 4), `total=${tri.length}`);
  // мета для заданий
  check('challenges meta has 364 entries matching ids and content', meta.length === 364 && meta.every((m, i) => m.id === i + 1 && m.size === levels[i].size) && meta.filter((m) => m.colors === 5).length === 50);
  // задания
  const byId = Object.fromEntries(challenges.map((c) => [c.id, c]));
  const firstBig = byId.path_first_big;
  check('challenge path_first_big points to level 45 (first 6×6)', JSON.stringify(firstBig?.condition?.filter?.ids) === '[45]' && levels[44].size === 6 && firstBig.short.includes('45') && firstBig.description.includes('45'), JSON.stringify(firstBig?.condition));
  const bossIds = ['speed_boss_75', 'speed_boss_50', 'mech_one_gesture_190', 'legend_exam_190'];
  const lastClassic6 = levels.filter((l) => l.size === 6 && l.mode !== 'blocks' && l.mode !== 'tri').at(-1);
  const bossTarget = lastClassic6.id;
  check(
    `boss challenges point to level ${bossTarget} (last classic 6×6, not «Натрое»)`,
    bossIds.every((id) => JSON.stringify(byId[id]?.condition?.filter?.ids) === `[${bossTarget}]`) &&
      bossIds.every((id) => byId[id].description.includes(String(bossTarget)) || byId[id].short.includes(String(bossTarget))) && byId.chain_one_stroke_course.description.includes(String(bossTarget)),
    bossIds.map((id) => `${id}:${JSON.stringify(byId[id]?.condition?.filter?.ids)}`).join(' '),
  );
  const leftover = challenges.filter((c) => /"ids":\[(11|41|43|190|200|208|226)\]/.test(JSON.stringify(c.condition))).map((c) => c.id);
  check('no challenge still filters obsolete ids 11/41/43/190/200/208/226', leftover.length === 0, leftover.join(','));
  check('all challenge level filters point to valid ids 1..364', challenges.every((c) => !c.condition.filter?.ids || c.condition.filter.ids.every((id) => id >= 1 && id <= 364)));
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
  check('home offers level 1 of 364', home.includes('Уровень 1 из 364'), home);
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
  check('chapter sizes 17/17/10/80/79/79/21/61', JSON.stringify(chapterSizes) === '[17,17,10,80,79,79,21,61]', JSON.stringify(chapterSizes));
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('.level-btn')].map((b) => {
      const size = b.classList.contains('size-3') ? 3 : b.classList.contains('size-4') ? 4 : b.classList.contains('size-6') ? 6 : 8;
      const kind = b.classList.contains('is-blocks') ? 'b' : b.classList.contains('is-tri') ? 't' : 'c';
      return `${b.dataset.id}:${size}${kind}`;
    }),
  );
  const mismatch = order.findIndex((s, i) => {
    const [id, kind] = s.split(':');
    const l = levels[i];
    const expectedKind =
      i < 34 ? (l.mode === 'tri' ? '3t' : '4c') : i < 44 ? '4b' : i < 282 ? (l.mode === 'tri' ? '6t' : '6c') : i < 303 ? '6b' : '8' + (l.mode === 'blocks' ? 'b' : 'c');
    return Number(id) !== i + 1 || kind !== expectedKind;
  });
  check('levels list shows 364 buttons in the new order (4×4/3×3 «Натрое» → 4×4 монолиты → 6×6/«Натрое» → 6×6 монолиты → 8×8)', order.length === 364 && mismatch === -1, mismatch === -1 ? '' : `first mismatch #${mismatch + 1}: ${order[mismatch]}`);
  check('56 tri buttons in the levels list', await page.locator('.level-btn.is-tri').count() === 56, String(await page.locator('.level-btn.is-tri').count()));
  const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check('levels modal has no horizontal overflow', ov.sw <= ov.iw + 1, JSON.stringify(ov));
  check('no errors in levels list scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// Пороги открытия после разных количеств пройденных уровней
for (const [count, nextId, label] of [
  [17, 18, '4×4 classic'],
  [34, 35, '4×4 monolith'],
  [44, 45, 'first 6×6 (Натрое)'],
  [282, 283, '6×6 monolith'],
  [303, 304, '8×8'],
  [363, 364, 'final 8×8'],
]) {
  const { context, page, errors } = await openPage({ progress: { completed: completedRange(count), meta: { levelOrder: 3 } } });
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check(`after ${count} levels next is #${nextId} (${label})`, home.includes(`Уровень ${nextId} из 364`), home);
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
  // 3.1 сохранение v0.16 и раньше (нет meta.levelOrder): старые id → новые через LEGACY_LEVEL_ID_MAP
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
  const expectedKeys = oldIds.map((oldId) => String(LEGACY_MAP[oldId] ?? oldId)).sort((a, b) => Number(a) - Number(b));
  const gotKeys = Object.keys(migrated.completed || {}).sort((a, b) => Number(a) - Number(b));
  check('legacy old save: completed keys remapped to new ids', JSON.stringify(gotKeys) === JSON.stringify(expectedKeys), `${gotKeys.join(',')} vs ${expectedKeys.join(',')}`);
  check('legacy old save: levelRewards keys remapped', JSON.stringify(Object.keys(migrated.levelRewards || {}).sort((a, b) => a - b)) === JSON.stringify(expectedKeys.sort((a, b) => Number(a) - Number(b))), Object.keys(migrated.levelRewards || {}).join(','));
  const solvedKeys = Object.keys(migrated.stats?.levels || {})
    .filter((k) => migrated.stats.levels[k]?.solved === true)
    .sort((a, b) => Number(a) - Number(b));
  const expectedSolved = oldIds.map((oldId) => String(LEGACY_MAP[oldId] ?? oldId)).sort((a, b) => Number(a) - Number(b));
  check(
    'legacy old save: stats.levels solved records remapped to new ids',
    JSON.stringify(solvedKeys) === JSON.stringify(expectedSolved) &&
      migrated.stats?.levels?.[String(LEGACY_MAP[190])]?.id === LEGACY_MAP[190] &&
      migrated.stats?.levels?.['190']?.solved === false,
    `solved=${solvedKeys.join(',')} expected=${expectedSolved.join(',')}`,
  );
  check('legacy old save: recentEvents levelIds remapped', migrated.stats?.recentEvents?.[5]?.levelId === LEGACY_MAP[190] && migrated.stats?.recentEvents?.[5]?.meta?.id === LEGACY_MAP[190], JSON.stringify(migrated.stats?.recentEvents?.[5]));
  check('legacy old save: ledger level ref remapped (190 → ' + LEGACY_MAP[190] + ')', migrated.coinLedger?.[0]?.ref === String(LEGACY_MAP[190]), JSON.stringify(migrated.coinLedger?.[0]));
  check('legacy old save: meta.levelOrder = 3', migrated.meta?.levelOrder === 3, String(migrated.meta?.levelOrder));
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check('legacy old save: completion count preserved after migration', home.includes('из 364') && (await page.locator('.home-progress .hp-row b').first().innerText()).includes(`${oldIds.length} из 364`), home);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  check('legacy migrated save is not remapped twice on reload', JSON.stringify(Object.keys(again.completed || {}).sort((a, b) => Number(a) - Number(b))) === JSON.stringify(expectedKeys), Object.keys(again.completed || {}).join(','));
  check('no errors in legacy migration scenario', errors.length === 0, errors.join('; '));
  await context.close();
}
{
  // 3.2 старое v1-сохранение (completed без version/stats/meta) — старые id тоже переносятся
  const oldCompleted = { '1': { timeMs: 1000, hints: 0, stars: 3 }, '2': { timeMs: 1000, hints: 0, stars: 2 }, '11': { timeMs: 1500, hints: 1, stars: 2 } };
  const { context, page, errors } = await openPage({ progress: { completed: oldCompleted, demoUnlockAll: false } });
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  const expected = [1, 2, 11].map((id) => String(LEGACY_MAP[id])).sort((a, b) => Number(a) - Number(b));
  const got = Object.keys(migrated.completed || {}).sort((a, b) => Number(a) - Number(b));
  check('legacy v1 save: completed keys remapped and v1 stats imported', JSON.stringify(got) === JSON.stringify(expected) && migrated.meta?.v1Imported === true && migrated.meta?.levelOrder === 3, JSON.stringify({ got, meta: migrated.meta }));
  check('legacy v1 save: stats levels record imported for remapped ids', expected.every((id) => migrated.stats?.levels?.[id]?.solved === true), Object.keys(migrated.stats?.levels || {}).join(','));
  check('legacy v1 save: app reads old progress (3 completed)', (await page.locator('.home-progress .hp-row b').first().innerText()).includes('3 из 364'));
  check('no errors in v1 migration scenario', errors.length === 0, errors.join('; '));
  await context.close();
}
{
  // 3.3 сохранение v0.17 (272 уровня, meta.levelOrder = 2) → V2_LEVEL_ID_MAP
  const v2Ids = [1, 12, 16, 43, 67, 100, 134, 208, 230, 272];
  const completed = {};
  const levelRewards = {};
  for (const id of v2Ids) {
    completed[String(id)] = { timeMs: 1000, hints: 0, stars: 3 };
    levelRewards[String(id)] = { stars: 3, coins: 30 };
  }
  const v2Save = {
    version: 2,
    completed,
    meta: { everDemoUsed: false, statsStartedAt: 1, v1Imported: true, levelOrder: 2 },
    stats: {
      schema: 1,
      levels: Object.fromEntries(
        v2Ids.map((id) => [
          String(id),
          { id, attempts: 1, solveCount: 1, solved: true, bestStars: 3, bestHints: 0, profiles: { '1': 1000 }, styleMask: 1, lineMask: 2, winMask: 1, firstTryDone: true },
        ]),
      ),
      totals: { solves: v2Ids.length },
      recentEvents: v2Ids.map((id) => ({ ts: 1, levelId: id, meta: { id } })),
    },
    tasksUi: { seenCompletions: [] },
    coins: 500,
    coinLedger: [{ id: 1, ts: 1, delta: 30, reason: 'level-first', balance: 500, ref: '208' }],
    levelRewards,
    challengeRewards: {},
  };
  const { context, page, errors } = await openPage({ progress: v2Save });
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  const expectedKeys = v2Ids.map((id) => String(V2_MAP[id] ?? id)).sort((a, b) => Number(a) - Number(b));
  const gotKeys = Object.keys(migrated.completed || {}).sort((a, b) => Number(a) - Number(b));
  check('v2 (v0.17) save: completed keys remapped via V2 map', JSON.stringify(gotKeys) === JSON.stringify(expectedKeys), `${gotKeys.join(',')} vs ${expectedKeys.join(',')}`);
  check('v2 (v0.17) save: levelRewards keys remapped', JSON.stringify(Object.keys(migrated.levelRewards || {}).sort((a, b) => a - b)) === JSON.stringify(expectedKeys), Object.keys(migrated.levelRewards || {}).join(','));
  const solvedKeys = Object.keys(migrated.stats?.levels || {})
    .filter((k) => migrated.stats.levels[k]?.solved === true)
    .sort((a, b) => Number(a) - Number(b));
  check(
    'v2 (v0.17) save: stats.levels solved records remapped',
    JSON.stringify(solvedKeys) === JSON.stringify(expectedKeys) && migrated.stats?.levels?.[String(V2_MAP[208])]?.id === V2_MAP[208],
    `solved=${solvedKeys.join(',')} expected=${expectedKeys.join(',')}`,
  );
  check('v2 (v0.17) save: recentEvents remapped', migrated.stats?.recentEvents?.[7]?.levelId === V2_MAP[208] && migrated.stats?.recentEvents?.[7]?.meta?.id === V2_MAP[208], JSON.stringify(migrated.stats?.recentEvents?.[7]));
  check('v2 (v0.17) save: ledger ref remapped (208 → ' + V2_MAP[208] + ')', migrated.coinLedger?.[0]?.ref === String(V2_MAP[208]), JSON.stringify(migrated.coinLedger?.[0]));
  check('v2 (v0.17) save: meta.levelOrder = 3', migrated.meta?.levelOrder === 3, String(migrated.meta?.levelOrder));
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check('v2 (v0.17) save: completion count preserved', home.includes('из 364') && (await page.locator('.home-progress .hp-row b').first().innerText()).includes(`${v2Ids.length} из 364`), home);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  check('v2 migrated save is not remapped twice on reload', JSON.stringify(Object.keys(again.completed || {}).sort((a, b) => Number(a) - Number(b))) === JSON.stringify(expectedKeys), Object.keys(again.completed || {}).join(','));
  check('no errors in v2 migration scenario', errors.length === 0, errors.join('; '));
  await context.close();
}
{
  // 3.4 новое сохранение с meta.levelOrder=3 не трогаем
  const { context, page } = await openPage({
    progress: { completed: { '1': { timeMs: 1000, hints: 0, stars: 3 } }, meta: { levelOrder: 3 } },
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  check('new-order save keeps key 1 without remapping', Boolean(saved.completed?.['1']) && Object.keys(saved.completed).length === 1, JSON.stringify(saved.completed));
  await context.close();
}


await browser.close();
console.log(failures ? `\nFAILURES: ${failures}` : '\nALL LEVEL ORDER CHECKS OK');
if (failures) process.exitCode = 1;
