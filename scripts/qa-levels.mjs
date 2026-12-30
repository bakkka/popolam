// Браузерный QA набора уровней «Пополам» (Playwright + локальный Chrome):
//   • счётчики главной, список уровней по главам, метки монолитов/8×8/сложности;
//   • все новые уровни (id > 195: монолиты 4×4/6×6/8×8 и классические 8×8) — реальный drag;
//   • подсказки на 8×8 (классика и монолит), неверный разрез, запрет шва монолита;
//   • экономика: награда 120 монет за 8×8 (3★), «Испытание дня» без 8×8;
//   • вьюпорты 390×844, 360×800, 844×390: отсутствие горизонтального переполнения,
//     читаемость поля 8×8, скриншоты в qa/.
//
// Запуск: node scripts/qa-levels.mjs   (dev-сервер: BASE_URL, по умолчанию http://localhost:5173/)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const QA_DIR = path.join(ROOT, 'qa');
fs.mkdirSync(QA_DIR, { recursive: true });
const levels = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/levels.json'), 'utf8')).levels;
const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SKIP_SOLVE = process.argv.includes('--skip-solve');

const monoliths = levels.filter((l) => l.mode === 'blocks');
const blocks4 = levels.filter((l) => l.mode === 'blocks' && l.size === 4);
const blocks6 = levels.filter((l) => l.mode === 'blocks' && l.size === 6);
const size8 = levels.filter((l) => l.size === 8);
// Детерминированная выборка новых уровней (id > 195): все границы блоков/режимов/пятицветных
// + каждый N-й, чтобы drag-прогон оставался разумным по времени (полная проверка данных — в audit-levels).
const allNewLevels = levels.filter((l) => l.id > 195 && l.mode !== 'tri');
const newLevels = (() => {
  const step = Math.max(1, Math.ceil(allNewLevels.length / 26));
  const picked = new Map();
  allNewLevels.forEach((l, i) => {
    const prev = allNewLevels[i - 1];
    const boundary =
      i === 0 ||
      !prev ||
      prev.size !== l.size ||
      (prev.mode === 'blocks') !== (l.mode === 'blocks') ||
      prev.colors.includes('P') !== l.colors.includes('P');
    if (i === 0 || i === allNewLevels.length - 1 || boundary || i % step === 0) picked.set(l.id, l);
  });
  return [...picked.values()];
})();
const classic8 = size8.filter((l) => l.mode !== 'blocks');
const monolith8 = size8.filter((l) => l.mode === 'blocks');
const firstClassic8 = classic8[0];
const firstMonolith8 = monolith8[0];
const chapters = [...new Set(levels.map((l) => l.chapter))].sort((a, b) => a - b);

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function openPage({ width = 390, height = 844, winStyle = 'channel', progress = null, symbols = false } = {}) {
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
    ({ winStyle, progress, symbols }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', winStyle, sound: false, symbols }),
      );
      if (progress) localStorage.setItem('popolam.progress.v1', JSON.stringify({ ...progress, meta: { levelOrder: 3, ...(progress.meta || {}) } }));
    },
    { winStyle, progress, symbols },
  );
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  return { context, page, errors };
}

async function overflowInfo(page) {
  return page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    bw: document.body.scrollWidth,
    over: document.documentElement.scrollWidth - window.innerWidth,
  }));
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(QA_DIR, name) });
}

async function openLevel(page, lvl) {
  if ((await page.locator('.levels-modal').count()) === 0) {
    const btn = page.locator('#btnLevels');
    if (await btn.count()) await btn.click();
    else {
      // из результата/игры: кнопка «Все уровни» может называться btnModalLevels
      await page.click('#btnModalLevels');
    }
    await page.waitForSelector('.levels-modal');
  }
  await page.click(`.level-btn[data-id="${lvl.id}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(160);
}

async function dragPath(page, lvl, points) {
  const box = await page.locator('#boardWrap').boundingBox();
  if (!box) throw new Error('no board');
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  await page.mouse.move(...pt(points[0]));
  await page.mouse.down();
  for (let i = 1; i < points.length; i++) {
    await page.mouse.move(...pt(points[i]), { steps: 5 });
    await page.waitForTimeout(14);
  }
  await page.mouse.up();
}

async function enableTestModeInModal(page) {
  if ((await page.locator('#btnTestMode.active').count()) === 0) {
    await page.click('#btnTestMode');
    await page.waitForTimeout(100);
  }
}

function seamInfo(lvl) {
  const n = lvl.size;
  const edges = [];
  const internalSet = new Set();
  for (const block of lvl.blocks || []) {
    const set = new Set(block);
    for (const idx of block) {
      const r = Math.floor(idx / n);
      const c = idx % n;
      if (c + 1 < n && set.has(idx + 1)) internalSet.add(`${c + 1},${r}|${c + 1},${r + 1}`);
      if (r + 1 < n && set.has(idx + n)) internalSet.add(`${c},${r + 1}|${c + 1},${r + 1}`);
    }
  }
  for (const key of internalSet) {
    const [a, b] = key.split('|').map((s) => s.split(',').map(Number));
    if (a[0] > 0 && a[0] < n && a[1] > 0 && a[1] < n && b[0] > 0 && b[0] < n && b[1] > 0 && b[1] < n) {
      edges.push({ a, b, key });
    }
  }
  return edges;
}

function bfsPath(lvl, target) {
  const n = lvl.size;
  const seam = new Set(seamInfo(lvl).map((e) => e.key));
  const key = (p) => `${p[0]},${p[1]}`;
  const edgeKey = (a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };
  const start = lvl.start;
  const q = [start];
  const prev = new Map([[key(start), null]]);
  let found = null;
  while (q.length) {
    const p = q.shift();
    if (p[0] === target[0] && p[1] === target[1]) {
      found = p;
      break;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const np = [p[0] + dx, p[1] + dy];
      if (np[0] < 0 || np[0] > n || np[1] < 0 || np[1] > n) continue;
      const boundary = np[0] === 0 || np[0] === n || np[1] === 0 || np[1] === n;
      if (boundary) continue;
      if (seam.has(edgeKey(p, np))) continue;
      const nk = key(np);
      if (prev.has(nk)) continue;
      prev.set(nk, p);
      q.push(np);
    }
  }
  if (!found) return null;
  const out = [];
  let cur = found;
  while (cur) {
    out.push(cur);
    cur = prev.get(key(cur));
  }
  return out.reverse();
}

// ============================================================
// 1. Главная и список уровней (390×844)
// ============================================================
{
  const { context, page, errors } = await openPage();
  const playSub = await page.locator('#btnPlay small').innerText();
  const progressText = await page.locator('.home-progress .hp-row b').first().innerText();
  check(`home: «Играть» показывает N из ${levels.length}`, playSub.includes(`из ${levels.length}`), playSub);
  check(`home: «Пройдено 0 из ${levels.length}»`, progressText.includes(`0 из ${levels.length}`), progressText);
  const ov = await overflowInfo(page);
  check('home 390×844: без горизонтального переполнения', ov.over <= 1, JSON.stringify(ov));
  await shot(page, 'home-390x844.png');

  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  const modalSub = await page.locator('.levels-modal .modal-sub').innerText();
  check(`levels modal: подпись «Пройдено 0 из ${levels.length} · глав: ${chapters.length}»`, modalSub.includes(`из ${levels.length}`) && modalSub.includes(`глав: ${chapters.length}`), modalSub);
  check(`levels modal: кнопок уровней ${levels.length}`, (await page.locator('.levels-modal .level-btn').count()) === levels.length);
  check(`levels modal: глав ${chapters.length}`, (await page.locator('.levels-modal .chapter-block').count()) === chapters.length);
  check('levels modal: глава «Монолиты 6×6» содержит все монолиты 6×6', (await page.locator('.chapter-block[data-chapter="7"] .level-btn').count()) === blocks6.length, `монолитов 6×6 ${blocks6.length}`);
  check('levels modal: глава «Большое поле 8×8» содержит все поля 8×8 (классика и монолиты)', (await page.locator('.chapter-block[data-chapter="8"] .level-btn').count()) === size8.length, `полей 8×8 ${size8.length}`);
  check('levels modal: глава «Монолиты 4×4» содержит все монолиты 4×4', (await page.locator('.chapter-block[data-chapter="3"] .level-btn').count()) === blocks4.length, `монолитов 4×4 ${blocks4.length}`);
  check('levels modal: до тест-режима закрыт ровно 1 уровень? (все, кроме первого)', (await page.locator('.level-btn.locked').count()) === levels.length - 1, String(await page.locator('.level-btn.locked').count()));
  const legend = await page.locator('.levels-legend').innerText();
  check('levels modal: легенда объясняет монолиты и 8×8', legend.includes('монолиты') && legend.includes('8×8'), legend.replace(/\s+/g, ' '));
  check('levels modal: шапка главы 7 — «Монолиты 6×6»', (await page.locator('.chapter-block[data-chapter="7"] .chapter-title').innerText()).includes('Монолиты'));
  check('levels modal: шапка главы 8 — «Большое поле 8×8»', (await page.locator('.chapter-block[data-chapter="8"] .chapter-title').innerText()).includes('Большое поле 8×8'));
  const ov2 = await overflowInfo(page);
  check('levels modal 390×844: без горизонтального переполнения', ov2.over <= 1, JSON.stringify(ov2));
  await shot(page, 'levels-modal-top-390x844.png');
  await page.locator('.chapter-block[data-chapter="7"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(80);
  await shot(page, 'levels-modal-ch7-monoliths-390x844.png');
  await page.locator('.chapter-block[data-chapter="8"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(80);
  await shot(page, 'levels-modal-ch8-8x8-390x844.png');

  await enableTestModeInModal(page);
  check('test mode: все уровни открыты', (await page.locator('.level-btn.locked').count()) === 0);
  check('test mode: метки монолитов у всех монолитных уровней', (await page.locator('.level-btn .mode-dot').count()) === monoliths.length, String(await page.locator('.level-btn .mode-dot').count()));
  check('test mode: круглые метки 8×8 у всех полей 8×8', (await page.locator('.level-btn .big-dot').count()) === size8.length, String(await page.locator('.level-btn .big-dot').count()));
  check('test mode: шкала сложности у каждого уровня', (await page.locator('.level-btn .lvl-diff').count()) === levels.length, String(await page.locator('.level-btn .lvl-diff').count()));
  check('test mode: нет ошибок консоли (главная + список)', errors.length === 0, errors.join('; '));
  await page.click('#btnCloseLevels');
  await page.waitForSelector('#btnPlay');
  await context.close();
}

// ============================================================
// 2. Вьюпорты 360×800 и 844×390: переполнение, читаемость 8×8, скриншоты
// ============================================================
for (const vp of [
  { w: 360, h: 800, tag: '360x800' },
  { w: 844, h: 390, tag: '844x390' },
]) {
  const { context, page, errors } = await openPage({ width: vp.w, height: vp.h });
  const ovHome = await overflowInfo(page);
  check(`home ${vp.tag}: без горизонтального переполнения`, ovHome.over <= 1, JSON.stringify(ovHome));
  await shot(page, `home-${vp.tag}.png`);
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  const ovModal = await overflowInfo(page);
  check(`levels modal ${vp.tag}: без горизонтального переполнения`, ovModal.over <= 1, JSON.stringify(ovModal));
  await enableTestModeInModal(page);
  await page.waitForTimeout(2350); // ждём, пока скроется тост тестового режима
  await page.locator('.chapter-block[data-chapter="7"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(80);
  await shot(page, `levels-modal-unlocked-${vp.tag}.png`);

  for (const [lvl, label] of [
    [firstClassic8, 'classic8'],
    [firstMonolith8, 'monolith8'],
  ]) {
    await openLevel(page, lvl);
    const info = await page.evaluate(() => {
      const wrap = document.querySelector('#boardWrap').getBoundingClientRect();
      const board = document.querySelector('#board').getBoundingClientRect();
      const cells = [...document.querySelectorAll('#board .cell')].map((el) => el.getBoundingClientRect());
      const minW = Math.min(...cells.map((r) => r.width));
      const minH = Math.min(...cells.map((r) => r.height));
      const tiles = [...document.querySelectorAll('.set-tile')].map((el) => el.getBoundingClientRect());
      const controls = [...document.querySelectorAll('.game-controls button')].map((el) => el.getBoundingClientRect());
      const sub = document.querySelector('.level-sub')?.textContent || '';
      return {
        wrap: { x: wrap.x, y: wrap.y, w: wrap.width, h: wrap.height, right: wrap.right, bottom: wrap.bottom },
        board: { w: board.width, h: board.height },
        minW,
        minH,
        cells: cells.length,
        monoliths: document.querySelectorAll('#board .cell.monolith').length,
        tilesIn: tiles.every((t) => t.left >= -1 && t.right <= window.innerWidth + 1 && t.top >= -1 && t.bottom <= window.innerHeight + 1),
        tilesCount: tiles.length,
        controlsIn: controls.every((t) => t.left >= -1 && t.right <= window.innerWidth + 1 && t.bottom <= window.innerHeight + 1),
        sub,
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
        ih: window.innerHeight,
      };
    });
    const fit = info.wrap.x >= -1 && info.wrap.right <= vp.w + 1 && info.wrap.y >= -1 && info.wrap.bottom <= vp.h + 1;
    check(
      `${label} ${vp.tag}: поле 8×8 целиком в экране, клетки читаемы (${info.minW.toFixed(1)}px), панель и кнопки видны`,
      fit && info.minW >= 26 && info.minH >= 26 && info.tilesIn && info.controlsIn && info.cells === 64 - (lvl.blocks ? lvl.blocks.reduce((s, b) => s + b.length - 1, 0) : 0) && info.sub.includes('8×8') && info.sw <= info.iw + 1,
      JSON.stringify({ min: +info.minW.toFixed(1), wrap: +info.wrap.w.toFixed(1), cells: info.cells, monoliths: info.monoliths, tilesIn: info.tilesIn, controlsIn: info.controlsIn, fit }),
    );
    await shot(page, `level-${label}-${vp.tag}.png`);
    // Возврат в список уровней для следующего поля
    await page.click('#btnBack');
    await page.waitForSelector('#btnPlay');
    await page.click('#btnLevels');
    await page.waitForSelector('.levels-modal');
  }
  check(`вьюпорт ${vp.tag}: нет ошибок консоли`, errors.length === 0, errors.join('; '));
  await context.close();
}

// ============================================================
// 3. Все новые уровни (id > 195): реальный drag-жест
// ============================================================
if (!SKIP_SOLVE) {
  let solved = 0;
  let minCell8 = Infinity;
  const t0 = Date.now();
  const failed = [];
  const consoleErrors = [];
  // Проходим пачками по 12 уровней в свежем контексте: меньше нагрузка на браузер,
  // устойчивее к сбоям и не копятся таймеры/анимации между уровнями.
  const CHUNK = 12;
  for (let start = 0; start < newLevels.length; start += CHUNK) {
    const chunk = newLevels.slice(start, start + CHUNK);
    const { context, page, errors } = await openPage();
    await page.click('#btnLevels');
    await page.waitForSelector('.levels-modal');
    await enableTestModeInModal(page);
    await page.waitForTimeout(120);
    for (const lvl of chunk) {
      try {
        await openLevel(page, lvl);
        const info = await page.evaluate(() => {
          const cells = [...document.querySelectorAll('#board .cell')].map((el) => el.getBoundingClientRect());
          const sub = document.querySelector('.level-sub')?.textContent || '';
          const name = document.querySelector('.level-name')?.textContent || '';
          return {
            cells: cells.length,
            minW: Math.min(...cells.map((r) => r.width)),
            monoliths: document.querySelectorAll('#board .cell.monolith').length,
            sub,
            name,
            sw: document.documentElement.scrollWidth,
            iw: window.innerWidth,
          };
        });
        const expectedCells = lvl.size * lvl.size - (lvl.blocks ? lvl.blocks.reduce((s, b) => s + b.length - 1, 0) : 0);
        const expectedMonoliths = lvl.blocks ? lvl.blocks.length : 0;
        const subOk = info.sub.includes(`${lvl.size}×${lvl.size}`) && (lvl.mode === 'blocks' ? info.sub.includes('монолиты') : !info.sub.includes('монолиты'));
        const nameOk = info.name.trim() === `Уровень ${lvl.id}`;
        if (info.cells !== expectedCells || info.monoliths !== expectedMonoliths || !subOk || !nameOk || info.sw > info.iw + 1) {
          failed.push(`#${lvl.id} render ${JSON.stringify({ cells: info.cells, expectedCells, monoliths: info.monoliths, expectedMonoliths, sub: info.sub, name: info.name })}`);
          break;
        }
        if (lvl.size === 8) minCell8 = Math.min(minCell8, info.minW);
        await dragPath(page, lvl, lvl.solution);
        await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
        await page.waitForSelector('.result-modal', { timeout: 7000 });
        const title = await page.locator('.result-modal .modal-title').innerText();
        const sub = await page.locator('.result-modal .modal-sub').innerText();
        const coinKind = await page.locator('#resultCoins').getAttribute('data-kind');
        if (!title.includes('Поровну') || !sub.includes(`Уровень ${lvl.id}`) || !sub.includes(`${lvl.size}×${lvl.size}`) || coinKind !== 'test-mode') {
          failed.push(`#${lvl.id} result ${JSON.stringify({ title, sub, coinKind })}`);
          break;
        }
        solved++;
        await page.click('#btnModalLevels');
        await page.waitForSelector('.levels-modal');
      } catch (e) {
        failed.push(`#${lvl.id} ${String(e).slice(0, 160)}`);
        break;
      }
    }
    for (const er of errors) consoleErrors.push(er);
    await context.close();
    console.log(`     … пачка ${start + 1}–${start + chunk.length}: решено ${solved}/${newLevels.length}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  check(`новые уровни: решены реальным drag-жестом ${solved}/${newLevels.length}`, solved === newLevels.length, failed.slice(0, 3).join(' | '));
  check('новые уровни 8×8 на 390×844: минимальная клетка ≥ 30px', minCell8 >= 30, `${minCell8.toFixed(1)}px`);
  check('новые уровни: нет ошибок консоли', consoleErrors.length === 0, consoleErrors.slice(0, 3).join('; '));
  console.log(`     (drag-прохождение ${newLevels.length} уровней заняло ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

// ============================================================
// 3b. Кадры победы и сжатого поля (8×8 классика и монолит)
// ============================================================
for (const [lvl, label] of [
  [firstClassic8, 'classic'],
  [firstMonolith8, 'monolith'],
]) {
  const { context, page, errors } = await openPage();
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await enableTestModeInModal(page);
  await openLevel(page, lvl);
  await dragPath(page, lvl, lvl.solution);
  await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
  await page.waitForSelector('.result-modal', { timeout: 7000 });
  if (label === 'monolith') {
    await page.waitForTimeout(150);
    await shot(page, 'result-8x8-monolith-390x844.png');
  }
  // Убираем оверлей победы, чтобы снять именно сжатое поле (половины, канал/контур, плиты).
  await page.evaluate(() => document.getElementById('overlay-root')?.replaceChildren());
  await page.waitForTimeout(120);
  await shot(page, `solved-8x8-${label}-390x844.png`);
  const state = await page.evaluate(() => ({
    solved: document.querySelectorAll('#boardWrap.solved').length,
    splitLayer: document.querySelectorAll('.split-layer').length,
    cells: document.querySelectorAll('#board .cell').length,
    monoliths: document.querySelectorAll('#board .cell.monolith').length,
    moves: [...document.querySelectorAll('#board .cell')].filter((el) => /translate\(([-\d.]+)%,\s*([-\d.]+)%\)/.test(el.style.transform || '')).length,
  }));
  check(
    `8×8 ${label}: после победы поле сжато (split-layer, клетки/плиты на месте)`,
    state.solved === 1 && state.splitLayer === 1 && state.cells === lvl.size * lvl.size - (lvl.blocks ? lvl.blocks.reduce((s, b) => s + b.length - 1, 0) : 0) && state.monoliths === (lvl.blocks ? lvl.blocks.length : 0),
    JSON.stringify(state),
  );
  check(`8×8 ${label} (победа): нет ошибок консоли`, errors.length === 0, errors.slice(0, 3).join('; '));
  await context.close();
}

// ============================================================
// 4. Подсказки на 8×8 (классика и монолит) + неверный разрез
// ============================================================
{
  const { context, page, errors } = await openPage();
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await enableTestModeInModal(page);
  // 4.1 подсказка на классическом 8×8
  await openLevel(page, firstClassic8);
  await page.click('#btnHint');
  await page.waitForTimeout(160);
  const st1 = await page.locator('#status').innerText();
  check('8×8 классика: подсказка добавляет отрезок', st1.includes('Подсказка'), st1);
  await page.click('#btnHint');
  await page.waitForTimeout(60);
  const cap1 = await page.evaluate(() => {
    const b = document.querySelector('#btnHint');
    return { disabled: b.disabled, cls: b.className, text: b.innerText.replace(/\s+/g, ' '), solved: Boolean(document.querySelector('#boardWrap.solved')) };
  });
  check('8×8 классика: после двух подсказок кнопка заблокирована («Лимит · подсказок 2/2»)', cap1.disabled && cap1.cls.includes('hints-exhausted') && cap1.text.includes('2/2') && cap1.text.includes('Лимит') && !cap1.solved, JSON.stringify(cap1));
  const segsAfter2 = await page.locator('#segmentsLayer .seg').count();
  await page.click('#btnHint', { force: true });
  await page.waitForTimeout(120);
  const segsAfter3 = await page.locator('#segmentsLayer .seg').count();
  check('8×8 классика: третье нажатие не добавляет подсказку и не решает уровень', segsAfter3 === segsAfter2 && (await page.locator('#boardWrap.solved').count()) === 0, `segs ${segsAfter2}→${segsAfter3}`);
  // доливаем остаток решения вручную от конца подсказанного пути
  await dragPath(page, firstClassic8, firstClassic8.solution.slice(2));
  await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
  check('8×8 классика: после двух подсказок остаток решения доводит до победы', (await page.locator('#boardWrap.solved').count()) === 1);
  await page.waitForSelector('.result-modal', { timeout: 7000 });
  await page.click('#btnModalLevels');
  await page.waitForSelector('.levels-modal');

  // 4.2 подсказки на монолите 8×8
  await openLevel(page, firstMonolith8);
  await page.click('#btnHint');
  await page.waitForTimeout(120);
  check('8×8 монолит: подсказка работает', (await page.locator('#status').innerText()).includes('Подсказка'));
  await page.click('#btnHint');
  await page.waitForTimeout(60);
  const cap2 = await page.evaluate(() => {
    const b = document.querySelector('#btnHint');
    return { disabled: b.disabled, cls: b.className, text: b.innerText.replace(/\s+/g, ' '), solved: Boolean(document.querySelector('#boardWrap.solved')) };
  });
  check('8×8 монолит: лимит подсказок 2, автопоказа решения нет', cap2.disabled && cap2.cls.includes('hints-exhausted') && cap2.text.includes('2/2') && !cap2.solved, JSON.stringify(cap2));
  await dragPath(page, firstMonolith8, firstMonolith8.solution.slice(2));
  await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
  check('8×8 монолит: остаток решения вручную доводит до победы (не пересекая швы)', (await page.locator('#boardWrap.solved').count()) === 1);
  await page.waitForSelector('.result-modal', { timeout: 7000 });
  await page.click('#btnModalLevels');
  await page.waitForSelector('.levels-modal');

  // 4.3 неверный разрез на классическом 8×8 (прямая вертикаль вместо решения)
  const wrongLvl =
    classic8.find((l) => l.start[1] === 0 && l.end[1] === 8 && l.start[0] === l.end[0] && l.solution.length - 1 !== 8) ||
    classic8.find((l) => l.start[1] === 0 && l.end[1] === 8 && l.start[0] === l.end[0]);
  if (wrongLvl) {
    await openLevel(page, wrongLvl);
    const sx = wrongLvl.start[0];
    const straight = Array.from({ length: 9 }, (_, y) => [sx, y]);
    await dragPath(page, wrongLvl, straight);
    await page.waitForTimeout(350);
    const status = await page.locator('#status').innerText();
    const err = (await page.locator('#status.error').count()) === 1;
    const notSolved = (await page.locator('#boardWrap.solved').count()) === 0;
    check(`8×8 классика: неверный разрез отклонён с пояснением (уровень ${wrongLvl.id})`, err && notSolved && status.length > 3, status);
    await shot(page, 'wrong-cut-8x8-390x844.png');
  } else {
    check('8×8 классика: найден уровень с вертикальными засечками для теста неверного разреза', false);
  }
  check('подсказки/неверный разрез: нет ошибок консоли', errors.length === 0, errors.slice(0, 3).join('; '));
  await context.close();
}

// ============================================================
// 5. Монолит: шаг через внутренний шов блокируется (8×8)
// ============================================================
{
  const { context, page, errors } = await openPage();
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await enableTestModeInModal(page);
  let attempt = null;
  for (const lvl of [...monolith8, ...monoliths]) {
    const seams = seamInfo(lvl);
    for (const seam of seams) {
      const routeA = bfsPath(lvl, seam.a);
      const routeB = bfsPath(lvl, seam.b);
      if (routeA && routeA.length >= 2) {
        attempt = { lvl, seam, route: routeA, target: seam.b };
        break;
      }
      if (routeB && routeB.length >= 2) {
        attempt = { lvl, seam, route: routeB, target: seam.a };
        break;
      }
    }
    if (attempt) break;
  }
  check('монолит: найден уровень с внутренним швом, достижимым от засечки', Boolean(attempt), attempt ? `уровень ${attempt.lvl.id} (${attempt.lvl.size}×${attempt.lvl.size})` : '');
  if (attempt) {
    const { lvl, route, target } = attempt;
    await openLevel(page, lvl);
    const box = await page.locator('#boardWrap').boundingBox();
    const n = lvl.size;
    const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
    await page.mouse.move(...pt(route[0]));
    await page.mouse.down();
    for (let i = 1; i < route.length; i++) {
      await page.mouse.move(...pt(route[i]), { steps: 5 });
      await page.waitForTimeout(16);
    }
    const tip = route[route.length - 1];
    const tx = box.x + ((tip[0] + (target[0] - tip[0]) * 0.8) / n) * box.width;
    const ty = box.y + ((tip[1] + (target[1] - tip[1]) * 0.8) / n) * box.height;
    await page.mouse.move(tx, ty, { steps: 6 });
    await page.waitForTimeout(40);
    const status = await page.locator('#status').innerText();
    const nope = await page.locator('#board .cell.monolith.nope').count();
    await page.mouse.up();
    check('монолит 8×8: шаг через шов объясняется статусом «Монолит…»', status.includes('Монолит'), status);
    check('монолит 8×8: плита вздрагивает (класс nope)', nope >= 1, `nope=${nope}`);
    check('монолит 8×8: линия не привела к победе', (await page.locator('#boardWrap.solved').count()) === 0);
    await shot(page, 'monolith-seam-blocked-390x844.png');
  }
  check('монолит (шов): нет ошибок консоли', errors.length === 0, errors.slice(0, 3).join('; '));
  await context.close();
}

// ============================================================
// 6. Экономика: 8×8 (3★) даёт 120 монет; «Испытание дня» без 8×8
// ============================================================
{
  // 6.1 прогресс: пройдены все уровни до первого классического 8×8
  const completed = {};
  for (const l of levels) {
    if (l.id < firstClassic8.id) completed[String(l.id)] = { timeMs: 1500, hints: 0, stars: 3 };
  }
  const progress = { completed, demoUnlockAll: false, coins: 0 };
  const { context, page, errors } = await openPage({ progress });
  const doneText = await page.locator('.home-progress .hp-row b').first().innerText();
  check('экономика: прогресс из сохранения подхвачен', doneText.includes(`${Object.keys(completed).length} из ${levels.length}`), doneText);
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  const unlockedCount = await page.locator('.level-btn:not(.locked)').count();
  check('экономика: открыт следующий уровень 8×8', unlockedCount === Object.keys(completed).length + 1, String(unlockedCount));
  await openLevel(page, firstClassic8);
  await dragPath(page, firstClassic8, firstClassic8.solution);
  await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
  await page.waitForSelector('.result-modal', { timeout: 7000 });
  const award = await page.locator('#resultCoins').getAttribute('data-award');
  const kind = await page.locator('#resultCoins').getAttribute('data-kind');
  const valueText = await page.locator('#resultCoinsValue').innerText();
  check('экономика: 8×8 за 3★ без подсказок — награда 120 монет', award === '120' && kind === 'first' && valueText.includes('120'), `award=${award} kind=${kind} text=${valueText}`);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'));
  check(
    'экономика: в сохранении levelRewards 8×8 = 120 и монеты начислены',
    saved.levelRewards?.[String(firstClassic8.id)]?.coins === 120 && (saved.coins ?? 0) >= 120 && saved.completed?.[String(firstClassic8.id)]?.stars === 3,
    JSON.stringify({ reward: saved.levelRewards?.[String(firstClassic8.id)], coins: saved.coins }),
  );
  check('экономика: нет ошибок консоли', errors.length === 0, errors.slice(0, 3).join('; '));
  await context.close();
}
{
  // 6.2 «Испытание дня»: открывается после 12 уровней и не содержит 8×8/монолитов
  const completed = {};
  for (let id = 1; id <= 12; id++) completed[String(id)] = { timeMs: 1500, hints: 0, stars: 3 };
  const { context, page, errors } = await openPage({ progress: { completed, demoUnlockAll: false, coins: 0 } });
  const daily = page.locator('#btnDaily');
  check('дейли: карточка «Испытание дня» видна после 12 уровней', (await daily.count()) === 1);
  if (await daily.count()) {
    await daily.click();
    await page.waitForSelector('#boardWrap');
    await page.waitForTimeout(150);
    const info = await page.evaluate(() => ({
      name: document.querySelector('.level-name')?.textContent || '',
      sub: document.querySelector('.level-sub')?.textContent || '',
      timer: document.querySelector('#timer')?.textContent || '',
      cells: document.querySelectorAll('#board .cell').length,
      monoliths: document.querySelectorAll('#board .cell.monolith').length,
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    const size = info.sub.startsWith('4×4') ? 4 : info.sub.startsWith('6×6') ? 6 : 0;
    check('дейли: первое поле — классика 4×4/6×6, не 8×8 и не монолит', (size === 4 || size === 6) && info.monoliths === 0 && info.sub.includes('на время') && info.name.includes('1 из 3'), JSON.stringify(info));
    check('дейли: таймер и поле отрисованы без переполнения', info.timer.length === 5 && info.sw <= info.iw + 1 && info.cells === (size === 4 ? 16 : 36), JSON.stringify({ timer: info.timer, cells: info.cells }));
    await shot(page, 'daily-390x844.png');
  }
  check('дейли: нет ошибок консоли', errors.length === 0, errors.slice(0, 3).join('; '));
  await context.close();
}

// ============================================================
// 7. Оформление победы «Контур» на монолите 8×8 (без внутренних швов в маске)
// ============================================================
{
  const { context, page, errors } = await openPage({ winStyle: 'outline' });
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await enableTestModeInModal(page);
  await openLevel(page, firstMonolith8);
  await dragPath(page, firstMonolith8, firstMonolith8.solution);
  await page.waitForSelector('#boardWrap.solved', { timeout: 6000 });
  await page.waitForSelector('.result-modal', { timeout: 7000 });
  // Снимаем сжатое поле с контуром без оверлея победы
  await page.evaluate(() => document.getElementById('overlay-root')?.replaceChildren());
  await page.waitForTimeout(150);
  await shot(page, 'solved-8x8-monolith-outline-390x844.png');
  const info = await page.evaluate(() => ({
    outlines: document.querySelectorAll('.split-layer .group-outline').length,
    masks: document.querySelectorAll('.split-layer mask').length,
    monoliths: document.querySelectorAll('#board .cell.monolith').length,
    solved: document.querySelectorAll('#boardWrap.solved').length,
  }));
  check('8×8 монолит, победа «Контур»: 2 контура и 2 маски, плиты на месте', info.outlines === 2 && info.masks === 2 && info.monoliths === firstMonolith8.blocks.length && info.solved === 1, JSON.stringify(info));
  check('8×8 монолит, победа «Контур»: нет ошибок консоли', errors.length === 0, errors.slice(0, 3).join('; '));
  await context.close();
}

await browser.close();
console.log(failures ? `\nFAILURES: ${failures}` : '\nALL LEVELS QA CHECKS OK');
if (failures) process.exitCode = 1;
