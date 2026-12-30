// QA режима «Натрое» в основной кампании (mode: 'tri'): две линии, три равные части.
// 56 уровней в общем списке (2× 3×3 + 54× 6×6), id 4–5 и 45–282, без отдельной карточки/модалки.
// Запуск: node scripts/qa-tri.mjs   (dev-сервер: BASE_URL, по умолчанию http://localhost:5173/)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const levels = readJson('src/data/levels.json').levels;
const tri = levels.filter((l) => l.mode === 'tri');
const tri3 = tri.filter((l) => l.size === 3);
const tri6 = tri.filter((l) => l.size === 6);
const byId = new Map(levels.map((l) => [l.id, l]));

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}
const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// Список стилей линий (41) для проверки второго SVG-слоя «Натрое».
function parseIds(file, name) {
  const s = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const i = s.indexOf(`export const ${name}`);
  if (i < 0) throw new Error(`ids not found: ${name}`);
  const open = s.indexOf('[', s.indexOf('=', i));
  const close = s.indexOf(']', open);
  return [...s.slice(open, close).matchAll(/'([a-z0-9_-]+)'/g)].map((m) => m[1]);
}
const LINE_IDS = [
  'classic',
  'ribbon',
  'thread',
  'dashed',
  ...parseIds('src/game/lines-extra.ts', 'EXTRA_LINE_STYLE_IDS'),
  ...parseIds('src/game/new-lines.ts', 'NEW_LINE_STYLE_IDS'),
  ...parseIds('src/game/new-lines-20.ts', 'NEW_LINE20_STYLE_IDS'),
];

// ---------- независимая проверка разрезов «Натрое» ----------
const pkey = (p) => `${p[0]},${p[1]}`;
const ekey = (a, b) => {
  const ka = pkey(a);
  const kb = pkey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
};
const isBoundaryPoint = (p, n) => p[0] === 0 || p[0] === n || p[1] === 0 || p[1] === n;
const isCorner = (p, n) => (p[0] === 0 || p[0] === n) && (p[1] === 0 || p[1] === n);

function validateTriPaths(level, pathA, pathB) {
  const n = level.size;
  const N = n * n;
  const va = new Set(pathA.map(pkey));
  const shared = pathB.some((p) => va.has(pkey(p)));
  const blocked = new Set();
  for (const p of [pathA, pathB]) for (let i = 0; i + 1 < p.length; i++) blocked.add(ekey(p[i], p[i + 1]));
  const comp = new Int16Array(N).fill(-1);
  const parts = [];
  for (let s = 0; s < N; s++) {
    if (comp[s] !== -1) continue;
    const id = parts.length;
    const cnt = {};
    for (const c of level.colors) cnt[c] = 0;
    const q = [s];
    comp[s] = id;
    for (let h = 0; h < q.length; h++) {
      const cell = q[h];
      const r = Math.floor(cell / n);
      const c = cell % n;
      cnt[level.rows[r][c]]++;
      const nb = [
        [c + 1, r, [c + 1, r], [c + 1, r + 1]],
        [c - 1, r, [c, r], [c, r + 1]],
        [c, r + 1, [c, r + 1], [c + 1, r + 1]],
        [c, r - 1, [c, r], [c + 1, r]],
      ];
      for (const [nc, nr, ea, eb] of nb) {
        if (nc < 0 || nc >= n || nr < 0 || nr >= n) continue;
        const k = nr * n + nc;
        if (comp[k] !== -1) continue;
        if (blocked.has(ekey(ea, eb))) continue;
        comp[k] = id;
        q.push(k);
      }
    }
    parts.push(cnt);
  }
  const valid =
    !shared &&
    parts.length === 3 &&
    level.colors.every((ch) => {
      const v = parts[0][ch];
      return v > 0 && parts.every((p) => p[ch] === v);
    });
  return { valid, parts, comps: parts.length, shared, comp };
}

/** Альтернативная (заведомо неверная) вторая линия между её засечками: 3 области, но цвета не поровну. */
function findWrongPath(level, line1) {
  const n = level.size;
  const c2 = level.cuts[1];
  const blocked = new Set(line1.map(pkey));
  const used = new Set([pkey(c2.start)]);
  const cur = [[...c2.start]];
  const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const isB = (p) => p[0] === 0 || p[0] === n || p[1] === 0 || p[1] === n;
  const isSol = (pts) =>
    pts.length === c2.solution.length && pts.every((p, i) => pkey(p) === pkey(c2.solution[i]));
  let found = null;
  let steps = 0;
  const dfs = (p) => {
    if (found || steps > 600000) return;
    steps++;
    for (const [dx, dy] of DIRS) {
      const np = [p[0] + dx, p[1] + dy];
      if (np[0] < 0 || np[0] > n || np[1] < 0 || np[1] > n) continue;
      const k = pkey(np);
      if (np[0] === c2.end[0] && np[1] === c2.end[1]) {
        if (!used.has(k)) {
          const pts = [...cur, np];
          if (pts.length >= 3 && !isSol(pts)) {
            const v = validateTriPaths(level, line1, pts);
            if (!v.valid && !v.shared && v.comps === 3) {
              found = pts;
              return;
            }
          }
        }
        continue;
      }
      if (isB(np) || blocked.has(k) || used.has(k)) continue;
      used.add(k);
      cur.push(np);
      dfs(np);
      cur.pop();
      used.delete(k);
      if (found) return;
    }
  };
  dfs(c2.start);
  return found;
}

/** Маршрут второй линии от её засечки к соседу внутреннего узла первой линии. */
function findRoute(level, line1) {
  const n = level.size;
  const c2 = level.cuts[1];
  const isB = (p) => p[0] === 0 || p[0] === n || p[1] === 0 || p[1] === n;
  const line1Set = new Set(line1.map(pkey));
  const nb4 = (p) => [
    [p[0] + 1, p[1]],
    [p[0] - 1, p[1]],
    [p[0], p[1] + 1],
    [p[0], p[1] - 1],
  ];
  const line1Interior = line1.slice(1, -1).map(pkey);
  for (const first of nb4(c2.start)) {
    if (isB(first) || line1Set.has(pkey(first))) continue;
    const prev = new Map([[pkey(first), null]]);
    const q = [first];
    for (let h = 0; h < q.length; h++) {
      const cur = q[h];
      const vNbr = line1Interior.find((k) => {
        const [vx, vy] = k.split(',').map(Number);
        return Math.abs(vx - cur[0]) + Math.abs(vy - cur[1]) === 1;
      });
      if (vNbr) {
        const seq = [];
        let c2p = cur;
        while (c2p) {
          seq.push(c2p);
          c2p = prev.get(pkey(c2p));
        }
        seq.reverse();
        return { route: [[...c2.start], ...seq], targetV: vNbr.split(',').map(Number) };
      }
      for (const nb of nb4(cur)) {
        if (isB(nb) || line1Set.has(pkey(nb)) || prev.has(pkey(nb))) continue;
        prev.set(pkey(nb), cur);
        q.push(nb);
      }
    }
  }
  return null;
}

// =====================================================================================
// 1) Данные: 56 уровней «Натрое» в общей кампании, структура и эталонные разрезы
// =====================================================================================
let NEG = null;
{
  check('56 «Натрое» levels in campaign levels.json (2× 3×3 + 54× 6×6)', tri.length === 56 && tri3.length === 2 && tri6.length === 54, `${tri.length}`);
  check('3×3 tri levels are ids 9–10; first 6×6 level is tri #11', tri3.map((l) => l.id).join(',') === '9,10' && levels[10].id === 11 && levels[10].mode === 'tri');
  check('tri levels are inside the campaign ranges (ids 9–248) and no tri in monolith/8×8 blocks', tri.every((l) => l.id >= 9 && l.id <= 248) && levels.slice(248).every((l) => l.mode !== 'tri'));
  check('tri chapters: 3×3 in chapter 3, 6×6 in chapters 4–6', tri3.every((l) => l.chapter === 3) && tri6.every((l) => l.chapter >= 4 && l.chapter <= 6));
  check('tri levels are ordered by difficulty inside the tri set (non-decreasing)', tri.every((l, i) => i === 0 || l.difficulty >= tri[i - 1].difficulty - 1e-9));

  let structureAll = true;
  let solutionAll = true;
  const bad = [];
  for (const lvl of tri) {
    const n = lvl.size;
    const cuts = lvl.cuts || [];
    const totals = {};
    for (const row of lvl.rows) for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
    const structureOk =
      lvl.mode === 'tri' &&
      cuts.length === 2 &&
      lvl.rows.length === n &&
      lvl.rows.every((r) => r.length === n) &&
      lvl.colors.every((ch) => (totals[ch] ?? 0) % 3 === 0 && totals[ch] > 0) &&
      Object.keys(totals).every((ch) => lvl.colors.includes(ch)) &&
      cuts.every((cut) => {
        const sol = cut.solution;
        if (!Array.isArray(sol) || sol.length < 3) return false;
        if (pkey(sol[0]) !== pkey(cut.start) || pkey(sol[sol.length - 1]) !== pkey(cut.end)) return false;
        if (!isBoundaryPoint(cut.start, n) || !isBoundaryPoint(cut.end, n)) return false;
        if (isCorner(cut.start, n) || isCorner(cut.end, n)) return false;
        if (sol.slice(1, -1).some((p) => isBoundaryPoint(p, n))) return false;
        for (let i = 0; i + 1 < sol.length; i++) {
          if (Math.abs(sol[i + 1][0] - sol[i][0]) + Math.abs(sol[i + 1][1] - sol[i][1]) !== 1) return false;
        }
        return new Set(sol.map(pkey)).size === sol.length;
      }) &&
      pkey(lvl.start) === pkey(cuts[0].start) &&
      pkey(lvl.end) === pkey(cuts[0].end) &&
      lvl.meta?.parts === 3 &&
      lvl.meta?.solutions === 1;
    const v = structureOk ? validateTriPaths(lvl, cuts[0].solution, cuts[1].solution) : { valid: false };
    if (!structureOk || !v.valid || v.comps !== 3) {
      structureAll = false;
      bad.push(`#${lvl.id}: structure=${structureOk} valid=${v.valid} comps=${v.comps}`);
      continue;
    }
    for (const ch of lvl.colors) {
      const third = lvl.meta?.third?.[ch];
      if (third !== totals[ch] / 3 || v.parts.some((p) => p[ch] !== third)) solutionAll = false;
    }
  }
  check('all 56 tri levels: structure ok (2 cuts, boundary notches, simple paths, parts=3, solutions=1)', structureAll, bad.slice(0, 3).join(' | '));
  check('all 56 tri levels: stored pair of cuts divides every color into three equal parts', solutionAll);

  const rowKeys = new Set(tri.map((l) => l.rows.join('/')));
  const canon = new Set(
    tri.map((l) => {
      const cutCanon = (cut) => {
        const f = JSON.stringify(cut.start) + '>' + JSON.stringify(cut.solution);
        const r = JSON.stringify(cut.end) + '>' + JSON.stringify([...cut.solution].reverse());
        return f < r ? f : r;
      };
      return l.rows.join('/') + '|' + l.cuts.map(cutCanon).sort().join('|');
    }),
  );
  check('no duplicate tri boards / pairs of cuts', rowKeys.size === 56 && canon.size === 56, `boards=${rowKeys.size}, canon=${canon.size}`);
  check('41 line styles parsed for second-layer check', LINE_IDS.length === 41, String(LINE_IDS.length));

  // уровень для негативных проверок: 6×6 «Натрое», где есть неверная вторая линия и маршрут к узлу первой
  for (const lvl of tri6) {
    const wrong = findWrongPath(lvl, lvl.cuts[0].solution);
    if (!wrong) continue;
    const r = findRoute(lvl, lvl.cuts[0].solution);
    if (!r) continue;
    NEG = { lvl, wrong, ...r };
    break;
  }
  check('found 6×6 tri level for wrong-line and intersection checks', Boolean(NEG), NEG ? `#${NEG.lvl.id}` : '');
}

// =====================================================================================
// Браузерные проверки
// =====================================================================================
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

const ALL_COMPLETED = Object.fromEntries(levels.map((l) => [String(l.id), { timeMs: 1200, hints: 0, stars: 3 }]));
const completedRange = (n) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i + 1), { timeMs: 1200, hints: 0, stars: 3 }]));

async function openPage({
  width = 390,
  height = 844,
  lineStyle = 'ribbon',
  designStyle = 'classic',
  stepStyle = 'classic',
  testMode = true,
  progress = null,
} = {}) {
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
    ({ lineStyle, designStyle, stepStyle, testMode, progress }) => {
      localStorage.setItem(
        'popolam.settings.v1',
        JSON.stringify({ designStyle, lineStyle, panelStyle: 'set', winStyle: 'outline', sound: false, symbols: false, stepStyle }),
      );
      const p = progress ?? { completed: {}, demoUnlockAll: testMode, coins: 0, meta: { levelOrder: 4 } };
      localStorage.setItem('popolam.progress.v1', JSON.stringify(p));
    },
    { lineStyle, designStyle, stepStyle, testMode, progress },
  );
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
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
  await page.waitForFunction((wanted) => document.querySelector('.level-name')?.textContent?.includes(`Уровень ${wanted}`), id);
  await page.waitForTimeout(180);
}

async function boardPoint(page, lvl, p) {
  const box = await page.locator('#boardWrap').boundingBox();
  if (!box) throw new Error('no board');
  const n = lvl.size;
  return [box.x + (p[0] / n) * box.width, box.y + (p[1] / n) * box.height];
}

async function dragPoints(page, lvl, points, { steps = 5, delay = 14 } = {}) {
  await page.mouse.move(...(await boardPoint(page, lvl, points[0])));
  await page.mouse.down();
  for (let i = 1; i < points.length; i++) {
    await page.mouse.move(...(await boardPoint(page, lvl, points[i])), { steps });
    await page.waitForTimeout(delay);
  }
  await page.mouse.up();
  await page.waitForTimeout(70);
}

async function statusInfo(page) {
  return page.evaluate(() => {
    const el = document.querySelector('#status');
    return { text: el?.textContent || '', cls: el?.className || '' };
  });
}

async function waitLevelName(page, text) {
  await page.waitForFunction((t) => (document.querySelector('.level-name')?.textContent || '').includes(t), text, { timeout: 5000 });
}

// =====================================================================================
// 2) Общая кампания: нет отдельных карточек/модалок, «Натрое» в списке уровней и легенде
// =====================================================================================
{
  const { context, page, errors } = await openPage();
  check('home has no separate «Натрое»/«Хамелеоны» card or modal', (await page.locator('#btnTri').count()) === 0 && (await page.locator('#btnWild').count()) === 0 && (await page.locator('.tri-modal').count()) === 0);
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(100);
  const list = await page.evaluate(() => ({
    total: document.querySelectorAll('.level-btn').length,
    tri: document.querySelectorAll('.level-btn.is-tri').length,
    dots: document.querySelectorAll('.level-btn .tri-dot').length,
    legend: document.querySelector('.levels-legend')?.innerText.replace(/\s+/g, ' ') || '',
    ch1: [...document.querySelectorAll('.chapter-block[data-chapter="1"] .level-btn')].map((b) => `${b.dataset.id}:${b.classList.contains('is-tri') ? 't' : 'c'}:${b.classList.contains('size-3') ? 3 : 4}`),
    chSizes: [...document.querySelectorAll('.chapter-block')].map((b) => b.querySelectorAll('.level-btn.is-tri').length),
    subs: [...document.querySelectorAll('.chapter-block .chapter-sub')].map((e) => e.textContent || ''),
    title4: document.querySelector('.level-btn[data-id="9"]')?.getAttribute('title') || '',
    title45: document.querySelector('.level-btn[data-id="11"]')?.getAttribute('title') || '',
    title6: document.querySelector('.level-btn[data-id="16"]')?.getAttribute('title') || '',
    cls4: document.querySelector('.level-btn[data-id="9"]')?.className || '',
    cls45: document.querySelector('.level-btn[data-id="11"]')?.className || '',
    size3: [...document.querySelectorAll('.level-btn.size-3')].map((b) => b.dataset.id),
  }));
  check('levels list shows all 330 levels, 56 marked as tri with dot', list.total === 330 && list.tri === 56 && list.dots === 56, JSON.stringify({ total: list.total, tri: list.tri, dots: list.dots }));
  check('3×3 tri buttons are ids 9 and 10 with size-3 class', JSON.stringify(list.size3) === JSON.stringify(['9', '10']) && list.cls4.includes('size-3') && list.cls4.includes('is-tri'));
  check('6×6 tri button #11 has size-6 + is-tri classes', list.cls45.includes('size-6') && list.cls45.includes('is-tri'));
  check('chapters contain tri: 2 in chapter 3, 54 across chapters 4–6, none in monolith/8×8', list.chSizes[0] === 0 && list.chSizes[1] === 0 && list.chSizes[2] === 2 && list.chSizes[3] + list.chSizes[4] + list.chSizes[5] === 54 && list.chSizes[6] === 0 && list.chSizes[7] === 0, JSON.stringify(list.chSizes));
  check('chapter subtitles mention «Натрое» where tri levels live', list.subs[2].includes('Натрое') && list.subs[3].includes('Натрое') && list.subs[4].includes('Натрое') && list.subs[5].includes('Натрое') && !list.subs[7].includes('Натрое'), list.subs.join(' | '));
  check('legend explains «Натрое»', list.legend.includes('«Натрое»') && list.legend.includes('две линии') && list.legend.includes('три части'), list.legend);
  check('tri button titles describe «Натрое (две линии, три части)»', list.title4.includes('3×3') && list.title4.includes('Натрое (две линии, три части)') && list.title45.includes('6×6') && list.title45.includes('Натрое (две линии, три части)') && !list.title6.includes('Натрое'), JSON.stringify({ t4: list.title4, t45: list.title45, t6: list.title6 }));
  check('no errors in levels list tri scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// =====================================================================================
// 3) Кампания 3×3 «Натрое»: прогресс 1–3 → #4 → #5 → #6 (классика), комбо, монеты, сохранение
// =====================================================================================
{
  const progress = { completed: completedRange(8), coins: 0, meta: { levelOrder: 4 } };
  const { context, page, errors } = await openPage({ testMode: false, progress });
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check('normal progress 1–8 offers level 9 (tri 3×3) next', home.includes('Уровень 9 из 330'), home);
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(200);
  const L4 = byId.get(9);
  const startInfo = await page.evaluate(() => ({
    ph: document.querySelector('.phone')?.className || '',
    mode: document.querySelector('#boardWrap')?.dataset.mode || '',
    name: document.querySelector('.level-name')?.textContent || '',
    sub: document.querySelector('.level-sub')?.textContent || '',
    cells: document.querySelectorAll('#board .cell').length,
    notches: document.querySelectorAll('.tri-notch').length,
    pairs: document.querySelectorAll('.tri-pair').length,
    activePairs: document.querySelectorAll('.tri-pair.is-active').length,
    activeCls: document.querySelector('.tri-pair.is-active')?.getAttribute('class') || '',
    other: Boolean(document.querySelector('#cutLayerOther')),
    classicNotches: document.querySelectorAll('.notch-end').length,
    panel: Boolean(document.querySelector('.panel-set.tri-panel')),
    tiles: [...document.querySelectorAll('.panel-set.tri-panel .set-tile b')].map((b) => Number(b.textContent)),
    status: document.querySelector('#status')?.textContent || '',
  }));
  check('tri #9 header: «Уровень 9», «3×3 · 3 цвета · Натрое · три части»', startInfo.name.includes('Уровень 9') && startInfo.sub.includes('3×3') && startInfo.sub.includes('3 цвета') && startInfo.sub.includes('Натрое') && startInfo.sub.includes('три части'), JSON.stringify({ name: startInfo.name, sub: startInfo.sub }));
  check('tri #9 board: 9 cells, 4 numbered notches, 2 pairs (first active), second SVG layer, no classic notches', startInfo.cells === 9 && startInfo.notches === 4 && startInfo.pairs === 2 && startInfo.activePairs === 1 && startInfo.activeCls.includes('tri-pair-0') && startInfo.other && startInfo.classicNotches === 0, JSON.stringify(startInfo));
  check('tri #9 panel: 3 tiles with 1/3 shares, tri-game mode attrs', startInfo.panel && JSON.stringify(startInfo.tiles) === JSON.stringify([1, 1, 1]) && startInfo.ph.includes('tri-game') && startInfo.mode === 'tri');
  check('tri #9 initial status prompt', startInfo.status.includes('Проведи две линии') && startInfo.status.includes('три равные части'), startInfo.status);

  // линия 1 → ещё не победа
  await dragPoints(page, L4, L4.cuts[0].solution);
  const after1 = await page.evaluate(() => ({
    st: document.querySelector('#status')?.textContent || '',
    solved: Boolean(document.querySelector('#boardWrap.solved')),
    activeCls: document.querySelector('.tri-pair.is-active')?.getAttribute('class') || '',
    otherSegs: document.querySelectorAll('#cutLayerOther .seg').length,
    otherHalo: document.querySelector('#cutLayerOther .other-halo')?.getAttribute('points') || '',
  }));
  check('tri #9 after line 1: «Линия 1 готова! Проведи линию 2», not solved, other layer empty', after1.st.includes('Линия 1 готова') && after1.st.includes('Проведи линию 2') && !after1.solved && after1.activeCls.includes('tri-pair-0') && after1.otherSegs === 0 && after1.otherHalo === '', JSON.stringify(after1));

  // линия 2: пока ведём — линия 1 рисуется во втором слое (стиль лента)
  const c2 = L4.cuts[1].solution;
  await page.mouse.move(...(await boardPoint(page, L4, c2[0])));
  await page.mouse.down();
  await page.mouse.move(...(await boardPoint(page, L4, c2[1])), { steps: 5 });
  await page.waitForTimeout(110);
  const mid = await page.evaluate(() => ({
    otherSegs: document.querySelectorAll('#cutLayerOther .tri-other-segs .seg').length,
    mainSegs: document.querySelectorAll('#segmentsLayer .seg').length,
    activePair: document.querySelector('.tri-pair.is-active')?.classList.contains('tri-pair-1'),
    mainStyle: document.querySelector('#cutLayer').dataset.style,
    otherStyle: document.querySelector('#cutLayerOther').dataset.style,
    otherOpacity: getComputedStyle(document.querySelector('#cutLayerOther')).opacity,
  }));
  check('tri #9 while drawing line 2: line 1 rendered in second layer (ribbon), active pair 2', mid.otherSegs === L4.cuts[0].solution.length - 1 && mid.mainSegs === 1 && mid.activePair && mid.mainStyle === 'ribbon' && mid.otherStyle === 'ribbon' && mid.otherOpacity !== '0', JSON.stringify(mid));
  for (let k = 2; k < c2.length; k++) {
    await page.mouse.move(...(await boardPoint(page, L4, c2[k])), { steps: 5 });
    await page.waitForTimeout(14);
  }
  await page.mouse.up();
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  const solved = await page.evaluate(() => ({
    st: document.querySelector('#status')?.textContent || '',
    stCls: document.querySelector('#status')?.className || '',
    sides: [...new Set([...document.querySelectorAll('#board .cell')].flatMap((c) => [...c.classList].filter((x) => x.startsWith('side-'))))].sort(),
    outlines: document.querySelectorAll('.split-layer .group-outline').length,
    otherSuccess: Boolean(document.querySelector('#cutLayerOther.success')),
    title: document.querySelector('.result-modal .modal-title')?.textContent || '',
    sub: document.querySelector('.result-modal .modal-sub')?.textContent || '',
    stars: document.querySelectorAll('.result-stars .star.on').length,
    next: document.querySelector('#btnNext')?.textContent.replace(/\s+/g, ' ').trim() || '',
    replay: document.querySelector('#btnReplay')?.textContent.trim() || '',
    levels: document.querySelector('#btnModalLevels')?.textContent.trim() || '',
    triModal: document.querySelectorAll('.tri-modal').length,
    coinKind: document.querySelector('#resultCoins')?.dataset.kind || '',
    coinAward: document.querySelector('#resultCoins')?.dataset.award || '',
    saved: JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'),
  }));
  check('tri #9 solved by real drag: 3 equal parts (side-0/1/2), 3 outlines, success statuses on both layers', solved.st.includes('Натрое!') && solved.stCls.includes('success') && JSON.stringify(solved.sides) === JSON.stringify(['side-0', 'side-1', 'side-2']) && solved.outlines === 3 && solved.otherSuccess, JSON.stringify({ st: solved.st, sides: solved.sides, outlines: solved.outlines, otherSuccess: solved.otherSuccess }));
  check('tri #9 result modal: «Натрое!», «Уровень 9 · 3×3 · Натрое», 3★, buttons', solved.title === 'Натрое!' && solved.sub.includes('Уровень 9') && solved.sub.includes('3×3') && solved.sub.includes('Натрое') && solved.stars === 3 && solved.next.includes('Следующий уровень') && solved.replay === 'Ещё раз' && solved.levels === 'Все уровни' && solved.triModal === 0, JSON.stringify(solved));
  check('tri #9 normal solve pays 30 coins and saves progress', solved.coinKind === 'first' && solved.coinAward === '30' && solved.saved.completed?.['9']?.stars === 3 && (solved.saved.coins ?? 0) >= 30 && solved.saved.meta?.levelOrder === 4, JSON.stringify({ kind: solved.coinKind, award: solved.coinAward, coins: solved.saved.coins, c9: solved.saved.completed?.['9'] }));

  // Следующий → #10 (tri 3×3), затем → #11 (tri 6×6)
  await page.click('#btnNext');
  await waitLevelName(page, 'Уровень 10');
  await page.waitForTimeout(120);
  const L5 = byId.get(10);
  const totals5 = {};
  for (const row of L5.rows) for (const ch of row) totals5[ch] = (totals5[ch] ?? 0) + 1;
  const expectTiles5 = L5.colors.map((ch) => totals5[ch] / 3);
  const info5 = await page.evaluate(() => ({ sub: document.querySelector('.level-sub')?.textContent || '', notches: document.querySelectorAll('.tri-notch').length, tiles: [...document.querySelectorAll('.panel-set.tri-panel .set-tile b')].map((b) => Number(b.textContent)) }));
  check('next after tri #9 opens tri #10 (3×3, 2 colors)', info5.sub.includes('3×3') && info5.sub.includes('2 цвета') && info5.sub.includes('Натрое') && info5.notches === 4 && JSON.stringify(info5.tiles) === JSON.stringify(expectTiles5), JSON.stringify({ info5, expectTiles5 }));
  await dragPoints(page, L5, L5.cuts[0].solution);
  await dragPoints(page, L5, L5.cuts[1].solution);
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  const res5 = await page.evaluate(() => ({ title: document.querySelector('.result-modal .modal-title')?.textContent || '', sub: document.querySelector('.result-modal .modal-sub')?.textContent || '' }));
  check('tri #10 solved: result modal «Натрое!», «Уровень 10 · 3×3 · Натрое»', res5.title === 'Натрое!' && res5.sub.includes('Уровень 10') && res5.sub.includes('3×3') && res5.sub.includes('Натрое'), JSON.stringify(res5));
  await page.click('#btnNext');
  await waitLevelName(page, 'Уровень 11');
  await page.waitForTimeout(120);
  const info11 = await page.evaluate(() => ({ sub: document.querySelector('.level-sub')?.textContent || '', triClass: document.querySelector('.phone')?.classList.contains('tri-game'), mode: document.querySelector('#boardWrap')?.dataset.mode || '', other: document.querySelectorAll('#cutLayerOther').length, panel: document.querySelectorAll('.tri-panel').length, cells: document.querySelectorAll('#board .cell').length }));
  check('next after tri #10 opens tri #11 (6×6) in the same campaign UI', info11.sub.includes('6×6') && info11.sub.includes('Натрое') && info11.sub.includes('три части') && info11.triClass && info11.mode === 'tri' && info11.other === 1 && info11.panel === 1 && info11.cells === 36, JSON.stringify(info11));

  // Возврат к списку уровней: #9 и #10 отмечены пройденными, модалки «Натрое» нет
  await page.click('#btnBack');
  await page.waitForSelector('#btnPlay');
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(100);
  const listState = await page.evaluate(() => ({
    c9: document.querySelector('.level-btn[data-id="9"]')?.className || '',
    c10: document.querySelector('.level-btn[data-id="10"]')?.className || '',
    c11: document.querySelector('.level-btn[data-id="11"]')?.className || '',
    doneTri: document.querySelectorAll('.level-btn.is-tri.completed').length,
    triModal: document.querySelectorAll('.tri-modal').length,
  }));
  check('levels list after campaign: tri #9–#10 completed, #11 unlocked not completed', listState.c9.includes('completed') && listState.c10.includes('completed') && !listState.c11.includes('completed') && listState.doneTri === 2 && listState.triModal === 0, JSON.stringify(listState));
  check('no errors in 3×3 campaign scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// =====================================================================================
// 4) Переключение линий касанием, реверс, продолжение с кончика, лимит подсказок, сброс, replay
// =====================================================================================
{
  const { context, page, errors } = await openPage();
  await openLevelById(page, 9);
  const L4 = byId.get(9);
  const c1 = L4.cuts[0].solution;
  const c2 = L4.cuts[1].solution;

  // начинаем вторую линию с её засечки (частично) — активной становится пара 2
  await dragPoints(page, L4, c2.slice(0, 3));
  const afterPartial2 = await page.evaluate(() => ({
    active: document.querySelector('.tri-pair.is-active')?.getAttribute('class') || '',
    st: document.querySelector('#status')?.textContent || '',
    solved: Boolean(document.querySelector('#boardWrap.solved')),
  }));
  check('starting line 2 switches active pair to 2 (not solved, prompt kept)', afterPartial2.active.includes('tri-pair-1') && afterPartial2.st.includes('Проведи две линии') && !afterPartial2.solved, JSON.stringify(afterPartial2));

  // первая линия наоборот (от задней засечки) → готова, вторая частично
  await dragPoints(page, L4, [...c1].reverse());
  const afterRev1 = await page.evaluate(() => ({
    active: document.querySelector('.tri-pair.is-active')?.getAttribute('class') || '',
    st: document.querySelector('#status')?.textContent || '',
    solved: Boolean(document.querySelector('#boardWrap.solved')),
  }));
  check('reversed line 1 completes: «Линия 1 готова! Проведи линию 2»', afterRev1.active.includes('tri-pair-0') && afterRev1.st.includes('Линия 1 готова') && afterRev1.st.includes('Проведи линию 2') && !afterRev1.solved, JSON.stringify(afterRev1));

  // продолжаем вторую линию с её кончика (касание кончика переключает на линию 2) → победа
  await page.mouse.move(...(await boardPoint(page, L4, c2[2])));
  await page.mouse.down();
  await page.mouse.move(...(await boardPoint(page, L4, c2[3])), { steps: 6 });
  await page.mouse.up();
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  check('tap on line 2 tip switches back and completes reversed/mixed solve', (await page.locator('.modal-title').innerText()) === 'Натрое!');

  // replay → чистое поле
  await page.click('#btnReplay');
  await page.waitForSelector('#boardWrap');
  await page.waitForFunction(() => !document.querySelector('#boardWrap')?.classList.contains('solved'));
  await page.waitForTimeout(160);
  const replayState = await page.evaluate(() => ({
    st: document.querySelector('#status')?.textContent || '',
    segs: document.querySelectorAll('#segmentsLayer .seg').length,
    otherSegs: document.querySelectorAll('#cutLayerOther .seg').length,
    solved: Boolean(document.querySelector('#boardWrap.solved')),
    active: document.querySelector('.tri-pair.is-active')?.getAttribute('class') || '',
    undoDisabled: document.querySelector('#btnUndo')?.disabled,
    resetDisabled: document.querySelector('#btnReset')?.disabled,
    hintDisabled: document.querySelector('#btnHint')?.disabled,
  }));
  check('replay resets tri board: prompt, no lines, buttons disabled', replayState.st.includes('Проведи две линии') && replayState.segs === 0 && replayState.otherSegs === 0 && !replayState.solved && replayState.active.includes('tri-pair-0') && replayState.undoDisabled && replayState.resetDisabled && !replayState.hintDisabled, JSON.stringify(replayState));

  // подсказки: 2 штуки, затем лимит 2/2 и блокировка (без автопобеды)
  await page.click('#btnHint');
  await page.waitForTimeout(140);
  const h1 = await page.evaluate(() => ({ st: document.querySelector('#status')?.textContent || '', segs: document.querySelectorAll('#segmentsLayer .seg').length, disabled: document.querySelector('#btnHint')?.disabled, undoDisabled: document.querySelector('#btnUndo')?.disabled, resetDisabled: document.querySelector('#btnReset')?.disabled }));
  check('tri hint 1 adds one segment to line 1; undo/reset enabled', h1.st.includes('Подсказка') && h1.segs === 1 && !h1.disabled && !h1.undoDisabled && !h1.resetDisabled, JSON.stringify(h1));
  await page.click('#btnHint');
  await page.waitForTimeout(140);
  const h2 = await page.evaluate(() => ({
    st: document.querySelector('#status')?.textContent || '',
    segs: document.querySelectorAll('#segmentsLayer .seg').length,
    disabled: document.querySelector('#btnHint')?.disabled,
    cls: document.querySelector('#btnHint')?.className || '',
    text: document.querySelector('#btnHint')?.textContent.replace(/\s+/g, ' ').trim() || '',
    solved: Boolean(document.querySelector('#boardWrap.solved')),
  }));
  check('tri hint 2 extends line 1 again; limit 2/2 — disabled, no auto-solve', h2.st.includes('Подсказка') && h2.segs === 2 && h2.disabled && h2.cls.includes('hints-exhausted') && h2.text.includes('2/2') && !h2.solved, JSON.stringify(h2));
  await page.click('#btnReset');
  await page.waitForTimeout(140);
  const afterReset = await page.evaluate(() => ({
    st: document.querySelector('#status')?.textContent || '',
    segs: document.querySelectorAll('#segmentsLayer .seg').length,
    hintDisabled: document.querySelector('#btnHint')?.disabled,
    resetDisabled: document.querySelector('#btnReset')?.disabled,
    undoDisabled: document.querySelector('#btnUndo')?.disabled,
    otherSegs: document.querySelectorAll('#cutLayerOther .seg').length,
  }));
  check('reset after hints clears both lines and keeps hint limit', afterReset.st.includes('Проведи две линии') && afterReset.segs === 0 && afterReset.otherSegs === 0 && afterReset.hintDisabled && afterReset.resetDisabled && afterReset.undoDisabled, JSON.stringify(afterReset));
  check('no errors in switch/reverse/hint scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// =====================================================================================
// 5) Undo и продолжение с кончика; подсказка добивает последнюю линию → 2★
// =====================================================================================
{
  const { context, page, errors } = await openPage();
  await openLevelById(page, 9);
  const L4 = byId.get(9);
  const c1 = L4.cuts[0].solution;
  const c2 = L4.cuts[1].solution;
  await dragPoints(page, L4, c1);
  await dragPoints(page, L4, c2.slice(0, c2.length - 1));
  const pre = await statusInfo(page);
  check('before undo/hint: line 1 ready, line 2 one step short', pre.text.includes('Линия 1 готова') && pre.text.includes('Заверши линию 2') && (await page.locator('#boardWrap.solved').count()) === 0, pre.text);
  await page.click('#btnUndo');
  await page.waitForTimeout(110);
  const undo1 = await page.evaluate((expectTip) => ({
    tip: document.querySelector('#tipHandle')?.getAttribute('transform') || '',
    expect: `translate(${expectTip[0]} ${expectTip[1]})`,
    st: document.querySelector('#status')?.textContent || '',
  }), c2[c2.length - 3]);
  check('undo removes last segment of active line 2; status keeps line 1 ready', undo1.tip === undo1.expect && undo1.st.includes('Линия 1 готова') && undo1.st.includes('Заверши линию 2'), JSON.stringify(undo1));

  // возвращаемся на один шаг к кончику и рисуем ещё один отрезок вручную
  const tipPt = c2[c2.length - 3];
  const nextPt = c2[c2.length - 2];
  await page.mouse.move(...(await boardPoint(page, L4, tipPt)));
  await page.mouse.down();
  await page.mouse.move(...(await boardPoint(page, L4, nextPt)), { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(110);
  const resumed = await page.evaluate((np) => ({
    tip: document.querySelector('#tipHandle')?.getAttribute('transform') || '',
    expect: `translate(${np[0]} ${np[1]})`,
    st: document.querySelector('#status')?.textContent || '',
  }), nextPt);
  check('line 2 resumes from its tip after undo', resumed.tip === resumed.expect && resumed.st.includes('Линия 1 готова'), JSON.stringify(resumed));

  await page.click('#btnHint');
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  const res = await page.evaluate(() => ({
    title: document.querySelector('.modal-title')?.textContent || '',
    stars: document.querySelectorAll('.result-stars .star.on').length,
    stats: [...document.querySelectorAll('.result-stats .rstat')].map((x) => [...x.children].map((e) => e.textContent).join(' ')),
  }));
  check('hint completes last line → win with 2★ (1 hint)', res.title === 'Натрое!' && res.stars === 2 && res.stats.some((t) => t.includes('1 подсказка')), JSON.stringify(res));

  // «Все уровни» из результата открывает общий список (без модалки «Натрое»)
  await page.click('#btnModalLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(100);
  const list = await page.evaluate(() => ({ modal: Boolean(document.querySelector('.levels-modal')), triModal: document.querySelectorAll('.tri-modal').length, triBtns: document.querySelectorAll('.level-btn.is-tri').length }));
  check('«Все уровни» from tri result opens shared levels list', list.modal && list.triModal === 0 && list.triBtns === 56, JSON.stringify(list));
  check('no errors in undo/hint-win scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// =====================================================================================
// 6) Негативные проверки: неверная вторая линия, Undo/Reset, запрет пересечения (6×6 «Натрое»)
// =====================================================================================
if (NEG) {
  const { lvl, wrong, route, targetV } = NEG;
  const { context, page, errors } = await openPage();
  await openLevelById(page, lvl.id);
  const head = await page.evaluate(() => ({
    name: document.querySelector('.level-name')?.textContent || '',
    sub: document.querySelector('.level-sub')?.textContent || '',
    cells: document.querySelectorAll('#board .cell').length,
    notches: document.querySelectorAll('.tri-notch').length,
    tiles: [...document.querySelectorAll('.panel-set.tri-panel .set-tile b')].map((b) => Number(b.textContent)),
  }));
  const totals = {};
  for (const row of lvl.rows) for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
  const expectPanel = lvl.colors.map((ch) => totals[ch] / 3);
  check(`tri #${lvl.id} opens as 6×6 «Натрое» with 36 cells and 1/3 panel`, head.name.includes(`Уровень ${lvl.id}`) && head.sub.includes('6×6') && head.sub.includes('Натрое') && head.cells === 36 && head.notches === 4 && JSON.stringify(head.tiles) === JSON.stringify(expectPanel), JSON.stringify({ head, expectPanel }));

  // верные первые две линии — контроль, что уровень вообще решается
  // (сначала негатив: линия 1 верная, линия 2 неверная)
  await dragPoints(page, lvl, lvl.cuts[0].solution);
  await dragPoints(page, lvl, wrong);
  await page.waitForTimeout(180);
  const neg = await page.evaluate(() => ({
    solved: Boolean(document.querySelector('#boardWrap.solved')),
    status: document.querySelector('#status')?.textContent || '',
    cls: document.querySelector('#status')?.className || '',
    mismatchTiles: document.querySelectorAll('.set-tile.mismatch').length,
    mainInvalid: Boolean(document.querySelector('#cutLayer.invalid')),
    otherInvalid: Boolean(document.querySelector('#cutLayerOther.invalid')),
  }));
  check('wrong second line: «Не поровну на три части», colors highlighted, both layers invalid', !neg.solved && neg.status.includes('Не поровну на три части') && neg.cls.includes('error') && neg.mismatchTiles >= 1 && neg.mainInvalid && neg.otherInvalid, JSON.stringify(neg));

  await page.click('#btnUndo');
  await page.waitForTimeout(130);
  const afterUndo = await page.evaluate(() => ({
    status: document.querySelector('#status')?.textContent || '',
    cls: document.querySelector('#status')?.className || '',
    mainInvalid: Boolean(document.querySelector('#cutLayer.invalid')),
    otherInvalid: Boolean(document.querySelector('#cutLayerOther.invalid')),
    mismatchTiles: document.querySelectorAll('.set-tile.mismatch').length,
    solved: Boolean(document.querySelector('#boardWrap.solved')),
  }));
  check('undo after wrong line clears error state (line 1 still ready)', !afterUndo.solved && !afterUndo.cls.includes('error') && !afterUndo.mainInvalid && !afterUndo.otherInvalid && afterUndo.mismatchTiles === 0 && afterUndo.status.includes('Линия 1 готова'), JSON.stringify(afterUndo));

  await page.click('#btnReset');
  await page.waitForTimeout(130);
  const afterReset = await page.evaluate(() => ({
    status: document.querySelector('#status')?.textContent || '',
    otherSegs: document.querySelectorAll('#cutLayerOther .seg').length,
    otherHalo: document.querySelector('#cutLayerOther .other-halo')?.getAttribute('points') || '',
    solved: Boolean(document.querySelector('#boardWrap.solved')),
    resetDisabled: document.querySelector('#btnReset')?.disabled,
    undoDisabled: document.querySelector('#btnUndo')?.disabled,
  }));
  check('reset clears both tri lines and restores prompt', afterReset.status.includes('Проведи две линии') && afterReset.otherSegs === 0 && afterReset.otherHalo === '' && !afterReset.solved && afterReset.resetDisabled && afterReset.undoDisabled, JSON.stringify(afterReset));

  // пересечение с первой линией запрещено: вторая упирается в сосед её узла
  await dragPoints(page, lvl, lvl.cuts[0].solution);
  await page.mouse.move(...(await boardPoint(page, lvl, route[0])));
  await page.mouse.down();
  for (let k = 1; k < route.length; k++) {
    await page.mouse.move(...(await boardPoint(page, lvl, route[k])), { steps: 4 });
    await page.waitForTimeout(12);
  }
  await page.mouse.move(...(await boardPoint(page, lvl, targetV)), { steps: 4 });
  await page.waitForTimeout(80);
  const tipInfo = await page.evaluate((tv) => {
    const tr = document.querySelector('#tipHandle')?.getAttribute('transform') || '';
    const m = tr.match(/translate\(([-\d.]+)\s+([-\d.]+)\)/);
    return { tip: m ? [Number(m[1]), Number(m[2])] : null, target: tv, solved: Boolean(document.querySelector('#boardWrap.solved')) };
  }, targetV);
  await page.mouse.up();
  const lastRoute = route[route.length - 1];
  check('line 2 cannot step onto a vertex of line 1 (stops at the neighbour)', Boolean(tipInfo.tip) && Math.abs(tipInfo.tip[0] - lastRoute[0]) < 0.01 && Math.abs(tipInfo.tip[1] - lastRoute[1]) < 0.01 && !(Math.abs(tipInfo.tip[0] - targetV[0]) < 0.01 && Math.abs(tipInfo.tip[1] - targetV[1]) < 0.01) && !tipInfo.solved, JSON.stringify({ tipInfo, lastRoute }));
  check('no errors in negative/intersection scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// =====================================================================================
// 7) 6×6 «Натрое» в обычной прогрессии: монеты 6×6 (60), следующий уровень — классика
// =====================================================================================
{
  // Первый 6×6 «Натрое», сразу после которого идёт классическое 6×6 (без монолитов).
  const L6T = tri6.find((l) => {
    const nx = byId.get(l.id + 1);
    return nx && nx.size === 6 && nx.mode !== 'tri' && nx.mode !== 'blocks';
  });
  const tid = L6T.id;
  const progress = { completed: completedRange(tid - 1), coins: 0, meta: { levelOrder: 4 } };
  const { context, page, errors } = await openPage({ testMode: false, progress });
  const home = (await page.locator('#btnPlay').innerText()).replace(/\s+/g, ' ');
  check(`normal progress 1–${tid - 1} offers tri #${tid} (6×6) next`, L6T?.mode === 'tri' && home.includes(`Уровень ${tid} из 330`), home);
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await waitLevelName(page, `Уровень ${tid}`);
  await page.waitForTimeout(160);
  const head = await page.evaluate(() => ({ sub: document.querySelector('.level-sub')?.textContent || '', cells: document.querySelectorAll('#board .cell').length, notches: document.querySelectorAll('.tri-notch').length }));
  check(`tri #${tid} opens as 6×6 «Натрое»`, head.sub.includes('6×6') && head.sub.includes('Натрое') && head.cells === 36 && head.notches === 4, JSON.stringify(head));
  await dragPoints(page, L6T, L6T.cuts[0].solution);
  await dragPoints(page, L6T, L6T.cuts[1].solution);
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  const res = await page.evaluate(() => ({
    title: document.querySelector('.result-modal .modal-title')?.textContent || '',
    sub: document.querySelector('.result-modal .modal-sub')?.textContent || '',
    coinKind: document.querySelector('#resultCoins')?.dataset.kind || '',
    coinAward: document.querySelector('#resultCoins')?.dataset.award || '',
    saved: JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}'),
  }));
  check(`tri #${tid} solved: «Натрое!», pays 60 coins (6×6 3★) and saves`, res.title === 'Натрое!' && res.sub.includes(`Уровень ${tid}`) && res.sub.includes('6×6') && res.sub.includes('Натрое') && res.coinKind === 'first' && res.coinAward === '60' && res.saved.completed?.[String(tid)]?.stars === 3 && (res.saved.coins ?? 0) >= 60, JSON.stringify({ title: res.title, sub: res.sub, kind: res.coinKind, award: res.coinAward, coins: res.saved.coins }));
  await page.click('#btnNext');
  await waitLevelName(page, `Уровень ${tid + 1}`);
  await page.waitForTimeout(130);
  const nextInfo = await page.evaluate(() => ({ sub: document.querySelector('.level-sub')?.textContent || '', triClass: document.querySelector('.phone')?.classList.contains('tri-game'), other: document.querySelectorAll('#cutLayerOther').length, panel: document.querySelectorAll('.tri-panel').length }));
  check(`next after tri #${tid} opens classic 6×6 #${tid + 1} without tri UI`, nextInfo.sub.includes('6×6') && !nextInfo.sub.includes('Натрое') && !nextInfo.triClass && nextInfo.other === 0 && nextInfo.panel === 0, JSON.stringify(nextInfo));
  check('no errors in 6×6 tri campaign scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// =====================================================================================
// 8) Выборка 6×6 «Натрое» по всей дуге сложности — открытие и drag-прохождение обеих линий
// =====================================================================================
{
  const idxs = [...new Set([0, Math.floor(tri6.length * 0.25), Math.floor(tri6.length * 0.5), Math.floor(tri6.length * 0.75), tri6.length - 1])];
  for (const idx of idxs) {
    const lvl = tri6[idx];
    const { context, page, errors } = await openPage();
    await openLevelById(page, lvl.id);
    const head = await page.evaluate(() => ({
      name: document.querySelector('.level-name')?.textContent || '',
      sub: document.querySelector('.level-sub')?.textContent || '',
      notches: document.querySelectorAll('.tri-notch').length,
      cells: document.querySelectorAll('#board .cell').length,
      tiles: [...document.querySelectorAll('.panel-set.tri-panel .set-tile b')].map((b) => Number(b.textContent)),
    }));
    const totals = {};
    for (const row of lvl.rows) for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
    const expectPanel = lvl.colors.map((ch) => totals[ch] / 3);
    await dragPoints(page, lvl, lvl.cuts[0].solution);
    const st1 = await statusInfo(page);
    await dragPoints(page, lvl, lvl.cuts[1].solution);
    await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
    await page.waitForSelector('.result-modal', { timeout: 6000 });
    const res = await page.evaluate(() => ({
      title: document.querySelector('.result-modal .modal-title')?.textContent || '',
      sub: document.querySelector('.result-modal .modal-sub')?.textContent || '',
      stars: document.querySelectorAll('.result-stars .star.on').length,
      outlines: document.querySelectorAll('.split-layer .group-outline').length,
    }));
    const ok =
      head.name.includes(`Уровень ${lvl.id}`) &&
      head.sub.includes('6×6') &&
      head.sub.includes('Натрое') &&
      head.notches === 4 &&
      head.cells === 36 &&
      JSON.stringify(head.tiles) === JSON.stringify(expectPanel) &&
      st1.text.includes('Линия 1 готова') &&
      st1.text.includes('Проведи линию 2') &&
      res.title === 'Натрое!' &&
      res.sub.includes(`Уровень ${lvl.id}`) &&
      res.sub.includes('6×6') &&
      res.sub.includes('Натрое') &&
      res.stars === 3 &&
      res.outlines === 3 &&
      errors.length === 0;
    check(`tri 6×6 sample #${lvl.id} (d=${lvl.difficulty}, ${lvl.colors.join('')}): open + drag both lines + modal`, ok, ok ? '' : JSON.stringify({ head, expectPanel, st1, res, errors }));
    await context.close();
  }
}

// =====================================================================================
// 9) Все 41 стиль линии: неактивная линия рисуется во втором слое, победа без ошибок
// =====================================================================================
{
  const progress = { completed: ALL_COMPLETED, coins: 5000, meta: { levelOrder: 4 } };
  const L4 = byId.get(9);
  const c1 = L4.cuts[0].solution;
  const c2 = L4.cuts[1].solution;
  const builtin = ['classic', 'ribbon', 'thread', 'dashed'];
  const badStyles = [];
  let okCount = 0;
  for (const lineStyle of LINE_IDS) {
    const { context, page, errors } = await openPage({ lineStyle, progress });
    await openLevelById(page, 9);
    await dragPoints(page, L4, c1);
    await page.mouse.move(...(await boardPoint(page, L4, c2[0])));
    await page.mouse.down();
    await page.mouse.move(...(await boardPoint(page, L4, c2[1])), { steps: 5 });
    await page.waitForTimeout(110);
    const otherInfo = await page.evaluate(() => {
      const other = document.getElementById('cutLayerOther');
      if (!other) return null;
      return {
        style: other.dataset.style,
        halo: other.querySelector('.other-halo')?.getAttribute('points') || '',
        segs: other.querySelectorAll('.tri-other-segs .seg').length,
        drawnNodes: other.querySelectorAll('.seg, .extra-line-layer polyline, .extra-line-layer path, .new-line-layer polyline, .new-line-layer path, .nl20-layer polyline, .nl20-layer path').length,
        children: other.children.length,
        htmlLen: other.innerHTML.length,
        display: getComputedStyle(other).opacity,
      };
    });
    for (let k = 2; k < c2.length; k++) {
      await page.mouse.move(...(await boardPoint(page, L4, c2[k])), { steps: 5 });
      await page.waitForTimeout(12);
    }
    await page.mouse.up();
    let solved = false;
    let title = '';
    try {
      await page.waitForSelector('#boardWrap.solved', { timeout: 4000 });
      solved = true;
      await page.waitForSelector('.result-modal', { timeout: 4000 });
      title = await page.locator('.result-modal .modal-title').innerText();
    } catch {
      solved = false;
    }
    const drawn =
      Boolean(otherInfo) &&
      otherInfo.style === lineStyle &&
      (lineStyle === 'classic'
        ? otherInfo.halo.split(' ').length === c1.length
        : builtin.includes(lineStyle)
          ? otherInfo.segs === c1.length - 1
          : otherInfo.drawnNodes > 0 || otherInfo.children > 3 || otherInfo.htmlLen > 500);
    if (drawn && solved && title === 'Натрое!' && errors.length === 0) okCount++;
    else badStyles.push(`${lineStyle}: drawn=${drawn} solved=${solved} title=${title} other=${JSON.stringify(otherInfo)} errors=${errors.slice(0, 2).join('|')}`);
    await context.close();
  }
  check('all 41 line styles: inactive tri line drawn in second layer, both lines solve the level', okCount === LINE_IDS.length, `ok=${okCount}/${LINE_IDS.length} ${badStyles.slice(0, 4).join(' || ')}`);
}

// =====================================================================================
// 10) Мобильные вьюпорты 390×844 / 360×800 / 844×390: поле, засечки, панель, кнопки
// =====================================================================================
for (const [w, h] of [
  [390, 844],
  [360, 800],
  [844, 390],
]) {
  const { context, page, errors } = await openPage({ width: w, height: h });
  await openLevelById(page, tri6[0].id);
  await page.waitForTimeout(140);
  const info = await page.evaluate(() => {
    const W = innerWidth;
    const H = innerHeight;
    const board = document.querySelector('#boardWrap')?.getBoundingClientRect();
    const notches = [...document.querySelectorAll('.tri-notch-disc')].map((el) => el.getBoundingClientRect());
    const panel = document.querySelector('.panel-set.tri-panel')?.getBoundingClientRect();
    const tiles = [...document.querySelectorAll('.panel-set.tri-panel .set-tile')].map((el) => el.getBoundingClientRect());
    const controls = [...document.querySelectorAll('.game-controls button')].map((el) => el.getBoundingClientRect());
    const overlap = tiles.some((a, i) => tiles.some((b, j) => j > i && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
    return {
      sw: document.documentElement.scrollWidth,
      iw: W,
      boardIn: Boolean(board) && board.left >= -1 && board.right <= W + 1 && board.top >= -1 && board.bottom <= H + 1,
      notches: notches.length,
      notchesIn: notches.every((n) => {
        const inViewport = n.left >= -1 && n.right <= W + 1 && n.top >= -1 && n.bottom <= H + 1;
        const cx = (n.left + n.right) / 2;
        const cy = (n.top + n.bottom) / 2;
        const onBoard = Boolean(board) && cx >= board.left - 1 && cx <= board.right + 1 && cy >= board.top - 1 && cy <= board.bottom + 1;
        return inViewport && onBoard;
      }),
      tiles: tiles.length,
      tilesIn: tiles.every((t) => t.left >= -1 && t.right <= W + 1 && t.top >= -1 && t.bottom <= H + 1),
      panelIn: Boolean(panel) && panel.left >= -1 && panel.right <= W + 1,
      overlap,
      tileW: Math.round(tiles[0]?.width ?? 0),
      tileH: Math.round(tiles[0]?.height ?? 0),
      controlsIn: controls.length > 0 && controls.every((c) => c.left >= -1 && c.right <= W + 1 && c.bottom <= H + 1),
    };
  });
  check(`${w}×${h}: tri board, 4 notches and 3-tile panel fit, no overlap/overflow`, info.sw <= info.iw + 1 && info.boardIn && info.notches === 4 && info.notchesIn && info.tiles === 3 && info.tilesIn && info.panelIn && !info.overlap && info.controlsIn, JSON.stringify(info));
  check(`no errors at ${w}×${h} (tri)`, errors.length === 0, errors.join('; '));
  await context.close();
}

await browser.close();
console.log(failures ? `\nFAILURES: ${failures}` : '\nALL TRI CHECKS OK');
if (failures) process.exitCode = 1;
