import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const lvl = levels[0];

const designs = [
  'classic',
  'clay',
  'sumi',
  'herbarium',
  'bauhaus',
  'crystals',
  'knit',
  'aquarium',
  'blueprint',
  'toy',
  'graffiti',
];

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

for (const design of designs) {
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
    ({ design }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle: design, lineStyle: 'ribbon', panelStyle: 'set', motionStyle: 'soft', sound: true }),
      );
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true }));
    },
    { design },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(150);
  const homeInfo = await page.evaluate(() => {
    const foot = document.querySelector('.home-foot')?.getBoundingClientRect();
    return {
      design: document.documentElement.dataset.design,
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      footBottom: foot ? Math.round(foot.bottom) : null,
      ih: innerHeight,
      designs: document.querySelectorAll('.pick-opt[data-design]').length,
      lines: document.querySelectorAll('.pick-opt[data-style]').length,
      panels: document.querySelectorAll('.pick-opt[data-panel]').length,
      motions: document.querySelectorAll('.pick-opt[data-motion]').length,
      heroFill:
        [...document.querySelectorAll('.hero-art rect')]
          .map((r) => r.getAttribute('fill'))
          .find((f) => f && f !== 'rgba(255,255,255,.24)' && f !== 'none') ?? '',
    };
  });
  if (design !== 'classic' && homeInfo.heroFill === '#3f98a4') {
    console.log('hero palette did not change for', design);
    process.exitCode = 1;
  }
  if (design === 'classic') {
    console.log(
      'menu options:',
      JSON.stringify({ designs: homeInfo.designs, lines: homeInfo.lines, panels: homeInfo.panels, motions: homeInfo.motions }),
    );
    if (homeInfo.designs !== 11 || homeInfo.lines !== 11 || homeInfo.panels !== 0 || homeInfo.motions !== 4) {
      console.log('menu option count mismatch!');
      process.exitCode = 1;
    }
  }
  await page.screenshot({ path: `qa/lab-design-${design}-home.png` });
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(250);
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;
  const start = pt(sol[0]);
  await page.mouse.move(start[0], start[1]);
  await page.mouse.down();
  for (let i = 1; i < Math.min(sol.length, 5); i++) {
    const p = pt(sol[i]);
    await page.mouse.move(p[0], p[1], { steps: 5 });
    await page.waitForTimeout(45);
  }
  await page.waitForTimeout(220);
  await page.screenshot({ path: `qa/lab-design-${design}-game.png` });
  await page.mouse.up();
  const gameInfo = await page.evaluate(() => {
    const cut = document.querySelector('.cut-layer');
    const board = document.querySelector('.board');
    const cell = document.querySelector('.cell');
    const cs = cell ? getComputedStyle(cell) : null;
    return {
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      sh: document.documentElement.scrollHeight,
      ih: innerHeight,
      cutZ: cut ? Number(getComputedStyle(cut).zIndex) : 0,
      boardZ: board ? Number(getComputedStyle(board).zIndex) : 0,
      cellFilter: cs?.filter ?? 'none',
      cellBackdrop: cs?.backdropFilter ?? 'none',
    };
  });
  const perfOk = gameInfo.cutZ > gameInfo.boardZ && gameInfo.cellFilter === 'none' && gameInfo.cellBackdrop === 'none';
  console.log(
    design,
    '| home:',
    JSON.stringify(homeInfo),
    '| game:',
    JSON.stringify(gameInfo),
    '| perf:',
    perfOk ? 'ok' : 'FAIL',
    '| errors:',
    errors.length ? errors : 'none',
  );
  if (homeInfo.design !== design || homeInfo.sw > homeInfo.iw || gameInfo.sw > gameInfo.iw || !perfOk || errors.length) {
    process.exitCode = 1;
  }
  await context.close();
}
await browser.close();
