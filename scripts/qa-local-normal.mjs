import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const allLevels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
// Уровень 2 (4×4, 5 цветов): первый отрезок вправо по нижней границе, затем вверх — есть поворот.
const lvl = allLevels.find((l) => l.id === 2);
if (!lvl) throw new Error('classic 4×4 level #2 not found');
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
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => {
  localStorage.setItem(
    'popolam.settings.v1',
    JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', winStyle: 'outline', sound: false, symbols: false }),
  );
  localStorage.setItem(
    'popolam.progress.v1',
    JSON.stringify({ completed: {}, demoUnlockAll: true, coins: 0, meta: { levelOrder: 4 } }),
  );
});
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.click('#btnLevels');
await page.waitForSelector('.levels-modal');
await page.click(`.level-btn[data-id="${lvl.id}"]`);
await page.waitForSelector('#boardWrap');
await page.waitForTimeout(200);
console.log('level:', lvl.id);
const box = await page.locator('#boardWrap').boundingBox();
const n = lvl.size;
const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
const sol = lvl.solution;
// Ведём до индекса 3: вниз, затем вправо по горизонтали
const start = pt(sol[0]);
await page.mouse.move(start[0], start[1]);
await page.mouse.down();
for (let i = 1; i <= 3; i++) {
  const p = pt(sol[i]);
  await page.mouse.move(p[0], p[1], { steps: 6 });
  await page.waitForTimeout(45);
}
await page.mouse.up();
await page.waitForTimeout(450);
const cells = await page.evaluate(() =>
  [...document.querySelectorAll('.cell')].map((c) => {
    const m = /translate\(([-\d.]+)%,\s*([-\d.]+)%\)/.exec(c.style.transform || '');
    return m ? { tx: parseFloat(m[1]), ty: parseFloat(m[2]) } : { tx: 0, ty: 0 };
  }),
);
console.log('path prefix:', JSON.stringify(sol.slice(0, 4)));
console.log('row0 cells (tx,ty):', cells.slice(0, 4).map((c) => `(${c.tx}, ${c.ty})`).join(' '));
console.log('row1 cells (tx,ty):', cells.slice(4, 8).map((c) => `(${c.tx}, ${c.ty})`).join(' '));
const [c0, c1, c2, c3] = cells;
const [r1c0, r1c1, r1c2, r1c3] = cells.slice(4, 8);
const moved = cells.filter((c) => Math.hypot(c.tx, c.ty) > 0.5).length;
const near = (a, b) => Math.abs(a - b) < 0.12;
const failed = [
  ['all 16 cells move', moved === 16],
  ['cells left of vertical cut move left', near(r1c0.tx, -25.36) && near(r1c0.ty, 0)],
  ['cells right of vertical cut move right', near(r1c1.tx, 25.36) && near(r1c1.ty, 0) && near(r1c2.tx, 25.36) && near(r1c2.ty, 0) && near(r1c3.tx, 25.36) && near(r1c3.ty, 0)],
  ['top-left corner moves diagonally up-left', near(c0.tx, -17.93) && near(c0.ty, -17.93)],
  ['top row right of cut moves up-right and diagonally', near(c1.tx, 17.93) && near(c1.ty, -17.93) && near(c2.tx, 24.06) && near(c2.ty, -8.02) && near(c3.tx, 24.87) && near(c3.ty, -4.97)],
].filter(([, ok]) => !ok);
console.log('moved cells:', moved, '/', cells.length);
console.log('local-normal checks:', failed.length ? failed.map(([name]) => name).join('; ') : 'ok');
if (failed.length || errors.length) process.exitCode = 1;
console.log('errors:', errors.length ? errors : 'none');
await page.screenshot({ path: 'qa/local-normal-turn.png' });
await browser.close();
