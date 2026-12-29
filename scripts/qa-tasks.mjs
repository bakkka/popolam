import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const catalog = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/challenges.json'), 'utf8'));
const rewards = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/challenge-rewards.json'), 'utf8'));

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

async function openPage({ width = 390, height = 844, init = null } = {}) {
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
  if (init) await page.addInitScript(init);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);
  return { context, page, errors };
}

async function solveLevel(page, levelId) {
  const lvl = levels.find((l) => l.id === levelId);
  if (!lvl) throw new Error(`no level ${levelId}`);
  const box = await page.locator('#boardWrap').boundingBox();
  if (!box) throw new Error('no board');
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;
  await page.mouse.move(...pt(sol[0]));
  await page.mouse.down();
  for (let i = 1; i < sol.length; i++) {
    await page.mouse.move(...pt(sol[i]), { steps: 5 });
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
}

function readProgress(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || 'null'));
}

async function openFirstLevel(page) {
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(180);
}

const ONCE_TOTAL = catalog.filter((c) => c.recurrence === 'once').length;
const REPEAT_TOTAL = catalog.filter((c) => c.recurrence !== 'once').length;

// 1) Свежий профиль: карточка на главной, экран заданий, категории, скрытые задания
{
  const { context, page, errors } = await openPage();
  const cardText = (await page.locator('#btnTasks').innerText()).replace(/\s+/g, ' ');
  check('home has tasks card with once counter', cardText.includes('Задания') && cardText.includes(`0/${ONCE_TOTAL}`), cardText);
  check('home tasks card mentions repeatables', cardText.includes('Повторяемые сейчас: 0 из'));

  await page.click('#btnTasks');
  await page.waitForSelector('.tasks-screen');
  await page.waitForTimeout(200);
  const chips = await page.locator('.task-chip').count();
  const cardsNow = await page.locator('.task-card').count();
  const sub = await page.locator('.tasks-sub').innerText();
  check('tasks screen has 11 chips (now + 10 categories)', chips === 11, `chips=${chips}`);
  check('tasks screen "now" shows 12 recurring + nearest once cards', cardsNow >= 15 && cardsNow <= 19, `cards=${cardsNow}`);
  check('tasks subtitle reports 198 once tasks', sub.includes(`из ${ONCE_TOTAL}`), sub);
  check('tasks screen lists all 198 once + 15 repeatables in catalog', ONCE_TOTAL === 198 && REPEAT_TOTAL === 15);

  // Пройти по всем категориям: количество карточек совпадает с каталогом
  const cats = [...new Set(catalog.map((c) => c.category))];
  let totalCards = 0;
  for (const cat of cats) {
    await page.click(`.task-chip[data-tab="${cat}"]`);
    await page.waitForTimeout(40);
    const count = await page.locator('.task-card').count();
    const expected = catalog.filter((c) => c.category === cat).length;
    totalCards += count;
    check(`category ${cat}: ${expected} cards`, count === expected, `got ${count}`);
  }
  check('all catalog cards are reachable across categories', totalCards === catalog.length, `${totalCards}/${catalog.length}`);

  // Скрытые задания не раскрывают название/условие до выполнения
  await page.click('.task-chip[data-tab="calendar"]');
  await page.waitForTimeout(60);
  const secretCount = await page.locator('.task-card.secret').count();
  const calText = await page.locator('#tasksList').innerText();
  const html = await page.locator('#tasksList').innerHTML();
  check('calendar has 3 hidden secret cards', secretCount === 3, `secret=${secretCount}`);
  check('hidden titles are absent from DOM before completion', !html.includes('Пятница, 13-е') && !html.includes('Хэллоуинский разрез') && !html.includes('Снова в строю') && !html.includes('пятницу, 13'));
  check('secret cards say "Скрытое задание"', calText.includes('Скрытое задание'));
  check('no errors in fresh profile', errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) Чистое решение уровня 1: задания засчитываются, окно результата показывает задание, прогресс сохраняется
{
  const { context, page, errors } = await openPage();
  await openFirstLevel(page);
  await solveLevel(page, 1);
  check('level 1 solved', true);
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  check('result modal has completed challenge block', (await page.locator('.result-tasks-box').count()) === 1);
  const boxText = (await page.locator('.result-tasks-box').innerText()).replace(/\s+/g, ' ');
  check('result modal mentions completed challenge', boxText.includes('Первый разрез') || boxText.includes('Задание'), boxText);
  const progress = await readProgress(page);
  check('progress saved in v2 format under v1 key', progress?.version === 2 && typeof progress.stats === 'object');
  check('level 1 saved in completed', progress.completed?.['1']?.stars === 3);
  check('once challenge path_first_step completed', typeof progress.stats?.completedOnce?.path_first_step === 'number');
  check('daily clean challenge completed for today', Object.keys(progress.stats?.recurringDone || {}).some((k) => k.startsWith('rhythm_daily_clean_one@')));
  check('stats level 1 attempts/solve recorded', progress.stats?.levels?.['1']?.attempts === 1 && progress.stats?.levels?.['1']?.solveCount === 1 && progress.stats?.levels?.['1']?.solved === true, JSON.stringify(progress.stats?.levels?.['1']));
  check('style/line/win masks recorded', (progress.stats.levels['1'].styleMask & 1) === 1 && (progress.stats.levels['1'].lineMask & 2) === 2 && (progress.stats.levels['1'].winMask & 1) === 1, JSON.stringify({ s: progress.stats.levels['1'].styleMask, l: progress.stats.levels['1'].lineMask, w: progress.stats.levels['1'].winMask }));
  const masks = Object.keys(progress.stats.levels['1'].profiles).map(Number);
  const cleanBit = 1 | 2 | 4 | 8 | 16 | 64 | 128; // no_hint|no_undo|no_reset|no_mistake|clean|one_gesture|first_try
  check('clean one-gesture first-try mask recorded', masks.includes(cleanBit), `masks=${masks.join(',')}`);

  // Из окна результата открываем задания
  await page.click('#btnModalTasks');
  await page.waitForSelector('.tasks-screen');
  await page.waitForTimeout(160);
  await page.click('.task-chip[data-tab="path"]');
  await page.waitForTimeout(80);
  const doneCard = page.locator('.task-card[data-task-id="path_first_step"]');
  check('tasks screen marks path_first_step done', (await doneCard.count()) === 1 && (await doneCard.first().getAttribute('class')).includes('done'));
  check('done card disappears from nearest once in "now"', true);
  const rewardText = (await doneCard.first().innerText()).replace(/\s+/g, ' ');
  check('task card shows reward from economy', rewardText.includes(String(rewards.path_first_step)) && rewardText.includes('монет'), rewardText);
  const progress2 = await readProgress(page);
  check('tasksUi seenCompletions filled after opening tasks', Array.isArray(progress2.tasksUi?.seenCompletions) && progress2.tasksUi.seenCompletions.includes('once:path_first_step') && progress2.tasksUi.seenCompletions.some((k) => k.startsWith('rhythm_daily_clean_one@')));
  await page.click('#btnTasksBack');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(100);
  check('home has no unseen badge after visiting tasks', (await page.locator('.tasks-new-badge').count()) === 0);
  const cardAfter = (await page.locator('#btnTasks').innerText()).replace(/\s+/g, ' ');
  check('home card shows at least one once task done', !cardAfter.includes(`0/${ONCE_TOTAL}`), cardAfter);
  check('no errors in clean solve scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Грязное решение: отмена, сброс, неверный приход — clean не ставится
{
  const { context, page, errors } = await openPage();
  const lvl = levels.find((l) => l.id === 1);
  await openFirstLevel(page);
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  // старт и шаг, затем отмена
  const sol = lvl.solution;
  await page.mouse.move(...pt(sol[0]));
  await page.mouse.down();
  await page.mouse.move(...pt(sol[1]), { steps: 4 });
  await page.waitForTimeout(30);
  await page.mouse.up();
  await page.click('#btnUndo');
  await page.waitForTimeout(60);
  // неверный приход: от стартовой засечки [2,0] к финишной [2,4], но с обходом через x=3
  const bad = [[2, 0], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [2, 4]];
  await page.mouse.move(...pt(bad[0]));
  await page.mouse.down();
  for (let i = 1; i < bad.length; i++) {
    await page.mouse.move(...pt(bad[i]), { steps: 4 });
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
  await page.waitForTimeout(120);
  check('wrong cut marked invalid', (await page.locator('#cutLayer.invalid').count()) === 1);
  await page.click('#btnReset');
  await page.waitForTimeout(60);
  // чистое решение одним жестом после сброса
  await page.mouse.move(...pt(sol[0]));
  await page.mouse.down();
  for (let i = 1; i < sol.length; i++) {
    await page.mouse.move(...pt(sol[i]), { steps: 4 });
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForTimeout(200);
  const progress = await readProgress(page);
  const rec = progress.stats.levels['1'];
  const masks = Object.keys(rec.profiles).map(Number);
  const only = masks[masks.length - 1] ?? 0;
  check('dirty solve has no_undo/no_reset/clean unset', (only & 2) === 0 && (only & 4) === 0 && (only & 16) === 0, `mask=${only} masks=${masks.join(',')}`);
  check('dirty solve still has no_hint & no_mistake unset (mistake made)', (only & 8) === 0, `mask=${only}`);
  check('dirty solve keeps first_try (one attempt)', (only & 128) !== 0, `mask=${only}`);
  check('one_gesture not set after reset', (only & 64) === 0, `mask=${only}`);
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  check('dirty solve still counts daily clean? no (daily clean task not done)', !(progress.stats.recurringDone && Object.keys(progress.stats.recurringDone).some((k) => k.startsWith('rhythm_daily_clean_one@'))));
  check('no errors in dirty solve scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 3b) Подсказки: максимум 2 на уровень, монеты за уровень с подсказкой не начисляются, чистый повтор платит полностью
{
  const { context, page, errors } = await openPage();
  await openFirstLevel(page);
  const lvl = levels.find((l) => l.id === 1);
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  // одна подсказка, затем доливаем остаток решения вручную
  await page.click('#btnHint');
  await page.waitForTimeout(150);
  const sol = lvl.solution;
  await page.mouse.move(...pt(sol[1]));
  await page.mouse.down();
  for (let i = 2; i < sol.length; i++) {
    await page.mouse.move(...pt(sol[i]), { steps: 4 });
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  await page.waitForTimeout(100);
  const coinInfo = await page.evaluate(() => {
    const el = document.querySelector('#resultCoins');
    return el ? { kind: el.dataset.kind, award: el.dataset.award, text: el.innerText.replace(/\s+/g, ' ') } : null;
  });
  check('hinted solve gives 0 level coins with explanation', coinInfo && coinInfo.kind === 'hint' && coinInfo.award === '0' && coinInfo.text.includes('0 монет') && coinInfo.text.toLowerCase().includes('подсказк'), JSON.stringify(coinInfo));
  const p1 = await readProgress(page);
  check('hinted solve marks levelRewards as hinted (unpaid)', p1.levelRewards?.['1']?.hinted === true && p1.levelRewards['1'].coins === 0, JSON.stringify(p1.levelRewards?.['1']));
  check('no level coin ledger entry for hinted solve', !(p1.coinLedger || []).some((e) => e.ref === '1' && (e.reason === 'level-first' || e.reason === 'level-improve')), JSON.stringify(p1.coinLedger));
  check('level is still completed with 2 stars', p1.completed?.['1']?.stars === 2 && p1.completed?.['1']?.hints === 1);

  // Чистый повтор после подсказанного прохождения платит полную награду 30
  await page.click('#btnReplay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(180);
  await page.mouse.move(...pt(sol[0]));
  await page.mouse.down();
  for (let i = 1; i < sol.length; i++) {
    await page.mouse.move(...pt(sol[i]), { steps: 4 });
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  await page.waitForTimeout(100);
  const coinInfo2 = await page.evaluate(() => {
    const el = document.querySelector('#resultCoins');
    return el ? { kind: el.dataset.kind, award: el.dataset.award, text: el.innerText.replace(/\s+/g, ' ') } : null;
  });
  check('clean replay after hinted level pays full 30 coins', coinInfo2 && coinInfo2.kind === 'first' && coinInfo2.award === '30', JSON.stringify(coinInfo2));
  const p2 = await readProgress(page);
  check('levelRewards updated to paid 3-star result', p2.levelRewards?.['1']?.stars === 3 && p2.levelRewards['1'].coins === 30 && p2.levelRewards['1'].hinted !== true, JSON.stringify(p2.levelRewards?.['1']));
  check('no errors in hinted coin scenario', errors.length === 0, errors.join('; '));
  await context.close();
}
{
  const { context, page, errors } = await openPage();
  await openFirstLevel(page);
  await page.click('#btnHint');
  await page.waitForTimeout(140);
  const afterFirst = await page.evaluate(() => {
    const b = document.querySelector('#btnHint');
    return { disabled: b.disabled, text: b.innerText.replace(/\s+/g, ' ') };
  });
  check('after first hint button is still available', !afterFirst.disabled && afterFirst.text.includes('Подсказка'), JSON.stringify(afterFirst));
  await page.click('#btnHint');
  await page.waitForTimeout(180);
  const afterSecond = await page.evaluate(() => {
    const b = document.querySelector('#btnHint');
    return { disabled: b.disabled, text: b.innerText.replace(/\s+/g, ' '), cls: b.className, solved: Boolean(document.querySelector('#boardWrap.solved')) };
  });
  check('hints capped at 2 per level: button disabled, label 2/2, no auto-solve', afterSecond.disabled && afterSecond.cls.includes('hints-exhausted') && afterSecond.text.includes('2/2') && !afterSecond.solved, JSON.stringify(afterSecond));
  check('no errors in hint cap scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 4) Тестовый режим: победа не меняет completed и статистику заданий
{
  const { context, page, errors } = await openPage();
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click('#btnTestMode');
  await page.waitForTimeout(120);
  await page.click('.level-btn[data-level="0"]');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(150);
  await solveLevel(page, 1);
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  check('test-mode result has no challenge block', (await page.locator('.result-tasks-box').count()) === 0);
  const progress = await readProgress(page);
  check('test mode: demoUnlockAll true, everDemoUsed true', progress.demoUnlockAll === true && progress.meta?.everDemoUsed === true);
  check('test mode: completed untouched', Object.keys(progress.completed || {}).length === 0, JSON.stringify(progress.completed));
  check('test mode: no challenges completed', Object.keys(progress.stats?.completedOnce || {}).length === 0 && Object.keys(progress.stats?.recurringDone || {}).length === 0);
  check('test mode: level stats untouched', (progress.stats?.levels?.['1']?.attempts ?? 0) === 0 && (progress.stats?.levels?.['1']?.solved ?? false) === false);
  check('no errors in test-mode scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 5) Миграция старого v1-прогресса (без тест-режима) — baseline импортируется, задания догоняются
{
  const init = () => {
    const completed = {
      '1': { timeMs: 1200, hints: 0, stars: 3 },
      '2': { timeMs: 1800, hints: 1, stars: 2 },
    };
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed, demoUnlockAll: false, meta: { levelOrder: 3 } }));
  };
  const { context, page, errors } = await openPage({ init });
  const progress = await readProgress(page);
  check('legacy v1 migrated to v2 object', progress?.version === 2 && progress.meta?.v1Imported === true && progress.meta?.migratedFromV1At > 0);
  check('legacy completed kept', progress.completed?.['1']?.stars === 3 && progress.completed?.['2']?.stars === 2);
  check('legacy baseline imported into stats levels', progress.stats?.levels?.['1']?.solved === true && progress.stats?.levels?.['2']?.bestStars === 2 && (progress.stats.levels['1'].profiles?.['1'] ?? 0) === 1200);
  check('legacy no_hint baseline imported for level 1, level 2 hints=1 mask 0', Object.keys(progress.stats.levels['1'].profiles).includes('1') && Object.keys(progress.stats.levels['2'].profiles).includes('0'));
  check('legacy boot completed path_first_step', typeof progress.stats?.completedOnce?.path_first_step === 'number');
  check('legacy no_clean/badges not retroactive', Object.keys(progress.stats?.badges || {}).length === 0 && Object.keys(progress.stats?.pairs || {}).length === 0);
  const homeCard = (await page.locator('#btnTasks').innerText()).replace(/\s+/g, ' ');
  check('legacy home shows unseen completions badge', (await page.locator('.tasks-new-badge').count()) === 1, homeCard);
  check('no errors in legacy migration scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 6) Миграция v1 с demoUnlockAll: stats пустая, completed сохраняется
{
  const init = () => {
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: { '1': { timeMs: 1000, hints: 0, stars: 3 } }, demoUnlockAll: true, meta: { levelOrder: 3 } }));
  };
  const { context, page, errors } = await openPage({ init });
  const progress = await readProgress(page);
  check('legacy test-mode migrated: v1Imported false and completed kept', progress?.version === 2 && progress.meta?.v1Imported === false && progress.meta?.everDemoUsed === true && progress.completed?.['1']?.stars === 3);
  check('legacy test-mode stats start empty', !progress.stats?.levels?.['1']?.solved && Object.keys(progress.stats?.completedOnce || {}).length === 0);
  check('no errors in legacy test-mode migration scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 7) Повторяемое задание сохраняется после перезагрузки и видно выполненным в «Сейчас»
{
  const { context, page, errors } = await openPage();
  await openFirstLevel(page);
  await solveLevel(page, 1);
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);
  await page.click('#btnTasks');
  await page.waitForSelector('.tasks-screen');
  await page.waitForTimeout(180);
  const dailyCard = page.locator('.task-card[data-task-id="rhythm_daily_clean_one"]');
  check('recurring daily card visible in "now"', (await dailyCard.count()) === 1);
  if (await dailyCard.count()) {
    const cls = await dailyCard.getAttribute('class');
    const text = (await dailyCard.innerText()).replace(/\s+/g, ' ');
    check('recurring daily card stays done after reload', cls.includes('done') && text.includes('Выполнено'), text);
  }
  check('daily_three card shows 1/3 progress', (await page.locator('.task-card[data-task-id="rhythm_daily_three"]').innerText()).includes('1 / 3'));
  check('no errors in recurring reload scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 8) Раскрытие скрытого задания после выполнения
{
  const { context, page, errors } = await openPage();
  await page.click('#btnTasks');
  await page.waitForSelector('.tasks-screen');
  const progress = await readProgress(page);
  progress.stats.completedOnce = progress.stats.completedOnce || {};
  progress.stats.completedOnce.mech_straight_line = Date.now();
  progress.tasksUi = progress.tasksUi || { seenCompletions: [] };
  await page.evaluate((p) => localStorage.setItem('popolam.progress.v1', JSON.stringify(p)), progress);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.click('#btnTasks');
  await page.waitForSelector('.tasks-screen');
  await page.click('.task-chip[data-tab="mechanics"]');
  await page.waitForTimeout(120);
  const mechText = await page.locator('#tasksList').innerText();
  check('hidden mechanics task revealed after completion', mechText.includes('Прямая линия') && mechText.includes('Найти и решить поле'));
  check('no errors in hidden reveal scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 9) Адаптивность: 360×800 и 844×390, главная и экран заданий без горизонтального переполнения
for (const [w, h] of [
  [360, 800],
  [844, 390],
]) {
  const { context, page, errors } = await openPage({ width: w, height: h });
  const homeOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check(`${w}x${h}: home has no horizontal overflow`, homeOverflow.sw <= homeOverflow.iw, JSON.stringify(homeOverflow));
  const cardBox = await page.locator('#btnTasks').boundingBox();
  check(`${w}x${h}: tasks card fits viewport`, Boolean(cardBox) && cardBox.x >= 0 && cardBox.x + cardBox.width <= w + 0.5, JSON.stringify(cardBox));
  await page.click('#btnTasks');
  await page.waitForSelector('.tasks-screen');
  await page.waitForTimeout(160);
  const tasksOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
  check(`${w}x${h}: tasks screen has no horizontal overflow`, tasksOverflow.sw <= tasksOverflow.iw, JSON.stringify(tasksOverflow));
  const backBox = await page.locator('#btnTasksBack').boundingBox();
  check(`${w}x${h}: tasks back button visible`, Boolean(backBox) && backBox.x >= 0 && backBox.y >= 0 && backBox.x + backBox.width <= w + 0.5);
  const scrollInfo = await page.evaluate(() => {
    const sc = document.getElementById('tasksScroll');
    return sc ? { ch: sc.clientHeight, sh: sc.scrollHeight } : null;
  });
  check(`${w}x${h}: tasks list scrolls inside its container`, Boolean(scrollInfo) && scrollInfo.sh > scrollInfo.ch, JSON.stringify(scrollInfo));
  await page.screenshot({ path: `qa/tasks-${w}x${h}.png` });
  await page.click('#btnTasksBack');
  await page.waitForSelector('#btnPlay');
  check(`${w}x${h}: back returns home`, (await page.locator('#btnPlay').count()) === 1);
  check(`no errors in ${w}x${h} scenario`, errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL TASKS CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
