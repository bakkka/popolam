import './style.css';
import './themes/clay.css';
import './themes/sumi.css';
import './themes/herbarium.css';
import './themes/bauhaus.css';
import './themes/crystals.css';
import './themes/knit.css';
import './themes/aquarium.css';
import './themes/blueprint.css';
import './themes/toy.css';
import './themes/graffiti.css';
import './panels-extra.css';
import levelsJson from './data/levels.json';
import type { ColorKey, CutValidation, Level, LevelsFile, Point, Progress } from './game/types';
import { colorInfo } from './game/colors';
import {
  formatTime,
  mismatchText,
  samePoint,
  starsForResult,
  validateCut,
  withHint,
} from './game/board';
import { loadProgress, saveProgress } from './game/storage';
import {
  DESIGN_STYLES,
  LINE_STYLES,
  MOTION_STYLES,
  PANEL_STYLES,
  SEGMENT_STYLES,
  loadSettings,
  saveSettings,
  type DesignStyleId,
  type LineStyleId,
  type MotionStyleId,
  type PanelStyleId,
  type SegmentStyleId,
} from './game/settings';
import { sound } from './game/audio';
import { GAME_IDEAS, KILLER_IDEAS, type IdeaItem } from './game/ideas';
import { extraPanelMarkup, type ExtraPanelStyleId } from './game/panels-extra';
import { clearExtraLine, isExtraLineStyle, renderExtraLine } from './game/lines-extra';

const DATA = levelsJson as unknown as LevelsFile;
const LEVELS: Level[] = DATA.levels;
const COLOR_ORDER: ColorKey[] = ['R', 'Y', 'T', 'B'];
const SVG_NS = 'http://www.w3.org/2000/svg';

let progress: Progress = loadProgress();
let settings = loadSettings();
sound.enabled = settings.sound;
let currentLevel: Level | null = null;
let currentIndex = 0;

// ---------- DOM roots ----------
const app = document.getElementById('app') as HTMLElement;
const overlayRoot = document.createElement('div');
overlayRoot.id = 'overlay-root';
document.body.appendChild(overlayRoot);
const toastRoot = document.createElement('div');
toastRoot.id = 'toast-root';
document.body.appendChild(toastRoot);

// ---------- Icons ----------
const ICON = {
  back: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8" fill="currentColor"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" fill="currentColor" opacity=".5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" fill="currentColor" opacity=".5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" fill="currentColor"/></svg>`,
  play: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8.5 5.6v12.8a1 1 0 001.55.83l9.4-6.4a1 1 0 000-1.66l-9.4-6.4a1 1 0 00-1.55.83z" fill="currentColor"/></svg>`,
  undo: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 7L4 12l5 5M4.6 12H15a5 5 0 010 10h-2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  reset: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 11-2.4-5.5M19.6 4.4v4.4h-4.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  bulb: `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M24 6c-9 0-16 7-16 15.5 0 5.4 2.8 9.3 6.2 12 1.2 1 2 2.5 2.2 4.1l.3 2.4h14.6l.3-2.4c.2-1.6 1-3.1 2.2-4.1 3.4-2.7 6.2-6.6 6.2-12C40 13 33 6 24 6z" fill="#f0aa38"/><path d="M19 43h10M20.5 46h7" stroke="#bc7823" stroke-width="3" stroke-linecap="round"/><path d="M17 24c2.5-4 5-6 7-6s4.5 2 7 6" stroke="#fff2cf" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.6l2.8 6 6.5.7-4.9 4.3 1.4 6.4L12 16.7 6.2 20l1.4-6.4L2.7 9.3l6.5-.7z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="10" rx="2.6" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  backspace: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 5.5h10a2 2 0 012 2v9a2 2 0 01-2 2H9l-6-6.5L9 5.5z" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M11.5 9.5l5 5M16.5 9.5l-5 5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5h3.2L11 6v12l-3.8-3.5H4z" fill="currentColor"/><path d="M14.5 9.2a4 4 0 010 5.6M17 6.8a7.2 7.2 0 010 10.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5h3.2L11 6v12l-3.8-3.5H4z" fill="currentColor"/><path d="M15 9.5l5 5M20 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
};

// ---------- Helpers ----------
function $(selector: string): HTMLElement {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`Element not found: ${selector}`);
  return el as HTMLElement;
}

let toastTimer = 0;
function showToast(message: string, kind: 'info' | 'error' | 'success' = 'info'): void {
  toastRoot.innerHTML = `<div class="toast ${kind}">${message}</div>`;
  window.clearTimeout(toastTimer);
  requestAnimationFrame(() => toastRoot.firstElementChild?.classList.add('show'));
  toastTimer = window.setTimeout(() => {
    toastRoot.firstElementChild?.classList.remove('show');
  }, 2200);
}

function isUnlocked(index: number): boolean {
  if (progress.demoUnlockAll) return true;
  if (index === 0) return true;
  return Boolean(progress.completed[String(LEVELS[index - 1].id)]);
}

function nextLevelIndex(): number {
  const first = LEVELS.findIndex((l) => !progress.completed[String(l.id)]);
  return first === -1 ? Math.max(0, LEVELS.length - 1) : first;
}

function completedCount(): number {
  return LEVELS.filter((l) => progress.completed[String(l.id)]).length;
}

// ---------- Home ----------
function logoSvg(): string {
  return `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <circle cx="20" cy="20" r="14" fill="#3f98a4"/>
    <path d="M20 6a14 14 0 010 28z" fill="#ee6b5c"/>
    <path d="M20 4.5v31" stroke="#fff8ea" stroke-width="4" stroke-linecap="round"/>
    <circle cx="20" cy="20" r="14" stroke="#2f454a" stroke-width="2.4"/>
  </svg>`;
}

function heroSvg(): string {
  const lvl = LEVELS[0];
  const val = validateCut(lvl, lvl.solution);
  const n = lvl.size;
  const cell = 46;
  const gap = 7;
  const pitch = cell + gap;
  const size = n * pitch - gap;
  const offset = (248 - size) / 2;
  let left = '';
  let right = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const info = colorInfo(lvl.rows[r][c]);
      const x = offset + c * pitch;
      const y = offset + r * pitch;
      const rect =
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="12" fill="${info.hex}"/>` +
        `<rect x="${x + 5}" y="${y + 5}" width="${cell - 10}" height="14" rx="7" fill="rgba(255,255,255,.24)"/>` +
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="12" fill="none" stroke="rgba(40,60,65,.12)" stroke-width="1.5"/>`;
      if (val.side[r * n + c] === 0) left += rect;
      else right += rect;
    }
  }
  return `<svg viewBox="0 0 248 248" aria-hidden="true">
    <defs>
      <filter id="heroShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#203c44" flood-opacity=".28"/>
      </filter>
    </defs>
    <circle cx="124" cy="124" r="118" fill="rgba(255,255,255,.55)"/>
    <circle cx="124" cy="124" r="118" fill="none" stroke="rgba(63,123,132,.14)" stroke-width="2" stroke-dasharray="4 9"/>
    <g class="hero-half hero-left" filter="url(#heroShadow)" transform="translate(-10 3) rotate(-2.3 124 124)">${left}</g>
    <g class="hero-half hero-right" filter="url(#heroShadow)" transform="translate(11 1) rotate(2.1 124 124)">${right}</g>
  </svg>`;
}

function applyMotionStyle(): void {
  document.documentElement.dataset.motion = settings.motionStyle;
}

function applyDesignStyle(): void {
  document.documentElement.dataset.design = settings.designStyle;
}

function renderHome(): void {
  stopClock();
  currentLevel = null;
  const done = completedCount();
  const pct = Math.round((done / LEVELS.length) * 100);
  const nextIdx = nextLevelIndex();
  const nextLevel = LEVELS[nextIdx];

  app.innerHTML = `
    <div class="phone home">
      <header class="home-top">
        <div class="brand">
          <div class="brand-badge">${logoSvg()}</div>
          <div class="brand-copy">
            <div class="brand-name">ПОПОЛАМ</div>
            <div class="brand-sub">визуальная головоломка</div>
          </div>
        </div>
        <button class="pill-btn" id="btnLevels">${ICON.grid}<span>Уровни</span></button>
      </header>

      <main class="home-main">
        <div class="hero-art">${heroSvg()}</div>
        <h1 class="home-title">Пополам</h1>
        <p class="home-tagline">Разрежь поле одной линией — каждого цвета поровну в обеих частях.</p>

        <div class="home-actions">
          <button class="btn btn-primary btn-play" id="btnPlay">
            <span class="play-ico">${ICON.play}</span>
            <span class="play-copy"><b>Играть</b><small>Уровень ${nextLevel.id} из ${LEVELS.length}</small></span>
          </button>
          <button class="btn btn-soft" id="btnAllLevels">Все уровни</button>
        </div>

        <div class="home-progress">
          <div class="hp-row"><span>Пройдено</span><b>${done} из ${LEVELS.length}</b></div>
          <div class="bar"><i style="width:${pct}%"></i></div>
        </div>

        <div class="lab-card">
          <div class="lab-head">
            <span class="lab-title">Лаборатория стилей <small>${DESIGN_STYLES.length} дизайнов</small></span>
            <button class="sound-toggle ${settings.sound ? 'on' : ''}" id="btnSound" aria-pressed="${settings.sound}">
              ${settings.sound ? ICON.soundOn : ICON.soundOff}<span>${settings.sound ? 'Звук вкл' : 'Звук выкл'}</span>
            </button>
          </div>
          <div class="pick-row">
            <span class="pick-label">Дизайн</span>
            <div class="pick-scroll" data-pick="design">
              ${DESIGN_STYLES.map(
                (d) =>
                  `<button class="pick-opt ${settings.designStyle === d.id ? 'active' : ''}" data-design="${d.id}" title="${d.name}"><i class="pick-dot" style="background:${d.sw}"></i>${d.short}</button>`,
              ).join('')}
            </div>
          </div>
          <div class="pick-row">
            <span class="pick-label">Линия</span>
            <div class="pick-scroll" data-pick="line">
              ${LINE_STYLES.map(
                (s) =>
                  `<button class="pick-opt ${settings.lineStyle === s.id ? 'active' : ''}" data-style="${s.id}" title="${s.hint}">${s.short}</button>`,
              ).join('')}
            </div>
          </div>
          <div class="pick-row">
            <span class="pick-label">Панель</span>
            <div class="pick-scroll" data-pick="panel">
              ${PANEL_STYLES.map(
                (p) =>
                  `<button class="pick-opt ${settings.panelStyle === p.id ? 'active' : ''}" data-panel="${p.id}" title="${p.name}">${p.short}</button>`,
              ).join('')}
            </div>
          </div>
          <div class="pick-row">
            <span class="pick-label">Анимация</span>
            <div class="pick-scroll" data-pick="motion">
              ${MOTION_STYLES.map(
                (m) =>
                  `<button class="pick-opt ${settings.motionStyle === m.id ? 'active' : ''}" data-motion="${m.id}" title="${m.hint}">${m.short}</button>`,
              ).join('')}
            </div>
          </div>
        </div>
      </main>

      <footer class="home-foot"><button class="foot-ideas" id="btnIdeas">Идеи · ${KILLER_IDEAS.length + GAME_IDEAS.length}</button><span>Прототип 0.8 · офлайн</span></footer>
    </div>`;

  $('#btnPlay').onclick = () => startLevel(nextIdx);
  $('#btnLevels').onclick = () => showLevelsModal();
  $('#btnAllLevels').onclick = () => showLevelsModal();
  $('#btnIdeas').onclick = () => showIdeasModal();

  document.querySelectorAll<HTMLButtonElement>('.pick-opt[data-design]').forEach((btn) => {
    btn.onclick = () => {
      const design = btn.dataset.design as DesignStyleId;
      if (!design || design === settings.designStyle) return;
      settings.designStyle = design;
      applyDesignStyle();
      saveSettings(settings);
      renderHome();
    };
  });

  document.querySelectorAll<HTMLButtonElement>('.pick-opt[data-style]').forEach((btn) => {
    btn.onclick = () => {
      const style = btn.dataset.style as LineStyleId;
      if (!style || style === settings.lineStyle) return;
      settings.lineStyle = style;
      saveSettings(settings);
      renderHome();
    };
  });

  document.querySelectorAll<HTMLButtonElement>('.pick-opt[data-panel]').forEach((btn) => {
    btn.onclick = () => {
      const panel = btn.dataset.panel as PanelStyleId;
      if (!panel || panel === settings.panelStyle) return;
      settings.panelStyle = panel;
      saveSettings(settings);
      renderHome();
    };
  });

  document.querySelectorAll<HTMLButtonElement>('.pick-opt[data-motion]').forEach((btn) => {
    btn.onclick = () => {
      const motion = btn.dataset.motion as MotionStyleId;
      if (!motion || motion === settings.motionStyle) return;
      settings.motionStyle = motion;
      applyMotionStyle();
      saveSettings(settings);
      renderHome();
    };
  });

  // активный вариант всегда виден в своей прокручиваемой строке
  requestAnimationFrame(() => {
    document.querySelectorAll<HTMLElement>('.pick-scroll').forEach((row) => {
      const active = row.querySelector<HTMLElement>('.pick-opt.active');
      if (!active) return;
      const rowRect = row.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const activeLeft = activeRect.left - rowRect.left + row.scrollLeft;
      row.scrollLeft = Math.max(0, activeLeft - (row.clientWidth - activeRect.width) / 2);
    });
  });

  const soundBtn = $('#btnSound');
  soundBtn.onclick = () => {
    settings.sound = !settings.sound;
    sound.setEnabled(settings.sound);
    saveSettings(settings);
    renderHome();
    if (settings.sound) sound.click();
  };
}

// ---------- Game state ----------
let currentPath: Point[] = [];
let drawing = false;
let solved = false;
let hintsUsed = 0;
let invalidPath = false;
let activePointerId: number | null = null;
let resultTimeout = 0;

let timerId: number | null = null;
let clockRunning = false;
let clockStart = 0;
let elapsedMs = 0;

let wrapEl: HTMLElement;
let boardEl: HTMLElement;
let svgEl: SVGSVGElement;
let lineHalo: SVGPolylineElement;
let lineMain: SVGPolylineElement;
let segmentsLayer: SVGGElement;
let renderedEdges: Array<[Point, Point]> = [];
let tipHandle: SVGGElement;
let cellEls: HTMLElement[] = [];
let lastCellVars: string[] = [];
let lastCellSide: number[] = [];
let cutOrientation: 'v' | 'h' = 'v';
const SPLIT_DIST_PCT = 20;
const SPLIT_ROT_DEG = 2;
const LIVE_SPLIT_MAX = 0.8;
let statusEl: HTMLElement;
let timerEl: HTMLElement;
let level: Level;

const DEFAULT_STATUS = 'Веди линию от стартовой засечки к финишной';

function updateTimerText(): void {
  if (timerEl) timerEl.textContent = formatTime(elapsedMs);
}

function ensureClockStarted(): void {
  if (clockRunning || solved) return;
  clockRunning = true;
  clockStart = performance.now();
  elapsedMs = Math.max(0, elapsedMs);
  if (timerId !== null) window.clearInterval(timerId);
  timerId = window.setInterval(() => {
    if (clockRunning) {
      elapsedMs = performance.now() - clockStart;
      updateTimerText();
    }
  }, 200);
  updateTimerText();
}

function stopClock(): void {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
  if (clockRunning && currentLevel) {
    elapsedMs = performance.now() - clockStart;
    clockRunning = false;
    updateTimerText();
  }
}

function resetClock(): void {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
  clockRunning = false;
  clockStart = 0;
  elapsedMs = 0;
}

function setStatus(text: string, kind: '' | 'error' | 'success' | 'hint' = ''): void {
  statusEl.textContent = text;
  statusEl.className = 'status' + (kind ? ` ${kind}` : '');
}

// ---------- Game markup ----------
function colorTotal(levelData: Level): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of levelData.rows) {
    for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
  }
  return totals;
}

const SPLIT_ICON = `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="#3f98a4"/><path d="M20 6a14 14 0 010 28z" fill="#ee6b5c"/><path d="M20 4.5v31" stroke="#fff8ea" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="20" r="14" stroke="#2f454a" stroke-width="2.4"/></svg>`;

function miniPips(count: number, color: string): string {
  return Array.from({ length: count }, () => `<span class="mini-pip" style="--c:${color}"></span>`).join('');
}

function diePips(count: number, color: string): string {
  const layouts: Record<number, Array<[number, number]>> = {
    1: [[2, 2]],
    2: [[1, 1], [3, 3]],
    3: [[1, 1], [2, 2], [3, 3]],
    4: [[1, 1], [1, 3], [3, 1], [3, 3]],
    5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
    6: [[1, 1], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]],
    7: [[1, 1], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1], [3, 3]],
    8: [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 2], [3, 3]],
    9: [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1], [3, 2], [3, 3]],
  };
  const pos = layouts[count] ?? layouts[5];
  return pos
    .map(([row, col]) => `<span class="die-pip" style="--c:${color};grid-area:${row}/${col}"></span>`)
    .join('');
}

function panelMarkup(levelData: Level): string {
  const totals = colorTotal(levelData);
  const order = COLOR_ORDER.filter((c) => levelData.colors.includes(c));
  const items = order.map((ch) => {
    const info = colorInfo(ch);
    return { ch, info, half: Math.floor((totals[ch] ?? 0) / 2) };
  });

  if (settings.panelStyle === 'pair' || settings.panelStyle === 'scales' || settings.panelStyle === 'glasses' || settings.panelStyle === 'pie' || settings.panelStyle === 'mosaic') {
    const html = extraPanelMarkup(settings.panelStyle as ExtraPanelStyleId, items);
    if (html) return html;
  }

  if (settings.panelStyle === 'set') {
    return `<section class="color-panel panel-set" aria-label="Поровну в каждой половине">
        <div class="set-row">
          ${items
            .map(
              (it) =>
                `<div class="set-tile c-${it.ch.toLowerCase()}" style="--c:${it.info.hex}"><b>${it.half}</b></div>`,
            )
            .join('')}
        </div>
      </section>`;
  }

  if (settings.panelStyle === 'dice') {
    return `<section class="color-panel panel-dice" aria-label="Поровну в каждой половине">
        <div class="panel-head">
          <span class="panel-title"><span class="panel-ico">${SPLIT_ICON}</span>Поровну</span>
          <span class="panel-sub">в каждой половине</span>
        </div>
        <div class="dice-row">
          ${items
            .map(
              (it) =>
                `<div class="die-token" style="--soft:${it.info.soft}"><div class="die-face">${diePips(it.half, it.info.hex)}</div></div>`,
            )
            .join('')}
        </div>
      </section>`;
  }

  if (settings.panelStyle === 'strip') {
    return `<section class="color-panel panel-strip" aria-label="Поровну в каждой половине">
        <span class="strip-ico">${SPLIT_ICON}</span>
        <div class="strip-items">
          ${items
            .map(
              (it) =>
                `<div class="strip-item"><span class="mini-gem" style="--c:${it.info.hex}"></span><span class="mini-pips">${miniPips(it.half, it.info.hex)}</span></div>`,
            )
            .join('')}
        </div>
      </section>`;
  }

  const side = (label: string, cls: string): string => `<div class="half-box ${cls}">
      <div class="half-label">${label}</div>
      <div class="half-chips">
        ${items
          .map(
            (it) =>
              `<div class="half-chip" style="--soft:${it.info.soft}"><span class="mini-gem" style="--c:${it.info.hex}"></span><span class="mini-pips">${miniPips(it.half, it.info.hex)}</span></div>`,
          )
          .join('')}
      </div>
    </div>`;

  return `<section class="color-panel panel-halves" aria-label="Поровну: слева и справа одинаково">
      ${side('слева', 'left')}
      <div class="eq-badge" aria-hidden="true">=</div>
      ${side('справа', 'right')}
    </section>`;
}

function cutLayerMarkup(levelData: Level): string {
  const [sx, sy] = levelData.start;
  const [ex, ey] = levelData.end;
  return `
    <g class="markers">
      <circle class="notch-end" cx="${ex}" cy="${ey}" r="0.23"/>
      <circle class="notch-end-dot" cx="${ex}" cy="${ey}" r="0.055"/>
      <circle class="notch-start" cx="${sx}" cy="${sy}" r="0.15"/>
      <circle class="notch-start-dot" cx="${sx}" cy="${sy}" r="0.05"/>
    </g>
    <g class="line-group">
      <polyline id="lineHalo" points="" fill="none" style="display:none"/>
      <polyline id="lineMain" points="" fill="none" style="display:none"/>
    </g>
    <g class="segments" id="segmentsLayer"></g>
    <g id="tipHandle" class="tip-handle" style="display:none">
      <circle class="tip-pulse" r="0.31"/>
      <circle class="tip-body" r="0.2"/>
      <path class="tip-grip" d="M-0.075 -0.035 H0.075 M-0.075 0.035 H0.075"/>
      <g class="tip-scissors">
        <circle cx="-0.055" cy="-0.068" r="0.036"/>
        <circle cx="0.055" cy="-0.068" r="0.036"/>
        <path d="M-0.038 -0.036 L0.058 0.078 M0.038 -0.036 L-0.058 0.078"/>
        <circle class="tip-pivot" cx="0" cy="0.014" r="0.015"/>
      </g>
      <circle class="tip-core" r="0.06"/>
    </g>`;
}

function startLevel(index: number): void {
  window.clearTimeout(resultTimeout);
  hideOverlay();
  resetClock();
  stopClock();

  currentIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  currentLevel = LEVELS[currentIndex];
  level = currentLevel;
  currentPath = [];
  drawing = false;
  solved = false;
  hintsUsed = 0;
  invalidPath = false;
  activePointerId = null;
  renderedEdges = [];

  cutOrientation =
    level.orientation ?? (level.start[0] === 0 || level.end[0] === level.size ? 'h' : 'v');
  const n = level.size;
  document.title = `Пополам · Уровень ${level.id}`;

  app.innerHTML = `
    <div class="phone game">
      <header class="game-top">
        <button class="icon-btn" id="btnBack" aria-label="Назад">${ICON.back}</button>
        <div class="level-info">
          <div class="level-name">Уровень ${level.id}</div>
          <div class="level-sub">${n}×${n} · ${level.colors.length} цвета</div>
        </div>
        <div class="timer" id="timer">00:00</div>
      </header>

      <div class="game-main">
        <div class="board-card">
          <div class="board-wrap" id="boardWrap" style="--n:${n}">
            <div class="board" id="board"></div>
            <svg class="cut-layer" id="cutLayer" data-style="${settings.lineStyle}" viewBox="0 0 ${n} ${n}" aria-hidden="true">${cutLayerMarkup(level)}</svg>
          </div>
        </div>

        <div class="status" id="status">${DEFAULT_STATUS}</div>

        ${panelMarkup(level)}
      </div>

      <footer class="game-controls">
        <button class="ctrl-btn" id="btnUndo">${ICON.undo}<span>Отменить</span></button>
        <button class="ctrl-btn" id="btnReset">${ICON.reset}<span>Заново</span></button>
        <button class="btn-hint-small" id="btnHint">
          <span class="hint-ico">${ICON.bulb}</span>
          <span class="hint-copy"><b>Подсказка</b><small>+1 отрезок</small></span>
        </button>
      </footer>
    </div>`;

  wrapEl = $('#boardWrap');
  boardEl = $('#board');
  svgEl = $('#cutLayer') as unknown as SVGSVGElement;
  lineHalo = $('#lineHalo') as unknown as SVGPolylineElement;
  lineMain = $('#lineMain') as unknown as SVGPolylineElement;
  segmentsLayer = $('#segmentsLayer') as unknown as SVGGElement;
  segmentsLayer.innerHTML = '';
  tipHandle = $('#tipHandle') as unknown as SVGGElement;
  statusEl = $('#status');
  timerEl = $('#timer');
  cellEls = [];

  // build board cells
  boardEl.style.setProperty('--n', String(n));
  const frag = document.createDocumentFragment();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const ch = level.rows[r][c];
      const info = colorInfo(ch);
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.setProperty('--c', info.hex);
      cell.dataset.cell = String(r * n + c);
      // индивидуальные параметры «парения» для режима float
      const idx = r * n + c;
      const sign = idx % 2 === 0 ? 1 : -1;
      cell.style.setProperty('--float-x', `${(sign * (1.0 + ((idx * 5) % 3) * 0.55)).toFixed(2)}px`);
      cell.style.setProperty('--float-y', `${(-(2.4 + ((idx * 7) % 4) * 0.7)).toFixed(2)}px`);
      cell.style.setProperty('--float-dur', `${(2.9 + ((idx * 3) % 5) * 0.32).toFixed(2)}s`);
      cell.style.setProperty('--float-delay', `${(-((idx * 11) % 9) * 0.31).toFixed(2)}s`);
      cellEls.push(cell);
      frag.appendChild(cell);
    }
  }
  boardEl.appendChild(frag);
  lastCellVars = new Array(cellEls.length).fill('');
  lastCellSide = new Array(cellEls.length).fill(0);

  wrapEl.addEventListener('pointerdown', onPointerDown);
  wrapEl.addEventListener('pointermove', onPointerMove);
  wrapEl.addEventListener('pointerup', onPointerEnd);
  wrapEl.addEventListener('pointercancel', onPointerEnd);
  wrapEl.addEventListener('lostpointercapture', onPointerEnd);

  $('#btnBack').onclick = () => renderHome();
  $('#btnUndo').onclick = onUndo;
  $('#btnReset').onclick = onReset;
  $('#btnHint').onclick = onHint;

  renderLine();
  updateControls();
  setStatus(DEFAULT_STATUS, '');
  updateTimerText();
}

function updateControls(): void {
  const undoBtn = document.getElementById('btnUndo') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('btnReset') as HTMLButtonElement | null;
  const hintBtn = document.getElementById('btnHint') as HTMLButtonElement | null;
  if (undoBtn) undoBtn.disabled = solved || currentPath.length <= 1;
  if (resetBtn) resetBtn.disabled = solved || currentPath.length === 0;
  if (hintBtn) hintBtn.disabled = solved;
}

// ---------- Line rendering ----------
function createSegmentEl(
  a: Point,
  b: Point,
  style: SegmentStyleId,
  delay: number,
): SVGGElement {
  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('class', 'seg grow');
  g.style.setProperty('--seg-delay', `${delay}ms`);
  g.style.setProperty('--flow-delay', `${delay + 80}ms`);
  for (const layer of SEGMENT_STYLES[style].layers) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', String(a[0]));
    line.setAttribute('y1', String(a[1]));
    line.setAttribute('x2', String(b[0]));
    line.setAttribute('y2', String(b[1]));
    line.setAttribute('pathLength', '1');
    line.setAttribute(
      'class',
      `seg-line ${layer.cls}${layer.grow ? ' growable' : ''}${layer.flow ? ' flow' : ''}`,
    );
    line.style.setProperty('--col', layer.color);
    line.style.setProperty('--w', String(layer.width));
    g.appendChild(line);
  }
  return g;
}

function syncSegments(style: SegmentStyleId): void {
  const need = Math.max(0, currentPath.length - 1);
  let common = 0;
  while (common < renderedEdges.length && common < need) {
    const prev = renderedEdges[common];
    if (!samePoint(prev[0], currentPath[common]) || !samePoint(prev[1], currentPath[common + 1])) break;
    common++;
  }
  while (renderedEdges.length > common) {
    renderedEdges.pop();
    segmentsLayer.lastElementChild?.remove();
  }
  for (let i = common; i < need; i++) {
    const a = currentPath[i];
    const b = currentPath[i + 1];
    const el = createSegmentEl(a, b, style, (i - common) * 45);
    segmentsLayer.appendChild(el);
    renderedEdges.push([a, b]);
  }
}

// ---------- Живое разъединение клеток ----------
function pointInPolygon(px: number, py: number, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersects = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function triggerCellBounce(cell: HTMLElement, delayMs = 0, forceReflow = true): void {
  if (settings.motionStyle !== 'spring') return;
  if (forceReflow) {
    cell.classList.remove('bounce');
    void cell.offsetWidth;
  }
  cell.style.setProperty('--bounce-delay', `${Math.max(0, Math.round(delayMs))}ms`);
  cell.classList.add('bounce');
}

/** Единичный вектор от ближайшей точки разреза к клетке: клетка отходит перпендикулярно разрезу. */
function nearestNormal(px: number, py: number, path: Point[]): { x: number; y: number } {
  let bestD2 = Infinity;
  let qx = 0;
  let qy = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const ax = path[i][0];
    const ay = path[i][1];
    const bx = path[i + 1][0];
    const by = path[i + 1][1];
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    let t = len2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * vx;
    const cy = ay + t * vy;
    const dx = px - cx;
    const dy = py - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      qx = cx;
      qy = cy;
    }
  }
  const dx = px - qx;
  const dy = py - qy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return { x: 0, y: 0 };
  return { x: dx / dist, y: dy / dist };
}

function setCellSplit(
  index: number,
  side: -1 | 0 | 1,
  factor: number,
  delayMs = 0,
  nx = 0,
  ny = 0,
): void {
  const cell = cellEls[index];
  if (!cell) return;
  const dist = side === 0 ? 0 : SPLIT_DIST_PCT * factor;
  const tx = nx * dist;
  const ty = ny * dist;
  const rot = side * SPLIT_ROT_DEG * factor;
  const delay = settings.motionStyle === 'wave' ? Math.max(0, Math.round(delayMs)) : 0;
  const prevSide = lastCellSide[index] ?? 0;

  // «Парение»: разрезанные клетки тихонько покачиваются
  if (settings.motionStyle === 'float') {
    cell.classList.toggle('floating', side !== 0);
  } else if (cell.classList.contains('floating')) {
    cell.classList.remove('floating');
  }

  const key = `${tx.toFixed(2)}|${ty.toFixed(2)}|${rot.toFixed(2)}|${delay}`;
  if (lastCellVars[index] !== key) {
    lastCellVars[index] = key;
    cell.style.setProperty('--tx', `${tx.toFixed(2)}%`);
    cell.style.setProperty('--ty', `${ty.toFixed(2)}%`);
    cell.style.setProperty('--rot', `${rot.toFixed(2)}deg`);
    cell.style.setProperty('--split-delay', `${delay}ms`);
  }

  // «Пружинка»: клетка подпрыгивает, когда разрез впервые её отделяет
  if (!solved && settings.motionStyle === 'spring' && side !== 0 && side !== prevSide) {
    triggerCellBounce(cell, 0, true);
  }
  lastCellSide[index] = side;
}

/**
 * Пока линия ведётся, уже разрезанные клетки понемногу отходят от линии —
 * каждая в направлении от ближайшего участка разреза (перпендикулярно ему).
 * Поэтому вертикальный участок раздвигает клетки влево-вправо, горизонтальный —
 * вверх-вниз, а поворот раскрывает угол по диагонали. Клетки «впереди» кончика
 * линии остаются на месте.
 */
function updateLiveSplit(): void {
  if (!level || !cellEls.length) return;
  if (solved) return;

  if (invalidPath || currentPath.length < 2) {
    for (let i = 0; i < cellEls.length; i++) setCellSplit(i, 0, 1, 0, 0, 0);
    return;
  }

  const n = level.size;
  const tip = currentPath[currentPath.length - 1];
  const horizontal = cutOrientation === 'h';
  const progress = Math.max(0, Math.min(1, horizontal ? tip[0] / n : tip[1] / n));
  const factor = LIVE_SPLIT_MAX * (0.4 + 0.6 * progress);

  const sideA: Point[] = horizontal
    ? [...currentPath, [tip[0], 0], [0, 0]]
    : [...currentPath, [0, tip[1]], [0, 0]];
  const sideB: Point[] = horizontal
    ? [...currentPath, [tip[0], n], [0, n]]
    : [...currentPath, [n, tip[1]], [n, 0]];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const px = c + 0.5;
      const py = r + 0.5;
      let side: -1 | 0 | 1 = 0;
      if (pointInPolygon(px, py, sideA)) side = -1;
      else if (pointInPolygon(px, py, sideB)) side = 1;
      const idx = r * n + c;
      if (side === 0) {
        setCellSplit(idx, 0, factor, 0, 0, 0);
        continue;
      }
      const normal = nearestNormal(px, py, currentPath);
      const delay =
        settings.motionStyle === 'wave' ? (Math.abs(px - tip[0]) + Math.abs(py - tip[1])) * 18 : 0;
      setCellSplit(idx, side, factor, delay, normal.x, normal.y);
    }
  }
}

function renderLine(): void {
  const style = settings.lineStyle;
  const hasLine = currentPath.length >= 2;
  const isClassic = style === 'classic';
  svgEl.dataset.style = style;

  const lineGroup = svgEl.querySelector('.line-group') as SVGGElement | null;
  if (lineGroup) lineGroup.style.display = isClassic && hasLine ? 'inline' : 'none';
  segmentsLayer.style.display = isClassic ? 'none' : 'inline';

  if (isExtraLineStyle(style)) {
    segmentsLayer.style.display = 'none';
    tipHandle.style.display = 'none';
    svgEl.classList.toggle('invalid', invalidPath && !solved);
    svgEl.classList.toggle('success', solved);
    renderExtraLine(svgEl, style, currentPath, { solved, invalid: invalidPath && !solved });
    updateLiveSplit();
    updateControls();
    return;
  }
  clearExtraLine(svgEl);

  if (isClassic) {
    const pts = currentPath.map((p) => `${p[0]},${p[1]}`).join(' ');
    for (const el of [lineHalo, lineMain]) {
      if (hasLine) {
        el.setAttribute('points', pts);
        el.style.display = '';
      } else {
        el.style.display = 'none';
      }
    }
  } else {
    syncSegments(style as SegmentStyleId);
  }

  const tip = currentPath[currentPath.length - 1];
  const showHandle = hasLine && !solved && Boolean(tip);
  tipHandle.style.display = showHandle ? '' : 'none';
  if (tip) tipHandle.setAttribute('transform', `translate(${tip[0]} ${tip[1]})`);
  svgEl.classList.toggle('invalid', invalidPath && !solved);
  svgEl.classList.toggle('success', solved);
  updateLiveSplit();
  updateControls();
}

// ---------- Pointer handling ----------
function eventToGrid(ev: PointerEvent): { gx: number; gy: number } {
  const rect = wrapEl.getBoundingClientRect();
  const n = level.size;
  return {
    gx: ((ev.clientX - rect.left) / rect.width) * n,
    gy: ((ev.clientY - rect.top) / rect.height) * n,
  };
}

function isEndPoint(p: Point): boolean {
  return p[0] === level.end[0] && p[1] === level.end[1];
}

function isBoundary(p: Point): boolean {
  const n = level.size;
  return p[0] === 0 || p[0] === n || p[1] === 0 || p[1] === n;
}

function onPointerDown(ev: PointerEvent): void {
  if (solved || !level) return;
  if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
  const { gx, gy } = eventToGrid(ev);
  const start = level.start;
  const tip = currentPath[currentPath.length - 1];
  const distStart = Math.hypot(gx - start[0], gy - start[1]);
  const distTip = tip ? Math.hypot(gx - tip[0], gy - tip[1]) : Infinity;

  const nearStart = distStart <= 0.58;
  const canResume = currentPath.length >= 2 && distTip <= 0.58;

  if (!nearStart && !canResume) return;

  ev.preventDefault();
  activePointerId = ev.pointerId;
  try {
    wrapEl.setPointerCapture(ev.pointerId);
  } catch {
    // ignore
  }
  drawing = true;
  ensureClockStarted();
  sound.unlock();

  if (nearStart) {
    currentPath = [[start[0], start[1]]];
    invalidPath = false;
    svgEl.classList.remove('invalid');
    setStatus(DEFAULT_STATUS, '');
    sound.start();
  }
  renderLine();
}

function applyStepTo(tx: number, ty: number): boolean {
  // двигаем «змейку» по решётке к целевому узлу, пока не дойдём или не упрёмся
  let changed = false;
  for (let guard = 0; guard < 100; guard++) {
    const last = currentPath[currentPath.length - 1];
    if (!last) break;
    if (last[0] === tx && last[1] === ty) break;
    const dx = tx - last[0];
    const dy = ty - last[1];
    let nx = last[0];
    let ny = last[1];
    if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) nx += Math.sign(dx);
    else if (dy !== 0) ny += Math.sign(dy);
    else if (dx !== 0) nx += Math.sign(dx);

    const candidate: Point = [nx, ny];
    let existingIndex = -1;
    for (let i = 0; i < currentPath.length; i++) {
      if (currentPath[i][0] === nx && currentPath[i][1] === ny) {
        existingIndex = i;
        break;
      }
    }
    if (existingIndex !== -1) {
      if (existingIndex === currentPath.length - 2) {
        currentPath.pop();
        changed = true;
        continue;
      }
      break; // пересекать или заходить на дальнюю часть линии нельзя
    }
    if (isBoundary(candidate) && !isEndPoint(candidate)) break;
    if (currentPath.length >= 2 && currentPath.some((p) => samePoint(p, candidate))) break;

    currentPath.push(candidate);
    changed = true;
    if (isEndPoint(candidate)) break;
  }
  return changed;
}

function afterPathChanged(): void {
  const wasInvalid = invalidPath;
  invalidPath = false;
  svgEl.classList.remove('invalid');
  const tip = currentPath[currentPath.length - 1];
  if (tip && isEndPoint(tip)) {
    const validation = validateCut(level, currentPath);
    if (validation.valid) {
      onSolved(validation);
      return;
    }
    invalidPath = true;
    svgEl.classList.add('invalid');
    setStatus(mismatchText(level, validation), 'error');
    if (!wasInvalid) sound.invalid();
  } else {
    setStatus(DEFAULT_STATUS, '');
  }
  renderLine();
}

function onPointerMove(ev: PointerEvent): void {
  if (!drawing || solved || ev.pointerId !== activePointerId) return;
  const n = level.size;
  const { gx, gy } = eventToGrid(ev);
  if (gx < -0.75 || gx > n + 0.75 || gy < -0.75 || gy > n + 0.75) return;
  const tx = Math.min(n, Math.max(0, Math.round(gx)));
  const ty = Math.min(n, Math.max(0, Math.round(gy)));
  const beforeLen = currentPath.length;
  const changed = applyStepTo(tx, ty);
  if (changed) {
    const afterLen = currentPath.length;
    if (afterLen > beforeLen) {
      for (let i = beforeLen - 1; i < afterLen - 1; i++) {
        sound.step(i, (i - (beforeLen - 1)) * 45);
      }
    } else if (afterLen < beforeLen) {
      sound.back();
    }
    afterPathChanged();
  }
}

function onPointerEnd(ev: PointerEvent): void {
  if (ev.pointerId !== activePointerId) return;
  drawing = false;
  activePointerId = null;
  try {
    if (wrapEl.hasPointerCapture(ev.pointerId)) wrapEl.releasePointerCapture(ev.pointerId);
  } catch {
    // ignore
  }
}

// ---------- Actions ----------
function onUndo(): void {
  if (solved || currentPath.length <= 1) return;
  currentPath.pop();
  invalidPath = false;
  sound.back();
  afterPathChanged();
}

function onReset(): void {
  if (solved) return;
  if (currentPath.length > 0) sound.reset();
  currentPath = [];
  invalidPath = false;
  afterPathChanged();
}

function onHint(): void {
  if (solved) return;
  ensureClockStarted();
  const next = withHint(level, currentPath);
  if (next.length === currentPath.length) return;
  currentPath = next;
  hintsUsed++;
  invalidPath = false;
  svgEl.classList.remove('invalid');
  const tip = currentPath[currentPath.length - 1];
  if (tip && isEndPoint(tip)) {
    const validation = validateCut(level, currentPath);
    if (validation.valid) {
      onSolved(validation);
      return;
    }
  }
  sound.hint();
  setStatus('Подсказка: добавлен один отрезок', 'hint');
  renderLine();
}

function saveResult(levelData: Level, result: { timeMs: number; hints: number; stars: number }): void {
  const key = String(levelData.id);
  const prev = progress.completed[key];
  const better =
    !prev ||
    result.stars > prev.stars ||
    (result.stars === prev.stars && result.timeMs < prev.timeMs) ||
    (result.stars === prev.stars && result.timeMs === prev.timeMs && result.hints < prev.hints);
  if (better) {
    progress.completed[key] = result;
    saveProgress(progress);
  }
}

function onSolved(validation: CutValidation): void {
  solved = true;
  drawing = false;
  invalidPath = false;
  stopClock();
  sound.success();
  svgEl.classList.remove('invalid');
  svgEl.classList.add('success');
  const start = level.start;
  const isWave = settings.motionStyle === 'wave';
  const isSpring = settings.motionStyle === 'spring';
  if (isSpring) {
    for (const cell of cellEls) cell.classList.remove('bounce');
    void boardEl.offsetWidth;
  }
  for (let i = 0; i < cellEls.length; i++) {
    const isLeft = validation.side[i] === 0;
    const cell = cellEls[i];
    cell.classList.add(isLeft ? 'side-0' : 'side-1');
    const r = Math.floor(i / level.size);
    const c = i % level.size;
    const distFromStart = Math.abs(c + 0.5 - start[0]) + Math.abs(r + 0.5 - start[1]);
    const delay = isWave ? distFromStart * 40 : 0;
    const normal = nearestNormal(c + 0.5, r + 0.5, currentPath);
    setCellSplit(i, isLeft ? -1 : 1, 1, delay, normal.x, normal.y);
    if (isSpring) {
      // пружинистая волна: клетки подпрыгивают по очереди от старта
      triggerCellBounce(cell, distFromStart * 24, false);
    }
  }
  wrapEl.classList.add('solved');
  setStatus('Поровну! Отличный разрез', 'success');
  renderLine();

  const timeMs = elapsedMs;
  const hints = hintsUsed;
  const stars = starsForResult(hints);
  saveResult(level, { timeMs, hints, stars });

  const levelId = level.id;
  resultTimeout = window.setTimeout(() => {
    if (currentLevel && currentLevel.id === levelId && solved) {
      showResultModal(level, timeMs, hints, stars);
    }
  }, 950);
}

// ---------- Modals ----------
function hideOverlay(): void {
  overlayRoot.innerHTML = '';
}

function showOverlay(html: string): void {
  overlayRoot.innerHTML = `<div class="overlay">${html}</div>`;
}

function ideaCards(items: IdeaItem[]): string {
  return items
    .map(
      (it) => `<article class="idea-card${it.top ? ' top' : ''}">
        ${it.top ? `<span class="idea-top">ТОП-${it.top}</span>` : ''}
        <b>${it.title}</b>
        <p>${it.text}</p>
      </article>`,
    )
    .join('');
}

function showIdeasModal(): void {
  showOverlay(`
    <div class="modal ideas-modal">
      <div class="modal-head">
        <div>
          <h2 class="modal-title left">Банк идей</h2>
          <div class="modal-sub left">${KILLER_IDEAS.length} киллер-фич · ${GAME_IDEAS.length} идей новых игр</div>
        </div>
        <button class="icon-btn" id="btnIdeasClose" aria-label="Закрыть">${ICON.close}</button>
      </div>
      <section class="ideas-section">
        <h3>Киллер-фичи <span>что добавить в «Пополам»</span></h3>
        <div class="ideas-list">${ideaCards(KILLER_IDEAS)}</div>
      </section>
      <section class="ideas-section">
        <h3>Новые игры <span>на том же каркасе</span></h3>
        <div class="ideas-list">${ideaCards(GAME_IDEAS)}</div>
      </section>
    </div>`);
  $('#btnIdeasClose').onclick = () => hideOverlay();
  const ov = overlayRoot.querySelector('.overlay');
  if (ov) {
    ov.addEventListener('pointerdown', (ev) => {
      if (ev.target === ov) hideOverlay();
    });
  }
}

function starsMarkup(stars: number): string {
  return Array.from({ length: 3 }, (_, i) => `<span class="star ${i < stars ? 'on' : ''}">${ICON.star}</span>`).join('');
}

function showResultModal(levelData: Level, timeMs: number, hints: number, stars: number): void {
  const isLast = currentIndex >= LEVELS.length - 1;
  showOverlay(`
    <div class="modal result-modal">
      <div class="result-badge">${ICON.check}</div>
      <h2 class="modal-title">Поровну!</h2>
      <div class="modal-sub">Уровень ${levelData.id} · ${levelData.size}×${levelData.size}</div>
      <div class="result-stars">${starsMarkup(stars)}</div>
      <div class="result-stats">
        <div class="rstat"><b>${formatTime(timeMs)}</b><span>время</span></div>
        <div class="rstat"><b>${hints}</b><span>подсказок</span></div>
        <div class="rstat"><b>${stars}</b><span>звезды</span></div>
      </div>
      <button class="btn btn-primary btn-with-ico" id="btnNext">
        ${isLast ? 'К уровням' : 'Следующий уровень'}${ICON.play}
      </button>
      <div class="modal-links">
        <button class="link-btn" id="btnReplay">Ещё раз</button>
        <span class="dot-sep">·</span>
        <button class="link-btn" id="btnModalLevels">Все уровни</button>
      </div>
    </div>`);

  $('#btnNext').onclick = () => {
    hideOverlay();
    if (isLast) {
      renderHome();
      showLevelsModal();
    } else {
      startLevel(currentIndex + 1);
    }
  };
  $('#btnReplay').onclick = () => {
    hideOverlay();
    startLevel(currentIndex);
  };
  $('#btnModalLevels').onclick = () => {
    hideOverlay();
    renderHome();
    showLevelsModal();
  };
}

function showLevelsModal(): void {
  const done = completedCount();
  const items = LEVELS.map((lvl, i) => {
    const result = progress.completed[String(lvl.id)];
    const unlocked = isUnlocked(i);
    const classes = ['level-btn'];
    if (result) classes.push('completed');
    if (!unlocked) classes.push('locked');
    if (currentLevel && lvl.id === currentLevel.id) classes.push('current');
    const inner = unlocked
      ? `<span class="lvl-num">${lvl.id}</span><span class="lvl-sub">${lvl.size}×${lvl.size}</span>${
          result ? `<span class="lvl-stars">${'★'.repeat(result.stars)}</span>` : ''
        }`
      : `<span class="lvl-lock">${ICON.lock}</span><span class="lvl-sub">${lvl.size}×${lvl.size}</span>`;
    return `<button class="${classes.join(' ')}" data-level="${i}" ${unlocked ? '' : 'aria-disabled="true"'}>${inner}</button>`;
  }).join('');

  showOverlay(`
    <div class="modal levels-modal">
      <div class="modal-head">
        <div>
          <h2 class="modal-title left">Уровни</h2>
          <div class="modal-sub left">Пройдено ${done} из ${LEVELS.length}</div>
        </div>
        <button class="icon-btn" id="btnCloseLevels" aria-label="Закрыть">${ICON.close}</button>
      </div>
      <div class="levels-grid">${items}</div>
      <button class="link-btn demo-link" id="btnDemoUnlock">${
        progress.demoUnlockAll ? 'Вернуть обычную блокировку' : 'Демо-режим: открыть все уровни'
      }</button>
    </div>`);

  $('#btnCloseLevels').onclick = () => hideOverlay();
  overlayRoot.querySelector('.overlay')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) hideOverlay();
  });

  overlayRoot.querySelectorAll<HTMLButtonElement>('.level-btn').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.level);
      if (!isUnlocked(idx)) {
        showToast('Сначала пройди предыдущий уровень', 'info');
        return;
      }
      hideOverlay();
      startLevel(idx);
    };
  });

  $('#btnDemoUnlock').onclick = () => {
    progress.demoUnlockAll = !progress.demoUnlockAll;
    saveProgress(progress);
    showLevelsModal();
    showToast(progress.demoUnlockAll ? 'Все уровни открыты для теста' : 'Обычная блокировка включена', 'info');
  };
}

// ---------- Boot ----------
document.addEventListener(
  'click',
  (ev) => {
    const target = ev.target as Element | null;
    const btn = target?.closest('button') as HTMLButtonElement | null;
    if (!btn || btn.disabled) return;
    sound.unlock();
    if (settings.sound) sound.click();
  },
  true,
);

applyDesignStyle();
applyMotionStyle();
renderHome();
