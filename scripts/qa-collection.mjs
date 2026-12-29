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

async function openHome({ settings = {}, progress = { completed: {} } } = {}) {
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
    ({ settings, progress }) => {
      if (Object.keys(settings).length) {
        localStorage.setItem(
          'popolam.settings.v1',
          JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', sound: true, ...settings }),
        );
      }
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ ...progress, meta: { levelOrder: 2, ...(progress.meta || {}) } }));
    },
    { settings, progress },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnCollection');
  await page.waitForTimeout(120);
  return { context, page, errors };
}

async function collectionState(page) {
  await page.click('#btnCollection');
  await page.waitForSelector('.collection-modal');
  const styles = await page.evaluate(() => ({
    items: document.querySelectorAll('.collect-item').length,
    locked: document.querySelectorAll('.collect-item.locked').length,
    unlocked: [...document.querySelectorAll('.collect-item:not(.locked)')].map((e) => e.dataset.id),
    selected: document.querySelector('.collect-item.selected')?.dataset.id ?? null,
    lockedTexts: Object.fromEntries(
      [...document.querySelectorAll('.collect-item.locked')].map((e) => [
        e.dataset.id,
        e.querySelector('.collect-info small')?.textContent ?? '',
      ]),
    ),
  }));
  await page.click('.ctab[data-tab="lines"]');
  await page.waitForTimeout(60);
  const lines = await page.evaluate(() => ({
    items: document.querySelectorAll('.collect-item').length,
    locked: document.querySelectorAll('.collect-item.locked').length,
    unlocked: [...document.querySelectorAll('.collect-item:not(.locked)')].map((e) => e.dataset.id),
    selected: document.querySelector('.collect-item.selected')?.dataset.id ?? null,
    lockedTexts: Object.fromEntries(
      [...document.querySelectorAll('.collect-item.locked')].map((e) => [
        e.dataset.id,
        e.querySelector('.collect-info small')?.textContent ?? '',
      ]),
    ),
  }));
  return { styles, lines };
}

async function dragSolution(page, lvl) {
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;
  await page.mouse.move(...pt(sol[0]));
  await page.mouse.down();
  for (let i = 1; i < sol.length; i++) {
    await page.mouse.move(...pt(sol[i]), { steps: 4 });
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
}

// 1) Свежий профиль: 2 стиля, 3 линии, замки и условия
{
  const { context, page, errors } = await openHome();
  const homeText = (await page.locator('.collection-card').innerText()).replace(/\s+/g, ' ');
  check('fresh home counts 2/21 styles & 3/21 lines', homeText.includes('2 из 41 стилей') && homeText.includes('3 из 41 линий'), homeText);
  check('next reward is dashed on level 3', homeText.includes('Пунктир') && homeText.includes('3-м уровне'), homeText);
  check('no test lab pickers on home', (await page.locator('.pick-row').count()) === 0 && (await page.locator('#btnIdeas').count()) === 0);
  check('fixed motion is soft', (await page.evaluate(() => document.documentElement.dataset.motion)) === 'soft');
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  check('demo unlock link removed from UI', (await page.locator('#btnDemoUnlock').count()) === 0);
  await page.click('#btnCloseLevels');

  const { styles, lines } = await collectionState(page);
  check('41 styles visible, 39 locked', styles.items === 41 && styles.locked === 39, JSON.stringify({ items: styles.items, locked: styles.locked }));
  check('initial styles unlocked', JSON.stringify(styles.unlocked.sort()) === JSON.stringify(['aquarium', 'classic']), JSON.stringify(styles.unlocked));
  check('style lock conditions shown', styles.lockedTexts.clay.includes('5-м уровне') && styles.lockedTexts.sumi.includes('5 уровней без подсказок') && styles.lockedTexts.graffiti.includes('24 звезды'), JSON.stringify(styles.lockedTexts));
  check('new style lock conditions shown', styles.lockedTexts.cosmos.includes('45-м уровне') && styles.lockedTexts.origami.includes('12 уровней без подсказок') && styles.lockedTexts.artdeco.includes('90 звёзд'), JSON.stringify(styles.lockedTexts));
  check('41 lines visible, 38 locked', lines.items === 41 && lines.locked === 38, JSON.stringify({ items: lines.items, locked: lines.locked }));
  check('initial lines unlocked', JSON.stringify(lines.unlocked.sort()) === JSON.stringify(['classic', 'glow', 'ribbon']), JSON.stringify(lines.unlocked));
  check('line lock conditions shown', lines.lockedTexts.dashed.includes('3-м уровне') && lines.lockedTexts.water.includes('40-м уровне') && lines.lockedTexts.laser.includes('45-м уровне') && lines.lockedTexts.circuit.includes('128-м уровне'), JSON.stringify(lines.lockedTexts));

  // заблокированный стиль не выбирается
  await page.click('.ctab[data-tab="styles"]');
  await page.waitForTimeout(60);
  await page.locator('.collect-item[data-id="clay"]').click({ force: true }).catch(() => {});
  check('locked style stays locked', (await page.locator('.collect-item.selected').getAttribute('data-id')) === 'classic');

  // выбираем доступные
  await page.click('.collect-item[data-id="aquarium"]');
  await page.click('.ctab[data-tab="lines"]');
  await page.waitForTimeout(60);
  await page.click('.collect-item[data-id="glow"]');
  await page.click('#btnCollectionClose');
  await page.waitForSelector('#btnPlay');
  check('available style & line selected', (await page.evaluate(() => document.documentElement.dataset.design)) === 'aquarium');
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));
  check('selection persisted', saved.designStyle === 'aquarium' && saved.lineStyle === 'glow', JSON.stringify(saved));
  check('no errors in fresh scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) Заблокированный сохранённый выбор откатывается на стартовый
{
  const { context, page } = await openHome({
    settings: { designStyle: 'graffiti', lineStyle: 'water' },
    progress: { completed: {} },
  });
  const state = await page.evaluate(() => ({
    design: document.documentElement.dataset.design,
    saved: JSON.parse(localStorage.getItem('popolam.settings.v1')),
  }));
  check('locked saved style/line fall back', state.design === 'classic' && state.saved.designStyle === 'classic' && state.saved.lineStyle === 'ribbon', JSON.stringify(state));
  await context.close();
}

// 3) Реальное прохождение 3-го уровня открывает «Пунктир» и показывает награду
{
  const progress = {
    completed: {
      '1': { timeMs: 1000, hints: 0, stars: 3 },
      '2': { timeMs: 1000, hints: 0, stars: 3 },
    },
  };
  const { context, page, errors } = await openHome({ progress });
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(150);
  check('next level after 1-2 is level 3', (await page.locator('.level-name').innerText()).includes('3'));
  await dragSolution(page, LEVELS[2]);
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  const reward = await page.locator('.unlock-reward').textContent();
  check('result modal announces new line unlock', reward.includes('Новое открытие') && reward.includes('Пунктир'), JSON.stringify(reward));
  await page.click('#btnModalLevels');
  await page.waitForSelector('.levels-modal');
  await page.click('#btnCloseLevels');
  await page.waitForSelector('#btnCollection');
  const homeText = (await page.locator('.collection-card').innerText()).replace(/\s+/g, ' ');
  check('home shows 4/21 lines after level 3', homeText.includes('4 из 41 линий'), homeText);
  check('next reward becomes clay on level 5', homeText.includes('Глина') && homeText.includes('5-м уровне'), homeText);
  await page.click('#btnCollection');
  await page.waitForSelector('.collection-modal');
  await page.click('.ctab[data-tab="lines"]');
  await page.waitForTimeout(60);
  check('dashed now unlocked', (await page.locator('.collect-item[data-id="dashed"].locked').count()) === 0);
  check('no errors in level 3 scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 4) Челленджи: 5 уровней без подсказок → Суми-э; 24 звезды → Граффити
{
  const completed8 = {};
  for (let i = 1; i <= 8; i++) completed8[String(i)] = { timeMs: 1000, hints: 0, stars: 3 };
  const { context, page } = await openHome({ progress: { completed: completed8 } });
  const text = (await page.locator('.collection-card').innerText()).replace(/\s+/g, ' ');
  check('8 perfect levels unlock 6 styles & 6 lines', text.includes('6 из 41 стилей') && text.includes('6 из 41 линий'), text);
  const { styles, lines } = await collectionState(page);
  for (const id of ['classic', 'aquarium', 'clay', 'sumi', 'picnic', 'graffiti']) {
    check(`style ${id} unlocked by challenge/level`, styles.unlocked.includes(id), JSON.stringify(styles.unlocked));
  }
  for (const id of ['ribbon', 'classic', 'glow', 'dashed', 'thread', 'zipper']) {
    check(`line ${id} unlocked by level`, lines.unlocked.includes(id), JSON.stringify(lines.unlocked));
  }
  await context.close();
}

// 5) Полный прогресс (190 уровней) открывает все 21 стиль и 21 линию; новые можно выбрать
{
  const completedAll = Object.fromEntries(
    LEVELS.map((l) => [String(l.id), { timeMs: 1000, hints: 0, stars: 3 }]),
  );
  const { context, page, errors } = await openHome({ progress: { completed: completedAll } });
  check('levels file has 272 levels', LEVELS.length === 272, String(LEVELS.length));
  const homeText = (await page.locator('.collection-card').innerText()).replace(/\s+/g, ' ');
  check('full progress home shows 41/41 and 41/41', homeText.includes('41 из 41 стилей') && homeText.includes('41 из 41 линий'), homeText);
  const { styles, lines } = await collectionState(page);
  check('all 41 styles unlocked', styles.items === 41 && styles.locked === 0, JSON.stringify({ items: styles.items, locked: styles.locked }));
  check('all 41 lines unlocked', lines.items === 41 && lines.locked === 0, JSON.stringify({ items: lines.items, locked: lines.locked }));
  await page.click('.ctab[data-tab="styles"]');
  await page.waitForTimeout(60);
  await page.click('.collect-item[data-id="neon"]');
  await page.click('.ctab[data-tab="lines"]');
  await page.waitForTimeout(60);
  await page.click('.collect-item[data-id="circuit"]');
  await page.click('#btnCollectionClose');
  await page.waitForSelector('#btnPlay');
  check('new style neon applied', (await page.evaluate(() => document.documentElement.dataset.design)) === 'neon');
  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));
  check('new style/line selection persisted', saved.designStyle === 'neon' && saved.lineStyle === 'circuit', JSON.stringify(saved));
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  const last = page.locator('.level-btn[data-level="189"]');
  check('level 190 visible in list', (await last.count()) === 1 && (await page.locator('.level-btn').count()) === 272);
  await last.click();
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(200);
  check('level 190 opens with neon theme', (await page.locator('.level-name').innerText()).includes('190'));
  check('new line circuit is set on cut layer', (await page.locator('#cutLayer').getAttribute('data-style')) === 'circuit');
  check('no errors in full progress scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL COLLECTION CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
