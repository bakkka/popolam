import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const lvl = levels[0];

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

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.click('#btnPlay');
await page.waitForSelector('#boardWrap');
await page.waitForTimeout(300);

const box = await page.locator('#boardWrap').boundingBox();
if (!box) throw new Error('no board box');
const n = lvl.size;
const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];

async function drag(points) {
  const s = pt(points[0]);
  await page.mouse.move(s[0], s[1]);
  await page.mouse.down();
  for (let i = 1; i < points.length; i++) {
    const p = pt(points[i]);
    await page.mouse.move(p[0], p[1], { steps: 6 });
    await page.waitForTimeout(35);
  }
  await page.mouse.up();
  await page.waitForTimeout(120);
}

await page.screenshot({ path: 'qa/shot-game-empty.png' });

// 1) Неверный разрез: от стартовой засечки к финишной с обходом (уровень 1 — прямая x=2)
await drag([[2, 0], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [2, 4]]);
const invalidStatus = await page.locator('#status').innerText();
const invalidClass = await page.locator('#cutLayer').getAttribute('class');
console.log('invalid status:', invalidStatus, '| svg class:', invalidClass);
await page.screenshot({ path: 'qa/shot-game-invalid.png' });

// 2) РЎР±СЂРѕСЃ Рё РїРѕРґСЃРєР°Р·РєР°
await page.click('#btnReset');
await page.click('#btnHint');
await page.waitForTimeout(150);
console.log('after hint:', await page.locator('#status').innerText(), '| timer:', await page.locator('#timer').innerText());
await page.screenshot({ path: 'qa/shot-game-hint.png' });
await page.click('#btnReset');

// 3) Правильный разрез по решению
const sol = lvl.solution;
const start = pt(sol[0]);
await page.mouse.move(start[0], start[1]);
await page.mouse.down();
const mid = Math.min(sol.length, 3);
for (let i = 1; i < mid; i++) {
  const p = pt(sol[i]);
  await page.mouse.move(p[0], p[1], { steps: 6 });
  await page.waitForTimeout(35);
}
await page.screenshot({ path: 'qa/shot-game-progress.png' });
for (let i = mid; i < sol.length; i++) {
  const p = pt(sol[i]);
  await page.mouse.move(p[0], p[1], { steps: 6 });
  await page.waitForTimeout(35);
}
await page.mouse.up();

await page.waitForTimeout(300);
await page.screenshot({ path: 'qa/shot-game-solved-anim.png' });
await page.waitForSelector('.result-modal', { timeout: 5000 });
await page.waitForTimeout(250);
await page.screenshot({ path: 'qa/shot-game-result.png' });

const stored = await page.evaluate(() => localStorage.getItem('popolam.progress.v1'));
console.log('progress:', stored);

// 4) РЎР»РµРґСѓСЋС‰РёР№ СѓСЂРѕРІРµРЅСЊ
await page.click('#btnNext');
await page.waitForTimeout(300);
console.log('next level header:', await page.locator('.level-name').innerText(), '|', await page.locator('.level-sub').innerText());

// 5) РќР°Р·Р°Рґ Рё СЃРїРёСЃРѕРє СѓСЂРѕРІРЅРµР№
await page.click('#btnBack');
await page.waitForSelector('#btnLevels');
await page.click('#btnLevels');
await page.waitForSelector('.levels-modal');
await page.waitForTimeout(250);
await page.screenshot({ path: 'qa/shot-levels-modal.png' });
console.log('levels modal items:', await page.locator('.level-btn').count());

console.log('errors:', errors.length ? errors : 'none');
await browser.close();

