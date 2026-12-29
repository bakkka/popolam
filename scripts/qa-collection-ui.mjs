// QA окна «Стили и линии»: переключение вкладок и выбор без пересоздания окна,
// одинаковая жирность шрифтов во всех 41 стилях, чёткие подписи в «Уличном граффити».
// Запуск: node scripts/qa-collection-ui.mjs   (dev-сервер: BASE_URL, по умолчанию http://localhost:5173/)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const levels = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/levels.json'), 'utf8')).levels;
const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/game/settings.ts'), 'utf8');
function styleIds(name) {
  const a = settingsSrc.indexOf(`export const ${name}`);
  const b = settingsSrc.indexOf('];', a);
  return [...settingsSrc.slice(a, b).matchAll(/id: '([a-z0-9_-]+)'/g)].map((m) => m[1]);
}
const DESIGN_IDS = styleIds('DESIGN_STYLES');
const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const completed = Object.fromEntries(levels.map((l) => [String(l.id), { timeMs: 1200, hints: 0, stars: 3 }]));
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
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
  ({ completed }) => {
    localStorage.setItem(
      'popolam.settings.v1',
      JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', winStyle: 'outline', sound: false, symbols: false }),
    );
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed, coins: 5000, meta: { levelOrder: 3 } }));
  },
  { completed },
);
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('#btnCollection');
await page.click('#btnCollection');
await page.waitForSelector('.collection-modal .collect-item');
await page.waitForTimeout(150);

const FONT_PROBE = () => {
  const pick = (sel) => document.querySelector(sel);
  const fw = (sel) => (pick(sel) ? getComputedStyle(pick(sel)).fontWeight : null);
  return {
    title: fw('.collection-modal .modal-title'),
    tabActive: fw('.ctab.active'),
    tabIdle: fw('.ctab:not(.active)'),
    itemName: fw('.collect-item .collect-info b'),
    itemSub: fw('.collect-item .collect-info small'),
    rarity: fw('.collect-item .collect-rarity'),
    note: fw('.collection-note'),
    dust: fw('.collection-dust'),
  };
};

// ---------- 1. Состояние окна и вкладок ----------
{
  const initial = await page.evaluate(() => ({
    design: document.documentElement.dataset.design,
    sub: document.querySelector('#collectionSub')?.textContent || '',
    tabs: [...document.querySelectorAll('.ctab')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
    activeTab: document.querySelector('.ctab.active')?.dataset.tab || '',
    styles: document.querySelectorAll('.collect-item[data-kind="style"]').length,
    lines: document.querySelectorAll('.collect-item[data-kind="line"]').length,
    overlays: document.querySelectorAll('.overlay').length,
  }));
  check('collection opens on «Стили» with 41/41 unlocked', initial.design === 'classic' && initial.activeTab === 'styles' && initial.styles === 41 && initial.lines === 0 && initial.sub.includes('41 из 41') && initial.overlays === 1, JSON.stringify(initial));
  check('tabs show names and counters 41/41', initial.tabs.length === 2 && initial.tabs[0].startsWith('Стили') && initial.tabs[0].includes('41/41') && initial.tabs[1].startsWith('Линии') && initial.tabs[1].includes('41/41'), JSON.stringify(initial.tabs));
  await page.evaluate(() => {
    document.querySelector('.overlay').dataset.qaKeep = '1';
    document.querySelector('.collection-modal').dataset.qaKeep = '1';
  });
}

const baselineFonts = await page.evaluate(FONT_PROBE);
check('classic collection font weights captured', Object.values(baselineFonts).every((w) => w && Number(w) >= 700), JSON.stringify(baselineFonts));

// ---------- 2. Переключение «Стили» ↔ «Линии» и выбор без пересоздания окна ----------
{
  // прокрутим окно вниз, чтобы проверить сброс прокрутки при смене вкладки
  await page.evaluate(() => {
    const m = document.querySelector('.collection-modal');
    m.scrollTop = m.scrollHeight;
  });
  const beforeScroll = await page.evaluate(() => document.querySelector('.collection-modal').scrollTop);
  await page.click('.ctab[data-tab="lines"]');
  await page.waitForTimeout(140);
  const linesState = await page.evaluate(() => ({
    activeTab: document.querySelector('.ctab.active')?.dataset.tab || '',
    styles: document.querySelectorAll('.collect-item[data-kind="style"]').length,
    lines: document.querySelectorAll('.collect-item[data-kind="line"]').length,
    overlayKeep: document.querySelector('.overlay')?.dataset.qaKeep === '1',
    modalKeep: document.querySelector('.collection-modal')?.dataset.qaKeep === '1',
    overlays: document.querySelectorAll('.overlay').length,
    modals: document.querySelectorAll('.collection-modal').length,
    scrollTop: document.querySelector('.collection-modal')?.scrollTop ?? -1,
    firstLine: document.querySelector('.collect-item[data-kind="line"]')?.querySelector('b')?.textContent || '',
  }));
  check('switching to «Линии» updates grid in place: 41 lines, same overlay/modal', linesState.activeTab === 'lines' && linesState.lines === 41 && linesState.styles === 0 && linesState.overlayKeep && linesState.modalKeep && linesState.overlays === 1 && linesState.modals === 1, JSON.stringify(linesState));
  check('tab switch resets modal scroll to top', beforeScroll > 0 ? linesState.scrollTop === 0 : true, JSON.stringify({ beforeScroll, after: linesState.scrollTop }));

  // выбор линии внутри текущего окна
  await page.click('.collect-item[data-kind="line"][data-id="laser"]');
  await page.waitForTimeout(90);
  const linePick = await page.evaluate(() => ({
    selected: [...document.querySelectorAll('.collect-item[data-kind="line"].selected')].map((b) => b.dataset.id),
    saved: JSON.parse(localStorage.getItem('popolam.settings.v1') || '{}').lineStyle,
    overlayKeep: document.querySelector('.overlay')?.dataset.qaKeep === '1',
    modalKeep: document.querySelector('.collection-modal')?.dataset.qaKeep === '1',
    selectedLabel: document.querySelector('.collect-item[data-kind="line"].selected small')?.textContent || '',
  }));
  check('selecting a line happens in place (selected + saved, same overlay)', JSON.stringify(linePick.selected) === JSON.stringify(['laser']) && linePick.saved === 'laser' && linePick.overlayKeep && linePick.modalKeep && linePick.selectedLabel === 'Выбран', JSON.stringify(linePick));

  await page.click('.ctab[data-tab="styles"]');
  await page.waitForTimeout(140);
  const stylesState = await page.evaluate(() => ({
    activeTab: document.querySelector('.ctab.active')?.dataset.tab || '',
    styles: document.querySelectorAll('.collect-item[data-kind="style"]').length,
    lines: document.querySelectorAll('.collect-item[data-kind="line"]').length,
    overlayKeep: document.querySelector('.overlay')?.dataset.qaKeep === '1',
    modalKeep: document.querySelector('.collection-modal')?.dataset.qaKeep === '1',
    overlays: document.querySelectorAll('.overlay').length,
  }));
  check('switching back to «Стили» happens in place: 41 styles, same overlay/modal', stylesState.activeTab === 'styles' && stylesState.styles === 41 && stylesState.lines === 0 && stylesState.overlayKeep && stylesState.modalKeep && stylesState.overlays === 1, JSON.stringify(stylesState));
}

// ---------- 3. Все 41 стиль: выбор в том же окне, жирность шрифтов не меняется ----------
{
  const weightMismatches = [];
  const themeErrors = [];
  const graffitiProbe = {};
  for (const id of DESIGN_IDS) {
    await page.click(`.collect-item[data-kind="style"][data-id="${id}"]`);
    await page.waitForTimeout(45);
    const state = await page.evaluate(FONT_PROBE);
    const design = await page.evaluate(() => ({
      design: document.documentElement.dataset.design,
      selected: [...document.querySelectorAll('.collect-item[data-kind="style"].selected')].map((b) => b.dataset.id),
      overlayKeep: document.querySelector('.overlay')?.dataset.qaKeep === '1',
      modalKeep: document.querySelector('.collection-modal')?.dataset.qaKeep === '1',
      overlays: document.querySelectorAll('.overlay').length,
      saved: JSON.parse(localStorage.getItem('popolam.settings.v1') || '{}').designStyle,
      styleItems: document.querySelectorAll('.collect-item[data-kind="style"]').length,
    }));
    if (design.design !== id || JSON.stringify(design.selected) !== JSON.stringify([id]) || design.saved !== id || !design.overlayKeep || !design.modalKeep || design.overlays !== 1 || design.styleItems !== 41) {
      themeErrors.push(`${id}: ${JSON.stringify(design)}`);
    }
    for (const [k, v] of Object.entries(state)) {
      if (String(v) !== String(baselineFonts[k])) weightMismatches.push(`${id}.${k}: ${v} vs ${baselineFonts[k]}`);
    }
    if (id === 'graffiti') {
      Object.assign(graffitiProbe, state);
    }
  }
  check('all 41 styles select in place without recreating the modal', themeErrors.length === 0, themeErrors.slice(0, 3).join(' | '));
  check('font weights of collection headings/labels are identical in all 41 styles', weightMismatches.length === 0, weightMismatches.slice(0, 6).join(' | '));
  check('graffiti theme label weights match classic too', Object.keys(baselineFonts).every((k) => String(graffitiProbe[k]) === String(baselineFonts[k])), JSON.stringify({ graffitiProbe, baselineFonts }));
  check('no errors while cycling all 41 styles in collection', errors.length === 0, errors.slice(0, 3).join('; '));
}

// ---------- 4. «Уличное граффити»: чёткие подписи без размытия/поворотов/теней ----------
{
  // на всякий случай выберем graffiti ещё раз (цикл выше закончился на последнем стиле)
  await page.click('.collect-item[data-kind="style"][data-id="graffiti"]');
  await page.waitForTimeout(120);
  const modalCrisp = await page.evaluate(() => {
    const sels = ['.collection-modal .modal-title', '.ctab.active', '.ctab:not(.active)', '.collect-item .collect-info b', '.collect-item .collect-info small', '.collect-item .collect-rarity', '.collection-note'];
    const bad = [];
    for (const sel of sels) {
      for (const el of document.querySelectorAll(sel)) {
        const cs = getComputedStyle(el);
        if (cs.textShadow !== 'none' || cs.transform !== 'none' || cs.filter !== 'none') {
          bad.push(`${sel}: shadow=${cs.textShadow}, transform=${cs.transform}, filter=${cs.filter}`);
          break;
        }
      }
    }
    return { design: document.documentElement.dataset.design, bad };
  });
  check('graffiti collection labels: no text-shadow/rotation/filter blur', modalCrisp.design === 'graffiti' && modalCrisp.bad.length === 0, modalCrisp.bad.slice(0, 4).join(' | '));

  // закроем коллекцию и проверим подписи на главной и в игре
  await page.click('#btnCollectionClose');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(110);
  const homeCrisp = await page.evaluate(() => {
    const sels = ['.home-title', '.home-sub', '.collection-copy b', '.collection-copy small', '.tasks-copy b', '.btn-play', '.home-collection-row .collection-next'];
    const bad = [];
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.textShadow !== 'none' || cs.transform !== 'none' || cs.filter !== 'none') bad.push(`${sel}: shadow=${cs.textShadow}, transform=${cs.transform}, filter=${cs.filter}`);
    }
    return bad;
  });
  check('graffiti home labels: no text-shadow/rotation/filter blur', homeCrisp.length === 0, homeCrisp.slice(0, 4).join(' | '));

  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click('.level-btn[data-id="1"]');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(140);
  const gameCrisp = await page.evaluate(() => {
    const sels = ['.level-name', '.level-sub', '.status', '.game-controls button', '.timer'];
    const bad = [];
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.textShadow !== 'none' || cs.transform !== 'none' || cs.filter !== 'none') bad.push(`${sel}: shadow=${cs.textShadow}, transform=${cs.transform}, filter=${cs.filter}`);
    }
    return { design: document.documentElement.dataset.design, bad };
  });
  check('graffiti game labels: no text-shadow/rotation/filter blur', gameCrisp.design === 'graffiti' && gameCrisp.bad.length === 0, gameCrisp.bad.slice(0, 4).join(' | '));
  check('no errors after graffiti checks', errors.length === 0, errors.slice(0, 3).join('; '));
}

await browser.close();
console.log(failures ? `\nFAILURES: ${failures}` : '\nALL COLLECTION UI CHECKS OK');
if (failures) process.exitCode = 1;
