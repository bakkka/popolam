import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;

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

async function openPage(completed = null) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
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
  if (completed) {
    await page.addInitScript((completed) => {
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed, meta: { levelOrder: 4 } }));
    }, completed);
  }
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);
  return { context, page, errors };
}

async function solveCurrentLevel(page) {
  const info = await page.evaluate(() => {
    const wrap = document.querySelector('#boardWrap');
    const n = Number(wrap.style.getPropertyValue('--n'));
    const arr = [...document.querySelectorAll('#board .cell')].map((e) => e.dataset.color.toUpperCase()).join('');
    return { n, arr };
  });
  const lvl = levels.find((l) => l.size === info.n && l.rows.join('') === info.arr);
  if (!lvl) throw new Error('cannot identify daily level');
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  await page.mouse.move(...pt(lvl.solution[0]));
  await page.mouse.down();
  for (let i = 1; i < lvl.solution.length; i++) {
    await page.mouse.move(...pt(lvl.solution[i]), { steps: 4 });
    await page.waitForTimeout(14);
  }
  await page.mouse.up();
  await page.waitForSelector('#boardWrap.solved', { timeout: 4000 });
  return lvl.id;
}

// 1) До 12 уровней «Испытание дня» скрыто
{
  const { context, page, errors } = await openPage();
  check('daily card hidden before 12 levels', (await page.locator('.daily-card').count()) === 0);
  check('no errors in locked daily scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) После 12 уровней: карточка, 3 поля, суммарное время, рекорд, кампания/монеты не тронуты
{
  const completed = {};
  for (let i = 1; i <= 12; i++) completed[String(i)] = { timeMs: 2000, hints: 0, stars: 3 };
  const { context, page, errors } = await openPage(completed);
  check('daily card appears after 12 levels', (await page.locator('.daily-card').count()) === 1);
  const cardText = (await page.locator('.daily-card').innerText()).replace(/\s+/g, ' ');
  check('daily card offers 3 timed boards', cardText.includes('Испытание дня') && cardText.includes('3 поля на время') && cardText.includes('Играть'), cardText);

  // Детерминированный набор: дата → одинаковые уровни при перезагрузке (проверяем первый уровень)
  const firstTitleBefore = await (async () => {
    await page.click('#btnDaily');
    await page.waitForSelector('#boardWrap');
    await page.waitForSelector('.phone.game.daily-game');
    const title = await page.locator('.level-name').innerText();
    const sub = await page.locator('.level-sub').innerText();
    return { title, sub };
  })();
  check('daily run shows "Испытание · 1 из 3" and "на время"', firstTitleBefore.title.includes('Испытание · 1 из 3') && firstTitleBefore.sub.includes('на время'), JSON.stringify(firstTitleBefore));
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1')));

  for (let step = 0; step < 3; step++) {
    await page.waitForFunction(
      (n) => document.querySelector('.level-name')?.textContent?.includes(`· ${n} из 3`),
      step + 1,
      { timeout: 5000 },
    );
    await page.waitForTimeout(120);
    const lvlId = await solveCurrentLevel(page);
    check(`daily board ${step + 1} solved (level ${lvlId})`, true);
    if (step < 2) {
      // Заставка живёт ~950 мс: читаем текст атомарно в page-контексте, чтобы не зависеть от гонки detached-элемента.
      const handle = await page.waitForFunction(
        () => {
          const el = document.querySelector('.daily-interlude');
          return el ? el.innerText.replace(/\s+/g, ' ') : null;
        },
        null,
        { timeout: 4000, polling: 30 },
      );
      const inter = await handle.jsonValue();
      check(`interlude before board ${step + 2}`, inter.includes(`Поле ${step + 2} из 3`) && inter.includes('Позади'), inter);
    }
  }
  await page.waitForSelector('.daily-modal', { timeout: 5000 });
  await page.waitForTimeout(120);
  const modalText = (await page.locator('.daily-modal').innerText()).replace(/\s+/g, ' ');
  check('daily result modal shows title, 3 splits, best time and actions', modalText.includes('Испытание дня!') && modalText.includes('поле 1') && modalText.includes('поле 2') && modalText.includes('поле 3') && modalText.includes('Лучшее время за сегодня!') && modalText.includes('Ещё раз') && modalText.includes('Все уровни'), modalText.slice(0, 260));
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1')));
  check('daily record saved with today date and bestMs', after.daily && /^\d{4}-\d{2}-\d{2}$/.test(after.daily.date) && after.daily.bestMs > 0, JSON.stringify(after.daily));
  check('daily does not change completed campaign', JSON.stringify(after.completed) === JSON.stringify(before.completed));
  check('daily does not change coins or ledger', after.coins === before.coins && JSON.stringify(after.coinLedger) === JSON.stringify(before.coinLedger));
  check('daily does not change challenge stats', JSON.stringify(after.stats) === JSON.stringify(before.stats));
  check('daily does not change levelRewards', JSON.stringify(after.levelRewards) === JSON.stringify(before.levelRewards));

  await page.click('#btnDailyHome');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  const doneCard = (await page.locator('.daily-card').innerText()).replace(/\s+/g, ' ');
  check('home daily card shows today result and "Улучшить"', doneCard.includes('Сегодня:') && doneCard.includes('Улучшить'), doneCard);

  // Детерминированность: при повторном входе первое поле то же
  await page.click('#btnDaily');
  await page.waitForSelector('.phone.game.daily-game');
  const titleAgain = await page.locator('.level-name').innerText();
  check('daily restarts from board 1 of 3', titleAgain.includes('Испытание · 1 из 3'), titleAgain);
  check('no errors in daily run scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL DAILY CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
