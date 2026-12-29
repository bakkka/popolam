import { chromium } from 'playwright-core';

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

async function open({ design = 'classic', width = 390, height = 844, coins = 1250, completedCount = 0 } = {}) {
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
    ({ design, coins, completedCount }) => {
      const completed = {};
      for (let i = 1; i <= completedCount; i++) completed[String(i)] = { timeMs: 1000, hints: 0, stars: 3 };
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle: design, lineStyle: 'ribbon', panelStyle: 'set', sound: false }),
      );
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed, coins, meta: { levelOrder: 3 } }));
    },
    { design, coins, completedCount },
  );
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(160);
  return { context, page, errors };
}

// 1) Монеты в правом верхнем углу, дублирующая кнопка «Уровни» убрана
{
  const { context, page, errors } = await open();
  const header = await page.evaluate(() => {
    const top = document.querySelector('.home-top');
    const coin = top?.querySelector('#homeCoins');
    const bal = top?.querySelector('#coinBalance');
    const r = coin?.getBoundingClientRect();
    const topR = top?.getBoundingClientRect();
    return {
      hasCoin: Boolean(coin && bal),
      balance: bal?.textContent,
      inRightHalf: Boolean(r && topR && r.left > topR.left + topR.width * 0.55),
      topLevels: Boolean(top?.querySelector('#btnLevels')),
      levelsText: document.querySelector('#btnLevels')?.textContent,
      coinRowInProgress: Boolean(document.querySelector('.home-progress #homeCoins')),
    };
  });
  check('coin balance sits in top-right header', header.hasCoin && header.balance === '1250' && header.inRightHalf, JSON.stringify(header));
  check('duplicated header Levels button removed; "Все уровни" remains below', !header.topLevels && header.levelsText?.includes('Все уровни') && !header.coinRowInProgress, JSON.stringify(header));
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(100);
  check('top-right coins open chests modal', (await page.locator('.chests-modal').count()) === 1);
  await context.close();
}

// 2) Новые цены сундуков и три набора доната
{
  const { context, page, errors } = await open({ coins: 2000 });
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(120);
  const text = (await page.locator('.chests-modal').innerText()).replace(/\s+/g, ' ');
  const btnTexts = await page.locator('.chest-open-btn').allInnerTexts();
  check('chest prices raised to 300/480/700', btnTexts.some((t) => t.includes('300')) && btnTexts.filter((t) => t.includes('480')).length === 2 && btnTexts.some((t) => t.includes('700')), JSON.stringify(btnTexts));
  check('chests have odds bars and legends', (await page.locator('.chest-card').count()) === 4 && (await page.locator('.chest-odds-bar').count()) === 4 && (await page.locator('.odds-legend-item').count()) >= 12);
  const bundles = await page.locator('.bundle-card').count();
  check('three new donation bundles shown', bundles === 3 && text.includes('$0.99') && text.includes('$2.49') && text.includes('$4.99') && text.includes('«Спасибо!»') && text.includes('«Друг „Пополам“»') && text.includes('«Меценат»'), `bundles=${bundles}`);
  check('donation note explains Android-only purchase', text.includes('Покупки доступны в приложении для Android'));
  check('no errors in chests scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Динамичность: «Задания» и «Сундуки» меняют панели/акценты вместе со стилем
{
  async function readTheme(design) {
    const { context, page } = await open({ design, completedCount: 100 });
    const applied = await page.evaluate(() => document.documentElement.dataset.design);
    await page.click('#btnTasks');
    await page.waitForSelector('.tasks-screen');
    await page.waitForTimeout(160);
    const tasks = await page.evaluate(() => {
      const screen = document.querySelector('.tasks-screen');
      const card = document.querySelector('.task-card');
      const chip = document.querySelector('.task-chip.active');
      const cs = getComputedStyle(screen);
      const cardCs = card ? getComputedStyle(card) : null;
      return {
        panel: cs.getPropertyValue('--ui-panel').trim(),
        accent: cs.getPropertyValue('--ui-accent').trim(),
        cardBg: cardCs ? `${cardCs.backgroundImage}|${cardCs.backgroundColor}` : '',
        cardColor: cardCs ? cardCs.color : '',
        chipBg: chip ? `${getComputedStyle(chip).backgroundImage}|${getComputedStyle(chip).backgroundColor}` : '',
      };
    });
    await page.click('.task-chip[data-tab="collection"]');
    await page.waitForTimeout(120);
    const visibleCards = await page.locator('.task-card').count();
    await page.click('#btnTasksBack');
    await page.waitForSelector('#btnPlay');
    await page.waitForTimeout(80);
    await page.click('#homeCoins');
    await page.waitForSelector('.chests-modal');
    await page.waitForTimeout(120);
    const chests = await page.evaluate(() => {
      const modal = document.querySelector('.chests-modal');
      const cs = getComputedStyle(modal);
      const card = document.querySelector('.chest-card');
      const ccs = card ? getComputedStyle(card) : null;
      return {
        modalBg: `${cs.backgroundImage}|${cs.backgroundColor}`,
        modalColor: cs.color,
        cardBg: ccs ? `${ccs.backgroundImage}|${ccs.backgroundColor}` : '',
      };
    });
    await context.close();
    return { applied, tasks, visibleCards, chests };
  }
  const classic = await readTheme('classic');
  const neon = await readTheme('neon');
  const winter = await readTheme('winter');
  check('classic vs neon themes apply different UI variables', classic.applied === 'classic' && neon.applied === 'neon' && classic.tasks.panel !== neon.tasks.panel && classic.tasks.accent !== neon.tasks.accent, JSON.stringify({ c: classic.tasks.panel, n: neon.tasks.panel }));
  check('tasks cards and chips are repainted per theme', classic.tasks.cardBg !== neon.tasks.cardBg && classic.tasks.chipBg !== neon.tasks.chipBg && classic.tasks.cardColor !== neon.tasks.cardColor, JSON.stringify({ classic: classic.tasks.cardColor, neon: neon.tasks.cardColor }));
  check('chests modal is repainted per theme (classic/neon/winter differ)', classic.chests.modalBg !== neon.chests.modalBg && neon.chests.modalBg !== winter.chests.modalBg && classic.chests.cardBg !== neon.chests.cardBg, JSON.stringify({ classic: classic.chests.modalColor, neon: neon.chests.modalColor, winter: winter.chests.modalColor }));
  check('category tab renders tasks in each theme', classic.visibleCards > 20 && neon.visibleCards === classic.visibleCards, `${classic.visibleCards}/${neon.visibleCards}`);
}

// 4) Адаптивность новых экранов: 360×800 и 844×390
for (const [w, h] of [
  [360, 800],
  [844, 390],
]) {
  const { context, page, errors } = await open({ width: w, height: h, design: 'classic' });
  const homeOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  const coinBox = await page.locator('#homeCoins').boundingBox();
  check(`${w}x${h}: coin chip fits header without overflow`, homeOverflow.sw <= homeOverflow.iw && Boolean(coinBox) && coinBox.x >= 0 && coinBox.x + coinBox.width <= w + 0.5, JSON.stringify({ homeOverflow, coinBox }));
  await page.click('#btnTasks');
  await page.waitForSelector('.tasks-screen');
  await page.waitForTimeout(150);
  const tasksOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check(`${w}x${h}: redesigned tasks screen has no horizontal overflow`, tasksOverflow.sw <= tasksOverflow.iw, JSON.stringify(tasksOverflow));
  await page.click('#btnTasksBack');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(80);
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(150);
  const chestsOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  const modalBox = await page.locator('.chests-modal').boundingBox();
  check(`${w}x${h}: redesigned chests modal fits viewport`, chestsOverflow.sw <= chestsOverflow.iw && Boolean(modalBox) && modalBox.x >= 0 && modalBox.x + modalBox.width <= w + 0.5, JSON.stringify({ chestsOverflow, modalBox }));
  check(`no errors in ${w}x${h} redesign scenario`, errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL UI REDESIGN CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
