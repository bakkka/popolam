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
import './themes/cosmos.css';
import './themes/steam.css';
import './themes/origami.css';
import './themes/winter.css';
import './themes/artdeco.css';
import './themes/arcade.css';
import './themes/neon.css';
import './themes/seabreeze.css';
import './themes/collage.css';
import './themes/confection.css';
import './collection.css';
import './new-lines.css';
import levelsJson from './data/levels.json';
import type { ColorKey, CutValidation, Level, LevelsFile, Point, Progress } from './game/types';
import { colorInfo } from './game/colors';
import {
  formatTime,
  mismatchText,
  plural,
  samePoint,
  starsForResult,
  validateCut,
  withHint,
} from './game/board';
import { loadProgress, saveProgress } from './game/storage';
import {
  DESIGN_STYLES,
  LINE_STYLES,
  SEGMENT_STYLES,
  loadSettings,
  saveSettings,
  type DesignStyleId,
  type LineStyleId,
  type SegmentStyleId,
} from './game/settings';
import { sound } from './game/audio';
import { clearExtraLine, isExtraLineStyle, renderExtraLine } from './game/lines-extra';
import { clearNewLine, isNewLineStyle, renderNewLine } from './game/new-lines';
import {
  LINE_UNLOCKS,
  STYLE_UNLOCKS,
  describeUnlock,
  getUnlockStats,
  isDesignUnlocked,
  isLineUnlocked,
  isRuleMet,
  type UnlockRule,
  type UnlockStats,
} from './game/unlocks';

const DATA = levelsJson as unknown as LevelsFile;
const LEVELS: Level[] = DATA.levels;
const COLOR_ORDER: ColorKey[] = ['R', 'Y', 'T', 'B'];
/** Палитра кубиков в герое главного экрана под выбранный дизайн. */
const HERO_PALETTES: Record<DesignStyleId, Record<ColorKey, string>> = {
  classic: { Y: '#f2b94c', R: '#ee6b5c', T: '#3f98a4', B: '#4f75c4' },
  clay: { Y: '#f6c552', R: '#ec8a6e', T: '#5fc1b3', B: '#7e97db' },
  sumi: { Y: '#e2b454', R: '#dc6d55', T: '#72b09c', B: '#6984b3' },
  herbarium: { Y: '#e9bd58', R: '#d97763', T: '#7fb3a0', B: '#768ebc' },
  bauhaus: { Y: '#f2b705', R: '#e33a24', T: '#1d8e86', B: '#2b4fbe' },
  crystals: { Y: '#f4bd41', R: '#e85f76', T: '#34c6a8', B: '#7180f4' },
  knit: { Y: '#efbf5b', R: '#df8069', T: '#7cb8ae', B: '#879fd1' },
  aquarium: { Y: '#ffd569', R: '#ff917c', T: '#5fe9d2', B: '#9b8cf8' },
  blueprint: { Y: '#ffd45c', R: '#ff887a', T: '#6bf2dd', B: '#9ab6ff' },
  toy: { Y: '#f8cb5e', R: '#f0826a', T: '#72c2b0', B: '#85a8e6' },
  graffiti: { Y: '#e8f74a', R: '#ff539c', T: '#4be9dc', B: '#a07bff' },
  cosmos: { Y: '#ffd166', R: '#ff5d8f', T: '#39d9c8', B: '#8b7bff' },
  steam: { Y: '#e9a93a', R: '#c8563a', T: '#2f9a8d', B: '#3f6aa6' },
  origami: { Y: '#f0c05a', R: '#e2604a', T: '#5fa894', B: '#5168a8' },
  winter: { Y: '#ffd166', R: '#e2546b', T: '#4fc6d6', B: '#6c8fe0' },
  artdeco: { Y: '#d9a441', R: '#b03552', T: '#1f8069', B: '#2f5596' },
  arcade: { Y: '#ffd93d', R: '#ff5a5f', T: '#2ee6a6', B: '#4d8dff' },
  neon: { Y: '#d4ff3a', R: '#ff3cac', T: '#00e5ff', B: '#9a6bff' },
  seabreeze: { Y: '#f8c650', R: '#f0705f', T: '#2bb3bf', B: '#2f66b0' },
  collage: { Y: '#f0b545', R: '#e8564a', T: '#2f9e98', B: '#4166b4' },
  confection: { Y: '#ffd166', R: '#ff6f91', T: '#4fd1c5', B: '#8fb8ff' },
};
const SVG_NS = 'http://www.w3.org/2000/svg';

let progress: Progress = loadProgress();
let settings = loadSettings();
sound.enabled = settings.sound;
normalizeSettingsToUnlocked();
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
  palette: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3a9 9 0 100 18c1.4 0 2.2-.8 2.2-1.9 0-.5-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 004-4C21 6.5 17 3 12 3z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="7.5" cy="11" r="1.3" fill="currentColor"/><circle cx="10" cy="7.5" r="1.3" fill="currentColor"/><circle cx="14.5" cy="7.5" r="1.3" fill="currentColor"/></svg>`,
  test: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 3h6M10 3v6.2L4.8 18a2 2 0 001.7 3h11a2 2 0 001.7-3L14 9.2V3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 15h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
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
  const palette = HERO_PALETTES[settings.designStyle] ?? HERO_PALETTES.classic;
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
      const fill = palette[lvl.rows[r][c] as ColorKey] ?? info.hex;
      const x = offset + c * pitch;
      const y = offset + r * pitch;
      const rect =
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="12" fill="${fill}"/>` +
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
  // В игре один фиксированный плавный режим анимации.
  document.documentElement.dataset.motion = 'soft';
}

function applyDesignStyle(): void {
  document.documentElement.dataset.design = settings.designStyle;
}

/** Если сохранён заблокированный стиль/линия — откатываем на стартовый доступный. */
function normalizeSettingsToUnlocked(): void {
  const stats = getUnlockStats(progress);
  let changed = false;
  if (!isDesignUnlocked(settings.designStyle, stats)) {
    settings.designStyle = 'classic';
    changed = true;
  }
  if (!isLineUnlocked(settings.lineStyle, stats)) {
    settings.lineStyle = 'ribbon';
    changed = true;
  }
  if (changed) saveSettings(settings);
}

/** Тестовый режим: все уровни, стили и линии открыты, прогресс не подменяется. */
function setTestMode(on: boolean): void {
  progress.demoUnlockAll = on;
  saveProgress(progress);
  if (!on) {
    normalizeSettingsToUnlocked();
    applyDesignStyle();
  }
}

interface RewardCandidate {
  kind: 'style' | 'line';
  id: DesignStyleId | LineStyleId;
  name: string;
  rule: UnlockRule;
}

function rewardWeight(rule: UnlockRule): number {
  if (rule.type === 'level') return rule.level;
  if (rule.type === 'noHintLevels') return 100;
  return 101;
}

function allRewardCandidates(): RewardCandidate[] {
  return [
    ...DESIGN_STYLES.map((d) => ({
      kind: 'style' as const,
      id: d.id,
      name: d.name,
      rule: STYLE_UNLOCKS[d.id],
    })),
    ...LINE_STYLES.map((s) => ({
      kind: 'line' as const,
      id: s.id,
      name: s.name,
      rule: LINE_UNLOCKS[s.id],
    })),
  ];
}

function nextUnlockData(stats: UnlockStats): RewardCandidate | null {
  const unmet = allRewardCandidates().filter((c) => !isRuleMet(c.rule, stats));
  unmet.sort((a, b) => rewardWeight(a.rule) - rewardWeight(b.rule));
  return unmet[0] ?? null;
}

function renderHome(): void {
  stopClock();
  currentLevel = null;
  document.title = 'Пополам';
  const done = completedCount();
  const pct = Math.round((done / LEVELS.length) * 100);
  const nextIdx = nextLevelIndex();
  const nextLevel = LEVELS[nextIdx];
  const stats = getUnlockStats(progress);
  const stylesOpen = DESIGN_STYLES.filter((d) => isDesignUnlocked(d.id, stats)).length;
  const linesOpen = LINE_STYLES.filter((s) => isLineUnlocked(s.id, stats)).length;
  const nextReward = nextUnlockData(stats);
  const nextRewardText = nextReward
    ? `${nextReward.kind === 'style' ? 'Стиль' : 'Линия'} «${nextReward.name}» — ${describeUnlock(nextReward.rule, stats)}`
    : 'Все стили и линии открыты';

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

        <div class="home-collection-row">
          <button class="lab-card collection-card" id="btnCollection" aria-label="Стили и линии">
            <span class="collection-icon" aria-hidden="true">${ICON.palette}</span>
            <span class="collection-copy">
              <b>Стили и линии</b>
              <small>Открыто ${stylesOpen} из ${DESIGN_STYLES.length} стилей · ${linesOpen} из ${LINE_STYLES.length} линий</small>
              <small class="collection-next">${nextRewardText}</small>
            </span>
            <span class="collection-arrow" aria-hidden="true">→</span>
          </button>
          <button class="sound-toggle collection-sound ${settings.sound ? 'on' : ''}" id="btnSound" aria-pressed="${settings.sound}" aria-label="${settings.sound ? 'Выключить звук' : 'Включить звук'}" title="${settings.sound ? 'Звук включён' : 'Звук выключен'}">
            ${settings.sound ? ICON.soundOn : ICON.soundOff}
          </button>
        </div>

        ${
          progress.demoUnlockAll
            ? `<button type="button" class="test-mode-chip" id="btnTestOff" aria-label="Тестовый режим включён. Выйти">
                <span class="test-mode-dot" aria-hidden="true"></span>
                <span>Тестовый режим: всё открыто</span>
                <b>Выйти</b>
              </button>`
            : ''
        }
      </main>

      <footer class="home-foot"><span>Пополам · офлайн</span></footer>
    </div>`;

  $('#btnPlay').onclick = () => startLevel(nextIdx);
  $('#btnLevels').onclick = () => showLevelsModal();
  $('#btnAllLevels').onclick = () => showLevelsModal();
  $('#btnCollection').onclick = () => showCollectionModal('styles');

  const testOff = document.getElementById('btnTestOff');
  if (testOff) {
    testOff.onclick = () => {
      setTestMode(false);
      renderHome();
      showToast('Тестовый режим выключен', 'info');
    };
  }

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
let cellUnitW = 1;
let cellUnitH = 1;
const SPLIT_DIST_PCT = 30;
const SPLIT_ROT_DEG = 2.4;
const LIVE_SPLIT_MAX = 0.98;
/** После победы каждая половина стягивается к своему центру тяжести внутри своей области. */
const SOLVED_COMPRESS = 0.18;
const SOLVED_GAP = 0.025;
const PLATE_MARGIN = 0.085;
const PLATE_GAP = 0.06;
const PLATE_BORDER = 0.03;
const PLATE_RADIUS = 0.24;
/** Приблизительная видимая полуширина штриха линии в клетках — для зазора от кубиков. */
const LINE_HALF_WIDTH: Record<LineStyleId, number> = {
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
let statusEl: HTMLElement;
let timerEl: HTMLElement;
let level: Level;

const DEFAULT_STATUS = 'Веди линию от любой засечки к другой';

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
  if (kind !== 'error') highlightMismatchColors([]);
}

/** Подсвечивает на панели цветов плитки, по которым разрез не поровну. */
function highlightMismatchColors(colors: string[]): void {
  const bad = new Set(colors.map((c) => c.toLowerCase()));
  const row = document.querySelector<HTMLElement>('.set-row');
  if (row) row.classList.toggle('has-mismatch', bad.size > 0);
  document.querySelectorAll<HTMLElement>('.set-row .set-tile').forEach((tile) => {
    tile.classList.toggle('mismatch', bad.has(tile.dataset.color ?? ''));
  });
}

// ---------- Game markup ----------
function colorTotal(levelData: Level): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of levelData.rows) {
    for (const ch of row) totals[ch] = (totals[ch] ?? 0) + 1;
  }
  return totals;
}

function panelMarkup(levelData: Level): string {
  const totals = colorTotal(levelData);
  const order = COLOR_ORDER.filter((c) => levelData.colors.includes(c));
  const items = order.map((ch) => {
    const info = colorInfo(ch);
    return { ch, info, half: Math.floor((totals[ch] ?? 0) / 2) };
  });

  return `<section class="color-panel panel-set" aria-label="Поровну в каждой половине">
      <div class="set-row">
        ${items
          .map(
            (it) =>
              `<div class="set-tile c-${it.ch.toLowerCase()}" data-color="${it.ch.toLowerCase()}" style="--c:${it.info.hex}"><b>${it.half}</b></div>`,
          )
          .join('')}
      </div>
    </section>`;
}

function cutLayerMarkup(levelData: Level): string {
  const [sx, sy] = levelData.start;
  const [ex, ey] = levelData.end;
  return `
    <g class="markers">
      <circle class="notch-end" cx="${sx}" cy="${sy}" r="0.23"/>
      <circle class="notch-end-dot" cx="${sx}" cy="${sy}" r="0.055"/>
      <circle class="notch-end" cx="${ex}" cy="${ey}" r="0.23"/>
      <circle class="notch-end-dot" cx="${ex}" cy="${ey}" r="0.055"/>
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
  svgEl.style.zIndex = '3';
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
      cell.dataset.color = ch.toLowerCase();
      cellEls.push(cell);
      frag.appendChild(cell);
    }
  }
  boardEl.appendChild(frag);
  lastCellVars = new Array(cellEls.length).fill('');
  // реальный размер клетки в единицах сетки (темы меняют отступы/скругления)
  const wr = wrapEl.getBoundingClientRect();
  const cr = cellEls[0]?.getBoundingClientRect();
  cellUnitW = wr.width > 10 && cr ? (cr.width / wr.width) * n : 0.82;
  cellUnitH = wr.height > 10 && cr ? (cr.height / wr.height) * n : cellUnitW;

  const boardCard = wrapEl.closest('.board-card') as HTMLElement | null;
  (boardCard ?? wrapEl).addEventListener('pointerdown', onPointerDown);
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

let renderQueued = false;

/** Отрисовка линии не чаще одного раза за кадр — плавнее и меньше нагрузки. */
function scheduleRenderLine(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    if (level && svgEl && svgEl.isConnected) renderLine();
  });
}

// ---------- Живое разъединение клеток ----------
/**
 * Ближайший к клетке участок разреза: единичная нормаль от линии к клетке
 * и сторона (знак) относительно направления линии.
 */
function nearestCut(px: number, py: number, path: Point[]): { x: number; y: number; side: -1 | 1 } {
  let bestD2 = Infinity;
  let qx = 0;
  let qy = 0;
  let svx = 0;
  let svy = 0;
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
      svx = vx;
      svy = vy;
    }
  }
  const dx = px - qx;
  const dy = py - qy;
  const dist = Math.hypot(dx, dy);
  const cross = svx * dy - svy * dx;
  if (dist < 1e-6) return { x: 0, y: 0, side: 1 };
  return { x: dx / dist, y: dy / dist, side: cross >= 0 ? 1 : -1 };
}

function pathLength(path: Point[]): number {
  let len = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    len += Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
  }
  return len;
}

interface CutSegmentBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function cutSegmentBoxes(path: Point[]): CutSegmentBox[] {
  const out: CutSegmentBox[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    out.push({
      minX: Math.min(a[0], b[0]),
      maxX: Math.max(a[0], b[0]),
      minY: Math.min(a[1], b[1]),
      maxY: Math.max(a[1], b[1]),
    });
  }
  return out;
}

/**
 * Подбирает сдвиг клетки без уменьшения размера так, чтобы она не пересекала ни один
 * участок линии. Сначала пробует отойти от ближайшего участка по нормали; если мешает
 * другой участок (зигзаг/коридор), ищет ближайшее свободное направление вбок/вдоль
 * коридора (в пределах ±90° от нормали). Уменьшение — только крайний запасной вариант.
 */
function placeCell(
  cx: number,
  cy: number,
  nx: number,
  ny: number,
  distPct: number,
  rotDeg: number,
  segments: CutSegmentBox[],
): { nx: number; ny: number; frac: number; scale: number } {
  if (distPct <= 0 || segments.length === 0) return { nx, ny, frac: 1, scale: 1 };
  const unit = (cellUnitW + cellUnitH) / 2;
  const maxT = (distPct / 100) * unit;
  const rot = (Math.abs(rotDeg) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rot));
  const sin = Math.abs(Math.sin(rot));
  const clearance = (LINE_HALF_WIDTH[settings.lineStyle] ?? 0.15) + 0.014;
  const steps = Math.max(24, Math.ceil((maxT * 1.3) / 0.012));
  const hw = cellUnitW / 2;
  const hh = cellUnitH / 2;

  const isClear = (x: number, y: number, ex: number, ey: number): boolean => {
    for (let i = 0; i < segments.length; i++) {
      const g = segments[i];
      if (
        x + ex > g.minX - clearance &&
        x - ex < g.maxX + clearance &&
        y + ey > g.minY - clearance &&
        y - ey < g.maxY + clearance
      ) {
        return false;
      }
    }
    return true;
  };

  const baseAngle = Math.atan2(ny, nx);
  const dirs: Array<{ dx: number; dy: number; dot: number }> = [{ dx: nx, dy: ny, dot: 1 }];
  for (let i = 1; i <= 6; i++) {
    const angle = i * 15 * (Math.PI / 180);
    const dot = Math.cos(angle);
    const a1 = baseAngle + angle;
    const a2 = baseAngle - angle;
    dirs.push({ dx: Math.cos(a1), dy: Math.sin(a1), dot });
    dirs.push({ dx: Math.cos(a2), dy: Math.sin(a2), dot });
  }

  const tryAtScale = (scale: number) => {
    const ex = (hw * cos + hh * sin) * scale;
    const ey = (hw * sin + hh * cos) * scale;
    let best: { nx: number; ny: number; frac: number; score: number } | null = null;
    for (let d = 0; d < dirs.length; d++) {
      const dir = dirs[d];
      // если по нормали не пускает другой участок линии, вбок можно отойти чуть дальше
      const reach = maxT * (d === 0 ? 1 : 1.3);
      for (let k = steps; k >= 1; k--) {
        const frac = k / steps;
        const t = reach * frac;
        if (isClear(cx + dir.dx * t, cy + dir.dy * t, ex, ey)) {
          const distFactor = Math.min(1, t / maxT);
          const score = distFactor * (0.55 + 0.45 * dir.dot);
          if (!best || score > best.score + 0.015) {
            best = { nx: dir.dx, ny: dir.dy, frac: t / maxT, score };
          }
          break;
        }
      }
      // по нормали свободно на полную величину — это идеальный вариант
      if (d === 0 && best && best.frac >= 0.999) return best;
    }
    return best;
  };

  // 1) Полный размер клетки: ищем лучшее свободное направление
  const full = tryAtScale(1);
  if (full) return { nx: full.nx, ny: full.ny, frac: full.frac, scale: 1 };

  // 2) Крайний случай (клетка со всех сторон зажата линией) — аккуратно уменьшаем
  for (let s = 1; s <= 24; s++) {
    const scale = 1 - s * 0.02;
    const found = tryAtScale(scale);
    if (found) return { nx: found.nx, ny: found.ny, frac: found.frac, scale };
  }
  return { nx, ny, frac: 0, scale: 0.52 };
}

function setCellSplit(
  index: number,
  side: -1 | 0 | 1,
  factor: number,
  _delayMs = 0,
  nx = 0,
  ny = 0,
  scale = 1,
  moveFrac = 1,
): void {
  const cell = cellEls[index];
  if (!cell) return;
  const spread = SPLIT_DIST_PCT;
  const dist = side === 0 ? 0 : spread * factor * moveFrac;
  const tx = nx * dist;
  const ty = ny * dist;
  const rot = side * SPLIT_ROT_DEG * factor;
  const cellScale = side === 0 ? 1 : scale;

  const key = `${tx.toFixed(2)}|${ty.toFixed(2)}|${rot.toFixed(2)}|${cellScale.toFixed(3)}`;
  if (lastCellVars[index] !== key) {
    lastCellVars[index] = key;
    cell.style.setProperty('--tx', `${tx.toFixed(2)}%`);
    cell.style.setProperty('--ty', `${ty.toFixed(2)}%`);
    cell.style.setProperty('--rot', `${rot.toFixed(2)}deg`);
    cell.style.setProperty('--cell-scale', `${cellScale.toFixed(3)}`);
    cell.style.setProperty('--split-delay', '0ms');
  }
}

function setCellFinal(index: number, txPct: number, tyPct: number, rotDeg: number, scale: number): void {
  const cell = cellEls[index];
  if (!cell) return;
  const key = `${txPct.toFixed(2)}|${tyPct.toFixed(2)}|${rotDeg.toFixed(2)}|${scale.toFixed(3)}`;
  if (lastCellVars[index] !== key) {
    lastCellVars[index] = key;
    cell.style.setProperty('--tx', `${txPct.toFixed(2)}%`);
    cell.style.setProperty('--ty', `${tyPct.toFixed(2)}%`);
    cell.style.setProperty('--rot', `${rotDeg.toFixed(2)}deg`);
    cell.style.setProperty('--cell-scale', `${scale.toFixed(3)}`);
    cell.style.setProperty('--split-delay', '0ms');
  }
}

interface SolvedCell {
  index: number;
  r: number;
  c: number;
  side: 0 | 1;
  cx: number;
  cy: number;
  rotDeg: number;
  scale: number;
  /** Финальная позиция центра клетки в координатах сетки. */
  x: number;
  y: number;
}

/**
 * После победы клетки каждой половины стягиваются к её центру тяжести (не более
 * чем на SOLVED_COMPRESS по пути к центроиду), оставаясь на своей стороне линии.
 * Сдвиг каждой клетки ограничивается зазором от линии и от других клеток.
 */
function computeSolvedCells(validation: CutValidation, segs: CutSegmentBox[]): SolvedCell[] {
  const n = level.size;
  const total = n * n;
  const cells: SolvedCell[] = [];
  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / n);
    const c = i % n;
    cells.push({
      index: i,
      r,
      c,
      side: validation.side[i] === 0 ? 0 : 1,
      cx: c + 0.5,
      cy: r + 0.5,
      rotDeg: 0,
      scale: 1,
      x: c + 0.5,
      y: r + 0.5,
    });
  }

  const centroids: Array<{ x: number; y: number }> = [0, 1].map((side) => {
    const group = cells.filter((cell) => cell.side === side);
    const cnt = Math.max(1, group.length);
    return {
      x: group.reduce((sum, cell) => sum + cell.cx, 0) / cnt,
      y: group.reduce((sum, cell) => sum + cell.cy, 0) / cnt,
    };
  });

  const scale = Math.max(
    0.84,
    Math.min(1, (1 - SOLVED_COMPRESS - 0.035) / Math.max(cellUnitW, cellUnitH)),
  );
  for (const cell of cells) cell.scale = scale;
  const hw = (cellUnitW * scale) / 2;
  const hh = (cellUnitH * scale) / 2;
  const clearance = PLATE_GAP + PLATE_BORDER - 0.004;

  const lineClear = (x: number, y: number): boolean => {
    for (const seg of segs) {
      if (
        x + hw > seg.minX - clearance &&
        x - hw < seg.maxX + clearance &&
        y + hh > seg.minY - clearance &&
        y - hh < seg.maxY + clearance
      ) {
        return false;
      }
    }
    return true;
  };
  const separated = (x: number, y: number, other: SolvedCell): boolean =>
    Math.abs(other.x - x) >= hw * 2 + SOLVED_GAP || Math.abs(other.y - y) >= hh * 2 + SOLVED_GAP;
  const canPlace = (cell: SolvedCell, x: number, y: number): boolean => {
    if (!lineClear(x, y)) return false;
    for (const other of cells) {
      if (other.index === cell.index) continue;
      if (!separated(x, y, other)) return false;
    }
    return true;
  };

  const order = [...cells].sort((a, b) => {
    const da = Math.hypot(a.cx - centroids[a.side].x, a.cy - centroids[a.side].y);
    const db = Math.hypot(b.cx - centroids[b.side].x, b.cy - centroids[b.side].y);
    return da - db || a.index - b.index;
  });

  const moveCellToward = (cell: SolvedCell, tx: number, ty: number): void => {
    const sx = cell.x;
    const sy = cell.y;
    if (canPlace(cell, tx, ty)) {
      cell.x = tx;
      cell.y = ty;
      return;
    }
    if (!canPlace(cell, sx, sy)) return;
    const curDist = Math.hypot(tx - sx, ty - sy);
    if (curDist < 1e-4) return;

    const bisect = (fromX: number, fromY: number, toX: number, toY: number): [number, number] => {
      const dx = toX - fromX;
      const dy = toY - fromY;
      if (Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5) return [fromX, fromY];
      if (canPlace(cell, toX, toY)) return [toX, toY];
      let lo = 0;
      let hi = 1;
      for (let it = 0; it < 12; it++) {
        const mid = (lo + hi) / 2;
        if (canPlace(cell, fromX + dx * mid, fromY + dy * mid)) lo = mid;
        else hi = mid;
      }
      return [fromX + dx * lo, fromY + dy * lo];
    };

    const straight = bisect(sx, sy, tx, ty);
    const xy = bisect(...bisect(sx, sy, tx, sy), tx, ty);
    const yx = bisect(...bisect(sx, sy, sx, ty), tx, ty);
    const candidates: Array<[number, number]> = [straight, xy, yx];
    let best: [number, number] = [sx, sy];
    let bestDist = curDist;
    for (const [cx, cy] of candidates) {
      const d = Math.hypot(tx - cx, ty - cy);
      if (d < bestDist - 1e-4) {
        bestDist = d;
        best = [cx, cy];
      }
    }
    cell.x = best[0];
    cell.y = best[1];
  };

  for (const cell of order) {
    const g = centroids[cell.side];
    const tx = cell.x + (g.x - cell.x) * SOLVED_COMPRESS;
    const ty = cell.y + (g.y - cell.y) * SOLVED_COMPRESS;
    moveCellToward(cell, tx, ty);
  }

  // Несколько проходов уточнения: подтягиваем оставшиеся клетки к их целям,
  // когда соседи уже сдвинулись и появилось свободное место.
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const cell of order) {
      const g = centroids[cell.side];
      const tx = cell.cx + (g.x - cell.cx) * (1 - SOLVED_COMPRESS);
      const ty = cell.cy + (g.y - cell.cy) * (1 - SOLVED_COMPRESS);
      const before = Math.hypot(cell.x - tx, cell.y - ty);
      moveCellToward(cell, tx, ty);
      const after = Math.hypot(cell.x - tx, cell.y - ty);
      if (before - after > 0.002) changed = true;
    }
    if (!changed) break;
  }
  return cells;

}

/** Внешний контур объединения клеток половины (по исходной сетке). */
function tracePolyominoPath(cells: SolvedCell[], n: number): string {
  const set = new Set(cells.map((cell) => `${cell.r},${cell.c}`));
  const edges = new Map<string, Array<[number, number]>>();
  const add = (x1: number, y1: number, x2: number, y2: number): void => {
    const key = `${x1},${y1}`;
    const list = edges.get(key) ?? [];
    list.push([x2, y2]);
    edges.set(key, list);
  };
  for (const cell of cells) {
    const { r, c } = cell;
    if (!set.has(`${r - 1},${c}`)) add(c, r, c + 1, r);
    if (!set.has(`${r},${c + 1}`)) add(c + 1, r, c + 1, r + 1);
    if (!set.has(`${r + 1},${c}`)) add(c + 1, r + 1, c, r + 1);
    if (!set.has(`${r},${c - 1}`)) add(c, r + 1, c, r);
  }
  let d = '';
  while (edges.size) {
    const firstKey = edges.keys().next().value as string;
    const [sx, sy] = firstKey.split(',').map(Number);
    let curX = sx;
    let curY = sy;
    const pts: Array<[number, number]> = [[sx, sy]];
    for (let guard = 0; guard < n * n * 4 + 8; guard++) {
      const key = `${curX},${curY}`;
      const list = edges.get(key);
      if (!list || !list.length) break;
      const [nx, ny] = list.shift() as [number, number];
      if (!list.length) edges.delete(key);
      curX = nx;
      curY = ny;
      if (curX === sx && curY === sy) break;
      pts.push([curX, curY]);
    }
    if (pts.length >= 3) {
      d += `M${pts.map((p) => `${p[0]} ${p[1]}`).join(' L')} Z `;
    }
  }
  return d.trim();
}

/**
 * Подложки-области половин: каждая половина получает свой цветной фон по форме
 * своей стороны линии, контур по краю/разрезу и мягкую тень. Между подложками —
 * зазор вдоль линии разреза.
 */
function buildSplitLayer(n: number, cells: SolvedCell[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'split-layer');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  svg.setAttribute('aria-hidden', 'true');

  const pal = HERO_PALETTES[settings.designStyle] ?? HERO_PALETTES.classic;
  const uid = `sp${level.id}`;
  const cutD = currentPath.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]} ${p[1]}`).join(' ');
  const M = PLATE_MARGIN;
  const B = PLATE_BORDER;
  const G = PLATE_GAP;
  const R = Math.min(PLATE_RADIUS, n / 2 - M);
  const sides: Array<{ side: 0 | 1; cells: SolvedCell[]; accent: string }> = [
    { side: 0, cells: cells.filter((cell) => cell.side === 0), accent: pal.T },
    { side: 1, cells: cells.filter((cell) => cell.side === 1), accent: pal.R },
  ];
  let defs = '';
  let groups = '';
  for (const s of sides) {
    if (!s.cells.length) continue;
    const clipId = `${uid}-clip-${s.side}`;
    const outerId = `${uid}-outer-${s.side}`;
    const cutOnlyId = `${uid}-cutonly-${s.side}`;
    const bandId = `${uid}-band-${s.side}`;
    const polyD = tracePolyominoPath(s.cells, n);
    defs += `
      <clipPath id="${clipId}"><path d="${polyD}"/></clipPath>
      <mask id="${outerId}" maskUnits="userSpaceOnUse" x="0" y="0" width="${n}" height="${n}">
        <g clip-path="url(#${clipId})"><rect x="${M}" y="${M}" width="${n - 2 * M}" height="${n - 2 * M}" rx="${R}" fill="#fff"/></g>
        <path d="${cutD}" fill="none" stroke="#000" stroke-width="${2 * G}" stroke-linejoin="round" stroke-linecap="round"/>
      </mask>
      <mask id="${cutOnlyId}" maskUnits="userSpaceOnUse" x="0" y="0" width="${n}" height="${n}">
        <rect x="0" y="0" width="${n}" height="${n}" fill="#fff"/>
        <path d="${cutD}" fill="none" stroke="#000" stroke-width="${2 * (G + B)}" stroke-linejoin="round" stroke-linecap="round"/>
      </mask>
      <mask id="${bandId}" maskUnits="userSpaceOnUse" x="0" y="0" width="${n}" height="${n}">
        <path d="${cutD}" fill="none" stroke="#fff" stroke-width="${2 * (G + B)}" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${cutD}" fill="none" stroke="#000" stroke-width="${2 * G}" stroke-linejoin="round" stroke-linecap="round"/>
      </mask>`;
    groups += `
      <g class="half-plate-group half-${s.side}">
        <g transform="translate(0.014 0.075)" opacity="0.17">
          <rect x="0" y="0" width="${n}" height="${n}" fill="currentColor" mask="url(#${outerId})"/>
        </g>
        <g transform="translate(0.006 0.036)" opacity="0.09">
          <rect x="0" y="0" width="${n}" height="${n}" fill="currentColor" mask="url(#${outerId})"/>
        </g>
        <rect class="plate-fill" x="0" y="0" width="${n}" height="${n}" fill="${s.accent}" opacity="0.14" mask="url(#${outerId})"/>
        <g clip-path="url(#${clipId})">
          <g mask="url(#${outerId})">
            <rect class="plate-cut-contour" x="0" y="0" width="${n}" height="${n}" fill="${s.accent}" opacity="0.55" mask="url(#${bandId})"/>
          </g>
        </g>
        <g clip-path="url(#${clipId})" mask="url(#${cutOnlyId})">
          <rect class="plate-outer-contour" x="${M + B / 2}" y="${M + B / 2}" width="${n - 2 * M - B}" height="${n - 2 * M - B}" rx="${Math.max(0.04, R - B / 2)}" fill="none" stroke="${s.accent}" stroke-width="${B}" opacity="0.55"/>
        </g>
      </g>`;
  }
  svg.innerHTML = `<defs>${defs}</defs>${groups}`;
  return svg;
}

/**
 * Пока линия ведётся, ВСЕ клетки отходят от ближайшего участка разреза —
 * независимо от того, с какой стороны старт и куда сейчас идёт линия.
 * Вертикальный участок раздвигает клетки влево-вправо, горизонтальный —
 * вверх-вниз, поворот раскрывает угол по диагонали. Сдвиг ограничивается так,
 * чтобы клетка не наехала на другой участок линии в зигзаге.
 */
function updateLiveSplit(): void {
  if (!level || !cellEls.length) return;
  if (solved) return;

  if (invalidPath || currentPath.length < 2) {
    for (let i = 0; i < cellEls.length; i++) setCellSplit(i, 0, 1, 0, 0, 0);
    return;
  }

  const n = level.size;
  const total = Math.max(0.0001, pathLength(level.solution));
  const progress = Math.max(0, Math.min(1, pathLength(currentPath) / total));
  const factor = LIVE_SPLIT_MAX * (0.78 + 0.22 * progress);
  const spread = SPLIT_DIST_PCT;
  const segs = cutSegmentBoxes(currentPath);

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const px = c + 0.5;
      const py = r + 0.5;
      const idx = r * n + c;
      const cut = nearestCut(px, py, currentPath);
      const placed = placeCell(
        px,
        py,
        cut.x,
        cut.y,
        spread * factor,
        cut.side * SPLIT_ROT_DEG * factor,
        segs,
      );
      setCellSplit(idx, cut.side, factor, 0, placed.nx, placed.ny, placed.scale, placed.frac);
    }
  }
}

function renderLine(): void {
  const style = settings.lineStyle;
  const hasLine = currentPath.length >= 2;
  const isClassic = style === 'classic';
  svgEl.dataset.style = style;

  const lineGroup = svgEl.querySelector('.line-group') as SVGGElement | null;

  if (isExtraLineStyle(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    segmentsLayer.style.display = 'none';
    tipHandle.style.display = 'none';
    clearNewLine(svgEl);
    svgEl.classList.toggle('invalid', invalidPath && !solved);
    svgEl.classList.toggle('success', solved);
    renderExtraLine(svgEl, style, currentPath, {
      solved,
      invalid: invalidPath && !solved,
      drawing,
    });
    updateLiveSplit();
    updateControls();
    return;
  }
  if (isNewLineStyle(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    segmentsLayer.style.display = 'none';
    tipHandle.style.display = 'none';
    clearExtraLine(svgEl);
    svgEl.classList.toggle('invalid', invalidPath && !solved);
    svgEl.classList.toggle('success', solved);
    renderNewLine(svgEl, style, currentPath, {
      solved,
      invalid: invalidPath && !solved,
      drawing,
    });
    updateLiveSplit();
    updateControls();
    return;
  }
  clearExtraLine(svgEl);
  clearNewLine(svgEl);
  if (lineGroup) lineGroup.style.display = isClassic && hasLine ? 'inline' : 'none';
  segmentsLayer.style.display = isClassic ? 'none' : 'inline';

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

function isEndpoint(p: Point): boolean {
  return (
    (p[0] === level.start[0] && p[1] === level.start[1]) ||
    (p[0] === level.end[0] && p[1] === level.end[1])
  );
}

/** Конец пути — это вторая засечка (не та, с которой начали вести линию). */
function isFinishOfPath(p: Point): boolean {
  if (currentPath.length < 2) return false;
  const origin = currentPath[0];
  const target = samePoint(origin, level.start) ? level.end : level.start;
  return p[0] === target[0] && p[1] === target[1];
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
  const end = level.end;
  const tip = currentPath[currentPath.length - 1];
  const distStart = Math.hypot(gx - start[0], gy - start[1]);
  const distEnd = Math.hypot(gx - end[0], gy - end[1]);
  const distTip = tip ? Math.hypot(gx - tip[0], gy - tip[1]) : Infinity;

  const nearStart = distStart <= 0.58;
  const nearEnd = distEnd <= 0.58;
  const nearEndpoint = nearStart || nearEnd;
  const canResume = currentPath.length >= 2 && distTip <= 0.58;

  if (!nearEndpoint && !canResume) return;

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

  if (nearEndpoint) {
    // Линию можно начать с любой из двух одинаковых засечек.
    const origin = nearStart && (!nearEnd || distStart <= distEnd) ? start : end;
    currentPath = [[origin[0], origin[1]]];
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
    if (isBoundary(candidate) && !isEndpoint(candidate)) break;
    if (currentPath.length >= 2 && currentPath.some((p) => samePoint(p, candidate))) break;

    currentPath.push(candidate);
    changed = true;
    if (isEndpoint(candidate)) break;
  }
  return changed;
}

function afterPathChanged(): void {
  const wasInvalid = invalidPath;
  invalidPath = false;
  svgEl.classList.remove('invalid');
  const tip = currentPath[currentPath.length - 1];
  if (tip && isFinishOfPath(tip)) {
    const validation = validateCut(level, currentPath);
    if (validation.valid) {
      onSolved(validation);
      return;
    }
    invalidPath = true;
    svgEl.classList.add('invalid');
    setStatus(mismatchText(level, validation), 'error');
    highlightMismatchColors(
      level.colors.filter((ch) => (validation.left[ch] ?? 0) !== (validation.right[ch] ?? 0)),
    );
    if (!wasInvalid) sound.invalid();
  } else {
    setStatus(DEFAULT_STATUS, '');
  }
  scheduleRenderLine();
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
  scheduleRenderLine();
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
  const samePath =
    next.length === currentPath.length && next.every((p, i) => samePoint(p, currentPath[i]));
  if (samePath) return;
  const hadWrongTail = !currentPath.every((p, i) => i < next.length && samePoint(p, next[i]));
  currentPath = next;
  hintsUsed++;
  invalidPath = false;
  svgEl.classList.remove('invalid');
  const tip = currentPath[currentPath.length - 1];
  if (tip && isFinishOfPath(tip)) {
    const validation = validateCut(level, currentPath);
    if (validation.valid) {
      onSolved(validation);
      return;
    }
  }
  sound.hint();
  setStatus(
    hadWrongTail ? 'Подсказка: путь исправлен, добавлен отрезок' : 'Подсказка: добавлен один отрезок',
    'hint',
  );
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
  const segs = cutSegmentBoxes(currentPath);
  const solvedCells = computeSolvedCells(validation, segs);
  for (const cell of solvedCells) {
    cellEls[cell.index].classList.add(cell.side === 0 ? 'side-0' : 'side-1');
    const txPct = ((cell.x - cell.cx) / cellUnitW) * 100;
    const tyPct = ((cell.y - cell.cy) / cellUnitH) * 100;
    setCellFinal(cell.index, txPct, tyPct, cell.rotDeg, cell.scale);
  }
  wrapEl.querySelector('.split-layer')?.remove();
  wrapEl.appendChild(buildSplitLayer(level.size, solvedCells));
  wrapEl.classList.add('solved');
  setStatus(
    hintsUsed === 0
      ? 'Поровну! Отличный разрез'
      : hintsUsed <= 2
        ? 'Поровну! Уровень пройден'
        : 'Поровну! Решено с подсказками',
    'success',
  );
  renderLine();
  launchCelebration();

  const timeMs = elapsedMs;
  const hints = hintsUsed;
  const stars = starsForResult(hints);
  const beforeStats = getUnlockStats(progress);
  const beforeOpen = new Set(
    allRewardCandidates()
      .filter((c) => isRuleMet(c.rule, beforeStats))
      .map((c) => `${c.kind}:${c.id}`),
  );
  saveResult(level, { timeMs, hints, stars });
  const afterStats = getUnlockStats(progress);
  const newRewards = allRewardCandidates()
    .filter((c) => isRuleMet(c.rule, afterStats) && !beforeOpen.has(`${c.kind}:${c.id}`))
    .map((c) => ({ kind: c.kind, id: c.id, name: c.name }));

  const levelId = level.id;
  resultTimeout = window.setTimeout(() => {
    if (currentLevel && currentLevel.id === levelId && solved) {
      showResultModal(level, timeMs, hints, stars, newRewards);
    }
  }, 1300);
}

// ---------- Modals ----------
function hideOverlay(): void {
  overlayRoot.innerHTML = '';
}

function showOverlay(html: string): void {
  overlayRoot.innerHTML = `<div class="overlay">${html}</div>`;
}

/** Небольшой праздничный фейерверк на заднем фоне после верного разреза. */
function launchCelebration(): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const host = wrapEl;
  if (!host) return;
  const pal = HERO_PALETTES[settings.designStyle] ?? HERO_PALETTES.classic;
  const colors = [...Object.values(pal), '#fff6d6', '#ffd45c'];
  const bursts = [
    { x: 8, y: 16, n: 12, base: 42, spread: 58, delay: 0, rays: 5 },
    { x: 92, y: 14, n: 12, base: 40, spread: 54, delay: 70, rays: 5 },
    { x: 7, y: 84, n: 12, base: 42, spread: 56, delay: 180, rays: 5 },
    { x: 93, y: 86, n: 12, base: 44, spread: 56, delay: 260, rays: 5 },
    { x: 50, y: 6, n: 14, base: 38, spread: 54, delay: 360, rays: 5 },
  ];
  const layer = document.createElement('div');
  layer.className = 'fx-layer';
  layer.setAttribute('aria-hidden', 'true');
  let html = '';
  bursts.forEach((b, bi) => {
    html += `<span class="fw-glow" style="--x:${b.x}%;--y:${b.y}%;--clr:${colors[(bi * 2) % colors.length]};--delay:${b.delay}ms"></span>`;
    html += `<span class="fw-ring" style="--x:${b.x}%;--y:${b.y}%;--clr:${colors[(bi * 2 + 1) % colors.length]};--delay:${b.delay + 30}ms"></span>`;
    for (let r = 0; r < b.rays; r++) {
      const ang = (r / b.rays) * 360 + bi * 37 + ((r * 13) % 9) * 3;
      const dist = b.base + 28 + ((r * 31 + bi * 11) % b.spread);
      const len = 24 + ((r * 11 + bi * 7) % 24);
      const delay = b.delay + 18 + (r % 3) * 16;
      const dur = 640 + ((r * 5 + bi) % 4) * 90;
      const clr = colors[(r + bi) % colors.length];
      html += `<span class="fw-streak" style="--x:${b.x}%;--y:${b.y}%;--ang:${ang.toFixed(0)}deg;--dist:${dist.toFixed(0)}px;--len:${len}px;--clr:${clr};--delay:${delay}ms;--dur:${dur}ms"></span>`;
    }
    for (let i = 0; i < b.n; i++) {
      const ang = (i / b.n) * Math.PI * 2 + bi * 0.37 + ((i * 17) % 7) * 0.035;
      const dist = b.base + ((i * 29 + bi * 13) % b.spread);
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist * 0.9 - 8;
      const dx1 = dx * 0.25;
      const dy1 = dy * 0.25;
      const size = 3 + ((i * 5 + bi) % 5);
      const dur = 760 + ((i * 7 + bi) % 6) * 85;
      const delay = b.delay + (i % 4) * 16;
      const clr = colors[(i + bi * 2) % colors.length];
      html += `<span class="fw-particle" style="--x:${b.x}%;--y:${b.y}%;--dx:${dx.toFixed(0)}px;--dy:${dy.toFixed(0)}px;--dx1:${dx1.toFixed(0)}px;--dy1:${dy1.toFixed(0)}px;--sz:${size}px;--clr:${clr};--delay:${delay}ms;--dur:${dur}ms"></span>`;
    }
  });
  layer.innerHTML = html;
  const old = host.querySelector('.fx-layer');
  if (old) old.remove();
  host.prepend(layer);
  window.setTimeout(() => layer.remove(), 2800);
}

function starsMarkup(stars: number): string {
  return Array.from({ length: 3 }, (_, i) => `<span class="star ${i < stars ? 'on' : ''}">${ICON.star}</span>`).join('');
}

function showResultModal(
  levelData: Level,
  timeMs: number,
  hints: number,
  stars: number,
  newRewards: Array<{ kind: 'style' | 'line'; id: string; name: string }> = [],
): void {
  const isLast = currentIndex >= LEVELS.length - 1;
  const rewardMarkup = newRewards.length
    ? `<div class="unlock-reward">
        <span class="unlock-reward-ico">${ICON.star}</span>
        <span class="unlock-reward-copy">
          <small>${newRewards.length > 1 ? 'Новые открытия' : 'Новое открытие'}</small>
          <b>${newRewards.map((r) => `${r.kind === 'style' ? 'Стиль' : 'Линия'} «${r.name}»`).join(' · ')}</b>
        </span>
      </div>`
    : '';
  showOverlay(`
    <div class="modal result-modal">
      <div class="result-badge">${ICON.check}</div>
      <h2 class="modal-title">Поровну!</h2>
      <div class="modal-sub">Уровень ${levelData.id} · ${levelData.size}×${levelData.size}</div>
      <div class="result-stars">${starsMarkup(stars)}</div>
      <div class="result-stats">
        <div class="rstat"><b>${formatTime(timeMs)}</b><span>время</span></div>
        <div class="rstat"><b>${hints}</b><span>${plural(hints, ['подсказка', 'подсказки', 'подсказок'])}</span></div>
        <div class="rstat"><b>${stars}</b><span>${plural(stars, ['звезда', 'звезды', 'звёзд'])}</span></div>
      </div>
      <div class="result-rule">Звёзды: 0 подсказок — 3★ · 1–2 — 2★ · 3 и больше — 1★</div>
      ${rewardMarkup}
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

  const testOn = Boolean(progress.demoUnlockAll);
  showOverlay(`
    <div class="modal levels-modal">
      <div class="modal-head">
        <div>
          <h2 class="modal-title left">Уровни</h2>
          <div class="modal-sub left">Пройдено ${done} из ${LEVELS.length}</div>
        </div>
        <button class="icon-btn" id="btnCloseLevels" aria-label="Закрыть">${ICON.close}</button>
      </div>
      <button type="button" class="test-mode-btn ${testOn ? 'active' : ''}" id="btnTestMode" aria-pressed="${testOn}">
        <span class="test-mode-ico" aria-hidden="true">${ICON.test}</span>
        <span class="test-mode-text">
          <b>${testOn ? 'Тестовый режим включён' : 'Тестовый режим'}</b>
          <small>${testOn ? 'Все уровни, стили и линии открыты — нажми, чтобы выйти' : 'Открыть все уровни, стили и линии'}</small>
        </span>
        <span class="test-mode-arrow">${testOn ? 'Выйти' : 'Включить'}</span>
      </button>
      <div class="levels-grid">${items}</div>
    </div>`);

  const closeLevels = (): void => {
    hideOverlay();
    renderHome();
  };
  $('#btnCloseLevels').onclick = closeLevels;
  overlayRoot.querySelector('.overlay')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) closeLevels();
  });
  $('#btnTestMode').onclick = () => {
    setTestMode(!progress.demoUnlockAll);
    showLevelsModal();
    showToast(
      progress.demoUnlockAll ? 'Тестовый режим: все уровни, стили и линии открыты' : 'Тестовый режим выключен',
      'info',
    );
  };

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
}

// ---------- Коллекция стилей и линий ----------
function collectItemMarkup(
  kind: 'style' | 'line',
  id: string,
  name: string,
  selected: boolean,
  stats: UnlockStats,
  preview: string,
): string {
  const rule = kind === 'style' ? STYLE_UNLOCKS[id as DesignStyleId] : LINE_UNLOCKS[id as LineStyleId];
  const locked = !isRuleMet(rule, stats);
  const sub = locked ? describeUnlock(rule, stats) : selected ? 'Выбран' : 'Доступен';
  return `<button type="button" class="collect-item ${locked ? 'locked' : ''} ${selected ? 'selected' : ''}" data-kind="${kind}" data-id="${id}" ${locked ? 'disabled' : ''} aria-label="${name}. ${sub}">
      <span class="collect-preview">${preview}${locked ? `<span class="collect-lock">${ICON.lock}</span>` : ''}</span>
      <span class="collect-info"><b>${name}</b><small>${sub}</small></span>
      <span class="collect-check" aria-hidden="true">${ICON.check}</span>
    </button>`;
}

function showCollectionModal(initialTab: 'styles' | 'lines' = 'styles'): void {
  const stats = getUnlockStats(progress);
  const stylesOpen = DESIGN_STYLES.filter((d) => isDesignUnlocked(d.id, stats)).length;
  const linesOpen = LINE_STYLES.filter((s) => isLineUnlocked(s.id, stats)).length;
  let tab = initialTab;

  const render = (): void => {
    const grid =
      tab === 'styles'
        ? DESIGN_STYLES.map((d) =>
            collectItemMarkup(
              'style',
              d.id,
              d.name,
              settings.designStyle === d.id,
              stats,
              `<span class="style-swatch" style="background:${d.sw}"></span>`,
            ),
          ).join('')
        : LINE_STYLES.map((s) =>
            collectItemMarkup(
              'line',
              s.id,
              s.name,
              settings.lineStyle === s.id,
              stats,
              `<span class="line-swatch line-${s.id}"></span>`,
            ),
          ).join('');

    showOverlay(`
      <div class="modal collection-modal">
        <div class="modal-head">
          <div>
            <h2 class="modal-title left">Стили и линии</h2>
            <div class="modal-sub left">Открыто ${stylesOpen} из ${DESIGN_STYLES.length} стилей · ${linesOpen} из ${LINE_STYLES.length} линий</div>
          </div>
          <button class="icon-btn" id="btnCollectionClose" aria-label="Закрыть">${ICON.close}</button>
        </div>
        <div class="collection-tabs" role="tablist">
          <button type="button" class="ctab ${tab === 'styles' ? 'active' : ''}" data-tab="styles" role="tab" aria-selected="${tab === 'styles'}">Стили <span>${stylesOpen}/${DESIGN_STYLES.length}</span></button>
          <button type="button" class="ctab ${tab === 'lines' ? 'active' : ''}" data-tab="lines" role="tab" aria-selected="${tab === 'lines'}">Линии <span>${linesOpen}/${LINE_STYLES.length}</span></button>
        </div>
        <div class="collection-note">${
          progress.demoUnlockAll
            ? 'Тестовый режим: все стили и линии открыты — можно выбрать любой вариант.'
            : 'Новые стили и линии открываются за пройденные уровни и задания. Закрытые варианты видны сразу.'
        }</div>
        <div class="collect-grid">${grid}</div>
      </div>`);

    const close = (): void => {
      hideOverlay();
      renderHome();
    };
    $('#btnCollectionClose').onclick = close;
    const ov = overlayRoot.querySelector('.overlay');
    if (ov) {
      ov.addEventListener('pointerdown', (ev) => {
        if (ev.target === ov) close();
      });
    }
    overlayRoot.querySelectorAll<HTMLButtonElement>('.ctab').forEach((btn) => {
      btn.onclick = () => {
        const next = btn.dataset.tab === 'lines' ? 'lines' : 'styles';
        if (next === tab) return;
        tab = next;
        render();
      };
    });
    overlayRoot.querySelectorAll<HTMLButtonElement>('.collect-item').forEach((btn) => {
      btn.onclick = () => {
        if (btn.disabled) return;
        const kind = btn.dataset.kind as 'style' | 'line';
        const id = btn.dataset.id ?? '';
        if (kind === 'style') {
          settings.designStyle = id as DesignStyleId;
          applyDesignStyle();
        } else {
          settings.lineStyle = id as LineStyleId;
        }
        saveSettings(settings);
        overlayRoot.querySelectorAll<HTMLButtonElement>(`.collect-item[data-kind="${kind}"]`).forEach((el) => {
          const on = el.dataset.id === id;
          el.classList.toggle('selected', on);
          const small = el.querySelector('small');
          if (small && !el.classList.contains('locked')) small.textContent = on ? 'Выбран' : 'Доступен';
        });
      };
    });
  };

  render();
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
