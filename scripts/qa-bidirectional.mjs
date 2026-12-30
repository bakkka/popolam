import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LEVELS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/levels.json'), 'utf8')).levels;
const lvl = LEVELS[0]; // 4×4

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

async function openGame(settings = {}, unlockAll = false) {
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
    ({ settings, unlockAll }) => {
      const base = { designStyle: 'classic', lineStyle: 'ribbon', panelStyle: 'set', sound: false, ...settings };
      localStorage.setItem('popolam.settings.v1', JSON.stringify(base));
      localStorage.setItem(
        'popolam.progress.v1',
        JSON.stringify({ ...(unlockAll ? { completed: {}, demoUnlockAll: true } : { completed: {} }), meta: { levelOrder: 4 } }),
      );
    },
    { settings, unlockAll },
  );
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.click('#btnPlay');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(200);
  return { context, page, errors };
}

async function dragGrid(page, pts, opts = {}) {
  const box = await page.locator('#boardWrap').boundingBox();
  const n = lvl.size;
  const pt = ([x, y]) => [box.x + (x / n) * box.width, box.y + (y / n) * box.height];
  await page.mouse.move(...pt(pts[0]));
  await page.mouse.down();
  for (let i = 1; i < pts.length; i++) {
    await page.mouse.move(...pt(pts[i]), { steps: opts.steps ?? 4 });
    await page.waitForTimeout(opts.wait ?? 25);
  }
  if (!opts.hold) await page.mouse.up();
}

async function markerInfo(page) {
  return page.evaluate(() => {
    const rings = [...document.querySelectorAll('.cut-layer .markers .notch-end')];
    const dots = [...document.querySelectorAll('.cut-layer .markers .notch-end-dot')];
    const starts = document.querySelectorAll('.cut-layer .markers .notch-start').length;
    const sig = (el) => {
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName,
        r: el.getAttribute('r'),
        fill: cs.fill,
        stroke: cs.stroke,
        strokeWidth: cs.strokeWidth,
        dash: cs.strokeDasharray,
        opacity: cs.opacity,
      };
    };
    return {
      ringCount: rings.length,
      dotCount: dots.length,
      starts,
      rings: rings.map(sig),
      dots: dots.map(sig),
      listed: [...document.querySelectorAll('.cut-layer .markers circle')].map(
        (c) => `${c.getAttribute('class')}:${c.getAttribute('cx')},${c.getAttribute('cy')}:r${c.getAttribute('r')}`,
      ),
    };
  });
}

// 1) Одинаковые маркеры и розыгрыш с любого конца
{
  const { context, page, errors } = await openGame();
  const m = await markerInfo(page);
  check('both endpoints use identical marker markup', m.ringCount === 2 && m.dotCount === 2 && m.starts === 0, JSON.stringify(m.listed));
  const startRing = `notch-end:${lvl.start[0]},${lvl.start[1]}:r0.23`;
  const endRing = `notch-end:${lvl.end[0]},${lvl.end[1]}:r0.23`;
  check('ring coordinates are start and end', m.listed.includes(startRing) && m.listed.includes(endRing), JSON.stringify(m.listed));
  check(
    'both rings have identical design',
    JSON.stringify(m.rings[0]) === JSON.stringify(m.rings[1]),
    JSON.stringify(m.rings),
  );
  check(
    'both dots have identical design',
    JSON.stringify(m.dots[0]) === JSON.stringify(m.dots[1]),
    JSON.stringify(m.dots),
  );
  await page.screenshot({ path: 'qa/bidir-markers-classic.png' });

  const status0 = await page.locator('#status').innerText();
  check('default status invites from any notch', status0.includes('от любой засечки'), status0);

  // Ведём с финиша [1,4] по обратному решению
  const rev = [...lvl.solution].reverse();
  check('reverse path starts at level.end', rev[0][0] === lvl.end[0] && rev[0][1] === lvl.end[1]);
  await dragGrid(page, rev);
  await page.waitForSelector('.result-modal', { timeout: 6000 });
  const resultText = (await page.locator('.result-modal').innerText()).replace(/\s+/g, ' ');
  check('solved by drawing from the end', resultText.includes('Поровну!') && resultText.includes('Уровень 1'), resultText.slice(0, 90));
  check('no errors in end-solve scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) Неверный разрез с финиша: ошибка и подсветка как обычно; сброс; подсказка с конца
{
  const { context, page, errors } = await openGame({ lineStyle: 'classic' });
  // от финиша уровня 1 ([2,4]) к старту ([2,0]) с обходом через x=3 — не совпадает с решением
  const wrongFromEnd = [
    [2, 4],
    [2, 3],
    [3, 3],
    [3, 2],
    [3, 1],
    [2, 1],
    [2, 0],
  ];
  await dragGrid(page, wrongFromEnd);
  await page.waitForTimeout(200);
  const state = await page.evaluate(() => ({
    status: document.querySelector('#status')?.textContent ?? '',
    invalid: document.querySelector('#cutLayer')?.classList.contains('invalid'),
    mismatchColors: document.querySelectorAll('.set-tile.mismatch').length,
  }));
  check('wrong cut from the end reaches finish and reports mismatch', state.status.includes('Не поровну') && state.invalid === true, JSON.stringify(state));
  check('wrong-cut color highlight still works from the end', state.mismatchColors > 0, String(state.mismatchColors));

  // Сброс
  await page.click('#btnReset');
  await page.waitForTimeout(150);
  check('reset after end-drawn wrong cut returns default status', (await page.locator('#status').innerText()).includes('от любой засечки'));

  // Ведём с конца два правильных отрезка, затем уводим в неверный хвост
  const rev = [...lvl.solution].reverse();
  await dragGrid(page, [rev[0], rev[1], rev[2]]);
  await page.waitForTimeout(120);
  // Уходим в сторону от решения из rev[2] (внутренняя точка) — неверный хвост
  const tip = rev[2];
  const expectedNext = rev[3];
  const candidates = [
    [tip[0] + 1, tip[1]],
    [tip[0] - 1, tip[1]],
    [tip[0], tip[1] + 1],
    [tip[0], tip[1] - 1],
  ];
  const wrongNeighbor = candidates.find(
    (p) =>
      p[0] > 0 &&
      p[0] < lvl.size &&
      p[1] > 0 &&
      p[1] < lvl.size &&
      !rev.slice(0, 3).some((q) => q[0] === p[0] && q[1] === p[1]) &&
      (p[0] !== expectedNext[0] || p[1] !== expectedNext[1]),
  );
  await dragGrid(page, [rev[0], rev[1], rev[2], wrongNeighbor]);
  await page.waitForTimeout(100);

  // Жмём подсказку: она должна исправить хвост по обратному решению
  await page.click('#btnHint');
  await page.waitForTimeout(180);
  const hintStatus = await page.locator('#status').innerText();
  check('hint from the end fixes wrong tail', hintStatus.includes('Подсказка: путь исправлен'), hintStatus);
  // Проверяем, что после подсказки линия идёт по обратному решению: точки #lineMain
  const linePts = await page.evaluate(() => {
    const el = document.querySelector('#lineMain');
    if (el && el.getAttribute('points')) return el.getAttribute('points');
    const segs = [...document.querySelectorAll('#segmentsLayer polyline')];
    return segs.map((s) => s.getAttribute('points')).join(' ');
  });
  const revPrefix = rev
    .slice(0, 4)
    .map((p) => `${p[0]},${p[1]}`)
    .join(' ');
  check('line points follow reversed solution prefix', linePts.includes(revPrefix), `${revPrefix} | got: ${linePts.slice(0, 120)}`);

  // Вторая подсказка исчерпывает лимит (2 на уровень): кнопка блокируется, автопоказа решения нет
  await page.click('#btnHint');
  await page.waitForTimeout(180);
  const hintState = await page.evaluate(() => {
    const btn = document.querySelector('#btnHint');
    return { disabled: btn.disabled, text: btn.innerText.replace(/\s+/g, ' '), cls: btn.className, solved: Boolean(document.querySelector('#boardWrap.solved')) };
  });
  // Вторая подсказка добавляет один отрезок; на коротком решении уровня 1 она может честно довести до финиша.
  // Главное — лимит 2/2 исчерпан, кнопка заблокирована, автопоказа «решения целиком» сверх двух отрезков нет.
  const secondHintSolved = lvl.solution.length <= 5;
  check(
    'second hint exhausts the limit (2/2) and does not auto-solve beyond the second segment',
    hintState.disabled && hintState.cls.includes('hints-exhausted') && hintState.text.includes('2/2') && hintState.solved === secondHintSolved,
    JSON.stringify({ ...hintState, secondHintSolved }),
  );
  check('no errors in hint-from-end scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Отмена/сброс линии, начатой с конца, и живое разъединение
{
  const { context, page, errors } = await openGame();
  const rev = [...lvl.solution].reverse();
  await dragGrid(page, [rev[0], rev[1], rev[2]]);
  await page.waitForTimeout(150);
  const moved = await page.evaluate(
    () => [...document.querySelectorAll('.cell')].filter((c) => { const m = /translate\(([-\d.]+)%,\s*([-\d.]+)%\)/.exec(c.style.transform || ''); return m ? Math.abs(parseFloat(m[1])) + Math.abs(parseFloat(m[2])) > 0.01 : false; }).length,
  );
  check('live split works while drawing from the end', moved > 0, `moved=${moved}`);

  await page.click('#btnUndo');
  await page.click('#btnUndo');
  await page.waitForTimeout(150);
  const afterUndo = await page.evaluate(() => ({
    status: document.querySelector('#status')?.textContent ?? '',
    invalid: document.querySelector('#cutLayer')?.classList.contains('invalid'),
    tipPts: document.querySelector('#lineMain')?.getAttribute('points') || '',
  }));
  check('undo back to origin from end keeps default status (no false mismatch)', afterUndo.status.includes('от любой засечки') && afterUndo.invalid === false, JSON.stringify(afterUndo));
  check('no errors in undo-from-end scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 4) Одинаковый дизайн маркеров в разных темах
for (const design of ['neon', 'cosmos', 'confection', 'aquarium', 'graffiti', 'classic']) {
  const { context, page } = await openGame({ designStyle: design }, true);
  const m = await markerInfo(page);
  const designApplied = await page.evaluate(() => document.documentElement.dataset.design);
  check(`${design}: theme applied in game`, designApplied === design, designApplied);
  const sameRings = JSON.stringify(m.rings[0]) === JSON.stringify(m.rings[1]);
  const sameDots = JSON.stringify(m.dots[0]) === JSON.stringify(m.dots[1]);
  // Если тема задаёт анимацию пульса, у обоих колец она одинаковая
  const anim = await page.evaluate(() => {
    const r = [...document.querySelectorAll('.cut-layer .markers .notch-end')];
    return r.map((e) => getComputedStyle(e).animationName + ' ' + getComputedStyle(e).animationDuration);
  });
  check(`${design}: both endpoints identical`, sameRings && sameDots && m.ringCount === 2 && m.starts === 0 && anim[0] === anim[1], JSON.stringify({ rings: m.rings, anim }));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL BIDIRECTIONAL CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
