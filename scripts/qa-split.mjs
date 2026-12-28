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

async function openLevel(levelIndex, design = 'classic', line = 'ribbon') {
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
    ({ design, line }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle: design, lineStyle: line, panelStyle: 'set', sound: false }),
      );
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true }));
    },
    { design, line },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnLevels');
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(80);
  await page.click(`.level-btn[data-level="${levelIndex}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(180);
  return { context, page, errors };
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
      const rr = Math.floor(idx / n);
      const cc = idx % n;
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
        ox: cc + 0.5,
        oy: rr + 0.5,
        scale: parseFloat(cell.style.getPropertyValue('--cell-scale') || '1'),
        tx: parseFloat(cell.style.getPropertyValue('--tx') || '0'),
        ty: parseFloat(cell.style.getPropertyValue('--ty') || '0'),
      };
    });
    const groups = [...document.querySelectorAll('.split-layer .half-plate-group')].map((g) => {
      const cut = g.querySelector('.plate-cut-contour');
      const outer = g.querySelector('.plate-outer-contour');
      const fill = g.querySelector('.plate-fill');
      return {
        cls: g.getAttribute('class'),
        fill: fill?.getAttribute('fill') || '',
        cutStroke: cut?.getAttribute('fill') || '',
        outerStroke: outer?.getAttribute('stroke') || '',
        cutOpacity: cut?.getAttribute('opacity') || '',
        outerOpacity: outer?.getAttribute('opacity') || '',
        hasFillLayer: Boolean(fill),
        masksInGroup: g.querySelectorAll('[mask]').length,
        anim: getComputedStyle(g).animationName,
      };
    });
    const cut = document.querySelector('#cutLayer');
    const card = document.querySelector('.board-card')?.getBoundingClientRect();
    const fx = document.querySelector('.fx-layer');
    const split = document.querySelector('.split-layer');
    return {
      n,
      solved: wrap.classList.contains('solved'),
      groups,
      masks: document.querySelectorAll('.split-layer mask').length,
      clips: document.querySelectorAll('.split-layer clipPath').length,
      cutOpacity: Number(getComputedStyle(cut).opacity),
      cutZ: Number(getComputedStyle(cut).zIndex),
      boardZ: Number(getComputedStyle(document.querySelector('.board')).zIndex),
      splitZ: split ? Number(getComputedStyle(split).zIndex) : null,
      hasFx: Boolean(fx),
      cells,
      solution,
      card: card ? { x: card.x, y: card.y, w: card.width, h: card.height } : null,
      wrap: { x: wr.x, y: wr.y, w: wr.width, h: wr.height },
    };
  }, lvl.solution);
}

function boxSegClearance(cell, path) {
  // минимальный зазор от прямоугольника клетки до ортогональной линии разреза (в клетках сетки)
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
    const gap = Math.hypot(dx, dy);
    if (gap < min) min = gap;
  }
  return min;
}

const samples = [
  { idx: 0, tag: 'L1 4×4' },
  { idx: 1, tag: 'L2 4×4' },
  { idx: 10, tag: 'L11 6×6' },
  { idx: 24, tag: 'L25 6×6 зигзаг' },
  { idx: 40, tag: 'L41 4×4 новая' },
  { idx: 100, tag: 'L101 6×6' },
  { idx: 189, tag: 'L190 6×6 финал' },
];

for (const s of samples) {
  const lvl = LEVELS[s.idx];
  const { context, page, errors } = await openLevel(s.idx);
  await dragSolution(page, lvl);
  await page.waitForSelector('#boardWrap.solved', { timeout: 4000 });
  await page
    .waitForFunction(() => Number(getComputedStyle(document.querySelector('#cutLayer')).opacity) < 0.05, { timeout: 3000 })
    .catch(() => {});
  await page.waitForTimeout(750);
  const info = await splitInfo(page, lvl);
  const tag = s.tag;

  check(`${tag}: solved`, info.solved);
  check(`${tag}: two half plates (маски/клипы/анимация)`, info.groups.length === 2 && info.masks === 6 && info.clips === 2, JSON.stringify({ groups: info.groups.length, masks: info.masks, clips: info.clips }));
  const [g0, g1] = info.groups;
  if (g0 && g1) {
    check(
      `${tag}: plates have translucent fill + cut contour + outer contour`,
      [g0, g1].every((g) => g.fill && g.cutStroke === g.fill && g.outerStroke === g.fill && g.hasFillLayer && g.masksInGroup >= 2 && Number(g.cutOpacity) >= 0.6),
      JSON.stringify(info.groups),
    );
    check(`${tag}: halves outlined with two different accents`, g0.fill !== g1.fill, `${g0.fill} / ${g1.fill}`);
    check(`${tag}: plate entrance animation declared`, [g0, g1].every((g) => g.anim.includes('splitPlateIn')), `${g0.anim} / ${g1.anim}`);
  }

  const n = info.n;
  check(`${tag}: equal cell counts on both sides`, info.cells.filter((c) => c.side === 0).length === (n * n) / 2 && info.cells.filter((c) => c.side === 1).length === (n * n) / 2);
  check(`${tag}: cut line faded out`, info.cutOpacity < 0.02, `opacity=${info.cutOpacity}`);
  check(`${tag}: z-order line > cells > plates`, info.cutZ > info.boardZ && info.boardZ > info.splitZ, `${info.cutZ}/${info.boardZ}/${info.splitZ}`);
  check(`${tag}: fireworks layer present`, info.hasFx);

  // 1) Клетки сдвигаются к центру тяжести своей половины (и никогда — от него)
  const centroids = [0, 1].map((side) => {
    const g = info.cells.filter((c) => c.side === side);
    return { x: g.reduce((a, c) => a + c.ox, 0) / g.length, y: g.reduce((a, c) => a + c.oy, 0) / g.length };
  });
  let away = 0;
  let movedCount = 0;
  let maxShift = 0;
  let maxGain = 0;
  for (const c of info.cells) {
    const g = centroids[c.side];
    const before = Math.hypot(c.ox - g.x, c.oy - g.y);
    const after = Math.hypot(c.cx - g.x, c.cy - g.y);
    const shift = Math.hypot(c.cx - c.ox, c.cy - c.oy);
    if (after > before + 0.005) away++;
    if (shift > 0.01) movedCount++;
    if (shift > maxShift) maxShift = shift;
    if (before - after > maxGain) maxGain = before - after;
  }
  check(`${tag}: cells never move away from their half centroid`, away === 0, `away=${away}`);
  check(`${tag}: cells visibly gather toward centroids`, movedCount >= info.cells.length * 0.75 && maxShift > 0.2, `moved=${movedCount}/${info.cells.length}, maxShift=${maxShift.toFixed(2)}, maxGain=${maxGain.toFixed(2)}`);

  // Соседние клетки одной половины должны сомкнуться (как на эталоне «соединяются»)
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

  // 2) Клетки не пересекают линию, друг друга и остаются в карточке
  let minLineGap = Infinity;
  for (const c of info.cells) minLineGap = Math.min(minLineGap, boxSegClearance(c, info.solution));
  check(`${tag}: cells stay clear of the cut line and their own side`, minLineGap > 0.05, `minLineGap=${minLineGap.toFixed(3)}`);

  let overlaps = 0;
  let minGap = Infinity;
  for (let i = 0; i < info.cells.length; i++) {
    for (let j = i + 1; j < info.cells.length; j++) {
      const a = info.cells[i];
      const b = info.cells[j];
      const gx = Math.max(b.x0 - a.x1, a.x0 - b.x1);
      const gy = Math.max(b.y0 - a.y1, a.y0 - b.y1);
      const gap = Math.max(gx, gy);
      if (gap < minGap) minGap = gap;
      if (gap < 0.02) overlaps++;
    }
  }
  check(`${tag}: cells do not overlap`, overlaps === 0, `minGap=${minGap.toFixed(3)} (${(minGap * (info.wrap.w / n)).toFixed(1)}px)`);

  const card = info.card;
  const inCard = (c) => {
    const x0 = info.wrap.x + (c.x0 / n) * info.wrap.w;
    const x1 = info.wrap.x + (c.x1 / n) * info.wrap.w;
    const y0 = info.wrap.y + (c.y0 / n) * info.wrap.h;
    const y1 = info.wrap.y + (c.y1 / n) * info.wrap.h;
    return card && x0 >= card.x - 1 && x1 <= card.x + card.w + 1 && y0 >= card.y - 1 && y1 <= card.y + card.h + 1;
  };
  check(`${tag}: cells stay inside board-card`, info.cells.every(inCard));

  await page.waitForSelector('.result-modal', { timeout: 4000 });
  const modalText = (await page.locator('.result-modal').innerText()).replace(/\s+/g, ' ');
  check(`${tag}: result modal appears with victory`, modalText.includes('Поровну!') && modalText.includes(String(lvl.id)), modalText.slice(0, 70));
  check(`${tag}: no errors`, errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Цвета контура и полупрозрачного фона — золотой и синий (не зелёный/красный)
const expected = {
  classic: ['#f2b94c', '#6f9bff'],
  neon: ['#f2b94c', '#6f9bff'],
  cosmos: ['#f2b94c', '#6f9bff'],
  confection: ['#f2b94c', '#6f9bff'],
  winter: ['#f2b94c', '#6f9bff'],
  aquarium: ['#f2b94c', '#6f9bff'],
  graffiti: ['#f2b94c', '#6f9bff'],
};
for (const design of Object.keys(expected)) {
  const { context, page, errors } = await openLevel(0, design);
  await dragSolution(page, LEVELS[0]);
  await page.waitForSelector('#boardWrap.solved', { timeout: 4000 });
  await page
    .waitForFunction(() => Number(getComputedStyle(document.querySelector('#cutLayer')).opacity) < 0.05, { timeout: 3000 })
    .catch(() => {});
  await page.waitForTimeout(750);
  const info = await splitInfo(page, LEVELS[0]);
  const fills = info.groups.map((g) => g.fill.toLowerCase());
  check(`${design}: both plate accents are gold and blue`, fills[0] === expected[design][0] && fills[1] === expected[design][1], JSON.stringify(fills));
  check(`${design}: cut line faded`, info.cutOpacity < 0.02, `opacity=${info.cutOpacity}`);
  check(`${design}: no errors`, errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL SPLIT CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
