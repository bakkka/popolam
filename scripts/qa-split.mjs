import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LEVELS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

async function openContext({ design = 'classic', line = 'ribbon', winStyle, progress } = {}) {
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
    ({ design, line, winStyle, progress }) => {
      const st = { designStyle: design, lineStyle: line, panelStyle: 'set', sound: false };
      if (winStyle) st.winStyle = winStyle;
      localStorage.setItem('popolam.settings.v1', JSON.stringify(st));
      localStorage.setItem(
        'popolam.progress.v1',
        JSON.stringify({ ...(progress ?? { completed: {}, demoUnlockAll: true }), meta: { levelOrder: 4, ...((progress && progress.meta) || {}) } }),
      );
    },
    { design, line, winStyle, progress },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  return { context, page, errors };
}

async function openLevel(page, levelIndex) {
  await page.waitForSelector('#btnCollection');
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(70);
  await page.click(`.level-btn[data-level="${levelIndex}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(180);
}

async function dragSolution(page, lvl) {
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;
  await page.mouse.move(...pt(sol[0]));
  await page.mouse.down();
  for (let i = 1; i < sol.length; i++) {
    await page.mouse.move(...pt(sol[i]), { steps: 3 });
    await page.waitForTimeout(12);
  }
  await page.mouse.up();
}

async function solveAndWait(page, lvl) {
  await dragSolution(page, lvl);
  await page.waitForSelector('#boardWrap.solved', { timeout: 4000 });
  const hadFx = await page.evaluate(() => Boolean(document.querySelector('.fx-layer')));
  await page
    .waitForFunction(() => Number(getComputedStyle(document.querySelector('#cutLayer')).opacity) < 0.05, {
      timeout: 3000,
    })
    .catch(() => {});
  await page.waitForTimeout(750);
  return hadFx;
}

async function splitInfo(page, lvl) {
  return page.evaluate((solution) => {
    const wrap = document.querySelector('#boardWrap');
    const wr = wrap.getBoundingClientRect();
    const n = Number(wrap.style.getPropertyValue('--n')) || 1;
    const toGrid = (r) => ({
      x: ((r.left - wr.left) / wr.width) * n,
      y: ((r.top - wr.top) / wr.height) * n,
      w: (r.width / wr.width) * n,
      h: (r.height / wr.height) * n,
    });
    const cells = [...document.querySelectorAll('.cell')].map((cell) => {
      const r = cell.getBoundingClientRect();
      const idx = Number(cell.dataset.cell);
      const g = toGrid(r);
      return {
        idx,
        side: cell.classList.contains('side-0') ? 0 : cell.classList.contains('side-1') ? 1 : -1,
        x0: g.x,
        y0: g.y,
        x1: g.x + g.w,
        y1: g.y + g.h,
        cx: g.x + g.w / 2,
        cy: g.y + g.h / 2,
        ox: (idx % n) + 0.5,
        oy: Math.floor(idx / n) + 0.5,
        scale: parseFloat((/scale\(([-\d.]+)\)/.exec(cell.style.transform || '') || [])[1] || '1'),
      };
    });
    const channel = document.querySelector('.split-layer .channel-group');
    const groove = document.querySelector('.split-layer .channel-groove');
    const edge = document.querySelector('.split-layer .channel-edge');
    const outlineGroups = [...document.querySelectorAll('.split-layer .half-plate-group')].map((g) => {
      const outline = g.querySelector('.group-outline');
      return {
        outlineFill: outline?.getAttribute('fill') || '',
        outlineOpacity: outline?.getAttribute('opacity') || '',
        masksInGroup: g.querySelectorAll('[mask]').length,
        anim: getComputedStyle(g).animationName,
      };
    });
    const channelAnim = channel ? getComputedStyle(channel).animationName : '';
    const cut = document.querySelector('#cutLayer');
    const card = document.querySelector('.board-card')?.getBoundingClientRect();
    const cardEl = document.querySelector('.board-card');
    const cardCs = cardEl ? getComputedStyle(cardEl) : null;
    const wrapCs = getComputedStyle(wrap);
    const fx = document.querySelector('.fx-layer');
    const split = document.querySelector('.split-layer');
    return {
      n,
      solved: wrap.classList.contains('solved'),
      hasChannel: Boolean(channel),
      channelAnim,
      groove: groove
        ? {
            stroke: groove.getAttribute('stroke'),
            opacity: groove.getAttribute('stroke-opacity'),
            width: Number(groove.getAttribute('stroke-width')),
          }
        : null,
      edge: edge
        ? {
            stroke: edge.getAttribute('stroke'),
            opacity: edge.getAttribute('stroke-opacity'),
            width: Number(edge.getAttribute('stroke-width')),
          }
        : null,
      outlineGroups,
      masks: document.querySelectorAll('.split-layer mask').length,
      clips: document.querySelectorAll('.split-layer clipPath').length,
      padCounts: [...document.querySelectorAll('.split-layer .outline-pad')].map((g) => g.children.length),
      cutCounts: [...document.querySelectorAll('.split-layer .outline-cut')].map((g) => g.children.length),
      backgroundFills: document.querySelectorAll('.split-layer .plate-fill').length,
      cutOpacity: Number(getComputedStyle(cut).opacity),
      cutZ: Number(getComputedStyle(cut).zIndex),
      boardZ: Number(getComputedStyle(document.querySelector('.board')).zIndex),
      splitZ: split ? Number(getComputedStyle(split).zIndex) : null,
      hasFx: Boolean(fx),
      cells,
      solution,
      card: card ? { x: card.x, y: card.y, w: card.width, h: card.height } : null,
      wrap: { x: wr.x, y: wr.y, w: wr.width, h: wr.height },
      cardSolved: Boolean(cardEl?.classList.contains('solved')),
      cardBg: cardCs ? `${cardCs.backgroundImage}|${cardCs.backgroundColor}` : null,
      cardBorder: cardCs ? cardCs.borderTopColor : null,
      cardShadow: cardCs ? cardCs.boxShadow : null,
      cardPseudo: cardEl ? `${getComputedStyle(cardEl, '::before').opacity}|${getComputedStyle(cardEl, '::after').opacity}` : null,
      wrapBg: `${wrapCs.backgroundImage}|${wrapCs.backgroundColor}`,
      wrapShadow: wrapCs.boxShadow,
    };
  }, lvl.solution);
}

function boxSegClearance(cell, path) {
  let min = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, ay] = path[i];
    const [bx, by] = path[i + 1];
    const minX = Math.min(ax, bx);
    const maxX = Math.max(ax, bx);
    const minY = Math.min(ay, by);
    const maxY = Math.max(ay, by);
    const dx = Math.max(minX - cell.x1, cell.x0 - maxX, 0);
    const dy = Math.max(minY - cell.y1, cell.y0 - maxY, 0);
    min = Math.min(min, Math.hypot(dx, dy));
  }
  return min;
}

function checkCellMotion(tag, info) {
  const n = info.n;
  check(`${tag}: solved`, info.solved);
  check(
    `${tag}: equal cell counts on both sides`,
    info.cells.filter((c) => c.side === 0).length === (n * n) / 2 &&
      info.cells.filter((c) => c.side === 1).length === (n * n) / 2,
  );
  check(`${tag}: cut line faded out`, info.cutOpacity < 0.02, `opacity=${info.cutOpacity}`);
  check(
    `${tag}: field frame and background melt into global background`,
    info.cardSolved &&
      info.cardBg === 'none|rgba(0, 0, 0, 0)' &&
      info.cardBorder === 'rgba(0, 0, 0, 0)' &&
      info.cardShadow === 'none' &&
      info.cardPseudo === '0|0' &&
      info.wrapBg === 'none|rgba(0, 0, 0, 0)' &&
      info.wrapShadow === 'none',
    JSON.stringify({
      cardSolved: info.cardSolved,
      cardBg: info.cardBg,
      border: info.cardBorder,
      shadow: info.cardShadow,
      pseudo: info.cardPseudo,
      wrapBg: info.wrapBg,
      wrapShadow: info.wrapShadow,
    }),
  );
  check(
    `${tag}: z-order line > cells > split layer`,
    info.cutZ > info.boardZ && info.boardZ > info.splitZ,
    `${info.cutZ}/${info.boardZ}/${info.splitZ}`,
  );
  const centroids = [0, 1].map((side) => {
    const g = info.cells.filter((c) => c.side === side);
    return { x: g.reduce((a, c) => a + c.ox, 0) / g.length, y: g.reduce((a, c) => a + c.oy, 0) / g.length };
  });
  let away = 0;
  let movedCount = 0;
  let maxShift = 0;
  for (const c of info.cells) {
    const g = centroids[c.side];
    const before = Math.hypot(c.ox - g.x, c.oy - g.y);
    const after = Math.hypot(c.cx - g.x, c.cy - g.y);
    const shift = Math.hypot(c.cx - c.ox, c.cy - c.oy);
    if (after > before + 0.005) away++;
    if (shift > 0.01) movedCount++;
    maxShift = Math.max(maxShift, shift);
  }
  check(`${tag}: cells never move away from their half centroid`, away === 0, `away=${away}`);
  check(
    `${tag}: cells visibly gather toward centroids`,
    movedCount >= info.cells.length * 0.75 && maxShift > 0.2,
    `moved=${movedCount}/${info.cells.length}, maxShift=${maxShift.toFixed(2)}`,
  );

  const byIdx = new Map(info.cells.map((c) => [c.idx, c]));
  const adjacentGaps = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const a = byIdx.get(r * n + c);
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
      ]) {
        if (r + dr >= n || c + dc >= n) continue;
        const b = byIdx.get((r + dr) * n + (c + dc));
        if (!b || b.side !== a.side) continue;
        const gx = Math.max(b.x0 - a.x1, a.x0 - b.x1);
        const gy = Math.max(b.y0 - a.y1, a.y0 - b.y1);
        adjacentGaps.push(Math.max(gx, gy));
      }
    }
  }
  adjacentGaps.sort((a, b) => a - b);
  const medGap = adjacentGaps[Math.floor(adjacentGaps.length / 2)] ?? 0;
  const bigGaps = adjacentGaps.filter((g) => g > 0.12).length;
  check(
    `${tag}: neighbouring cells of one half draw together`,
    medGap <= 0.06 && bigGaps <= Math.max(2, Math.floor(adjacentGaps.length * 0.12)),
    `median=${medGap.toFixed(3)}, >0.12: ${bigGaps}/${adjacentGaps.length}, max=${(adjacentGaps[adjacentGaps.length - 1] ?? 0).toFixed(3)}`,
  );

  let minLineGap = Infinity;
  for (const c of info.cells) minLineGap = Math.min(minLineGap, boxSegClearance(c, info.solution));
  check(`${tag}: cells stay clear of the cut line`, minLineGap > 0.085, `minLineGap=${minLineGap.toFixed(3)}`);

  let overlaps = 0;
  let minGap = Infinity;
  for (let i = 0; i < info.cells.length; i++) {
    for (let j = i + 1; j < info.cells.length; j++) {
      const a = info.cells[i];
      const b = info.cells[j];
      const gx = Math.max(b.x0 - a.x1, a.x0 - b.x1);
      const gy = Math.max(b.y0 - a.y1, a.y0 - b.y1);
      const gap = Math.max(gx, gy);
      minGap = Math.min(minGap, gap);
      if (gap < 0.02) overlaps++;
    }
  }
  check(`${tag}: cells do not overlap`, overlaps === 0, `minGap=${minGap.toFixed(3)}`);

  const card = info.card;
  const inCard = (c) => {
    const x0 = info.wrap.x + (c.x0 / n) * info.wrap.w;
    const x1 = info.wrap.x + (c.x1 / n) * info.wrap.w;
    const y0 = info.wrap.y + (c.y0 / n) * info.wrap.h;
    const y1 = info.wrap.y + (c.y1 / n) * info.wrap.h;
    return card && x0 >= card.x - 1 && x1 <= card.x + card.w + 1 && y0 >= card.y - 1 && y1 <= card.y + card.h + 1;
  };
  check(`${tag}: cells stay inside board-card`, info.cells.every(inCard));
}

// 1) Оформление победы по умолчанию — «Контур» вокруг сжатой группы
const idxOfLevel = (pred) => LEVELS.findIndex(pred);
const nonTri6 = (l) => l.size === 6 && l.mode !== 'tri' && l.mode !== 'blocks';
const samples = [
  { idx: 0, tag: 'L1 4×4' },
  { idx: 1, tag: 'L2 4×4' },
  { idx: idxOfLevel((l) => l.size === 4 && l.mode !== 'tri' && l.colors.includes('P')), tag: '5 цветов 4×4' },
  { idx: idxOfLevel(nonTri6), tag: '6×6' },
  { idx: idxOfLevel((l) => nonTri6(l) && l.id > 60), tag: '6×6 #2' },
  { idx: idxOfLevel((l) => nonTri6(l) && l.id > 150), tag: '6×6 #3' },
  { idx: idxOfLevel((l) => nonTri6(l) && l.colors.length === 4 && l.id > 200), tag: '6×6 финал' },
];
for (const s of samples) {
  const lvl = LEVELS[s.idx];
  const { context, page, errors } = await openContext();
  await openLevel(page, s.idx);
  const hadFx = await solveAndWait(page, lvl);
  const info = await splitInfo(page, lvl);
  const tag = s.tag;
  check(`${tag}: fireworks layer appears at victory`, hadFx);
  check(
    `${tag}: outline groups wrap both halves, no channel/background`,
    !info.hasChannel &&
      info.outlineGroups.length === 2 &&
      info.outlineGroups.every((g) => g.outlineFill === 'currentColor' && Number(g.outlineOpacity) >= 0.6 && g.anim.includes('splitPlateIn')) &&
      info.masks === 2 &&
      info.clips === 0 &&
      info.backgroundFills === 0 &&
      JSON.stringify(info.padCounts) === JSON.stringify([(lvl.size * lvl.size) / 2, (lvl.size * lvl.size) / 2]) &&
      JSON.stringify(info.cutCounts) === JSON.stringify(info.padCounts),
    JSON.stringify({ outlines: info.outlineGroups.length, masks: info.masks, clips: info.clips, pad: info.padCounts, cut: info.cutCounts, channel: info.hasChannel, fills: info.backgroundFills }),
  );
  checkCellMotion(tag, info);
  await page.waitForSelector('.result-modal', { timeout: 4000 });
  const modalText = (await page.locator('.result-modal').innerText()).replace(/\s+/g, ' ');
  check(`${tag}: result modal appears with victory`, modalText.includes('Поровну!') && modalText.includes(String(lvl.id)), modalText.slice(0, 60));
  check(`${tag}: no errors`, errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) Режим «Контур» вокруг сжатой группы, без фона
for (const s of [
  { idx: 0, tag: 'L1 4×4 [контур]' },
  { idx: idxOfLevel(nonTri6), tag: '6×6 [контур]' },
  { idx: idxOfLevel((l) => nonTri6(l) && l.colors.length === 4 && l.id > 200), design: 'neon', tag: '6×6 neon [контур]' },
]) {
  const lvl = LEVELS[s.idx];
  const { context, page, errors } = await openContext({ design: s.design ?? 'classic', winStyle: 'outline' });
  await openLevel(page, s.idx);
  await solveAndWait(page, lvl);
  const info = await splitInfo(page, lvl);
  const tag = s.tag;
  check(`${tag}: channel absent`, !info.hasChannel, String(info.hasChannel));
  check(
    `${tag}: two outline groups with currentColor contour`,
    info.outlineGroups.length === 2 &&
      info.outlineGroups.every((g) => g.outlineFill === 'currentColor' && Number(g.outlineOpacity) >= 0.6 && g.anim.includes('splitPlateIn')),
    JSON.stringify(info.outlineGroups),
  );
  check(
    `${tag}: outline masks wrap actual cells (no background fills/clips)`,
    info.masks === 2 &&
      info.clips === 0 &&
      info.backgroundFills === 0 &&
      JSON.stringify(info.padCounts) === JSON.stringify([(lvl.size * lvl.size) / 2, (lvl.size * lvl.size) / 2]) &&
      JSON.stringify(info.cutCounts) === JSON.stringify(info.padCounts),
    JSON.stringify({ masks: info.masks, clips: info.clips, pad: info.padCounts, cut: info.cutCounts, fills: info.backgroundFills }),
  );
  checkCellMotion(tag, info);
  check(`${tag}: no errors`, errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Переключателя оформления победы больше нет: «Тёмный канал» убран
{
  const { context, page, errors } = await openContext();
  await page.waitForSelector('#btnCollection');
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(100);
  check('levels modal has no win-style selector', (await page.locator('.win-style-btn').count()) === 0 && (await page.locator('.win-style-row').count()) === 0);
  check('levels modal still has test-mode button and levels grid', (await page.locator('#btnTestMode').count()) === 1 && (await page.locator('.level-btn').count()) >= 190);
  await page.screenshot({ path: 'qa/split-levels-modal-no-winstyle.png' });
  check('no errors in levels modal scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 4) Темы: «Контур» читаем в разных темах, ошибок нет
for (const design of ['classic', 'neon', 'cosmos', 'confection', 'winter', 'aquarium', 'graffiti']) {
  const { context, page, errors } = await openContext({ design });
  await openLevel(page, 0);
  await solveAndWait(page, LEVELS[0]);
  const info = await splitInfo(page, LEVELS[0]);
  check(
    `${design}: outline renders in theme`,
    !info.hasChannel && info.outlineGroups.length === 2 && info.outlineGroups.every((g) => g.outlineFill === 'currentColor') && info.masks === 2,
    JSON.stringify({ channel: info.hasChannel, outlines: info.outlineGroups.length, masks: info.masks }),
  );
  check(`${design}: no errors`, errors.length === 0, errors.join('; '));
  await context.close();
}

// 5) Особый уровень без фона поля (бывший №67, флаг noBg) — соседние уровни с фоном
{
  const { context, page, errors } = await openContext();
  const bareIdx = LEVELS.findIndex((l) => l.noBg === true);
  const normalIdx = Math.max(0, bareIdx - 1);
  await openLevel(page, normalIdx);
  const normal = await page.evaluate(() => {
    const card = document.querySelector('.board-card');
    const cs = getComputedStyle(card);
    return { noBg: card.classList.contains('no-bg'), bg: `${cs.backgroundImage}|${cs.backgroundColor}` };
  });
  check(`level ${LEVELS[normalIdx].id} keeps normal field background`, !normal.noBg && normal.bg !== 'none|rgba(0, 0, 0, 0)', JSON.stringify(normal));
  await page.evaluate(() => document.querySelector('#btnBack')?.click());
  await page.waitForSelector('#btnCollection');
  await openLevel(page, bareIdx);
  const bare = await page.evaluate(() => {
    const card = document.querySelector('.board-card');
    const wrap = document.querySelector('#boardWrap');
    const cs = getComputedStyle(card);
    const ws = getComputedStyle(wrap);
    return {
      title: document.querySelector('.level-name')?.textContent || '',
      noBg: card.classList.contains('no-bg'),
      cardBg: `${cs.backgroundImage}|${cs.backgroundColor}`,
      cardBorder: cs.borderTopColor,
      cardShadow: cs.boxShadow,
      cardPseudo: `${getComputedStyle(card, '::before').opacity}|${getComputedStyle(card, '::after').opacity}`,
      wrapBg: `${ws.backgroundImage}|${ws.backgroundColor}`,
      wrapShadow: ws.boxShadow,
    };
  });
  check(
    `level ${LEVELS[bareIdx].id} is without field background from the start`,
    bare.title.includes(String(LEVELS[bareIdx].id)) &&
      bare.noBg &&
      bare.cardBg === 'none|rgba(0, 0, 0, 0)' &&
      bare.cardBorder === 'rgba(0, 0, 0, 0)' &&
      bare.cardShadow === 'none' &&
      bare.cardPseudo === '0|0' &&
      bare.wrapBg === 'none|rgba(0, 0, 0, 0)' &&
      bare.wrapShadow === 'none',
    JSON.stringify(bare),
  );
  check('no errors in no-bg level scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL SPLIT CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
