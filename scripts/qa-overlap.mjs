import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const QUICK = process.argv.includes('--quick');
const completedAll = Object.fromEntries(
  levels.map((l) => [String(l.id), { timeMs: 1000, hints: 0, stars: 3 }]),
);

const HALF = {
  classic: 0.105,
  ribbon: 0.108,
  thread: 0.135,
  dashed: 0.095,
  bolt: 0.17,
  chain: 0.14,
  chalk: 0.17,
  snake: 0.145,
  train: 0.25,
  water: 0.195,
  glow: 0.18,
  laser: 0.15,
  rainbow: 0.12,
  aurora: 0.15,
  vine: 0.17,
  soap: 0.16,
  crystal: 0.14,
  candy: 0.13,
  piano: 0.13,
  metro: 0.12,
  circuit: 0.12,
};

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

let totalChecks = 0;
let totalOverlaps = 0;

async function openCase(design, style, levelIndex) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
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
    ({ design, style, levelIndex, completedAll }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle: design, lineStyle: style, panelStyle: 'set', sound: false }),
      );
      localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: completedAll, meta: { levelOrder: 4 } }));
    },
    { design, style, levelIndex, completedAll },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click(`.level-btn[data-level="${levelIndex}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(180);
  return { context, page, errors };
}

async function findOverlaps(page, n, pathPts, halfUnits, ignoreLine = false) {
  return page.evaluate(
    ({ n, pathPts, halfUnits, ignoreLine }) => {
      const wrap = document.querySelector('#boardWrap');
      const wr = wrap.getBoundingClientRect();
      const w = wr.width;
      const h = wr.height;
      const toPx = ([gx, gy]) => [wr.left + (gx / n) * w, wr.top + (gy / n) * h];
      const segs = [];
      for (let i = 0; i + 1 < pathPts.length; i++) {
        const a = toPx(pathPts[i]);
        const b = toPx(pathPts[i + 1]);
        const hp = halfUnits * w / n;
        segs.push({
          minX: Math.min(a[0], b[0]) - hp,
          maxX: Math.max(a[0], b[0]) + hp,
          minY: Math.min(a[1], b[1]) - hp,
          maxY: Math.max(a[1], b[1]) + hp,
          idx: i,
        });
      }
      const cells = [...document.querySelectorAll('.cell')];
      const hits = [];
      function overlapQuadRect(q, r) {
        const rect = [
          [r.minX, r.minY],
          [r.maxX, r.minY],
          [r.maxX, r.maxY],
          [r.minX, r.maxY],
        ];
        const axes = [
          [1, 0],
          [0, 1],
        ];
        for (let i = 0; i < 4; i++) {
          const a = q[i];
          const b = q[(i + 1) % 4];
          axes.push([-(b[1] - a[1]), b[0] - a[0]]);
        }
        for (const [ax, ay] of axes) {
          let qMin = Infinity,
            qMax = -Infinity,
            rMin = Infinity,
            rMax = -Infinity;
          for (const p of q) {
            const v = p[0] * ax + p[1] * ay;
            if (v < qMin) qMin = v;
            if (v > qMax) qMax = v;
          }
          for (const p of rect) {
            const v = p[0] * ax + p[1] * ay;
            if (v < rMin) rMin = v;
            if (v > rMax) rMax = v;
          }
          if (qMax <= rMin + 0.01 || rMax <= qMin + 0.01) return false;
        }
        return true;
      }
      const quads = [];
      cells.forEach((cell, ci) => {
        if (typeof cell.getBoxQuads !== 'function') return;
        const qd = cell.getBoxQuads({ box: 'border' })[0];
        if (!qd) return;
        quads.push({
          ci,
          q: [qd.p1, qd.p2, qd.p3, qd.p4].map((p) => [p.x, p.y]),
        });
      });
      function overlapQuads(a, b) {
        const axes = [];
        for (const q of [a, b]) {
          for (let i = 0; i < 4; i++) {
            const p1 = q[i];
            const p2 = q[(i + 1) % 4];
            axes.push([-(p2[1] - p1[1]), p2[0] - p1[0]]);
          }
        }
        for (const [ax, ay] of axes) {
          let aMin = Infinity,
            aMax = -Infinity,
            bMin = Infinity,
            bMax = -Infinity;
          for (const p of a) {
            const v = p[0] * ax + p[1] * ay;
            if (v < aMin) aMin = v;
            if (v > aMax) aMax = v;
          }
          for (const p of b) {
            const v = p[0] * ax + p[1] * ay;
            if (v < bMin) bMin = v;
            if (v > bMax) bMax = v;
          }
          if (aMax <= bMin + 0.3 || bMax <= aMin + 0.3) return false;
        }
        return true;
      }
      const cardRect = document.querySelector('.board-card')?.getBoundingClientRect();
      for (const cell of quads) {
        if (cardRect) {
          const outside = cell.q.some(
            (p) =>
              p[0] < cardRect.left + 2 ||
              p[0] > cardRect.right - 2 ||
              p[1] < cardRect.top + 2 ||
              p[1] > cardRect.bottom - 2,
          );
          if (outside) {
            const el = cells[cell.ci];
            hits.push({
              cell: cell.ci,
              seg: 'card',
              r: Math.floor(cell.ci / n),
              c: cell.ci % n,
              tx: (/translate\(([-\d.]+)%/.exec(el.style.transform || '') || [])[1] || '0',
              ty: (/translate\([-\d.]+%,\s*([-\d.]+)%\)/.exec(el.style.transform || '') || [])[1] || '0',
              sc: (/scale\(([-\d.]+)\)/.exec(el.style.transform || '') || [])[1] || '1',
            });
          }
        }
        for (const seg of ignoreLine ? [] : segs) {
          if (overlapQuadRect(cell.q, seg)) {
            const el = cells[cell.ci];
            hits.push({
              cell: cell.ci,
              seg: seg.idx,
              r: Math.floor(cell.ci / n),
              c: cell.ci % n,
              tx: (/translate\(([-\d.]+)%/.exec(el.style.transform || '') || [])[1] || '0',
              ty: (/translate\([-\d.]+%,\s*([-\d.]+)%\)/.exec(el.style.transform || '') || [])[1] || '0',
              sc: (/scale\(([-\d.]+)\)/.exec(el.style.transform || '') || [])[1] || '1',
            });
            break;
          }
        }
      }
      for (let i = 0; i < quads.length; i++) {
        for (let j = i + 1; j < quads.length; j++) {
          if (overlapQuads(quads[i].q, quads[j].q)) {
            const ca = cells[quads[i].ci];
            hits.push({
              cell: quads[i].ci,
              cell2: quads[j].ci,
              seg: 'cell',
              r: Math.floor(quads[i].ci / n),
              c: quads[i].ci % n,
              tx: (/translate\(([-\d.]+)%/.exec(ca.style.transform || '') || [])[1] || '0',
              ty: (/translate\([-\d.]+%,\s*([-\d.]+)%\)/.exec(ca.style.transform || '') || [])[1] || '0',
              sc: (/scale\(([-\d.]+)\)/.exec(ca.style.transform || '') || [])[1] || '1',
            });
          }
        }
      }
      return hits;
    },
    { n, pathPts, halfUnits, ignoreLine: Boolean(ignoreLine) },
  );
}

async function runCase(levelIndex, design, style, opts = { partial: false, midOnly: false }) {
  const lvl = levels[levelIndex];
  const { context, page, errors } = await openCase(design, style, levelIndex);
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  const sol = lvl.solution;
  const half = HALF[style] ?? 0.16;
  const overlaps = [];
  await page.mouse.move(...pt(sol[0]));
  await page.mouse.down();
  const mid = Math.max(2, Math.floor(sol.length * 0.65));
  if (opts.partial) {
    for (let i = 1; i < sol.length; i++) {
      await page.mouse.move(...pt(sol[i]), { steps: 2 });
      if (i === sol.length - 1) continue; // финальный шаг запускает победу и сборку половин
      if (!opts.midOnly || i === mid) await page.waitForTimeout(390);
      if (!opts.midOnly || i === mid) {
        const hits = await findOverlaps(page, n, sol.slice(0, i + 1), half);
        totalChecks++;
        if (hits.length) overlaps.push({ at: i, hits });
      }
    }
  } else if (opts.midOnly) {
    for (let i = 1; i <= mid; i++) await page.mouse.move(...pt(sol[i]), { steps: 2 });
    await page.waitForTimeout(430);
    const hits = await findOverlaps(page, n, sol.slice(0, mid + 1), half);
    totalChecks++;
    if (hits.length) overlaps.push({ at: 'mid', hits });
    await page.mouse.up();
  } else {
    for (let i = 1; i < sol.length; i++) await page.mouse.move(...pt(sol[i]), { steps: 2 });
  }
  if (!opts.midOnly) {
    await page.mouse.up();
    await page.waitForTimeout(900);
    // После победы линия растворяется, а клетки стягиваются к центрам тяжести половин:
    // проверяем, что клетки не пересекают друг друга и не выходят за карточку.
    const hits = await findOverlaps(page, n, sol, half, true);
    totalChecks++;
    if (hits.length) overlaps.push({ at: 'final', hits });
  }
  await context.close();
  const label = `L${lvl.id} ${design}/${style}${opts.partial ? ' [steps]' : ''}${opts.midOnly ? ' [mid]' : ''}`;
  if (overlaps.length || errors.length) {
    totalOverlaps += overlaps.length;
    console.log('FAIL', label, 'overlaps:', overlaps.length, 'errors:', errors.length ? errors : 'none');
    for (const o of overlaps.slice(0, 3)) {
      console.log('  at', o.at, 'cells:', o.hits.slice(0, 8).map((h) => `${h.r},${h.c}(${h.tx},${h.ty},s${h.sc})`).join(' '));
    }
    return false;
  }
  console.log('ok  ', label);
  return true;
}

// 1) Жёсткий зигзаг уровня 25: все 11 стилей линий, на каждом шаге и в финале
for (const style of Object.keys(HALF)) {
  await runCase(24, 'classic', style, { partial: true });
  if (QUICK) break;
}

// 2) Все самые зигзагообразные уровни (6–8 поворотов) в финале, ключевые стили
if (!QUICK) {
  const zig = [25, 26, 29, 32, 34, 35, 36, 37, 38, 39];
  for (const idx of zig) {
    for (const style of ['ribbon', 'dashed', 'glow', 'train']) {
      await runCase(idx, 'classic', style);
    }
  }
}

// 3) Темы с разной геометрией клеток: финал + середина зигзага
if (!QUICK) {
  for (const design of ['crystals', 'herbarium', 'aquarium', 'graffiti', 'clay', 'sumi']) {
    for (const style of ['ribbon', 'dashed', 'glow']) {
      await runCase(24, design, style, { midOnly: true });
    }
  }
}

console.log(`\nChecks: ${totalChecks}, overlap cases: ${totalOverlaps}`);
if (totalOverlaps) process.exitCode = 1;
await browser.close();
