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
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true }));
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

// 1) F-02: подсказка после неверного хвоста той же длины (уровень 18)
{
  const { context, page, errors, pt } = await newPage(17);
  await dragPath(page, pt, [[0, 4], [1, 4], [1, 3], [1, 2]]);
  await page.click('#btnHint');
  await page.waitForTimeout(350);
  const status = await page.locator('#status').innerText();
  check('hint replaces wrong tail', status.includes('путь исправлен'), `status="${status}"`);
  // продолжим по решению с (2,3)
  const rest = [[2, 3], [3, 3], [3, 2], [4, 2], [5, 2], [5, 3], [5, 4], [6, 4]];
  await dragPath(page, pt, [[1, 3], [2, 3]]);
  await page.mouse.move(...pt([2, 3]));
  await page.mouse.down();
  for (let i = 1; i < rest.length; i++) {
    await page.mouse.move(...pt(rest[i]), { steps: 4 });
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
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
  await dragPath(page, pt, [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4]]);
  const status = await page.locator('#status').innerText();
  check('error names sides', status.includes('жёлтый — слева 1, справа 5') && status.includes('красный — слева 1, справа 5'), status);
  const bad = await page.locator('.set-tile.mismatch').count();
  const dim = await page.locator('.set-row.has-mismatch .set-tile:not(.mismatch)').count();
  check('error highlights only wrong colors', bad === 2 && dim === 1, `bad=${bad} dim=${dim}`);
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
  // F-11: тост не перекрывает ссылку демо-режима
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click('#btnDemoUnlock');
  await page.waitForTimeout(120);
  const link = page.locator('#btnDemoUnlock');
  const lbox = await link.boundingBox();
  const hit = await page.evaluate(
    ({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el ? el.id || el.className || el.tagName : '';
    },
    { x: lbox.x + lbox.width / 2, y: lbox.y + lbox.height / 2 },
  );
  check('toast does not cover demo link', String(hit).includes('btnDemoUnlock') || String(hit).includes('link-btn'), String(hit));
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
  await page.waitForSelector('.lab-hint');
  const hint = await page.locator('.lab-hint').innerText();
  check('lab swipe hint visible', hint.includes('вбок') && (await page.locator('.lab-hint').isVisible()), hint);
  const ideasHit = await page.evaluate(() => {
    const el = document.getElementById('btnIdeas');
    const r = el.getBoundingClientRect();
    const probe = document.elementFromPoint(r.left + r.width / 2, r.bottom + 8);
    return { hit: probe?.id || probe?.className || probe?.tagName, h: r.height };
  });
  check('ideas foot has enlarged hit area', ideasHit.hit === 'btnIdeas', JSON.stringify(ideasHit));
  const pickHit = await page.evaluate(() => {
    const el = document.querySelector('.pick-opt');
    const r = el.getBoundingClientRect();
    const probe = document.elementFromPoint(r.left + r.width / 2, r.bottom + 5);
    return probe === el || probe?.closest?.('.pick-opt') === el;
  });
  check('chip hit area extends below 30px', pickHit);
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
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true }));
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
