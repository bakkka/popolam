import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const lvl = levels.find((l) => l.size === 6 && l.mode !== 'tri' && l.mode !== 'blocks'); // 6×6
const completedAll = Object.fromEntries(
  levels.map((l) => [String(l.id), { timeMs: 1000, hints: 0, stars: 3 }]),
);

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

for (const style of [
  'classic',
  'ribbon',
  'thread',
  'dashed',
  'bolt',
  'chain',
  'chalk',
  'snake',
  'train',
  'water',
  'glow',
  'laser',
  'rainbow',
  'aurora',
  'vine',
  'soap',
  'crystal',
  'candy',
  'piano',
  'metro',
  'circuit',
  'zipper','paws','road','brick','rope','magnet','equalizer','feather','phone','thermometer','braid','beads','dna','vitrage','honey','garland','film','puzzle','octopus','magma',
]) {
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
    ({ style, completedAll }) => {
      localStorage.setItem('popolam.settings.v1', JSON.stringify({ lineStyle: style, sound: true }));
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: completedAll, meta: { levelOrder: 4 } }));
    },
    { style, completedAll },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click(`.level-btn[data-level="${levels.indexOf(lvl)}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(250);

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
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(250);
  await page.screenshot({ path: `qa/line-${style}.png` });
  await page.mouse.up();
  console.log(style, 'errors:', errors.length ? errors : 'none');
  await context.close();
}
await browser.close();
