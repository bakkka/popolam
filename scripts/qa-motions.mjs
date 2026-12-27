import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const lvl = levels[0]; // 4×4

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

for (const motion of ['soft', 'spring', 'snap', 'wave', 'float', 'none']) {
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
    ({ motion }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ lineStyle: 'ribbon', panelStyle: 'halves', motionStyle: motion, sound: true }),
      );
    },
    { motion },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  console.log(motion, '| html data-motion:', await page.evaluate(() => document.documentElement.dataset.motion));

  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(150);
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;
  const start = pt(sol[0]);
  await page.mouse.move(start[0], start[1]);
  await page.mouse.down();
  for (let i = 1; i < sol.length; i++) {
    const p = pt(sol[i]);
    await page.mouse.move(p[0], p[1], { steps: 5 });
    await page.waitForTimeout(35);
  }
  await page.mouse.up();

  // сразу после победы смотрим тайминги и классы эффектов
  const info = await page.evaluate(() => {
    const cell = document.querySelector('.cell');
    const cs = cell ? getComputedStyle(cell) : null;
    return {
      cellDur: cs?.transitionDuration,
      cellDelay: cs?.transitionDelay,
      cellEase: cs?.transitionTimingFunction,
      delays: [...document.querySelectorAll('.cell')].map((c) => c.style.getPropertyValue('--split-delay')),
      bounce: [...document.querySelectorAll('.cell.bounce')].length,
      floating: [...document.querySelectorAll('.cell.floating')].length,
      lineDash: (() => {
        const line = document.querySelector('.seg-line.growable');
        return line ? getComputedStyle(line).strokeDashoffset : null;
      })(),
    };
  });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  const modalAnim = await page.evaluate(() => {
    const m = document.querySelector('.modal');
    return m ? getComputedStyle(m).animationDuration : null;
  });
  console.log(motion, '| cellDur:', info.cellDur, '| ease:', info.cellEase, '| delays:', [...new Set(info.delays)], '| bounce:', info.bounce, '| floating:', info.floating, '| modalAnim:', modalAnim, '| errors:', errors.length ? errors : 'none');
  await page.screenshot({ path: `qa/motion-${motion}.png` });
  await context.close();
}
await browser.close();
