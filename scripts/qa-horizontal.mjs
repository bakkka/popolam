import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;

const variants = [
  { label: 'h4', index: levels.findIndex((l) => l.orientation === 'h' && l.size === 4) },
  { label: 'h6', index: levels.findIndex((l) => l.orientation === 'h' && l.size === 6) },
];

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

for (const v of variants) {
  const lvl = levels[v.index];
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
      JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', sound: true }),
    );
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true, meta: { levelOrder: 3 } }));
  });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click(`.level-btn[data-level="${v.index}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(200);

  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;

  async function values() {
    return page.evaluate(() =>
      [...document.querySelectorAll('.cell')].map((c) => {
        const m = /translate\(([-\d.]+)%,\s*([-\d.]+)%\)\s*rotate\(([-\d.]+)deg\)\s*scale\(([-\d.]+)\)/.exec(c.style.transform || '');
        return m
          ? { tx: parseFloat(m[1]), ty: parseFloat(m[2]), rot: parseFloat(m[3]), sc: parseFloat(m[4]) }
          : { tx: 0, ty: 0, rot: 0, sc: 1 };
      }),
    );
  }

  // Ведём до середины
  const mid = Math.max(2, Math.floor(sol.length * 0.55));
  const start = pt(sol[0]);
  await page.mouse.move(start[0], start[1]);
  await page.mouse.down();
  for (let i = 1; i < mid; i++) {
    const p = pt(sol[i]);
    await page.mouse.move(p[0], p[1], { steps: 5 });
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(420);
  const live = await values();
  const up = live.filter((c) => c.ty < -0.01).length;
  const down = live.filter((c) => c.ty > 0.01).length;
  const zero = live.filter((c) => Math.abs(c.ty) < 0.01).length;
  const moved = live.filter((c) => Math.hypot(c.tx, c.ty) > 0.01 || c.sc < 0.995).length;
  console.log(
    `${v.label} (level #${lvl.id}, ${n}×${n}, start ${JSON.stringify(lvl.start)}, end ${JSON.stringify(lvl.end)}) live: moved=${moved}/${live.length} up=${up} down=${down} zeroY=${zero} sample=${JSON.stringify(live.find((c) => Math.abs(c.ty) > 0.01) || live[0])}`,
  );
  if (moved !== live.length) process.exitCode = 1;
  await page.screenshot({ path: `qa/horizontal-${v.label}-progress.png` });

  for (let i = mid; i < sol.length; i++) {
    const p = pt(sol[i]);
    await page.mouse.move(p[0], p[1], { steps: 5 });
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
  await page.waitForTimeout(250);
  const solved = await values();
  const solvedUp = solved.filter((c) => c.ty < -1).length;
  const solvedDown = solved.filter((c) => c.ty > 1).length;
  console.log(`${v.label} solved: up=${solvedUp} down=${solvedDown} modal=${await page.locator('.result-modal').count()} errors=${errors.length ? errors : 'none'}`);
  await page.screenshot({ path: `qa/horizontal-${v.label}-result.png` });
  await context.close();
}
await browser.close();
