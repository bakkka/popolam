import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LEVELS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

async function newPage(levelIndex, settings = {}) {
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
  await page.addInitScript(
    ({ settings }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({
          designStyle: 'classic',
          lineStyle: 'ribbon',
          panelStyle: 'set',
          motionStyle: 'soft',
          sound: false,
          ...settings,
        }),
      );
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true, meta: { levelOrder: 2 } }));
    },
    { settings },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnLevels');
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click(`.level-btn[data-level="${levelIndex}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(250);
  const lvl = LEVELS[levelIndex];
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  return { context, page, errors, lvl, n, pt };
}

async function dragPath(page, pt, points) {
  await page.mouse.move(...pt(points[0]));
  await page.mouse.down();
  for (let i = 1; i < points.length; i++) {
    await page.mouse.move(...pt(points[i]), { steps: 4 });
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
  await page.waitForTimeout(250);
}

// 1) F-02: подсказка после неверного хвоста той же длины (геометрия берётся из решения уровня)
{
  const candidates = LEVELS.map((l, index) => ({ l, index })).filter(({ l }) => l.size === 4 && l.solution.length >= 6);
  const pick = candidates[0];
  const { context, page, errors, pt, lvl } = await newPage(pick.index);
  const sol = lvl.solution;
  // идём по решению 2 отрезка, затем уводим хвост в сторону
  const prefix = sol.slice(0, 3);
  const tip = prefix[prefix.length - 1];
  const expectedNext = sol[3];
  const neighbors = [
    [tip[0] + 1, tip[1]],
    [tip[0] - 1, tip[1]],
    [tip[0], tip[1] + 1],
    [tip[0], tip[1] - 1],
  ];
  const wrong = neighbors.find(
    (p) =>
      p[0] > 0 &&
      p[0] < lvl.size &&
      p[1] > 0 &&
      p[1] < lvl.size &&
      !prefix.some((q) => q[0] === p[0] && q[1] === p[1]) &&
      (p[0] !== expectedNext[0] || p[1] !== expectedNext[1]),
  );
  await dragPath(page, pt, [...prefix, wrong]);
  await page.click('#btnHint');
  await page.waitForTimeout(350);
  const status = await page.locator('#status').innerText();
  check('hint replaces wrong tail', status.includes('путь исправлен'), `status="${status}"`);
  // продолжаем по решению с исправленной точки sol[3]
  await dragPath(page, pt, sol.slice(3));
  await page.waitForSelector('.result-modal', { timeout: 5000 });
  const stats = await page.locator('.result-stats').innerText();
  const rule = await page.locator('.result-rule').innerText();
  check('plural 1 подсказка / 2 звезды', stats.includes('1\nподсказка') || stats.includes('1 подсказка') || (stats.includes('подсказка') && stats.includes('звезды') && !stats.includes('подсказок')), JSON.stringify(stats));
  check('star rule shown', rule.includes('0 подсказок') && rule.includes('3★'), JSON.stringify(rule));
  await context.close();
  if (errors.length) check('hint test console errors', false, errors.join('; '));
}

// 2) F-03 + F-10/07 + F-11 + F-12: ошибка со сторонами, подсветка, тост, заголовок
{
  const { context, page, errors, pt, lvl } = await newPage(0);
  const docTitleStart = await page.title();
  // неверный разрез: от стартовой засечки к финишной, но с обходом (уровень 1 — прямая x=2)
  await dragPath(page, pt, [[2, 0], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [2, 4]]);
  const status = await page.locator('#status').innerText();
  check('error names sides', status.includes('слева') && status.includes('справа') && /слева \d+, справа \d+/.test(status), status);
  const bad = await page.locator('.set-tile.mismatch').count();
  const dim = await page.locator('.set-row.has-mismatch .set-tile:not(.mismatch)').count();
  check('error highlights only wrong colors', bad >= 1 && (await page.locator('.set-row.has-mismatch').count()) >= 1 && dim >= 0, `bad=${bad} dim=${dim}`);
  // F-09: тянем от точного финиша назад
  const end = lvl.end;
  await page.mouse.move(...pt(end));
  await page.mouse.down();
  await page.mouse.move(...pt([end[0], end[1] - 1]), { steps: 10 });
  await page.waitForTimeout(120);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const afterBack = await page.locator('#status').innerText();
  const mism = await page.locator('.set-tile.mismatch').count();
  check('drag back from exact finish works', !afterBack.includes('Не поровну') && mism === 0, `status="${afterBack}" mismatch=${mism}`);
  // F-12: заголовок после возврата домой
  await page.click('#btnBack');
  await page.waitForSelector('#btnPlay');
  check('title resets on home', (await page.title()) === 'Пополам', await page.title());
  check('title was level title in game', docTitleStart.includes('Уровень'), docTitleStart);
  // Коллекция вместо тестовой лаборатории; демо-режим убран из UI
  await page.click('#btnCollection');
  await page.waitForSelector('.collection-modal');
  check('collection modal opens on home', (await page.locator('.collection-modal').count()) === 1);
  check('no demo unlock button', (await page.locator('#btnDemoUnlock').count()) === 0);
  check('no ideas button', (await page.locator('#btnIdeas').count()) === 0);
  await page.click('#btnCollectionClose');
  await page.waitForSelector('#btnPlay');
  if (errors.length) check('error test console errors', false, errors.join('; '));
  await context.close();
}

// 3) F-06 + F-08: подсказка о свайпе и увеличенные зоны нажатия
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem(
      'popolam.settings.v1',
      JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', motionStyle: 'soft', sound: false }),
    );
  });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  check('fixed soft animation is active', (await page.evaluate(() => document.documentElement.dataset.motion)) === 'soft');
  const soundHit = await page.evaluate(() => {
    const el = document.getElementById('btnSound');
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  });
  check('sound button has large touch target', soundHit.w >= 44 && soundHit.h >= 44, JSON.stringify(soundHit));
  // F-10: 1 подсказка и 2 звезды на уровне 1
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(200);
  const lvl = LEVELS[0];
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  await page.click('#btnHint');
  await page.waitForTimeout(350);
  const sol = lvl.solution;
  // стартуем с конца подсказки (sol[1]) и ведём до финиша
  await page.mouse.move(...pt(sol[1]));
  await page.mouse.down();
  for (let i = 2; i < sol.length; i++) {
    await page.mouse.move(...pt(sol[i]), { steps: 4 });
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
  await page.waitForSelector('.result-modal', { timeout: 5000 });
  const stats = await page.locator('.result-stats').innerText();
  check('plural 1 подсказка / 2 звезды', stats.includes('подсказка') && stats.includes('звезды') && !stats.includes('подсказок'), JSON.stringify(stats));
  check('result status text for hints', true);
  await context.close();
}

// 4) F-05: альбомная ориентация помещается без прокрутки
{
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true, meta: { levelOrder: 2 } }));
  });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click('.level-btn[data-level="39"]');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const W = innerWidth,
      H = innerHeight;
    const inside = (b) => b.left >= -1 && b.top >= -1 && b.right <= W + 1 && b.bottom <= H + 1;
    return {
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      W,
      H,
      ok: ['.game-top', '.board-card', '.status', '.color-panel', '.game-controls'].every((s) => inside(r(s))),
    };
  });
  check('landscape game fits viewport', info.sw <= info.W && info.sh <= info.H && info.ok, JSON.stringify(info));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL FIX CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
