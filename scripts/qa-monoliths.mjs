import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const levels = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const blockLevels = levels.filter((l) => l.mode === 'blocks');

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

async function openPage({ width = 390, height = 844, winStyle = 'channel' } = {}) {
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
  await page.addInitScript(({ winStyle }) => {
    localStorage.setItem('popolam.settings.v1', JSON.stringify({ designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', winStyle, sound: false }));
  }, { winStyle });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  return { context, page, errors };
}

async function enableTestModeAndOpen(page, levelId) {
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  if ((await page.locator('#btnTestMode.active').count()) === 0) {
    await page.click('#btnTestMode');
    await page.waitForTimeout(100);
  }
  const idx = levels.findIndex((l) => l.id === levelId);
  await page.click(`.level-btn[data-level="${idx}"]`);
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(180);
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
    await page.waitForTimeout(18);
  }
  return async () => {
    await page.mouse.up();
  };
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

// BFS по узлам решётки от start до target, без выхода на границу и без пересечения швов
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

// 1) Все 5 уровней с монолитами: данные, наличие плит, решение драгом
// 5 первых монолитных уровней (бывшие id 191–195) после пересортировки прогрессии
const ORIGINAL_MONOLITH_IDS = [5, 254, 260, 262];
const originalBlocks = ORIGINAL_MONOLITH_IDS.map((id) => blockLevels.find((l) => l.id === id)).filter(Boolean);
check('includes original monolith levels (new ids ' + ORIGINAL_MONOLITH_IDS.join(', ') + ')', originalBlocks.length === 4, originalBlocks.map((l) => l.id).join(','));
check('monolith level set expanded (many blocks levels)', blockLevels.length >= 30, `count=${blockLevels.length}`);
{
  const { context, page, errors } = await openPage();
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  check('levels modal has 330 levels', (await page.locator('.level-btn').count()) === 330);
  await page.click('#btnTestMode');
  await page.waitForTimeout(100);
  check('monolith mode dots shown in test mode', (await page.locator('.level-btn .mode-dot').count()) === blockLevels.length, `dots=${await page.locator('.level-btn .mode-dot').count()} blocks=${blockLevels.length}`);
  for (const lvl of originalBlocks) {
    if (!(await page.locator('.levels-modal').count())) {
      await page.click('#btnLevels');
      await page.waitForSelector('.levels-modal');
    }
    const idx = levels.findIndex((l) => l.id === lvl.id);
    await page.click(`.level-btn[data-level="${idx}"]`);
    await page.waitForSelector('#boardWrap');
    await page.waitForTimeout(180);
    const info = await page.evaluate(() => ({
      sub: document.querySelector('.level-sub')?.textContent || '',
      cells: document.querySelectorAll('#board .cell').length,
      monoliths: document.querySelectorAll('#board .cell.monolith').length,
      withGridSpan: [...document.querySelectorAll('#board .cell.monolith')].every((el) => (el.style.gridRow.includes('span') || el.style.gridColumn.includes('span'))),
    }));
    check(`level ${lvl.id}: renders ${lvl.blocks.length} plates`, info.monoliths === lvl.blocks.length && info.withGridSpan && info.sub.includes('монолиты'), JSON.stringify(info));
    const release = await dragPath(page, lvl, lvl.solution);
    await release();
    await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
    await page.waitForSelector('.result-modal', { timeout: 6000 });
    check(`level ${lvl.id}: solved by real drag`, (await page.locator('.modal-title').innerText()).includes('Поровну'));
    await page.click('#btnModalLevels');
    await page.waitForSelector('.levels-modal');
    await page.waitForTimeout(40);
    await page.click('#btnCloseLevels');
    await page.waitForSelector('#btnPlay');
    await page.waitForTimeout(60);
  }
  check('no errors in monolith solve scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) Шаг в монолит блокируется: статус про монолит, плита вздрагивает (класс nope), линия не растёт
{
  const { context, page, errors } = await openPage();
  // Берём первый уровень, где есть внутренний шов
  const candidates = blockLevels
    .map((lvl) => ({ lvl, seams: seamInfo(lvl) }))
    .filter((x) => x.seams.length > 0);
  const pick = candidates.find((x) => x.lvl.id === 260) || candidates[0];
  check('found monolith level with interior seam', Boolean(pick), pick ? `level ${pick.lvl.id}` : '');
  if (pick) {
    const { lvl, seams } = pick;
    let attempt = null;
    for (const seam of seams) {
      const routeA = bfsPath(lvl, seam.a);
      const routeB = bfsPath(lvl, seam.b);
      if (routeA && routeA.length >= 2) {
        attempt = { seam, route: routeA };
        break;
      }
      if (routeB && routeB.length >= 2) {
        attempt = { seam, route: routeB };
        break;
      }
    }
    if (!attempt) {
      // запасной вариант: идём по началу решения и пробуем шагнуть в шов с любой достижимой точки
      check('interior seam reachable from start', false);
    } else {
      await enableTestModeAndOpen(page, lvl.id);
      const release = await dragPath(page, lvl, attempt.route);
      // тянем палец на соседний узел через шов
      const box = await page.locator('#boardWrap').boundingBox();
      const n = lvl.size;
      const target = Math.abs(attempt.route[attempt.route.length - 1][0] - attempt.seam.a[0]) < 0.01 &&
        Math.abs(attempt.route[attempt.route.length - 1][1] - attempt.seam.a[1]) < 0.01
        ? attempt.seam.b
        : attempt.seam.a;
      const tip = attempt.route[attempt.route.length - 1];
      const tx = box.x + (target[0] / n) * box.width;
      const ty = box.y + (target[1] / n) * box.height;
      // Ведём палец почти до соседнего узла через шов, чтобы указатель округлился в цель
      const txMid = box.x + ((tip[0] + (target[0] - tip[0]) * 0.8) / n) * box.width;
      const tyMid = box.y + ((tip[1] + (target[1] - tip[1]) * 0.8) / n) * box.height;
      await page.mouse.move(txMid, tyMid, { steps: 6 });
      await page.waitForTimeout(30);
      const statusNow = await page.locator('#status').innerText();
      const nopeNow = await page.locator('#board .cell.monolith.nope').count();
      await page.mouse.up();
      check('blocked step into monolith shows explanation', statusNow.includes('Монолит'), statusNow);
      check('monolith plate shakes (class nope) on blocked step', nopeNow >= 1, `nope=${nopeNow}`);
      check('line did not solve into the seam', (await page.locator('#boardWrap.solved').count()) === 0);
    }
  }
  check('no errors in blocked-step scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Подсказка на уровне с монолитом работает (следование по решению, без входа в швы)
{
  const { context, page, errors } = await openPage();
  await enableTestModeAndOpen(page, (blockLevels.find((l) => l.size === 4) ?? blockLevels[0]).id);
  await page.click('#btnHint');
  await page.waitForTimeout(150);
  const status = await page.locator('#status').innerText();
  check('hint adds a segment on a monolith level', status.includes('Подсказка'), status);
  // Максимум 2 подсказки на уровень: после второй кнопка блокируется, автопоказа решения нет
  await page.click('#btnHint');
  await page.waitForTimeout(160);
  const hintState = await page.evaluate(() => {
    const btn = document.querySelector('#btnHint');
    return { disabled: btn.disabled, text: btn.innerText.replace(/\s+/g, ' '), cls: btn.className, solved: Boolean(document.querySelector('#boardWrap.solved')) };
  });
  check('hint limit is 2 per level: button disabled, no auto-solve', hintState.disabled && hintState.cls.includes('hints-exhausted') && hintState.text.includes('2/2') && !hintState.solved, JSON.stringify(hintState));
  check('no errors in monolith hint scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 4) Оформление победы «Контур» на монолите: без ошибок, монолит не даёт внутренних швов в маске
{
  const { context, page, errors } = await openPage({ winStyle: 'outline' });
  const lvl = blockLevels.find((l) => l.id === 254) || blockLevels[0];
  await enableTestModeAndOpen(page, lvl.id);
  const release = await dragPath(page, lvl, lvl.solution);
  await release();
  await page.waitForSelector('#boardWrap.solved', { timeout: 5000 });
  await page.waitForTimeout(900);
  const info = await page.evaluate(() => ({
    outlines: document.querySelectorAll('.split-layer .group-outline').length,
    masks: document.querySelectorAll('.split-layer mask').length,
    plateTransform: getComputedStyle(document.querySelector('#board .cell.monolith')).transform,
  }));
  check('outline win style works with monoliths', info.outlines === 2 && info.masks === 2, JSON.stringify(info));
  check('no errors in monolith outline scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL MONOLITH CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
