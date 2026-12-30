import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const allLevels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
// Классический 4×4 с исходным длинным путём первого уровня (в текущей нумерации id 12).
const origSol = JSON.stringify(JSON.parse(fs.readFileSync(path.resolve(__dirname, 'baseline/levels-1-195.json'), 'utf8')).levels[0].solution);
const lvl = allLevels.find((l) => l.size === 4 && l.mode !== 'blocks' && l.mode !== 'tri' && JSON.stringify(l.solution) === origSol) ?? allLevels[0];
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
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
await page.addInitScript(() => {
  localStorage.setItem('popolam.settings.v1', JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', winStyle: 'outline', sound: false, symbols: false }));
  localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true, coins: 0, meta: { levelOrder: 3 } }));
});
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.waitForSelector('#btnPlay');
await page.click('#btnLevels');
await page.waitForSelector('.levels-modal');
await page.click(`.level-btn[data-id="${lvl.id}"]`);
await page.waitForSelector('#boardWrap');
await page.waitForTimeout(200);
const box = await page.locator('#boardWrap').boundingBox();
const n = lvl.size;
const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];

async function state(label) {
  await page.waitForTimeout(450);
  const vals = await page.evaluate(() =>
    [...document.querySelectorAll('.cell')].map((c) => {
      const m = /translate\(([-\d.]+)%,\s*([-\d.]+)%\)\s*rotate\(([-\d.]+)deg\)/.exec(c.style.transform || '');
      return m ? { tx: parseFloat(m[1]), ty: parseFloat(m[2]), rot: parseFloat(m[3]) } : { tx: 0, ty: 0, rot: 0 };
    }),
  );
  const left = vals.filter((v) => v.tx < -0.01).length;
  const right = vals.filter((v) => v.tx > 0.01).length;
  const zero = vals.filter((v) => Math.abs(v.tx) < 0.01).length;
  const moved = vals.filter((v) => Math.hypot(v.tx, v.ty) > 0.01).length;
  console.log(label, { left, right, zeroX: zero, moved, total: vals.length, sample: vals[0] });
  if (label === 'at 5 edges' && moved !== vals.length) process.exitCode = 1;
}

const sol = lvl.solution;
const start = pt(sol[0]);
await page.mouse.move(start[0], start[1]);
await page.mouse.down();
for (let i = 1; i <= 5; i++) {
  const p = pt(sol[i]);
  await page.mouse.move(p[0], p[1], { steps: 5 });
  await page.waitForTimeout(50);
}
await state('at 5 edges');
await page.screenshot({ path: 'qa/live-split-5.png' });

// Ведём обратно к началу
for (let i = 4; i >= 0; i--) {
  const p = pt(sol[i]);
  await page.mouse.move(p[0], p[1], { steps: 5 });
  await page.waitForTimeout(50);
}
await state('back to start');
await page.mouse.up();
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
