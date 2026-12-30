import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const lvl = levels.find((l) => l.size === 6 && l.mode !== 'tri' && l.mode !== 'blocks' && l.colors.length === 4); // 6×6, 4 цвета

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

for (const panel of ['set']) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(
    ({ panel }) => {
      localStorage.setItem('popolam.settings.v1', JSON.stringify({ lineStyle: 'ribbon', panelStyle: panel, sound: true }));
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true, meta: { levelOrder: 4 } }));
    },
    { panel },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click(`.level-btn[data-level="${levels.indexOf(lvl)}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(200);

  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;
  const start = pt(sol[0]);
  await page.mouse.move(start[0], start[1]);
  await page.mouse.down();
  for (let i = 1; i < Math.min(sol.length, 6); i++) {
    const p = pt(sol[i]);
    await page.mouse.move(p[0], p[1], { steps: 5 });
    await page.waitForTimeout(70);
  }
  await page.waitForTimeout(450);
  await page.screenshot({ path: `qa/panel-${panel}.png` });

  // Проверяем, что клетки реально сдвигаются
  const shifts = await page.evaluate(() =>
    [...document.querySelectorAll('.cell')].map((c) => getComputedStyle(c).transform).filter((t) => t && t !== 'none').length,
  );
  const transformSample = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.cell')];
    const c = cells.find((el) => (el.style.transform || '').includes('translate(')) ?? cells[0];
    const tf = c?.style.transform || '';
    const m = /translate\(([-\d.]+)%,\s*([-\d.]+)%\)\s*rotate\(([-\d.]+)deg\)/.exec(tf);
    return m ? m[1] + '% / ' + m[3] + 'deg' : '0% / 0deg';
  });
  const panelInfo = await page.evaluate(() => {
    const panel = document.querySelector('.color-panel');
    return {
      tiles: [...document.querySelectorAll('.set-tile b')].map((el) => el.textContent).join(''),
      hasTimesTwo: panel ? /×2|x2/i.test(panel.textContent ?? '') : false,
    };
  });
  console.log(panel, '| shifted cells:', shifts, '| sample:', transformSample, '| tiles:', panelInfo.tiles || '-', '| x2:', panelInfo.hasTimesTwo, '| errors:', errors.length ? errors : 'none');

  // Проверяем «склеивание» после сброса
  await page.mouse.up();
  await page.click('#btnReset');
  await page.waitForTimeout(500);
  const afterReset = await page.evaluate(() =>
    [...document.querySelectorAll('.cell')]
      .map((c) => (/translate\(([-\d.]+)%/.exec(c.style.transform || '') || [])[1] || '0.00')
      .filter((v) => v !== '0.00' && v !== '-0.00').length,
  );
  console.log(panel, '| non-zero shifts after reset:', afterReset);
  await context.close();
}
await browser.close();
