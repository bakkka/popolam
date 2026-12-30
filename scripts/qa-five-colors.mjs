// QA пятого цвета P (фиолетовый): 14 пятицветных уровней, панель из 5 плиток,
// символы (звезда у P), подсказки, неверный разрез, все 41 стиль, вьюпорты, прогресс и монеты.
// Запуск: node scripts/qa-five-colors.mjs   (dev-сервер: BASE_URL, по умолчанию http://localhost:5173/)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const levels = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/levels.json'), 'utf8')).levels;
const metaLevels = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/challenges-levels-meta.json'), 'utf8'));
const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/game/settings.ts'), 'utf8');
const designBlock = settingsSrc.slice(settingsSrc.indexOf('export const DESIGN_STYLES'), settingsSrc.indexOf('export const LINE_STYLES'));
const designIds = [...designBlock.matchAll(/\{ id: '([a-z0-9]+)', name: /g)].map((m) => m[1]);
const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const five = levels.filter((l) => l.colors.includes('P'));
const five4 = five.find((l) => l.size === 4);
const five6 = five.find((l) => l.size === 6);
const five8 = five.find((l) => l.size === 8);
function straightPath(lvl) {
  const n = lvl.size;
  if (lvl.start[1] === lvl.end[1] && lvl.start[0] === 0 && lvl.end[0] === n) return Array.from({ length: n + 1 }, (_, x) => [x, lvl.start[1]]);
  if (lvl.start[0] === lvl.end[0] && lvl.start[1] === 0 && lvl.end[1] === n) return Array.from({ length: n + 1 }, (_, y) => [lvl.start[0], y]);
  return null;
}
function straightPImbalanced(lvl) {
  const path = straightPath(lvl);
  if (!path) return false;
  const n = lvl.size;
  const horizontal = path[0][1] === path[path.length - 1][1];
  const cut = horizontal ? lvl.start[1] : lvl.start[0];
  let top = 0, bottom = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (lvl.rows[r][c] !== 'P') continue;
    const sideA = horizontal ? r < cut : c < cut;
    if (sideA) top++; else bottom++;
  }
  return top !== bottom;
}
const wrong8 = five.find((l) => l.size === 8 && straightPImbalanced(l)) ?? five8;

// ---------- 1. Данные ----------
{
  check('levels file has 364 levels', levels.length === 364, String(levels.length));
  check('50 five-color levels: 2× 4×4, 24× 6×6, 24× 8×8', five.length === 50 && five.filter((l) => l.size === 4).length === 2 && five.filter((l) => l.size === 6).length === 24 && five.filter((l) => l.size === 8).length === 24, `total=${five.length}, 4=${five.filter((l) => l.size === 4).length}, 6=${five.filter((l) => l.size === 6).length}, 8=${five.filter((l) => l.size === 8).length}`);
  check('all five-color levels list R,Y,T,B,P and classic mode', five.every((l) => l.mode !== 'blocks' && l.colors.length === 5 && ['R', 'Y', 'T', 'B', 'P'].every((c) => l.colors.includes(c))));
  const parityOk = five.every((l) => {
    const totals = {};
    for (const ch of l.rows.join('')) totals[ch] = (totals[ch] ?? 0) + 1;
    return ['R', 'Y', 'T', 'B', 'P'].every((c) => totals[c] > 0 && totals[c] % 2 === 0);
  });
  check('every color (including P) appears an even positive number of times', parityOk);
  check('challenges meta has 5 colors for exactly 50 levels', metaLevels.filter((m) => m.colors === 5).length === 50 && metaLevels.filter((m) => m.colors === 5).every((m) => m.id === levels.find((l) => l.id === m.id)?.id));
  check('five-color levels embedded in size blocks (not after 8×8): 4×4 ≤44, 6×6 45–282, 8×8 ≥304', five.filter((l) => l.size === 4).every((l) => l.id <= 44) && five.filter((l) => l.size === 6).every((l) => l.id >= 45 && l.id <= 282) && five.filter((l) => l.size === 8).every((l) => l.id >= 304));
  check('41 design styles detected', designIds.length === 41, String(designIds.length));
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function openPage({ width = 390, height = 844, testMode = true, progress = null } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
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
    ({ testMode, progress }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', sound: false, symbols: false }),
      );
      const p = progress ?? { completed: {}, demoUnlockAll: testMode, meta: { levelOrder: 3 } };
      localStorage.setItem('popolam.progress.v1', JSON.stringify(p));
    },
    { testMode, progress },
  );
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(140);
  return { context, page, errors };
}

async function openLevelById(page, id) {
  if ((await page.locator('.levels-modal').count()) === 0) {
    await page.click('#btnLevels');
    await page.waitForSelector('.levels-modal');
    await page.waitForTimeout(80);
  }
  await page.click(`.level-btn[data-id="${id}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(180);
}

async function dragPath(page, lvl, points, steps = 5) {
  const box = await page.locator('#boardWrap').boundingBox();
  if (!box) throw new Error('no board');
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  await page.mouse.move(...pt(points[0]));
  await page.mouse.down();
  for (let i = 1; i < points.length; i++) {
    await page.mouse.move(...pt(points[i]), { steps });
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

// ---------- 2. Уровень 4×4 с пятью цветами: панель, символы, победа, подсказки ----------
{
  const { context, page, errors } = await openPage();
  await openLevelById(page, five4.id);
  const info = await page.evaluate(() => ({
    name: document.querySelector('.level-name')?.textContent ?? '',
    sub: document.querySelector('.level-sub')?.textContent ?? '',
    tiles: [...document.querySelectorAll('.panel-set .set-tile')].map((el) => `${el.dataset.color}:${el.querySelector('b')?.textContent}`),
    rowFive: Boolean(document.querySelector('.panel-set .set-row.five')),
    rowColors: document.querySelector('.panel-set .set-row')?.dataset.colors ?? '',
  }));
  const totals = {};
  for (const ch of five4.rows.join('')) totals[ch] = (totals[ch] ?? 0) + 1;
  const expectedTiles = ['r', 'y', 't', 'b', 'p'].map((c) => `${c}:${totals[c.toUpperCase()] / 2}`);
  check(`level ${five4.id} header shows 4×4 · 5 цветов`, info.name.includes(`Уровень ${five4.id}`) && info.sub.includes('4×4') && info.sub.includes('5 цветов'), `${info.name} | ${info.sub}`);
  check('panel has 5 tiles in R,Y,T,B,P order with half counts', info.rowFive && info.rowColors === '5' && JSON.stringify(info.tiles) === JSON.stringify(expectedTiles), JSON.stringify(info.tiles));

  // Символы на клетках: 5 разных глифов, у P — звезда (path, не circle/rect)
  await page.click('#btnSymbols');
  await page.waitForTimeout(80);
  const glyphs = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('#board .cell')];
    const out = {};
    for (const c of cells) {
      const ch = c.dataset.color;
      if (!out[ch]) out[ch] = c.querySelector('.cell-glyph svg')?.innerHTML ?? '';
    }
    return out;
  });
  const glyphKeys = ['r', 'y', 't', 'b', 'p'];
  check('symbols: five distinct glyphs rendered on cells', glyphKeys.every((k) => (glyphs[k] ?? '').length > 0) && new Set(glyphKeys.map((k) => glyphs[k])).size === 5, JSON.stringify(Object.keys(glyphs)));
  check('symbol for P is a star path', (glyphs.p ?? '').includes('<path') && !(glyphs.p ?? '').includes('<circle') && !(glyphs.p ?? '').includes('<rect'), (glyphs.p ?? '').slice(0, 80));
  await page.click('#btnSymbols');

  // Подсказки: две по одному отрезку, лимит 2/2, без автопоказа
  await page.click('#btnHint');
  await page.waitForTimeout(100);
  const st1 = await page.locator('#status').innerText();
  await page.click('#btnHint');
  await page.waitForTimeout(100);
  const hintState = await page.evaluate(() => {
    const b = document.querySelector('#btnHint');
    return { disabled: b.disabled, cls: b.className, text: b.innerText.replace(/\s+/g, ' '), solved: Boolean(document.querySelector('#boardWrap.solved')) };
  });
  check('hint adds a segment on five-color level', st1.includes('Подсказка'), st1);
  check('second hint hits limit 2/2, no auto-solve', hintState.disabled && hintState.cls.includes('hints-exhausted') && hintState.text.includes('2/2') && !hintState.solved, JSON.stringify(hintState));
  // доливаем остаток решения вручную от конца второй подсказки (sol[2])
  await dragPath(page, five4, five4.solution.slice(2));
  await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
  await page.waitForSelector('.result-modal', { timeout: 7000 });
  const result = await page.evaluate(() => ({
    title: document.querySelector('.result-modal .modal-title')?.textContent ?? '',
    sub: document.querySelector('.result-modal .modal-sub')?.textContent ?? '',
    split: document.querySelectorAll('.split-layer').length,
  }));
  check('level solved by drag after hints: result modal with 4×4 and split layer', result.title.includes('Поровну') && result.sub.includes(`Уровень ${five4.id}`) && result.sub.includes('4×4') && result.split === 1, JSON.stringify(result));
  check('no errors in 4×4 five-color scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// ---------- 3. Неверный разрез 8×8 и победа; 6×6 и 8×8 рендер ----------
{
  const { context, page, errors } = await openPage();
  await openLevelById(page, wrong8.id);
  const straight = straightPath(wrong8);
  await dragPath(page, wrong8, straight);
  await page.waitForTimeout(250);
  const bad = await page.evaluate(() => ({
    status: document.querySelector('#status')?.textContent ?? '',
    invalid: document.querySelector('#cutLayer')?.classList.contains('invalid'),
    mismatchTiles: document.querySelectorAll('.set-tile.mismatch').length,
  }));
  check(`wrong cut on 8×8 five-color level #${wrong8.id} reports mismatch and highlights P`, bad.status.includes('Не поровну') && bad.status.includes('фиолетовый') && bad.invalid === true && bad.mismatchTiles >= 1, JSON.stringify(bad).slice(0, 260));
  await page.click('#btnReset');
  await page.waitForTimeout(120);
  check('reset clears mismatch', !(await page.locator('#status').innerText()).includes('Не поровну'));
  await dragPath(page, wrong8, wrong8.solution);
  await page.waitForSelector('#boardWrap.solved', { timeout: 7000 });
  await page.waitForSelector('.result-modal', { timeout: 8000 });
  const res = await page.evaluate(() => ({
    title: document.querySelector('.result-modal .modal-title')?.textContent ?? '',
    sub: document.querySelector('.result-modal .modal-sub')?.textContent ?? '',
    cells: document.querySelectorAll('#board .cell').length,
    tiles: document.querySelectorAll('.panel-set .set-tile').length,
  }));
  check(`8×8 five-color level #${wrong8.id} solved by drag`, res.title.includes('Поровну') && res.sub.includes(`Уровень ${wrong8.id}`) && res.sub.includes('8×8') && res.cells === 64 && res.tiles === 5, JSON.stringify(res));
  // 6×6 five-color
  await page.click('#btnModalLevels');
  await page.waitForSelector('.levels-modal');
  await openLevelById(page, five6.id);
  const info6 = await page.evaluate(() => ({
    sub: document.querySelector('.level-sub')?.textContent ?? '',
    cells: document.querySelectorAll('#board .cell').length,
    tiles: document.querySelectorAll('.panel-set .set-tile').length,
    rowFive: Boolean(document.querySelector('.panel-set .set-row.five')),
  }));
  check(`6×6 five-color level #${five6.id}: 36 cells, 5 tiles, header 5 цветов`, info6.sub.includes('6×6') && info6.sub.includes('5 цветов') && info6.cells === 36 && info6.tiles === 5 && info6.rowFive, JSON.stringify(info6));
  check('no errors in 8×8/6×6 five-color scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// ---------- 4. Все 41 стиль: цвет P у клеток и плиток отличим от 4 остальных ----------
{
  const { context, page, errors } = await openPage();
  const badDesigns = [];
  const checked = [];
  for (const design of designIds) {
    // Темы грузятся лениво (в DOM только активная): задаём стиль в настройках и перезагружаем
    // страницу — boot дождётся CSS выбранной темы, как у обычного пользователя.
    await page.evaluate((d) => {
      const key = 'popolam.settings.v1';
      const cur = JSON.parse(localStorage.getItem(key) || '{}');
      localStorage.setItem(
        key,
        JSON.stringify({ ...cur, designStyle: d, lineStyle: 'ribbon', panelStyle: 'set', winStyle: 'outline', sound: false, symbols: false }),
      );
    }, design);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#btnPlay');
    await openLevelById(page, five6.id);
    await page.waitForTimeout(60);
    const res = await page.evaluate(() => {
      const probe = (host, expr) => {
        const sp = document.createElement('span');
        sp.style.cssText = `position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;color:${expr}`;
        host.appendChild(sp);
        const color = getComputedStyle(sp).color;
        sp.remove();
        return color;
      };
      const cells = {};
      const tiles = {};
      for (const c of ['r', 'y', 't', 'b', 'p']) {
        const cell = document.querySelector(`.cell[data-color="${c}"]`);
        const tile = document.querySelector(`.set-tile.c-${c}`);
        cells[c] = cell ? probe(cell, 'var(--cell-c, var(--nc, var(--gr-c2, var(--c))))') : null;
        tiles[c] = tile ? probe(tile, 'var(--tc, var(--sc, var(--c)))') : null;
      }
      const keys = ['r', 'y', 't', 'b', 'p'];
      const good = (s) => Boolean(s) && s !== 'rgba(0, 0, 0, 0)' && s !== 'rgb(0, 0, 0)';
      return {
        cells: keys.every((k) => good(cells[k])) && new Set(keys.map((k) => cells[k])).size === 5,
        tiles: keys.every((k) => good(tiles[k])) && new Set(keys.map((k) => tiles[k])).size === 5,
        pCell: cells.p,
        pTile: tiles.p,
      };
    });
    if (res.cells && res.tiles) checked.push(design);
    else badDesigns.push(`${design}:${JSON.stringify(res)}`);
  }
  check('all 41 styles: P cell & P tile color distinct from R,Y,T,B', checked.length === 41 && badDesigns.length === 0, badDesigns.slice(0, 3).join(' | '));
  check('no errors while cycling 41 styles', errors.length === 0, errors.slice(0, 3).join('; '));
  await context.close();
}

// ---------- 5. Вьюпорты: 5 плиток и поле без переполнения ----------
for (const [w, h] of [
  [390, 844],
  [360, 800],
  [844, 390],
]) {
  const { context, page, errors } = await openPage({ width: w, height: h });
  await openLevelById(page, five8.id);
  const info = await page.evaluate(() => {
    const W = innerWidth;
    const H = innerHeight;
    const panel = document.querySelector('.panel-set')?.getBoundingClientRect();
    const tiles = [...document.querySelectorAll('.panel-set .set-tile')].map((el) => el.getBoundingClientRect());
    const board = document.querySelector('#boardWrap')?.getBoundingClientRect();
    const controls = [...document.querySelectorAll('.game-controls button')].map((el) => el.getBoundingClientRect());
    const overlap = tiles.some((a, i) => tiles.some((b, j) => j > i && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
    return {
      sw: document.documentElement.scrollWidth,
      iw: W,
      tiles: tiles.length,
      tilesIn: tiles.every((t) => t.left >= -1 && t.right <= W + 1 && t.top >= -1 && t.bottom <= H + 1),
      panelIn: Boolean(panel) && panel.left >= -1 && panel.right <= W + 1,
      overlap,
      tileW: Math.round(tiles[0]?.width ?? 0),
      tileH: Math.round(tiles[0]?.height ?? 0),
      boardIn: Boolean(board) && board.left >= -1 && board.right <= W + 1 && board.top >= -1 && board.bottom <= H + 1,
      controlsIn: controls.every((c) => c.left >= -1 && c.right <= W + 1 && c.bottom <= H + 1),
      rowFive: Boolean(document.querySelector('.panel-set .set-row.five')),
    };
  });
  check(`${w}×${h}: 5 tiles inside panel, square, no overlap, board & controls fit, no overflow`, info.sw <= info.iw + 1 && info.tiles === 5 && info.tilesIn && info.panelIn && !info.overlap && Math.abs(info.tileW - info.tileH) <= 2 && info.boardIn && info.controlsIn && info.rowFive, JSON.stringify(info));
  check(`no errors at ${w}×${h}`, errors.length === 0, errors.join('; '));
  await context.close();
}

// ---------- 6. Прогресс и монеты: пятицветный уровень в обычном режиме ----------
{
  const firstId = five4.id; // 12
  const completed = {};
  for (let id = 1; id < firstId; id++) completed[String(id)] = { timeMs: 1200, hints: 0, stars: 3 };
  const progress = { completed, demoUnlockAll: false, coins: 0, meta: { levelOrder: 3 } };
  const { context, page, errors } = await openPage({ testMode: false, progress });
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check(`normal progress opens five-color level #${firstId} next`, home.includes(`Уровень ${firstId} из 364`), home);
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(160);
  const header = (await page.locator('.level-sub').innerText()).replace(/\s+/g, ' ');
  check('fifth color level opens in campaign with "4×4 · 5 цветов"', header.includes('4×4') && header.includes('5 цветов'), header);
  await dragPath(page, five4, five4.solution);
  await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
  await page.waitForSelector('.result-modal', { timeout: 7000 });
  const reward = await page.evaluate(() => {
    const el = document.querySelector('#resultCoins');
    return {
      kind: el?.dataset.kind,
      award: el?.dataset.award,
      text: el?.innerText.replace(/\s+/g, ' '),
      saved: JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'),
    };
  });
  check('clean five-color 4×4 solve pays 30 coins (first)', reward.kind === 'first' && reward.award === '30' && reward.saved.coins >= 30 && reward.saved.completed?.[String(firstId)]?.stars === 3, JSON.stringify({ kind: reward.kind, award: reward.award, coins: reward.saved.coins }));
  await page.click('#btnNext');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(160);
  check(`next level after five-color #${firstId} opens #${firstId + 1}`, (await page.locator('.level-name').innerText()).includes(`Уровень ${firstId + 1}`));
  check('no errors in five-color campaign scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

await browser.close();
console.log(failures ? `\nFAILURES: ${failures}` : '\nALL FIVE-COLOR CHECKS OK');
if (failures) process.exitCode = 1;
