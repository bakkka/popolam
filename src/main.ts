import './style.css';
import './collection.css';
import './tasks.css';
import './coins.css';
import './economy.css';
import './ui-themes.css';
import './modes.css';
import { loadThemeCss, preloadAllThemeCss } from './themes/registry';
import { loadLineCss, preloadAllLineCss } from './game/line-css';
import levelsJson from './data/levels.json';
import hardcoreJson from './data/hardcore-levels.json';
import type { ColorKey, CutValidation, Level, LevelResult, LevelsFile, Point, Progress } from './game/types';
import { colorInfo } from './game/colors';
import { blockAtStep, blockLookup, blockPlates, isBlockedStep, isBlocksLevel } from './game/blocks';
import { difficultyLabel, getChapter, groupByChapters } from './game/chapters';
import { formatTime, mismatchText, plural, samePoint, validateCut } from './game/board';
import { fallbackStarTimes, starTimesForLevel, starsForTime, type StarTimes } from './game/star-times';
import { loadProgress, saveProgress } from './game/storage';
import { awardChallengeCoins, awardLevelCoins, getCoins, levelCoinValue, type LevelCoinAward } from './game/coins';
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
import { clearNewLine20, isNewLine20Style, renderNewLine20 } from './game/new-lines-20';
import {
  TRI_DEFAULT_STATUS,
  isTriLevel,
  triLines,
  triMismatchText,
  validateTriCut,
  type TriLineState,
  type TriValidation,
} from './game/tri';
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
import {
  applyLevelSolve,
  applyLevelStart,
  completionKeys,
  getChallengeStatuses,
  hydrateTracker,
  runCompletionPass,
  serializeTracker,
  type TrackerState,
} from './game/challenges/tracker';
import {
  TASKS_TAB_NOW,
  buildHomeTasksModel,
  challengeTitle,
  tasksListMarkup,
  tasksScreenMarkup,
} from './game/challenges/ui';
import { challengeReward } from './game/challenges/catalog';
import { baseChallengeId } from './game/challenge-coins';
import type { SolveEventData } from './game/challenges/types';
import {
  ADS_RULES,
  ITEMS,
  MVP_BUNDLES,
  MVP_CHESTS,
  RARITIES,
  chestClosedItems,
  chestRollWeights,
  collectionOpenCounts,
  craftCost,
  craftItem,
  findItem,
  getAdStatus,
  getPityLeft,
  hasEconomyItem,
  isBundleUnlocked,
  isCollectionComplete,
  isChestAvailable,
  loadEconomy,
  openChest,
  useVoucher,
  type ChestDef,
  type EconomyItem,
  type EconomyState,
  type ItemKind,
  type OpenChestSuccess,
  type Rarity,
} from './game/economy';

const DATA = levelsJson as unknown as LevelsFile;
const LEVELS: Level[] = DATA.levels;
const HARDCORE_DATA = hardcoreJson as unknown as LevelsFile;
const HARDCORE_LEVELS: Level[] = HARDCORE_DATA.levels;
const HARDCORE_KEY = 'popolam.hardcore.v1';

interface HardcoreProgress {
  completed: Record<string, LevelResult>;
}

function loadHardcoreProgress(): HardcoreProgress {
  try {
    const raw = localStorage.getItem(HARDCORE_KEY);
    if (!raw) return { completed: {} };
    const parsed = JSON.parse(raw) as { completed?: Record<string, unknown> };
    const completed: Record<string, LevelResult> = {};
    for (const [key, value] of Object.entries(parsed?.completed ?? {})) {
      if (!value || typeof value !== 'object') continue;
      const v = value as { timeMs?: unknown; stars?: unknown };
      const timeMs = typeof v.timeMs === 'number' && Number.isFinite(v.timeMs) ? Math.max(0, v.timeMs) : 0;
      const starsNum = typeof v.stars === 'number' && Number.isFinite(v.stars) ? Math.round(v.stars) : 0;
      completed[key] = { timeMs, stars: Math.max(0, Math.min(3, starsNum)) };
    }
    return { completed };
  } catch {
    return { completed: {} };
  }
}

function saveHardcoreProgress(): void {
  try {
    localStorage.setItem(HARDCORE_KEY, JSON.stringify(hardcoreProgress));
  } catch {
    // ignore
  }
}

let hardcoreProgress: HardcoreProgress = loadHardcoreProgress();
type PlayMode = 'campaign' | 'hardcore';
let playMode: PlayMode = 'campaign';

function hardcoreCompletedCount(): number {
  return HARDCORE_LEVELS.filter((lvl) => hardcoreProgress.completed[String(lvl.id)]).length;
}

function hardcoreUnlocked(index: number): boolean {
  if (index === 0) return true;
  return Boolean(hardcoreProgress.completed[String(HARDCORE_LEVELS[index - 1].id)]);
}
const COLOR_ORDER: ColorKey[] = ['R', 'Y', 'T', 'B', 'P'];
/** Палитра кубиков в герое главного экрана под выбранный дизайн (P — пятый цвет стиля). */
const HERO_PALETTES: Record<DesignStyleId, Record<ColorKey, string>> = {
  classic: { Y: '#f2b94c', R: '#ee6b5c', T: '#3f98a4', B: '#4f75c4', P: '#8a5fd0' },
  clay: { Y: '#f6c552', R: '#ec8a6e', T: '#5fc1b3', B: '#7e97db', P: '#9166b8' },
  sumi: { Y: '#e2b454', R: '#dc6d55', T: '#72b09c', B: '#6984b3', P: '#946fa8' },
  herbarium: { Y: '#e9bd58', R: '#d97763', T: '#7fb3a0', B: '#768ebc', P: '#8b6cab' },
  bauhaus: { Y: '#f2b705', R: '#e33a24', T: '#1d8e86', B: '#2b4fbe', P: '#5f3dc4' },
  crystals: { Y: '#f4bd41', R: '#e85f76', T: '#34c6a8', B: '#7180f4', P: '#a05fe6' },
  knit: { Y: '#efbf5b', R: '#df8069', T: '#7cb8ae', B: '#879fd1', P: '#9a6bab' },
  aquarium: { Y: '#ffd569', R: '#ff917c', T: '#5fe9d2', B: '#9b8cf8', P: '#e968b0' },
  blueprint: { Y: '#ffd45c', R: '#ff887a', T: '#6bf2dd', B: '#9ab6ff', P: '#b18cff' },
  toy: { Y: '#f8cb5e', R: '#f0826a', T: '#72c2b0', B: '#85a8e6', P: '#9a72d0' },
  graffiti: { Y: '#e8f74a', R: '#ff539c', T: '#4be9dc', B: '#a07bff', P: '#ff8a3c' },
  cosmos: { Y: '#ffd166', R: '#ff5d8f', T: '#39d9c8', B: '#8b7bff', P: '#a6f25c' },
  steam: { Y: '#e9a93a', R: '#c8563a', T: '#2f9a8d', B: '#3f6aa6', P: '#8a5a94' },
  origami: { Y: '#f0c05a', R: '#e2604a', T: '#5fa894', B: '#5168a8', P: '#8f6cbf' },
  winter: { Y: '#ffd166', R: '#e2546b', T: '#4fc6d6', B: '#6c8fe0', P: '#a77df0' },
  artdeco: { Y: '#d9a441', R: '#b03552', T: '#1f8069', B: '#2f5596', P: '#6f4a94' },
  arcade: { Y: '#ffd93d', R: '#ff5a5f', T: '#2ee6a6', B: '#4d8dff', P: '#b46bff' },
  neon: { Y: '#d4ff3a', R: '#ff3cac', T: '#00e5ff', B: '#9a6bff', P: '#ff8a1f' },
  seabreeze: { Y: '#f8c650', R: '#f0705f', T: '#2bb3bf', B: '#2f66b0', P: '#9068cc' },
  collage: { Y: '#f0b545', R: '#e8564a', T: '#2f9e98', B: '#4166b4', P: '#7d55a6' },
  confection: { Y: '#ffd166', R: '#ff6f91', T: '#4fd1c5', B: '#8fb8ff', P: '#a77bf0' },
  noir: { Y: '#e3b24d', R: '#c94f4b', T: '#427f6c', B: '#3d56a8', P: '#7b4a78' },
  fiesta: { Y: '#f5b625', R: '#e6454f', T: '#0e8a75', B: '#2e58c6', P: '#d9429a' },
  picnic: { Y: '#f2c64b', R: '#d44e48', T: '#3b8763', B: '#4478b1', P: '#8a5ba8' },
  jungle: { Y: '#f2c94c', R: '#dc4b3d', T: '#147d6a', B: '#4b7ad4', P: '#b94ac2' },
  opart: { Y: '#ffd12e', R: '#ff4f47', T: '#1fb8aa', B: '#3f6dff', P: '#e33fb0' },
  gzhel: { Y: '#e6b24a', R: '#cf5563', T: '#2a7f89', B: '#2f4fbd', P: '#7b5ac8' },
  mail: { Y: '#e8b84a', R: '#d34b45', T: '#2f7f74', B: '#30469f', P: '#6f4a9c' },
  stadium: { Y: '#f5c93f', R: '#d9443b', T: '#147a52', B: '#3f74d6', P: '#8b4fc0' },
  chalkboard: { Y: '#f5dc72', R: '#f08a7f', T: '#6fd2bd', B: '#8fa9f0', P: '#c49bf0' },
  rosemaling: { Y: '#e2ad4e', R: '#c54b43', T: '#357d6e', B: '#3452a6', P: '#7d4a9c' },
  provence: { Y: '#ebc052', R: '#d06d75', T: '#79a88a', B: '#7f7cc9', P: '#7d4f9e' },
  zellige: { Y: '#f0b63a', R: '#d55a3f', T: '#1fa58a', B: '#2c56b4', P: '#6f3f9e' },
  chess: { Y: '#dfb154', R: '#b64b55', T: '#2f8572', B: '#4b62ad', P: '#7a4a7e' },
  terminal: { Y: '#ffd447', R: '#ff625a', T: '#3bf0a5', B: '#5aa7ff', P: '#d96bff' },
  pirates: { Y: '#d9a441', R: '#c64b3f', T: '#3f9188', B: '#3a4d9e', P: '#7d4a8a' },
  shadow: { Y: '#f4b23f', R: '#df5b4e', T: '#2fa58f', B: '#5a78d6', P: '#b07cf0' },
  fireflies: { Y: '#ffd35c', R: '#f26a5a', T: '#4fd6b0', B: '#6c9cff', P: '#b58cff' },
  tiki: { Y: '#f4b23e', R: '#e8614c', T: '#2fa58f', B: '#4e7dc9', P: '#c06adf' },
  cinema: { Y: '#f2c14e', R: '#d8535a', T: '#1f7f76', B: '#4663b8', P: '#77459a' },
  vitrage: { Y: '#f2b544', R: '#d23a55', T: '#238a76', B: '#3f6dcc', P: '#8a4fd0' },
};
const SVG_NS = 'http://www.w3.org/2000/svg';

let progress: Progress = loadProgress();
let tracker: TrackerState = hydrateTracker(progress.stats);
let economy: EconomyState = loadEconomy();
let settings = loadSettings();
sound.enabled = settings.sound;
sound.setMusicEnabled(settings.music);
normalizeSettingsToUnlocked();
let currentLevel: Level | null = null;
let currentIndex = 0;
let currentView: 'home' | 'game' | 'tasks' = 'home';
let tasksTab = TASKS_TAB_NOW;
interface AttemptState {
  undoCount: number;
  resetCount: number;
  invalidCount: number;
  strokes: number;
  startedAtNotch: 'start' | 'end' | null;
}
let attempt: AttemptState = {
  undoCount: 0,
  resetCount: 0,
  invalidCount: 0,
  strokes: 0,
  startedAtNotch: null,
};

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
  hardcore: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.4 2.2c.5 2.8-1.6 4.6-2.6 6.4-.8 1.4-.7 2.8.4 3.5 1.2.8 2.8.2 3-1.6 2 1.5 3.3 3.8 3.3 6.2 0 3.3-2.7 5.7-6 5.7s-6-2.4-6-5.7c0-2.7 1.4-4.6 2.8-6.5 1.4-1.9 2.6-3.4 2.6-5.6 1 .1 1.9.9 2.5 2.6z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="10" rx="2.6" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  backspace: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 5.5h10a2 2 0 012 2v9a2 2 0 01-2 2H9l-6-6.5L9 5.5z" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M11.5 9.5l5 5M16.5 9.5l-5 5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5h3.2L11 6v12l-3.8-3.5H4z" fill="currentColor"/><path d="M14.5 9.2a4 4 0 010 5.6M17 6.8a7.2 7.2 0 010 10.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5h3.2L11 6v12l-3.8-3.5H4z" fill="currentColor"/><path d="M15 9.5l5 5M20 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  musicOn: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.5 17.2V6.4l8.6-2v10.4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.8" cy="17.4" r="2.9" fill="currentColor"/><circle cx="15.4" cy="15" r="2.9" fill="currentColor"/></svg>`,
  musicOff: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.5 17.2V6.4l8.6-2v10.4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" opacity=".65"/><circle cx="6.8" cy="17.4" r="2.9" fill="currentColor" opacity=".65"/><circle cx="15.4" cy="15" r="2.9" fill="currentColor" opacity=".65"/><path d="M4.2 4.2l15.6 15.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  palette: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3a9 9 0 100 18c1.4 0 2.2-.8 2.2-1.9 0-.5-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 004-4C21 6.5 17 3 12 3z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="7.5" cy="11" r="1.3" fill="currentColor"/><circle cx="10" cy="7.5" r="1.3" fill="currentColor"/><circle cx="14.5" cy="7.5" r="1.3" fill="currentColor"/></svg>`,
  test: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 3h6M10 3v6.2L4.8 18a2 2 0 001.7 3h11a2 2 0 001.7-3L14 9.2V3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 15h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  tasks: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="3.6" stroke="currentColor" stroke-width="2"/><path d="M7.8 8.8l1.8 1.8 3.6-3.6M7.8 15l1.8 1.8 3.6-3.6M14.6 9h2.2M14.6 15.1h2.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // Монета «пополам»: золотой диск с вертикальным разрезом, читается на светлых и тёмных темах.
  coin: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="#f7b93f" stroke="#8c5514" stroke-width="1.6"/><path d="M12 2.8a9.2 9.2 0 000 18.4z" fill="#ffd978"/><circle cx="12" cy="12" r="6.1" stroke="#fff3c9" stroke-width="1.2" opacity=".8"/><path d="M12 5.7v12.6" stroke="#8c5514" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  shapes: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="7" cy="7" r="3.3"/><path d="M17 3.4l3.8 6.6h-7.6z"/><rect x="3.6" y="13.4" width="6.6" height="6.6" rx="1.5"/><path d="M17 12.4l4.2 4.8-4.2 4.8-4.2-4.8z"/></svg>`,
  chest: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 10.2c0-2.6 2.2-4.7 4.8-4.7h6.4c2.6 0 4.8 2.1 4.8 4.7V19H4v-8.8z" fill="currentColor" opacity=".22"/><path d="M4 10.2c0-2.6 2.2-4.7 4.8-4.7h6.4c2.6 0 4.8 2.1 4.8 4.7V19H4v-8.8zM4 10.5h16M12 9v5" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><rect x="10.3" y="10.6" width="3.4" height="4.2" rx="1.1" fill="currentColor"/></svg>`,
  stopwatch: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="13.6" r="7.4" fill="currentColor" opacity=".2"/><circle cx="12" cy="13.6" r="7.4" stroke="currentColor" stroke-width="2.2"/><path d="M12 9.6v4.4l2.9 1.8M9.4 2.9h5.2M12 2.9v3.3M18.5 6.6l1.7-1.7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
};

/** Форма-подсказка для каждого цвета: круг, треугольник, квадрат, ромб, звезда. */
const COLOR_GLYPHS: Record<ColorKey, string> = {
  R: `<circle cx="12" cy="12" r="8.4"/>`,
  Y: `<path d="M12 3.4L21.4 19.6H2.6z"/>`,
  T: `<rect x="4.2" y="4.2" width="15.6" height="15.6" rx="2.6"/>`,
  B: `<path d="M12 2.2L21.8 12L12 21.8L2.2 12z"/>`,
  P: `<path d="M12 1.9l3.05 6.35 6.95.95-5.05 4.85 1.25 6.9L12 17.6l-6.2 3.35 1.25-6.9L2 9.2l6.95-.95z"/>`,
};
function glyphSvg(ch: string): string {
  const body = COLOR_GLYPHS[ch as ColorKey] ?? COLOR_GLYPHS.Y;
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="rgba(255,255,255,.94)" stroke="rgba(22,34,38,.58)" stroke-width="1.7" stroke-linejoin="round">${body}</g></svg>`;
}

// ---------- Helpers ----------
function $(selector: string): HTMLElement {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`Element not found: ${selector}`);
  return el as HTMLElement;
}

/** Сохраняет прогресс вместе с актуальной статистикой заданий. */
function saveAll(): void {
  progress.stats = serializeTracker(tracker);
  saveProgress(progress);
}

/** Докатывает выполненные задания (например, после миграции старого прогресса). */
function runChallengeCompletion(now: number = Date.now()): void {
  const result = runCompletionPass(tracker, now);
  if (result.newOnce.length > 0 || result.newRecurring.length > 0) {
    saveAll();
  }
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

/** В DOM живёт CSS только активной темы: неактивные темы не раздувают CSSOM и пересчёт стилей. */
let themeStyleEl: HTMLStyleElement | null = null;
let themeApplySerial = 0;

function setThemeCss(id: DesignStyleId, css: string): void {
  if (!themeStyleEl || !themeStyleEl.isConnected) {
    themeStyleEl = document.createElement('style');
    themeStyleEl.id = 'popolam-theme-css';
    document.head.appendChild(themeStyleEl);
  }
  // Порядок каскада как раньше: CSS темы идёт перед CSS линий (theme раньше, line позже).
  if (lineStyleEl && lineStyleEl.isConnected && lineStyleEl.previousElementSibling !== themeStyleEl) {
    lineStyleEl.before(themeStyleEl);
  }
  if (themeStyleEl.textContent !== css) themeStyleEl.textContent = css;
  document.documentElement.dataset.design = id;
}

/** Асинхронно подгружает CSS выбранной темы и применяет её (для «Классики» — пустой CSS). */
async function applyDesignStyle(): Promise<void> {
  const want = settings.designStyle;
  const serial = ++themeApplySerial;
  let css = '';
  try {
    css = await loadThemeCss(want);
  } catch {
    css = '';
  }
  if (serial !== themeApplySerial) return;
  setThemeCss(want, css);
}

/** CSS активной волны линий: в DOM только один из трёх файлов (extra / new10 / new20). */
let lineStyleEl: HTMLStyleElement | null = null;
let lineApplySerial = 0;

async function applyLineStyleCss(): Promise<void> {
  const want = settings.lineStyle;
  const serial = ++lineApplySerial;
  let css = '';
  try {
    css = await loadLineCss(want);
  } catch {
    css = '';
  }
  if (serial !== lineApplySerial) return;
  if (!lineStyleEl || !lineStyleEl.isConnected) {
    lineStyleEl = document.createElement('style');
    lineStyleEl.id = 'popolam-line-css';
    if (themeStyleEl && themeStyleEl.isConnected) themeStyleEl.after(lineStyleEl);
    else document.head.appendChild(lineStyleEl);
  }
  if (lineStyleEl.textContent !== css) lineStyleEl.textContent = css;
}

function applySymbols(): void {
  document.documentElement.dataset.symbols = settings.symbols ? 'on' : 'off';
}

/** Если сохранён заблокированный стиль/линия — откатываем на стартовый доступный. */
function normalizeSettingsToUnlocked(): void {
  const stats = getUnlockStats(progress);
  let changed = false;
  if (!isDesignUnlocked(settings.designStyle, stats) && !hasEconomyItem(economy, 'style', settings.designStyle)) {
    settings.designStyle = 'classic';
    changed = true;
  }
  if (!isLineUnlocked(settings.lineStyle, stats) && !hasEconomyItem(economy, 'line', settings.lineStyle)) {
    settings.lineStyle = 'ribbon';
    changed = true;
  }
  if (changed) saveSettings(settings);
}

/** Тестовый режим: все уровни, стили и линии открыты, прогресс не подменяется. */
function setTestMode(on: boolean): void {
  progress.demoUnlockAll = on;
  if (on) progress.meta.everDemoUsed = true;
  saveAll();
  if (!on) {
    normalizeSettingsToUnlocked();
    void applyDesignStyle();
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
  if (rule.type === 'levelsDone') return rule.count;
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
  const unmet = allRewardCandidates().filter(
    (c) => !isRuleMet(c.rule, stats) && !hasEconomyItem(economy, c.kind, c.id),
  );
  unmet.sort((a, b) => rewardWeight(a.rule) - rewardWeight(b.rule));
  return unmet[0] ?? null;
}

function renderHome(): void {
  currentView = 'home';
  playMode = 'campaign';
  pausedLineAnims.clear();
  stopClock();
  currentLevel = null;
  document.title = 'Пополам';
  runChallengeCompletion();
  const done = completedCount();
  const pct = Math.round((done / LEVELS.length) * 100);
  const nextIdx = nextLevelIndex();
  const nextLevel = LEVELS[nextIdx];
  const stats = getUnlockStats(progress);
  const stylesOpen = DESIGN_STYLES.filter(
    (d) => isDesignUnlocked(d.id, stats) || hasEconomyItem(economy, 'style', d.id),
  ).length;
  const linesOpen = LINE_STYLES.filter(
    (s) => isLineUnlocked(s.id, stats) || hasEconomyItem(economy, 'line', s.id),
  ).length;
  const tasksHome = buildHomeTasksModel(tracker, progress.tasksUi.seenCompletions);
  const tasksNoteNew = tasksHome.unseen > 0 ? 'tasks-note-new' : '';
  const coins = getCoins(progress);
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
        <button type="button" class="coin-pill" id="homeCoins" aria-label="Монеты: ${coins}. Открыть сундуки" title="${
          progress.demoUnlockAll ? 'В тестовом режиме монеты не начисляются' : 'Монеты за уровни и задания · открыть сундуки'
        }">
          <span class="coin-ico" aria-hidden="true">${ICON.coin}</span>
          <b class="coin-balance" id="coinBalance" data-coins="${coins}">${coins}</b>
          <span class="coin-pill-go" aria-hidden="true">›</span>
        </button>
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
          <div class="home-actions-row">
            <button class="btn btn-soft" id="btnLevels">Все уровни</button>
            <button class="btn btn-soft btn-hardcore" id="btnHardcore" aria-label="Хардкор: ${hardcoreCompletedCount()} из ${HARDCORE_LEVELS.length}">
              <span class="hc-ico" aria-hidden="true">${ICON.hardcore}</span>
              <span>Хардкор</span>
              <small>${hardcoreCompletedCount()}/${HARDCORE_LEVELS.length}</small>
            </button>
          </div>
        </div>

        <div class="home-progress">
          <div class="hp-row"><span>Пройдено</span><b>${done} из ${LEVELS.length}</b></div>
          <div class="bar"><i style="width:${pct}%"></i></div>
        </div>

        <div class="home-collection-row home-tasks-row">
          <button class="lab-card tasks-card" id="btnTasks" aria-label="Задания">
            <span class="collection-icon" aria-hidden="true">${ICON.tasks}</span>
            <span class="collection-copy">
              <b>Задания<span class="tasks-count-pill">${tasksHome.doneOnce}/${tasksHome.onceTotal}</span></b>
              <small>Повторяемые сейчас: ${tasksHome.doneRepeat} из ${tasksHome.activeRepeat}</small>
              <small class="collection-next ${tasksNoteNew}">${tasksHome.homeNote}</small>
            </span>
            ${
              tasksHome.unseen > 0
                ? `<span class="tasks-new-badge" aria-label="Новых выполнений: ${tasksHome.unseen}">${tasksHome.unseen}</span>`
                : ''
            }
            <span class="collection-arrow" aria-hidden="true">→</span>
          </button>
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
          <button class="sound-toggle collection-sound music-toggle ${settings.music ? 'on' : ''}" id="btnMusic" aria-pressed="${settings.music}" aria-label="${settings.music ? 'Выключить музыку' : 'Включить музыку'}" title="${settings.music ? 'Музыка включена' : 'Музыка выключена'}">
            ${settings.music ? ICON.musicOn : ICON.musicOff}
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
  $('#btnHardcore').onclick = () => showHardcoreModal();
  $('#btnTasks').onclick = () => renderTasksScreen(TASKS_TAB_NOW);
  $('#btnCollection').onclick = () => showCollectionModal('styles');
  $('#homeCoins').onclick = () => showChestsModal();

  const testOff = document.getElementById('btnTestOff');
  if (testOff) {
    testOff.onclick = () => {
      setTestMode(false);
      renderHome();
      showToast('Тестовый режим выключен', 'info');
    };
  }

  const musicBtn = $('#btnMusic');
  musicBtn.onclick = () => {
    settings.music = !settings.music;
    sound.setMusicEnabled(settings.music);
    saveSettings(settings);
    renderHome();
  };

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
/** «Натрое»: пути двух линий; currentPath всегда указывает на активную (triPaths[triActive]). */
let triPaths: [Point[], Point[]] = [[], []];
let triActive = 0;
let triInvalid = false;
let svgOtherEl: SVGSVGElement | null = null;
/** Кэш отрисовки неактивной линии «Натрое»: перерисовываем только при изменениях. */
let triOtherKey = '';
let triOtherSvg: SVGSVGElement | null = null;
let triMarkersActive = -1;

/**
 * Бесконечные SVG-анимации (бегущий пунктир, пульсация засечек/ручки, декор стилей
 * линий) дороги: каждая заставляет браузер пересчитывать стили и layout SVG каждый
 * кадр. Пока палец ведёт линию (или идёт победное затухание), ставим их на паузу
 * через Web Animations API; конечные анимации появления отрезков не трогаем.
 * После отпускания пальца анимации продолжаются с того же места.
 */
const pausedLineAnims = new Set<Animation>();

function pauseAmbientLineAnimations(): void {
  for (const svg of [svgEl, svgOtherEl]) {
    if (!svg || !svg.isConnected) continue;
    let anims: Animation[] = [];
    try {
      anims = svg.getAnimations({ subtree: true });
    } catch {
      anims = [];
    }
    for (const a of anims) {
      const timing = a.effect?.getTiming?.();
      if (!timing || timing.iterations !== Infinity) continue;
      if (a.playState !== 'running') continue;
      try {
        a.pause();
        pausedLineAnims.add(a);
      } catch {
        // ignore
      }
    }
  }
}

function resumeAmbientLineAnimations(): void {
  if (pausedLineAnims.size === 0) return;
  for (const a of pausedLineAnims) {
    try {
      const target = (a.effect as KeyframeEffect | null)?.target;
      if (target && target.isConnected) void a.play();
    } catch {
      // ignore
    }
  }
  pausedLineAnims.clear();
}

function syncLineAnimationState(): void {
  if (drawing || solved) pauseAmbientLineAnimations();
  else resumeAmbientLineAnimations();
}
let drawing = false;
let solved = false;
let invalidPath = false;
let activePointerId: number | null = null;
let resultTimeout = 0;
let monolithFlashTimer = 0;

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
/** Кэш геометрии поля на время жеста: pointermove не читает layout на каждом событии. */
let wrapRectCache: DOMRect | null = null;
/** Длина эталонного пути уровня (для прогресса живого разъединения), считается один раз. */
let solutionPathLen = 1;
let lastCellVars: string[] = [];
let cellUnitW = 1;
let cellUnitH = 1;
const SPLIT_DIST_PCT = 30;
const SPLIT_ROT_DEG = 2.4;
const LIVE_SPLIT_MAX = 0.98;
/** После победы каждая половина стягивается к своему центру тяжести внутри своей области. */
const SOLVED_COMPRESS = 0.18;
const SOLVED_GAP = 0.025;
const SOLVED_LINE_CLEARANCE = 0.092;
/** Тонкий контур вокруг силуэта сжатой половины (отступ и толщина линии в клетках сетки). */
const GROUP_PAD = 0.075;
const GROUP_LINE = 0.036;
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
  zipper: 0.15,
  paws: 0.13,
  road: 0.18,
  brick: 0.15,
  rope: 0.15,
  magnet: 0.18,
  equalizer: 0.18,
  feather: 0.16,
  phone: 0.15,
  thermometer: 0.12,
  braid: 0.13,
  beads: 0.1,
  dna: 0.15,
  vitrage: 0.14,
  honey: 0.17,
  garland: 0.26,
  film: 0.14,
  puzzle: 0.17,
  octopus: 0.15,
  magma: 0.18,
};
let statusEl: HTMLElement;
let timerEl: HTMLElement;
let level: Level;

const DEFAULT_STATUS = 'Веди линию от любой засечки к другой';
let defaultStatus = DEFAULT_STATUS;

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

function panelMarkup(levelData: Level, parts = 2): string {
  const totals = colorTotal(levelData);
  const order = COLOR_ORDER.filter((c) => levelData.colors.includes(c));
  const items = order.map((ch) => {
    const info = colorInfo(ch);
    return { ch, info, share: Math.floor((totals[ch] ?? 0) / parts) };
  });
  const label = parts === 3 ? 'Поровну в каждой из трёх частей' : 'Поровну в каждой половине';

  return `<section class="color-panel panel-set${parts === 3 ? ' tri-panel' : ''}" aria-label="${label}">
      <div class="${items.length >= 5 ? 'set-row five' : 'set-row'}" data-colors="${items.length}">
        ${items
          .map(
            (it) =>
              `<div class="set-tile c-${it.ch.toLowerCase()}" data-color="${it.ch.toLowerCase()}"><b>${it.share}</b><i class="tile-glyph">${glyphSvg(it.ch)}</i></div>`,
          )
          .join('')}
      </div>
    </section>`;
}

function cutLayerMarkup(levelData: Level): string {
  const [sx, sy] = levelData.start;
  const [ex, ey] = levelData.end;
  // На поле 8×8 засечки чуть крупнее в единицах сетки, чтобы оставаться читаемыми.
  const big = levelData.size >= 8;
  const nr = big ? 0.28 : 0.23;
  const nd = big ? 0.07 : 0.055;
  return `
    <g class="markers">
      <circle class="notch-end" cx="${sx}" cy="${sy}" r="${nr}"/>
      <circle class="notch-end-dot" cx="${sx}" cy="${sy}" r="${nd}"/>
      <circle class="notch-end" cx="${ex}" cy="${ey}" r="${nr}"/>
      <circle class="notch-end-dot" cx="${ex}" cy="${ey}" r="${nd}"/>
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

/**
 * Разметка поля «Натрое»: четыре засечки двух линий (цветные диски с номерами 1 и 2)
 * и слои активной линии. Неактивная линия рисуется в отдельном SVG-слое (tri-other-layer).
 */
function triCutLayerMarkup(levelData: Level): string {
  const lines = triLines(levelData);
  const n = levelData.size;
  const nr = n >= 8 ? 0.27 : n <= 3 ? 0.2 : 0.225;
  const pairs = lines
    .map((ln, k) => {
      const marks = [ln.start, ln.end]
        .map(
          (p) =>
            `<g class="tri-notch tri-line-${k}" transform="translate(${p[0]} ${p[1]})"><circle class="tri-notch-disc" r="${nr}"/><text class="tri-notch-num" text-anchor="middle" dominant-baseline="central">${k + 1}</text></g>`,
        )
        .join('');
      return `<g class="tri-pair tri-pair-${k}">${marks}</g>`;
    })
    .join('');
  return `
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
    </g>
    <g class="markers tri-markers">${pairs}</g>`;
}

/** Второй SVG-слой для неактивной линии «Натрое» (встроенные стили рисуются своими polyline/segments). */
function triOtherLayerMarkup(levelData: Level): string {
  const n = levelData.size;
  return `<svg class="cut-layer tri-other-layer" id="cutLayerOther" data-style="${settings.lineStyle}" viewBox="0 0 ${n} ${n}" aria-hidden="true">
      <g class="line-group">
        <polyline class="other-halo" points="" fill="none" style="display:none"/>
        <polyline class="other-main" points="" fill="none" style="display:none"/>
      </g>
      <g class="segments tri-other-segs"></g>
    </svg>`;
}

function startLevel(index: number): void {
  window.clearTimeout(resultTimeout);
  window.clearTimeout(monolithFlashTimer);
  hideOverlay();
  resetClock();
  stopClock();

  const hardcore = playMode === 'hardcore';
  const list = hardcore ? HARDCORE_LEVELS : LEVELS;
  const clampedIndex = Math.max(0, Math.min(list.length - 1, index));

  currentView = 'game';
  currentIndex = clampedIndex;
  currentLevel = list[currentIndex];
  level = currentLevel;
  solutionPathLen = Math.max(0.0001, pathLength(level.solution));
  const triMode = isTriLevel(level);
  currentPath = [];
  triPaths = [[], []];
  triActive = 0;
  triInvalid = false;
  triOtherKey = '';
  triOtherSvg = null;
  triMarkersActive = -1;
  pausedLineAnims.clear();
  drawing = false;
  solved = false;
  invalidPath = false;
  activePointerId = null;
  renderedEdges = [];
  defaultStatus = triMode ? TRI_DEFAULT_STATUS : DEFAULT_STATUS;
  attempt = {
    undoCount: 0,
    resetCount: 0,
    invalidCount: 0,
    strokes: 0,
    startedAtNotch: null,
  };
  if (!hardcore && applyLevelStart(tracker, level.id, Boolean(progress.demoUnlockAll))) {
    saveAll();
  }

  const n = level.size;
  document.title = hardcore ? `Пополам · Хардкор ${level.id}` : `Пополам · Уровень ${level.id}`;

  app.innerHTML = `
    <div class="phone game${triMode ? ' tri-game' : ''}${hardcore ? ' hardcore-game' : ''}">
      <header class="game-top">
        <button class="icon-btn" id="btnBack" aria-label="Назад">${ICON.back}</button>
        <div class="level-info">
          <div class="level-name">${hardcore ? `Хардкор · ${level.id} из ${HARDCORE_LEVELS.length}` : `Уровень ${level.id}`}</div>
          <div class="level-sub">${n}×${n} · ${level.colors.length} ${plural(level.colors.length, ['цвет', 'цвета', 'цветов'])}${triMode ? ' · Натрое · три части' : ''}${isBlocksLevel(level) ? ' · монолиты' : ''}</div>
        </div>
        <div class="top-right">
          <button class="icon-btn sym-btn" id="btnSymbols" aria-label="Символы на клетках: форма дублирует цвет" aria-pressed="${settings.symbols}" title="Символы на клетках">${ICON.shapes}</button>
          <div class="timer" id="timer">00:00</div>
        </div>
      </header>

      <div class="game-main">
        <div class="board-card${level.noBg ? ' no-bg' : ''}">
          <div class="board-wrap" id="boardWrap" data-n="${n}" data-mode="${triMode ? 'tri' : ''}" style="--n:${n}">
            <div class="board" id="board"></div>
            <svg class="cut-layer" id="cutLayer" data-style="${settings.lineStyle}" viewBox="0 0 ${n} ${n}" aria-hidden="true">${triMode ? triCutLayerMarkup(level) : cutLayerMarkup(level)}</svg>
            ${triMode ? triOtherLayerMarkup(level) : ''}
          </div>
        </div>

        <div class="status" id="status">${defaultStatus}</div>

        ${triMode ? panelMarkup(level, 3) : panelMarkup(level)}
      </div>

      <footer class="game-controls">
        <button class="ctrl-btn" id="btnUndo">${ICON.undo}<span>Отменить</span></button>
        <button class="ctrl-btn" id="btnReset">${ICON.reset}<span>Заново</span></button>
      </footer>
    </div>`;

  wrapEl = $('#boardWrap');
  wrapRectCache = null;
  boardEl = $('#board');
  svgEl = $('#cutLayer') as unknown as SVGSVGElement;
  svgEl.style.zIndex = '3';
  svgOtherEl = triMode ? ((document.getElementById('cutLayerOther') as unknown as SVGSVGElement | null) ?? null) : null;
  lineHalo = $('#lineHalo') as unknown as SVGPolylineElement;
  lineMain = $('#lineMain') as unknown as SVGPolylineElement;
  segmentsLayer = $('#segmentsLayer') as unknown as SVGGElement;
  segmentsLayer.innerHTML = '';
  tipHandle = $('#tipHandle') as unknown as SVGGElement;
  statusEl = $('#status');
  timerEl = $('#timer');
  cellEls = [];

  // build board: обычные клетки + плиты-монолиты (mode === 'blocks')
  cellEls = new Array(n * n);
  boardEl.style.setProperty('--n', String(n));
  const { blockOf } = blockLookup(level);
  const frag = document.createDocumentFragment();
  for (const plate of blockPlates(level)) {
    // Цвет клетки задаётся в CSS по data-color (базовая палитра — style.css, переопределения — в темах).
    const el = document.createElement('div');
    el.className = 'cell monolith';
    el.style.gridRow = `${plate.row + 1} / span ${plate.rows}`;
    el.style.gridColumn = `${plate.col + 1} / span ${plate.cols}`;
    el.style.setProperty('--pc', String(plate.cols));
    el.dataset.monolith = String(plate.index);
    el.dataset.color = plate.color.toLowerCase();
    el.innerHTML = `<i class="cell-glyph">${glyphSvg(plate.color)}</i>`;
    for (const idx of plate.cells) cellEls[idx] = el;
    frag.appendChild(el);
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const idx = r * n + c;
      if (blockOf[idx] >= 0) continue; // клетка уже внутри плиты
      const ch = level.rows[r][c];
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.cell = String(idx);
      cell.dataset.color = ch.toLowerCase();
      cell.innerHTML = `<i class="cell-glyph">${glyphSvg(ch)}</i>`;
      cellEls[idx] = cell;
      frag.appendChild(cell);
    }
  }
  boardEl.appendChild(frag);
  lastCellVars = new Array(cellEls.length).fill('');
  // реальный размер одиночной клетки в единицах сетки: меряем не плиту-монолит
  const wr = wrapEl.getBoundingClientRect();
  const probe = boardEl.querySelector<HTMLElement>('.cell:not(.monolith)') ?? cellEls.find(Boolean) ?? null;
  const cr = probe?.getBoundingClientRect();
  cellUnitW = wr.width > 10 && cr ? (cr.width / wr.width) * n : 0.82;
  cellUnitH = wr.height > 10 && cr ? (cr.height / wr.height) * n : cellUnitW;

  const boardCard = wrapEl.closest('.board-card') as HTMLElement | null;
  (boardCard ?? wrapEl).addEventListener('pointerdown', onPointerDown);
  wrapEl.addEventListener('pointermove', onPointerMove);
  wrapEl.addEventListener('pointerup', onPointerEnd);
  wrapEl.addEventListener('pointercancel', onPointerEnd);
  wrapEl.addEventListener('lostpointercapture', onPointerEnd);

  $('#btnBack').onclick = () => {
    renderHome();
    if (hardcore) showHardcoreModal();
  };
  $('#btnUndo').onclick = onUndo;
  $('#btnReset').onclick = onReset;
  const symBtn = $('#btnSymbols');
  symBtn.onclick = () => {
    settings.symbols = !settings.symbols;
    applySymbols();
    saveSettings(settings);
    symBtn.setAttribute('aria-pressed', String(settings.symbols));
    showToast(
      settings.symbols ? 'Символы включены: форма подскажет цвет' : 'Символы на клетках выключены',
      'info',
    );
  };

  renderLine();
  updateControls();
  setStatus(defaultStatus, '');
  updateTimerText();
}

function updateControls(): void {
  const undoBtn = document.getElementById('btnUndo') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('btnReset') as HTMLButtonElement | null;
  const tri = Boolean(level && isTriLevel(level));
  const otherLen = tri ? triPaths[1 - triActive].length : 0;
  if (undoBtn) undoBtn.disabled = solved || (currentPath.length <= 1 && otherLen <= 1);
  if (resetBtn) resetBtn.disabled = solved || (currentPath.length === 0 && otherLen === 0);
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

  // Быстрый путь (большинство клеток): по нормали на полную величину свободно —
  // не считаем 12 тригонометрических направлений и не перебираем шаги.
  const exFull = hw * cos + hh * sin;
  const eyFull = hw * sin + hh * cos;
  if (isClear(cx + nx * maxT, cy + ny * maxT, exFull, eyFull)) {
    return { nx, ny, frac: 1, scale: 1 };
  }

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
    applyCellTransform(cell, tx, ty, rot, cellScale);
  }
}

/**
 * Задаёт трансформацию клетки. CSS-переменные остаются для совместимости и тестов,
 * но сама transform пишется напрямую: тогда браузер анимирует её на композиторе,
 * не пересчитывая стили всех клеток на каждом кадре (переменная в transform мешала этому).
 */
function applyCellTransform(cell: HTMLElement, txPct: number, tyPct: number, rotDeg: number, scale: number): void {
  const tx = txPct.toFixed(2);
  const ty = tyPct.toFixed(2);
  const rot = rotDeg.toFixed(2);
  const sc = scale.toFixed(3);
  cell.style.transform = `translate(${tx}%, ${ty}%) rotate(${rot}deg) scale(${sc})`;
}

function setCellFinal(index: number, txPct: number, tyPct: number, rotDeg: number, scale: number): void {
  const cell = cellEls[index];
  if (!cell) return;
  const key = `${txPct.toFixed(2)}|${tyPct.toFixed(2)}|${rotDeg.toFixed(2)}|${scale.toFixed(3)}`;
  if (lastCellVars[index] !== key) {
    lastCellVars[index] = key;
    applyCellTransform(cell, txPct, tyPct, rotDeg, scale);
  }
}

interface SolvedCell {
  index: number;
  r: number;
  c: number;
  side: number;
  cx: number;
  cy: number;
  rotDeg: number;
  scale: number;
  /** Финальная позиция центра клетки в координатах сетки. */
  x: number;
  y: number;
  /** Клетка внутри монолита: плита движется/масштабируется целиком и не сжимается по частям. */
  locked?: boolean;
}

/**
 * После победы клетки каждой половины стягиваются к её центру тяжести (не более
 * чем на SOLVED_COMPRESS по пути к центроиду), оставаясь на своей стороне линии.
 * Сдвиг каждой клетки ограничивается зазором от линии и от других клеток.
 */
function computeSolvedCells(validation: { side: Int8Array }, segs: CutSegmentBox[]): SolvedCell[] {
  const n = level.size;
  const total = n * n;
  const { blockOf } = blockLookup(level);
  const cells: SolvedCell[] = [];
  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / n);
    const c = i % n;
    cells.push({
      index: i,
      r,
      c,
      side: validation.side[i] === 0 ? 0 : Math.max(1, validation.side[i]),
      cx: c + 0.5,
      cy: r + 0.5,
      rotDeg: 0,
      scale: 1,
      x: c + 0.5,
      y: r + 0.5,
      locked: blockOf[i] >= 0,
    });
  }

  // Центр тяжести каждой части: 2 половины в классике или 3 области в «Натрое».
  const sideValues = Array.from(new Set(cells.map((cell) => cell.side))).sort((a, b) => a - b);
  const centroids = new Map<number, { x: number; y: number }>();
  for (const side of sideValues) {
    const group = cells.filter((cell) => cell.side === side);
    const cnt = Math.max(1, group.length);
    centroids.set(side, {
      x: group.reduce((sum, cell) => sum + cell.cx, 0) / cnt,
      y: group.reduce((sum, cell) => sum + cell.cy, 0) / cnt,
    });
  }
  const centroidOf = (side: number): { x: number; y: number } => centroids.get(side) ?? { x: 0, y: 0 };

  const scale = Math.max(
    0.84,
    Math.min(1, (1 - SOLVED_COMPRESS - 0.035) / Math.max(cellUnitW, cellUnitH)),
  );
  for (const cell of cells) cell.scale = scale;
  const hw = (cellUnitW * scale) / 2;
  const hh = (cellUnitH * scale) / 2;
  const clearance = SOLVED_LINE_CLEARANCE;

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
    const ca = centroidOf(a.side);
    const cb = centroidOf(b.side);
    const da = Math.hypot(a.cx - ca.x, a.cy - ca.y);
    const db = Math.hypot(b.cx - cb.x, b.cy - cb.y);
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
    if (cell.locked) continue;
    const g = centroidOf(cell.side);
    const tx = cell.x + (g.x - cell.x) * SOLVED_COMPRESS;
    const ty = cell.y + (g.y - cell.y) * SOLVED_COMPRESS;
    moveCellToward(cell, tx, ty);
  }

  // Несколько проходов уточнения: подтягиваем оставшиеся клетки к их целям,
  // когда соседи уже сдвинулись и появилось свободное место.
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const cell of order) {
      if (cell.locked) continue;
      const g = centroidOf(cell.side);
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

/**
 * После победы каждая сжатая половина обводится тонким контуром (текущий цвет темы)
 * по фактическому силуэту своих клеток — без фоновых заливок и без старых границ.
 */
function buildSplitLayer(n: number, cells: SolvedCell[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'split-layer');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  svg.setAttribute('aria-hidden', 'true');

  const uid = `sp${level.id}`;
  const pad = GROUP_PAD;
  const line = GROUP_LINE;
  const innerPad = Math.max(0.004, pad - line);
  const sideValues = Array.from(new Set(cells.map((cell) => cell.side))).sort((a, b) => a - b);
  const sides: Array<{ side: number; cells: SolvedCell[] }> = sideValues.map((side) => ({
    side,
    cells: cells.filter((cell) => cell.side === side),
  }));
  let defs = '';
  let groups = '';
  const { blockOf } = blockLookup(level);
  const plates = blockPlates(level);
  for (const s of sides) {
    if (!s.cells.length) continue;
    const maskId = `${uid}-outline-${s.side}`;
    // Силуэт половины: обычные клетки + цельные прямоугольники монолитов (без внутренних швов).
    const forms: Array<{ x: number; y: number; w: number; h: number }> = [];
    const seenBlocks = new Set<number>();
    for (const cell of s.cells) {
      const blockIndex = blockOf[cell.index] ?? -1;
      if (blockIndex >= 0) {
        if (seenBlocks.has(blockIndex)) continue;
        seenBlocks.add(blockIndex);
        const plate = plates[blockIndex];
        if (!plate) continue;
        forms.push({
          x: plate.col + plate.cols / 2,
          y: plate.row + plate.rows / 2,
          w: cellUnitW * plate.cols * cell.scale,
          h: cellUnitH * plate.rows * cell.scale,
        });
      } else {
        forms.push({
          x: cell.x,
          y: cell.y,
          w: cellUnitW * cell.scale,
          h: cellUnitH * cell.scale,
        });
      }
    }
    const rects = (ext: number): string =>
      forms
        .map((form) => {
          const w = form.w + ext * 2;
          const h = form.h + ext * 2;
          const x = form.x - w / 2;
          const y = form.y - h / 2;
          const rx = Math.max(0.02, ext);
          return `<rect x="${x.toFixed(4)}" y="${y.toFixed(4)}" width="${w.toFixed(4)}" height="${h.toFixed(4)}" rx="${rx.toFixed(4)}"/>`;
        })
        .join('');
    defs += `
      <mask id="${maskId}" maskUnits="userSpaceOnUse" x="-0.5" y="-0.5" width="${n + 1}" height="${n + 1}">
        <rect x="-0.5" y="-0.5" width="${n + 1}" height="${n + 1}" fill="#000"/>
        <g class="outline-pad" fill="#fff">${rects(pad)}</g>
        <g class="outline-cut" fill="#000">${rects(innerPad)}</g>
      </mask>`;
    groups += `
      <g class="half-plate-group half-${s.side}">
        <rect class="group-outline" x="-0.5" y="-0.5" width="${n + 1}" height="${n + 1}" fill="currentColor" opacity="0.72" mask="url(#${maskId})"/>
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
  const { blockOf } = blockLookup(level);

  if (invalidPath || currentPath.length < 2) {
    for (let i = 0; i < cellEls.length; i++) {
      if (blockOf[i] >= 0) continue;
      setCellSplit(i, 0, 1, 0, 0, 0);
    }
    return;
  }

  const n = level.size;
  const progress = Math.max(0, Math.min(1, pathLength(currentPath) / solutionPathLen));
  const factor = LIVE_SPLIT_MAX * (0.78 + 0.22 * progress);
  const spread = SPLIT_DIST_PCT;
  const segs = cutSegmentBoxes(currentPath);

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const px = c + 0.5;
      const py = r + 0.5;
      const idx = r * n + c;
      if (blockOf[idx] >= 0) continue; // плита-монолит не раздвигается по частям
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

/**
 * Рисует линию в произвольный SVG-слой (используется для неактивной линии «Натрое»):
 * поддерживает встроенные стили (classic/ribbon/thread/dashed) и все дополнительные.
 */
function renderStaticLine(
  svg: SVGSVGElement,
  style: LineStyleId,
  path: Point[],
  opts: { solved: boolean; invalid: boolean; drawing: boolean },
): void {
  const hasLine = path.length >= 2;
  if (svg.dataset.style !== style) svg.dataset.style = style;
  const lineGroup = svg.querySelector('.line-group') as SVGGElement | null;
  const segs = svg.querySelector('.segments') as SVGGElement | null;
  if (isExtraLineStyle(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    if (segs) segs.style.display = 'none';
    clearNewLine(svg);
    clearNewLine20(svg);
    renderExtraLine(svg, style, path, opts);
    return;
  }
  if (isNewLineStyle(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    if (segs) segs.style.display = 'none';
    clearExtraLine(svg);
    clearNewLine20(svg);
    renderNewLine(svg, style, path, opts);
    return;
  }
  if (isNewLine20Style(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    if (segs) segs.style.display = 'none';
    clearExtraLine(svg);
    clearNewLine(svg);
    renderNewLine20(svg, style, path, opts);
    return;
  }
  clearExtraLine(svg);
  clearNewLine(svg);
  clearNewLine20(svg);
  svg.classList.toggle('invalid', opts.invalid);
  svg.classList.toggle('success', opts.solved);
  const classic = style === 'classic';
  if (lineGroup) lineGroup.style.display = classic && hasLine ? 'inline' : 'none';
  if (segs) {
    segs.style.display = classic ? 'none' : 'inline';
    if (segs.innerHTML !== '') segs.innerHTML = '';
  }
  if (classic) {
    const pts = path.map((p) => `${p[0]},${p[1]}`).join(' ');
    for (const el of Array.from(svg.querySelectorAll<SVGPolylineElement>('.line-group polyline'))) {
      if (hasLine) {
        el.setAttribute('points', pts);
        el.style.display = '';
      } else {
        el.style.display = 'none';
      }
    }
  } else if (segs && hasLine) {
    for (let i = 0; i + 1 < path.length; i++) {
      segs.appendChild(createSegmentEl(path[i], path[i + 1], style as SegmentStyleId, 0));
    }
  }
}

/** Подсветка пары засечек активной линии «Натрое». */
function updateTriMarkers(): void {
  if (!svgEl || triMarkersActive === triActive) return;
  triMarkersActive = triActive;
  svgEl.querySelectorAll<SVGGElement>('.tri-pair').forEach((g, k) => {
    g.classList.toggle('is-active', k === triActive);
  });
}

/** Рисует неактивную линию «Натрое» в отдельном слое (с кэшем по пути/стилю/состоянию). */
function renderTriOther(): void {
  if (!isTriLevel(level) || !svgOtherEl) return;
  const other = triPaths[1 - triActive];
  let pointsKey = '';
  for (let i = 0; i < other.length; i++) pointsKey += `${other[i][0]},${other[i][1]};`;
  const key = `${settings.lineStyle}|${solved ? 1 : 0}|${triInvalid ? 1 : 0}|${pointsKey}`;
  if (key !== triOtherKey || triOtherSvg !== svgOtherEl) {
    triOtherKey = key;
    triOtherSvg = svgOtherEl;
    renderStaticLine(svgOtherEl, settings.lineStyle, other, {
      solved,
      invalid: triInvalid && !solved,
      drawing: false,
    });
  }
  updateTriMarkers();
}

/** Переключает активную линию «Натрое» (currentPath начинает указывать на её путь). */
function setTriActive(k: number): void {
  if (!isTriLevel(level)) return;
  triActive = k === 1 ? 1 : 0;
  currentPath = triPaths[triActive];
  renderedEdges = [];
  if (segmentsLayer) segmentsLayer.innerHTML = '';
}

function renderLine(): void {
  if (level && isTriLevel(level)) renderTriOther();
  const style = settings.lineStyle;
  const hasLine = currentPath.length >= 2;
  const isClassic = style === 'classic';
  if (svgEl.dataset.style !== style) svgEl.dataset.style = style;
  svgEl.classList.toggle('is-drawing', drawing);

  const lineGroup = svgEl.querySelector('.line-group') as SVGGElement | null;

  if (isExtraLineStyle(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    segmentsLayer.style.display = 'none';
    tipHandle.style.display = 'none';
    clearNewLine(svgEl);
    clearNewLine20(svgEl);
    svgEl.classList.toggle('invalid', invalidPath && !solved);
    svgEl.classList.toggle('success', solved);
    renderExtraLine(svgEl, style, currentPath, {
      solved,
      invalid: invalidPath && !solved,
      drawing,
    });
    updateLiveSplit();
    updateControls();
    syncLineAnimationState();
    return;
  }
  if (isNewLineStyle(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    segmentsLayer.style.display = 'none';
    tipHandle.style.display = 'none';
    clearExtraLine(svgEl);
    clearNewLine20(svgEl);
    svgEl.classList.toggle('invalid', invalidPath && !solved);
    svgEl.classList.toggle('success', solved);
    renderNewLine(svgEl, style, currentPath, {
      solved,
      invalid: invalidPath && !solved,
      drawing,
    });
    updateLiveSplit();
    updateControls();
    syncLineAnimationState();
    return;
  }
  if (isNewLine20Style(style)) {
    if (lineGroup) lineGroup.style.display = 'none';
    segmentsLayer.style.display = 'none';
    tipHandle.style.display = 'none';
    clearExtraLine(svgEl);
    clearNewLine(svgEl);
    svgEl.classList.toggle('invalid', invalidPath && !solved);
    svgEl.classList.toggle('success', solved);
    renderNewLine20(svgEl, style, currentPath, {
      solved,
      invalid: invalidPath && !solved,
      drawing,
    });
    updateLiveSplit();
    updateControls();
    syncLineAnimationState();
    return;
  }
  clearExtraLine(svgEl);
  clearNewLine(svgEl);
  clearNewLine20(svgEl);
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
  syncLineAnimationState();
}

// ---------- Pointer handling ----------
function boardRect(): DOMRect {
  if (!wrapRectCache) wrapRectCache = wrapEl.getBoundingClientRect();
  return wrapRectCache;
}

function eventToGrid(ev: PointerEvent): { gx: number; gy: number } {
  const rect = boardRect();
  const n = level.size;
  return {
    gx: ((ev.clientX - rect.left) / rect.width) * n,
    gy: ((ev.clientY - rect.top) / rect.height) * n,
  };
}

function isEndpoint(p: Point): boolean {
  if (isTriLevel(level)) {
    const ln = triLines(level)[triActive];
    return samePoint(p, ln.start) || samePoint(p, ln.end);
  }
  return samePoint(p, level.start) || samePoint(p, level.end);
}

/** Конец пути — это вторая засечка (не та, с которой начали вести линию). */
function isFinishOfPath(p: Point): boolean {
  if (currentPath.length < 2) return false;
  const origin = currentPath[0];
  if (isTriLevel(level)) {
    const ln = triLines(level)[triActive];
    const target = samePoint(origin, ln.start) ? ln.end : ln.start;
    return p[0] === target[0] && p[1] === target[1];
  }
  const target = samePoint(origin, level.start) ? level.end : level.start;
  return p[0] === target[0] && p[1] === target[1];
}

function isBoundary(p: Point): boolean {
  const n = level.size;
  return p[0] === 0 || p[0] === n || p[1] === 0 || p[1] === n;
}

/** Проведена ли линия «Натрое» целиком: от одной своей засечки до другой. */
function triPathComplete(path: Point[], lineState: TriLineState): boolean {
  if (path.length < 2) return false;
  const first = path[0];
  const last = path[path.length - 1];
  return (
    (samePoint(first, lineState.start) && samePoint(last, lineState.end)) ||
    (samePoint(first, lineState.end) && samePoint(last, lineState.start))
  );
}

/** Текст статуса «Натрое», когда обе линии ещё не завершены. */
function triStatusText(): string {
  const lines = triLines(level);
  const other = 1 - triActive;
  const activeDone = triPathComplete(triPaths[triActive], lines[triActive]);
  const otherDone = triPathComplete(triPaths[other], lines[other]);
  if (activeDone && !otherDone) return `Линия ${triActive + 1} готова! Проведи линию ${other + 1}`;
  if (!activeDone && otherDone) return `Линия ${other + 1} готова! Заверши линию ${triActive + 1}`;
  return defaultStatus;
}

/** Нажатие на поле в режиме «Натрое»: выбор линии по ближайшей засечке или кончику линии. */
function onTriPointerDown(ev: PointerEvent, gx: number, gy: number): void {
  const lines = triLines(level);
  let best: { line: number; notch: Point | null; dist: number } | null = null;
  for (let k = 0; k < 2; k++) {
    const ln = lines[k];
    const consider = (notch: Point | null, dist: number): void => {
      if (dist > 0.58) return;
      if (!best || dist < best.dist) best = { line: k, notch, dist };
    };
    consider(ln.start, Math.hypot(gx - ln.start[0], gy - ln.start[1]));
    consider(ln.end, Math.hypot(gx - ln.end[0], gy - ln.end[1]));
    const path = triPaths[k];
    const tip = path[path.length - 1];
    if (path.length >= 2 && tip) consider(null, Math.hypot(gx - tip[0], gy - tip[1]));
  }
  if (!best) return;
  const choice: { line: number; notch: Point | null; dist: number } = best;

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
  attempt.strokes += 1;

  if (choice.notch) {
    // Старт линии заново с любой из её двух засечек (или переначало уже проведённой линии).
    setTriActive(choice.line);
    const origin = choice.notch;
    triPaths[triActive] = [[origin[0], origin[1]]];
    currentPath = triPaths[triActive];
    attempt.startedAtNotch = samePoint(origin, lines[triActive].end) ? 'end' : 'start';
    invalidPath = false;
    triInvalid = false;
    svgEl.classList.remove('invalid');
    setStatus(triStatusText(), '');
    sound.start();
  } else {
    // Продолжаем линию с её кончика (если это другая линия — переключаемся на неё).
    if (choice.line !== triActive) setTriActive(choice.line);
    invalidPath = false;
    triInvalid = false;
    svgEl.classList.remove('invalid');
  }
  renderLine();
}

function onPointerDown(ev: PointerEvent): void {
  if (solved || !level) return;
  if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
  // Жест начинается с новой геометрии поля (например, после поворота экрана или смены масштаба).
  wrapRectCache = null;
  const { gx, gy } = eventToGrid(ev);
  if (isTriLevel(level)) {
    onTriPointerDown(ev, gx, gy);
    return;
  }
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
  attempt.strokes += 1;

  if (nearEndpoint) {
    // Линию можно начать с любой из двух одинаковых засечек.
    const origin = nearStart && (!nearEnd || distStart <= distEnd) ? start : end;
    attempt.startedAtNotch = samePoint(origin, level.end) ? 'end' : 'start';
    currentPath = [[origin[0], origin[1]]];
    invalidPath = false;
    svgEl.classList.remove('invalid');
    setStatus(defaultStatus, '');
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
    // «Натрое»: линия не может проходить через узлы второй линии.
    if (isTriLevel(level)) {
      const other = triPaths[1 - triActive];
      if (other.some((p) => p[0] === nx && p[1] === ny)) break;
    }
    // МОНОЛИТ: по внутреннему шву слипшихся клеток резать нельзя — линия упирается и «трясёт» плиту.
    if (isBlockedStep(level, last, candidate)) {
      flashMonolith(blockAtStep(level, last, candidate));
      break;
    }
    if (isBoundary(candidate) && !isEndpoint(candidate)) break;
    if (currentPath.length >= 2 && currentPath.some((p) => samePoint(p, candidate))) break;

    currentPath.push(candidate);
    changed = true;
    if (isEndpoint(candidate)) break;
  }
  return changed;
}

function flashMonolith(blockIndex: number): void {
  if (blockIndex < 0) return;
  const el = boardEl.querySelector<HTMLElement>(`.cell.monolith[data-monolith="${blockIndex}"]`);
  if (!el) return;
  el.classList.remove('nope');
  void el.offsetWidth;
  el.classList.add('nope');
  window.setTimeout(() => el.classList.remove('nope'), 480);
  if (typeof navigator.vibrate === 'function') navigator.vibrate(18);
  setStatus('Монолит не разрезать — у него нет шва', 'hint');
  window.clearTimeout(monolithFlashTimer);
  monolithFlashTimer = window.setTimeout(() => {
    const tip = currentPath[currentPath.length - 1];
    if (!solved && !invalidPath && !(tip && isFinishOfPath(tip))) setStatus(defaultStatus, '');
  }, 1500);
}

/** Состояние после изменения пути в «Натрое»: проверка только когда готовы обе линии. */
function afterTriPathChanged(wasInvalid: boolean): void {
  const lines = triLines(level);
  const other = 1 - triActive;
  const activeDone = triPathComplete(triPaths[triActive], lines[triActive]);
  const otherDone = triPathComplete(triPaths[other], lines[other]);
  if (activeDone && otherDone) {
    const validation = validateTriCut(level, [triPaths[0], triPaths[1]]);
    if (validation.valid) {
      triInvalid = false;
      svgEl.classList.remove('invalid');
      onSolved(validation);
      return;
    }
    triInvalid = true;
    invalidPath = true;
    attempt.invalidCount += 1;
    svgEl.classList.add('invalid');
    setStatus(triMismatchText(validation), 'error');
    highlightMismatchColors(validation.mismatch);
    if (!wasInvalid) sound.invalid();
    scheduleRenderLine();
    return;
  }
  setStatus(triStatusText(), activeDone || otherDone ? 'hint' : '');
  scheduleRenderLine();
}

function afterPathChanged(): void {
  const wasInvalid = invalidPath;
  invalidPath = false;
  svgEl.classList.remove('invalid');
  if (isTriLevel(level)) {
    afterTriPathChanged(wasInvalid);
    return;
  }
  const tip = currentPath[currentPath.length - 1];
  if (tip && isFinishOfPath(tip)) {
    const validation = validateCut(level, currentPath);
    if (validation.valid) {
      onSolved(validation);
      return;
    }
    invalidPath = true;
    attempt.invalidCount += 1;
    svgEl.classList.add('invalid');
    setStatus(mismatchText(level, validation), 'error');
    highlightMismatchColors(
      validation.reason === 'block'
        ? []
        : level.colors.filter((ch) => (validation.left[ch] ?? 0) !== (validation.right[ch] ?? 0)),
    );
    if (!wasInvalid) sound.invalid();
  } else {
    setStatus(defaultStatus, '');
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
  if (solved) return;
  if (isTriLevel(level)) {
    // «Натрое»: отменяем последний отрезок активной линии; если в ней нечего отменять —
    // переключаемся на вторую линию.
    if (triPaths[triActive].length <= 1) {
      const other = 1 - triActive;
      if (triPaths[other].length <= 1) return;
      setTriActive(other);
    }
    triPaths[triActive].pop();
    currentPath = triPaths[triActive];
    attempt.undoCount += 1;
    invalidPath = false;
    triInvalid = false;
    svgEl.classList.remove('invalid');
    sound.back();
    afterPathChanged();
    renderLine();
    return;
  }
  if (currentPath.length <= 1) return;
  currentPath.pop();
  attempt.undoCount += 1;
  invalidPath = false;
  sound.back();
  afterPathChanged();
}

function onReset(): void {
  if (solved) return;
  if (isTriLevel(level)) {
    if (triPaths[0].length > 0 || triPaths[1].length > 0) {
      attempt.resetCount += 1;
      sound.reset();
    }
    triPaths = [[], []];
    triActive = 0;
    currentPath = triPaths[0];
    renderedEdges = [];
    if (segmentsLayer) segmentsLayer.innerHTML = '';
    invalidPath = false;
    triInvalid = false;
    svgEl.classList.remove('invalid');
    afterPathChanged();
    renderLine();
    return;
  }
  if (currentPath.length > 0) {
    attempt.resetCount += 1;
    sound.reset();
  }
  currentPath = [];
  invalidPath = false;
  afterPathChanged();
}

function saveResult(levelData: Level, result: LevelResult): LevelCoinAward {
  // Тестовый режим — песочница: не меняет completed, награды, монеты и статистику заданий.
  if (progress.demoUnlockAll) {
    return {
      kind: 'test-mode',
      awarded: 0,
      balance: getCoins(progress),
      stars: result.stars,
      size: levelData.size,
      maxForStars: levelCoinValue(levelData.size, result.stars),
    };
  }
  const key = String(levelData.id);
  const prev = progress.completed[key];
  const better =
    !prev ||
    result.stars > prev.stars ||
    (result.stars === prev.stars && result.timeMs < prev.timeMs);
  if (better) {
    progress.completed[key] = { timeMs: result.timeMs, stars: result.stars };
  }
  // Монеты: первое прохождение или улучшение звёзд; повтор без улучшения — 0.
  return awardLevelCoins(progress, levelData, prev, result);
}

function onSolved(validation: CutValidation | TriValidation): void {
  solved = true;
  drawing = false;
  invalidPath = false;
  triInvalid = false;
  stopClock();
  sound.success();
  svgEl.classList.remove('invalid');
  svgEl.classList.add('success');
  const triMode = isTriLevel(level);
  // «Натрое»: клетки отодвигаются от обеих линий разреза; в классике — от одной.
  const cutPaths = triMode ? triPaths : [currentPath];
  const segs = cutPaths.flatMap((p) => cutSegmentBoxes(p));
  const solvedCells = computeSolvedCells(validation, segs);
  for (const cell of solvedCells) {
    cellEls[cell.index].classList.add(`side-${cell.side}`);
    const txPct = ((cell.x - cell.cx) / cellUnitW) * 100;
    const tyPct = ((cell.y - cell.cy) / cellUnitH) * 100;
    setCellFinal(cell.index, txPct, tyPct, cell.rotDeg, cell.scale);
  }
  wrapEl.querySelector('.split-layer')?.remove();
  wrapEl.appendChild(buildSplitLayer(level.size, solvedCells));
  (wrapEl.closest('.board-card') as HTMLElement | null)?.classList.add('solved');
  wrapEl.classList.add('solved');
  const successText = triMode ? 'Натрое! Три равные части готовы' : 'Поровну! Отличный разрез';
  setStatus(successText, 'success');
  renderLine();
  launchCelebration();

  const timeMs = elapsedMs;
  const hardcore = playMode === 'hardcore';
  const starTimes = hardcore ? fallbackStarTimes(level) : starTimesForLevel(level);
  const stars = starsForTime(timeMs, starTimes);
  const levelId = level.id;
  if (hardcore) {
    const prev = hardcoreProgress.completed[String(levelId)];
    const better =
      !prev ||
      stars > prev.stars ||
      (stars === prev.stars && timeMs < prev.timeMs);
    if (better) {
      hardcoreProgress.completed[String(levelId)] = { timeMs, stars };
      saveHardcoreProgress();
    }
    resultTimeout = window.setTimeout(() => {
      if (currentLevel && currentLevel.id === levelId && solved) {
        showHardcoreResultModal(level, timeMs, starTimes, stars, prev);
      }
    }, 1300);
    return;
  }
  const beforeStats = getUnlockStats(progress);
  const beforeOpen = new Set(
    allRewardCandidates()
      .filter((c) => isRuleMet(c.rule, beforeStats))
      .map((c) => `${c.kind}:${c.id}`),
  );
  const coinAward = saveResult(level, { timeMs, stars });
  let newChallengeOnce: string[] = [];
  let newChallengeRecurring: string[] = [];
  let challengeCoinsAwarded = 0;
  if (!progress.demoUnlockAll) {
    const solveEvent: SolveEventData = {
      levelId: level.id,
      timeMs,
      hints: 0,
      stars,
      undoCount: attempt.undoCount,
      resetCount: attempt.resetCount,
      invalidCount: attempt.invalidCount,
      strokes: attempt.strokes,
      startedAtNotch: triMode
        ? (attempt.startedAtNotch ?? 'start')
        : currentPath[0] && samePoint(currentPath[0], level.end)
          ? 'end'
          : 'start',
      designStyle: settings.designStyle,
      lineStyle: settings.lineStyle,
      winStyle: settings.winStyle,
      sound: settings.sound,
      at: Date.now(),
      demoUnlockAll: false,
    };
    const solveResult = applyLevelSolve(tracker, solveEvent);
    newChallengeOnce = solveResult.newOnce;
    newChallengeRecurring = solveResult.newRecurring;
    for (const id of newChallengeOnce) {
      const award = awardChallengeCoins(progress, id);
      if (award.awarded > 0) challengeCoinsAwarded += award.awarded;
    }
    for (const key of newChallengeRecurring) {
      const award = awardChallengeCoins(progress, key);
      if (award.awarded > 0) challengeCoinsAwarded += award.awarded;
    }
    // Сохраняем completed, монеты и свежую статистику заданий одним снимком.
    saveAll();
  }
  const finalCoinAward: LevelCoinAward = { ...coinAward, balance: getCoins(progress) };
  const afterStats = getUnlockStats(progress);
  const newRewards = allRewardCandidates()
    .filter((c) => isRuleMet(c.rule, afterStats) && !beforeOpen.has(`${c.kind}:${c.id}`))
    .map((c) => ({ kind: c.kind, id: c.id, name: c.name }));

  resultTimeout = window.setTimeout(() => {
    if (currentLevel && currentLevel.id === levelId && solved) {
      showResultModal(
        level,
        timeMs,
        starTimes,
        stars,
        newRewards,
        newChallengeOnce,
        newChallengeRecurring,
        finalCoinAward,
        challengeCoinsAwarded,
      );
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

function coinRewardMarkup(award: LevelCoinAward): string {
  let value = `+${award.awarded} ${plural(award.awarded, ['монета', 'монеты', 'монет'])}`;
  let note = 'Первое прохождение уровня';
  if (award.kind === 'improve') {
    note = 'Доплата за улучшение результата';
  } else if (award.kind === 'repeat') {
    value = '0 монет';
    note = 'Результат не улучшен — награда не начислена';
  } else if (award.kind === 'test-mode') {
    value = '0 монет';
    note = 'Тестовый режим: монеты не начисляются';
  } else if (award.kind === 'first' && award.stars === 0) {
    value = '0 монет';
    note = 'Медленнее нормы на 1★ — монеты не начислены';
  }
  return `<div class="coin-reward ${award.awarded > 0 ? 'earned' : 'zero'} kind-${award.kind}" id="resultCoins" data-kind="${award.kind}" data-award="${award.awarded}">
      <span class="coin-reward-ico" aria-hidden="true">${ICON.coin}</span>
      <span class="coin-reward-copy">
        <small>Монеты за уровень</small>
        <b id="resultCoinsValue">${value}</b>
        <em>${note}</em>
      </span>
      <span class="coin-reward-bal" aria-label="Баланс монет: ${award.balance}"><span aria-hidden="true">${ICON.coin}</span><b id="resultBalance" data-coins="${award.balance}">${award.balance}</b></span>
    </div>`;
}

function unlockPreviewMarkup(reward: { kind: 'style' | 'line'; id: string }): string {
  if (reward.kind === 'style') {
    const design = DESIGN_STYLES.find((entry) => entry.id === reward.id);
    return `<span class="unlock-preview unlock-preview-style"><span class="style-swatch" style="background:${design?.sw ?? '#9db4c8'}"></span></span>`;
  }
  return `<span class="unlock-preview unlock-preview-line"><span class="line-swatch line-${reward.id}"></span></span>`;
}

function showResultModal(
  levelData: Level,
  timeMs: number,
  starTimes: StarTimes,
  stars: number,
  newRewards: Array<{ kind: 'style' | 'line'; id: string; name: string }> = [],
  newChallengeOnce: string[] = [],
  newChallengeRecurring: string[] = [],
  levelAward: LevelCoinAward = {
    kind: 'repeat',
    awarded: 0,
    balance: getCoins(progress),
    stars,
    size: levelData.size,
    maxForStars: 0,
  },
  challengeCoinsAwarded = 0,
): void {
  const triMode = isTriLevel(levelData);
  const isLast = currentIndex >= LEVELS.length - 1;
  const coinMarkup = coinRewardMarkup(levelAward);
  const rewardMarkup = newRewards.length
    ? `<div class="unlock-reward">
        <span class="unlock-reward-previews">${newRewards.map(unlockPreviewMarkup).join('')}</span>
        <span class="unlock-reward-copy">
          <small>${newRewards.length > 1 ? 'Новые открытия' : 'Новое открытие'}</small>
          <b>${newRewards.map((r) => `${r.kind === 'style' ? 'Стиль' : 'Линия'} «${r.name}»`).join(' · ')}</b>
        </span>
      </div>`
    : '';
  const completedTasks = [
    ...newChallengeOnce.map((id) => ({ key: id, title: challengeTitle(id), reward: challengeReward(baseChallengeId(id)) })),
    ...newChallengeRecurring.map((key) => {
      const base = baseChallengeId(key);
      return { key, title: challengeTitle(base), reward: challengeReward(base) };
    }),
  ];
  const shownTitles = completedTasks.slice(0, 3).map((t) => t.title);
  const moreCount = completedTasks.length - shownTitles.length;
  const challengeCoinsText =
    challengeCoinsAwarded > 0
      ? ` · +${challengeCoinsAwarded} ${plural(challengeCoinsAwarded, ['монета', 'монеты', 'монет'])}`
      : '';
  const tasksMarkup = completedTasks.length
    ? `<div class="result-tasks-wrap">
        <button type="button" class="result-tasks-box" id="btnResultTasks" aria-expanded="false" aria-controls="resultTasksList">
          <span class="result-tasks-ico" aria-hidden="true">${ICON.tasks}</span>
          <span class="result-tasks-copy">
            <small>${completedTasks.length > 1 ? `Выполнено заданий: ${completedTasks.length}` : 'Задание выполнено'}${challengeCoinsText}</small>
            <b>${shownTitles.join(' · ')}${moreCount > 0 ? ` · ещё ${moreCount}` : ''}</b>
            <em class="result-tasks-toggle">Показать задания и награды</em>
          </span>
          <span class="result-tasks-chevron" aria-hidden="true">▾</span>
        </button>
        <div class="result-tasks-list" id="resultTasksList" hidden>
          ${completedTasks
            .map(
              (t) =>
                `<div class="result-task-row"><span class="result-task-check" aria-hidden="true">${ICON.check}</span><span class="result-task-title">${t.title}</span><span class="result-task-reward" title="Награда: ${t.reward} монет"><i class="coin-dot" aria-hidden="true"></i>+${t.reward} ${plural(t.reward, ['монета', 'монеты', 'монет'])}</span></div>`,
            )
            .join('')}
        </div>
      </div>`
    : '';
  showOverlay(`
    <div class="modal result-modal${triMode ? ' tri-result-modal' : ''}">
      <div class="result-badge">${ICON.check}</div>
      <h2 class="modal-title">${triMode ? 'Натрое!' : 'Поровну!'}</h2>
      <div class="modal-sub">Уровень ${levelData.id} · ${levelData.size}×${levelData.size}${triMode ? ' · Натрое' : ''}</div>
      <div class="result-stars">${starsMarkup(stars)}</div>
      <div class="result-stats">
        <div class="rstat"><b>${formatTime(timeMs)}</b><span>время</span></div>
        <div class="rstat"><b>${formatTime(starTimes.three)}</b><span>на 3★</span></div>
        <div class="rstat"><b>${stars}</b><span>${plural(stars, ['звезда', 'звезды', 'звёзд'])}</span></div>
      </div>
      <div class="result-rule">Звёзды по времени: 3★ — до ${formatTime(starTimes.three)} · 2★ — до ${formatTime(starTimes.two)} · 1★ — до ${formatTime(starTimes.one)}${stars === 0 ? ' · медленнее — без звёзд' : ''}</div>
      ${coinMarkup}
      ${rewardMarkup}
      ${tasksMarkup}
      <button class="btn btn-primary btn-with-ico" id="btnNext">
        ${isLast ? 'К уровням' : 'Следующий уровень'}${ICON.play}
      </button>
      <div class="modal-links">
        <button class="link-btn" id="btnReplay">Ещё раз</button>
        <span class="dot-sep">·</span>
        <button class="link-btn" id="btnModalLevels">Все уровни</button>
        <span class="dot-sep">·</span>
        <button class="link-btn" id="btnModalTasks">Задания</button>
      </div>
    </div>`);

  const tasksToggle = document.getElementById('btnResultTasks') as HTMLButtonElement | null;
  const tasksListEl = document.getElementById('resultTasksList');
  if (tasksToggle && tasksListEl) {
    tasksToggle.onclick = () => {
      const open = tasksListEl.hidden;
      tasksListEl.hidden = !open;
      tasksToggle.setAttribute('aria-expanded', String(open));
      tasksToggle.classList.toggle('open', open);
    };
  }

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
  $('#btnModalTasks').onclick = () => {
    hideOverlay();
    renderTasksScreen(TASKS_TAB_NOW);
  };
}

function showHardcoreResultModal(
  levelData: Level,
  timeMs: number,
  starTimes: StarTimes,
  stars: number,
  prev?: LevelResult,
): void {
  const triMode = isTriLevel(levelData);
  const isLast = currentIndex >= HARDCORE_LEVELS.length - 1;
  const record = Boolean(prev && timeMs < prev.timeMs && stars >= prev.stars);
  const bestText = !prev
    ? 'Первое прохождение уровня хардкора'
    : record
      ? `Новый рекорд времени! Было ${formatTime(prev.timeMs)}`
      : `Лучшее время: ${formatTime(Math.min(prev.timeMs, timeMs))}`;
  showOverlay(`
    <div class="modal result-modal hardcore-result-modal${triMode ? ' tri-result-modal' : ''}">
      <div class="result-badge">${ICON.check}</div>
      <h2 class="modal-title">${triMode ? 'Натрое!' : 'Поровну!'}</h2>
      <div class="modal-sub">Хардкор · уровень ${levelData.id} из ${HARDCORE_LEVELS.length} · ${levelData.size}×${levelData.size}${triMode ? ' · Натрое' : ''}${isBlocksLevel(levelData) ? ' · монолиты' : ''}</div>
      <div class="result-stars">${starsMarkup(stars)}</div>
      <div class="result-stats">
        <div class="rstat"><b>${formatTime(timeMs)}</b><span>время</span></div>
        <div class="rstat"><b>${formatTime(starTimes.three)}</b><span>на 3★</span></div>
        <div class="rstat"><b>${stars}</b><span>${plural(stars, ['звезда', 'звезды', 'звёзд'])}</span></div>
      </div>
      <div class="result-rule">Звёзды по времени: 3★ — до ${formatTime(starTimes.three)} · 2★ — до ${formatTime(starTimes.two)} · 1★ — до ${formatTime(starTimes.one)}${stars === 0 ? ' · медленнее — без звёзд' : ''}</div>
      <div class="hardcore-result-note">${bestText}</div>
      <button class="btn btn-primary btn-with-ico" id="btnHcNext">
        ${isLast ? 'К хардкору' : 'Следующий уровень'}${ICON.play}
      </button>
      <div class="modal-links">
        <button class="link-btn" id="btnHcReplay">Ещё раз</button>
        <span class="dot-sep">·</span>
        <button class="link-btn" id="btnHcList">Все уровни хардкора</button>
        <span class="dot-sep">·</span>
        <button class="link-btn" id="btnHcHome">На главную</button>
      </div>
    </div>`);
  $('#btnHcNext').onclick = () => {
    if (isLast) {
      renderHome();
      showHardcoreModal();
    } else {
      startLevel(currentIndex + 1);
    }
  };
  $('#btnHcReplay').onclick = () => startLevel(currentIndex);
  $('#btnHcList').onclick = () => {
    renderHome();
    showHardcoreModal();
  };
  $('#btnHcHome').onclick = () => renderHome();
}

function hardcoreLevelBtnMarkup(lvl: Level, index: number): string {
  const result = hardcoreProgress.completed[String(lvl.id)];
  const unlocked = hardcoreUnlocked(index);
  const tri = isTriLevel(lvl);
  const blocks = isBlocksLevel(lvl);
  const diff = Math.max(1, Math.min(10, Math.round(lvl.difficulty ?? 1)));
  const pips = Math.max(1, Math.min(5, Math.ceil(diff / 2)));
  const classes = ['level-btn', `size-${lvl.size}`, 'hc-level-btn'];
  if (result) classes.push('completed');
  if (!unlocked) classes.push('locked');
  if (currentLevel && currentView === 'game' && lvl.id === currentLevel.id) classes.push('current');
  const dots =
    (tri ? '<span class="tri-dot" role="img" aria-label="Натрое"></span>' : '') +
    (blocks ? '<span class="mode-dot" role="img" aria-label="Монолиты"></span>' : '');
  const diffPips = `<span class="lvl-diff" aria-hidden="true">${'<i></i>'.repeat(pips)}${'<i class="off"></i>'.repeat(5 - pips)}</span>`;
  const inner = unlocked
    ? `<span class="lvl-num">${lvl.id}${dots}</span><span class="lvl-sub">${lvl.size}×${lvl.size}</span>${diffPips}${
        result ? `<span class="lvl-stars">${'★'.repeat(result.stars)}</span>` : ''
      }`
    : `<span class="lvl-lock">${ICON.lock}</span><span class="lvl-sub">${lvl.size}×${lvl.size}</span>`;
  const title = `Хардкор ${lvl.id} · ${lvl.size}×${lvl.size} · ${lvl.colors.length} ${plural(lvl.colors.length, ['цвет', 'цвета', 'цветов'])}${
    tri ? ' · Натрое' : ''
  }${blocks ? ' · монолиты' : ''} · сложность ${diff}/10${result ? ` · лучшее время ${formatTime(result.timeMs)}` : ''}`;
  return `<button type="button" class="${classes.join(' ')}" data-hc-index="${index}" data-id="${lvl.id}" ${
    unlocked ? '' : 'aria-disabled="true"'
  } aria-label="${title}" title="${title}">${inner}</button>`;
}

function showHardcoreModal(): void {
  const done = hardcoreCompletedCount();
  const modes = { classic: 0, blocks: 0, tri: 0 };
  for (const lvl of HARDCORE_LEVELS) {
    if (isTriLevel(lvl)) modes.tri++;
    else if (isBlocksLevel(lvl)) modes.blocks++;
    else modes.classic++;
  }
  showOverlay(`
    <div class="modal levels-modal hardcore-modal">
      <div class="modal-head">
        <div>
          <h2 class="modal-title left">Хардкор</h2>
          <div class="modal-sub left">Пройдено ${done} из ${HARDCORE_LEVELS.length} · поля 10×10 и 9×9</div>
        </div>
        <button class="icon-btn" id="btnCloseHardcore" aria-label="Закрыть">${ICON.close}</button>
      </div>
      <div class="hc-summary">
        <span class="hc-chip"><i class="hc-dot"></i>Классика 10×10 · ${modes.classic}</span>
        <span class="hc-chip"><i class="mode-dot"></i>Монолиты 10×10 · ${modes.blocks}</span>
        <span class="hc-chip"><i class="tri-dot"></i>Натрое 9×9 · ${modes.tri}</span>
      </div>
      <div class="levels-legend" aria-label="Обозначения">
        <span><i class="tri-dot"></i>«Натрое» — две линии, три части</span>
        <span><i class="mode-dot"></i>монолиты — плиту нельзя разрезать</span>
        <span><i class="lvl-diff"><i></i><i></i><i></i><i class="off"></i><i class="off"></i></i>сложность</span>
      </div>
      <div class="levels-chapters">
        <section class="chapter-block" data-chapter="hardcore">
          <div class="levels-grid hc-grid">${HARDCORE_LEVELS.map((lvl, index) => hardcoreLevelBtnMarkup(lvl, index)).join('')}</div>
        </section>
      </div>
    </div>`);
  const close = (): void => {
    hideOverlay();
    renderHome();
  };
  $('#btnCloseHardcore').onclick = close;
  overlayRoot.querySelector('.overlay')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) close();
  });
  overlayRoot.querySelectorAll<HTMLButtonElement>('.hc-level-btn').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.hcIndex);
      if (!hardcoreUnlocked(idx)) {
        showToast('Сначала пройди предыдущий уровень хардкора', 'info');
        return;
      }
      hideOverlay();
      playMode = 'hardcore';
      startLevel(idx);
    };
  });
}

/** Кнопка уровня в списке: номер, размер, метки монолитов/8×8, шкала сложности и звёзды. */
function levelBtnMarkup(lvl: Level, index: number): string {
  const result = progress.completed[String(lvl.id)];
  const unlocked = isUnlocked(index);
  const blocks = isBlocksLevel(lvl);
  const tri = isTriLevel(lvl);
  const big = lvl.size >= 8;
  const chapter = getChapter(lvl.chapter);
  const diff = Math.max(1, Math.min(10, Math.round(lvl.difficulty ?? 1)));
  const pips = Math.max(1, Math.min(5, Math.ceil(diff / 2)));
  const classes = ['level-btn', `size-${lvl.size}`];
  if (result) classes.push('completed');
  if (!unlocked) classes.push('locked');
  if (currentLevel && lvl.id === currentLevel.id) classes.push('current');
  if (blocks) classes.push('is-blocks');
  if (tri) classes.push('is-tri');
  if (big) classes.push('is-big');
  const dots =
    (tri ? '<span class="tri-dot" role="img" aria-label="Натрое — две линии, три части" title="Натрое — две линии, три части"></span>' : '') +
    (blocks ? '<span class="mode-dot" role="img" aria-label="Монолиты" title="Монолиты"></span>' : '') +
    (big ? '<span class="big-dot" role="img" aria-label="Большое поле 8×8" title="Большое поле 8×8"></span>' : '');
  const diffPips = `<span class="lvl-diff" aria-hidden="true">${'<i></i>'.repeat(pips)}${'<i class="off"></i>'.repeat(5 - pips)}</span>`;
  const inner = unlocked
    ? `<span class="lvl-num">${lvl.id}${dots}</span><span class="lvl-sub">${lvl.size}×${lvl.size}</span>${diffPips}${
        result ? `<span class="lvl-stars">${'★'.repeat(result.stars)}</span>` : ''
      }`
    : `<span class="lvl-lock">${ICON.lock}</span><span class="lvl-sub">${lvl.size}×${lvl.size}</span>`;
  const title = `Уровень ${lvl.id} · ${lvl.size}×${lvl.size} · ${lvl.colors.length} ${plural(lvl.colors.length, ['цвет', 'цвета', 'цветов'])}${
    tri ? ' · Натрое (две линии, три части)' : ''
  }${blocks ? ' · монолиты' : ''
  }${big ? ' · большое поле' : ''} · сложность ${diff}/10 (${difficultyLabel(diff)}) · глава «${chapter.title}»`;
  return `<button class="${classes.join(' ')}" data-level="${index}" data-id="${lvl.id}" ${
    unlocked ? '' : 'aria-disabled="true"'
  } aria-label="${title}" title="${title}">${inner}</button>`;
}

function showLevelsModal(): void {
  const done = completedCount();
  const groups = groupByChapters(LEVELS.map((lvl) => ({ level: lvl })));
  const chaptersHtml = groups
    .map(({ chapter, items }) => {
      const doneIn = items.filter(({ level }) => progress.completed[String(level.id)]).length;
      return `<section class="chapter-block" data-chapter="${chapter.id}">
        <div class="chapter-head">
          <div class="chapter-title"><span class="chapter-num">${chapter.id}</span><b>${chapter.title}</b></div>
          <span class="chapter-progress">${doneIn}/${items.length}</span>
        </div>
        <div class="chapter-sub">${chapter.subtitle}</div>
        <div class="levels-grid">${items.map(({ level, index }) => levelBtnMarkup(level, index)).join('')}</div>
      </section>`;
    })
    .join('');

  const testOn = Boolean(progress.demoUnlockAll);
  showOverlay(`
    <div class="modal levels-modal">
      <div class="modal-head">
        <div>
          <h2 class="modal-title left">Уровни</h2>
          <div class="modal-sub left">Пройдено ${done} из ${LEVELS.length} · глав: ${groups.length}</div>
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
      <div class="levels-legend" aria-label="Обозначения">
        <span><i class="tri-dot"></i>«Натрое» — две линии, три части</span>
        <span><i class="mode-dot"></i>монолиты — плиту нельзя разрезать</span>
        <span><i class="big-dot"></i>8×8 — большое поле</span>
        <span><i class="lvl-diff"><i></i><i></i><i></i><i class="off"></i><i class="off"></i></i>сложность</span>
      </div>
      <div class="levels-chapters">${chaptersHtml}</div>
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
function economySourceLabel(kind: ItemKind, id: string): string {
  const source = economy.collection[`${kind}:${id}`];
  if (source === 'craft') return 'Из Мастерской';
  if (source === 'bundle') return 'Из набора';
  return 'Из сундука';
}

function collectItemMarkup(
  kind: ItemKind,
  id: string,
  name: string,
  selected: boolean,
  stats: UnlockStats,
  preview: string,
): string {
  const rule = kind === 'style' ? STYLE_UNLOCKS[id as DesignStyleId] : LINE_UNLOCKS[id as LineStyleId];
  const ruleOpen = isRuleMet(rule, stats);
  const economyOpen = hasEconomyItem(economy, kind, id);
  const unlocked = ruleOpen || economyOpen;
  const item = findItem(kind, id);
  let sub = unlocked
    ? selected
      ? 'Выбран'
      : economyOpen && !ruleOpen
        ? economySourceLabel(kind, id)
        : 'Доступен'
    : describeUnlock(rule, stats);
  let action: '' | 'craft' | 'voucher' = '';
  let actionLabel = '';
  let canAct = false;
  if (!unlocked && item && item.inChestPool && !progress.demoUnlockAll) {
    const voucherCount = kind === 'style' ? economy.vouchers.stylePicks : economy.vouchers.linePicks;
    if (voucherCount > 0) {
      action = 'voucher';
      actionLabel = 'Открыть по набору';
      canAct = true;
    } else {
      const cost = craftCost(kind, id);
      action = 'craft';
      actionLabel = `Открыть за ${cost} пыли`;
      canAct = economy.dust >= cost;
    }
  }
  if (!unlocked && !action) sub = describeUnlock(rule, stats);
  const disabled = unlocked || action ? '' : 'disabled';
  const rarityId = item?.rarity ?? null;
  const rarityDef = rarityId ? RARITIES[rarityId] : null;
  const rarityClass = rarityId ? ` rarity-${rarityId}` : '';
  const rarityAttr = rarityId ? ` data-rarity="${rarityId}"` : '';
  const rarityStyle = rarityDef ? ` style="--rarity:${rarityDef.color}"` : '';
  const rarityMarkup = rarityDef
    ? `<span class="collect-rarity"><i aria-hidden="true"></i>${rarityDef.name}</span>`
    : '';
  const actionMarkup = actionLabel
    ? `<em class="collect-action ${canAct ? '' : 'poor'}">${actionLabel}</em>`
    : '';
  return `<button type="button" class="collect-item${rarityClass} ${unlocked ? '' : 'locked'} ${action ? 'can-unlock' : ''} ${selected ? 'selected' : ''}" data-kind="${kind}" data-id="${id}" data-action="${action}"${rarityAttr}${rarityStyle} ${disabled} aria-label="${name}. ${rarityDef ? rarityDef.name + '. ' : ''}${sub}${actionLabel ? `. ${actionLabel}` : ''}">
      <span class="collect-preview">${preview}${unlocked ? '' : `<span class="collect-lock">${ICON.lock}</span>`}</span>
      <span class="collect-info"><b>${name}</b>${rarityMarkup}<small>${sub}</small>${actionMarkup}</span>
      <span class="collect-check" aria-hidden="true">${ICON.check}</span>
    </button>`;
}

function showCollectionModal(initialTab: 'styles' | 'lines' = 'styles'): void {
  const stats = getUnlockStats(progress);
  let tab = initialTab;
  // Заранее подтягиваем CSS остальных тем и линий в память (в DOM остаётся только активное):
  // переключение стилей в коллекции становится мгновенным.
  preloadAllThemeCss();
  preloadAllLineCss();

  // Модалка создаётся один раз; переключение вкладок «Стили»/«Линии» и обновления
  // после Мастерской/набора меняют только содержимое внутри — без пересоздания окна.
  showOverlay(`
    <div class="modal collection-modal">
      <div class="modal-head">
        <div>
          <h2 class="modal-title left">Стили и линии</h2>
          <div class="modal-sub left" id="collectionSub"></div>
        </div>
        <button class="icon-btn" id="btnCollectionClose" aria-label="Закрыть">${ICON.close}</button>
      </div>
      <div class="collection-tabs" role="tablist">
        <button type="button" class="ctab" data-tab="styles" role="tab">Стили <span></span></button>
        <button type="button" class="ctab" data-tab="lines" role="tab">Линии <span></span></button>
      </div>
      <div class="collection-dust" id="collectionDust"></div>
      <div class="collection-note" id="collectionNote"></div>
      <div class="collect-grid" id="collectGrid"></div>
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

  const renderGrid = (): void => {
    const counts = collectionOpenCounts(progress, economy);
    const stylesOpen = counts.styles;
    const linesOpen = counts.lines;
    // Открытые стили и линии всегда идут вверху, закрытые — ниже (порядок внутри групп сохраняется).
    const styleIsOpen = (id: DesignStyleId): boolean =>
      isDesignUnlocked(id, stats) || hasEconomyItem(economy, 'style', id);
    const lineIsOpen = (id: LineStyleId): boolean =>
      isLineUnlocked(id, stats) || hasEconomyItem(economy, 'line', id);
    const orderedStyles = [...DESIGN_STYLES].sort((a, b) => Number(styleIsOpen(b.id)) - Number(styleIsOpen(a.id)));
    const orderedLines = [...LINE_STYLES].sort((a, b) => Number(lineIsOpen(b.id)) - Number(lineIsOpen(a.id)));
    const grid =
      tab === 'styles'
        ? orderedStyles
            .map((d) =>
              collectItemMarkup(
                'style',
                d.id,
                d.name,
                settings.designStyle === d.id,
                stats,
                `<span class="style-swatch" style="background:${d.sw}"></span>`,
              ),
            )
            .join('')
        : orderedLines
            .map((s) =>
              collectItemMarkup(
                'line',
                s.id,
                s.name,
                settings.lineStyle === s.id,
                stats,
                `<span class="line-swatch line-${s.id}"></span>`,
              ),
            )
            .join('');

    const subEl = document.getElementById('collectionSub');
    if (subEl) subEl.textContent = `Открыто ${stylesOpen} из ${DESIGN_STYLES.length} стилей · ${linesOpen} из ${LINE_STYLES.length} линий`;
    const dustEl = document.getElementById('collectionDust');
    if (dustEl) {
      dustEl.setAttribute('aria-label', `Пыль: ${economy.dust}`);
      dustEl.innerHTML = `Пыль: <b>${economy.dust}</b> · Мастерская открывает любой закрытый предмет за пыль из дубликатов`;
    }
    const noteEl = document.getElementById('collectionNote');
    if (noteEl) {
      noteEl.textContent = progress.demoUnlockAll
        ? 'Тестовый режим: все стили и линии открыты — можно выбрать любой вариант.'
        : 'Новые стили и линии открываются за пройденные уровни и задания. Дубликаты из сундуков дают пыль — за неё можно открыть закрытый предмет.';
    }
    overlayRoot.querySelectorAll<HTMLButtonElement>('.ctab').forEach((btn) => {
      const isStyles = btn.dataset.tab === 'styles';
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
      const span = btn.querySelector('span');
      if (span) span.textContent = isStyles ? `${stylesOpen}/${DESIGN_STYLES.length}` : `${linesOpen}/${LINE_STYLES.length}`;
    });
    const gridEl = document.getElementById('collectGrid');
    if (gridEl) gridEl.innerHTML = grid;

    overlayRoot.querySelectorAll<HTMLButtonElement>('.collect-item').forEach((btn) => {
      btn.onclick = () => {
        const kind = btn.dataset.kind === 'line' ? 'line' : 'style';
        const id = btn.dataset.id ?? '';
        const name = btn.querySelector('b')?.textContent ?? '';
        const action = btn.dataset.action;
        if (action === 'craft') {
          const res = craftItem(progress, economy, kind, id);
          if (res.ok) {
            showToast(`«${name}» открыт!`, 'success');
            renderGrid();
          } else if (res.error === 'insufficient-dust') {
            showToast(`Не хватает ${res.shortfall ?? 0} пыли`, 'info');
          } else if (res.error === 'test-mode') {
            showToast('Тестовый режим: экономика отключена', 'info');
          } else {
            renderGrid();
          }
          return;
        }
        if (action === 'voucher') {
          const res = useVoucher(progress, economy, kind, id);
          if (res.ok) {
            showToast(`«${name}» открыт по набору!`, 'success');
            renderGrid();
          } else if (res.error === 'no-voucher') {
            showToast('Выбор из набора уже использован', 'info');
          } else {
            renderGrid();
          }
          return;
        }
        if (btn.disabled) return;
        if (kind === 'style') {
          settings.designStyle = id as DesignStyleId;
          void applyDesignStyle();
        } else {
          settings.lineStyle = id as LineStyleId;
          void applyLineStyleCss();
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

  overlayRoot.querySelectorAll<HTMLButtonElement>('.ctab').forEach((btn) => {
    btn.onclick = () => {
      const next = btn.dataset.tab === 'lines' ? 'lines' : 'styles';
      if (next === tab) return;
      tab = next;
      renderGrid();
      const modal = overlayRoot.querySelector('.collection-modal') as HTMLElement | null;
      if (modal) modal.scrollTop = 0;
    };
  });

  renderGrid();
}


// ---------- Сундуки, Мастерская, реклама и наборы ----------
const RARITY_SEQUENCE: Rarity[] = ['common', 'rare', 'epic', 'legendary'];

let chestArtSeq = 0;
/** Эмблема на крышке сундука в зависимости от его типа. */
function chestEmblemMarkup(chestId: string): string {
  if (chestId === 'lineChest') {
    return `<g class="chest-emblem chest-emblem-lines">
      <path d="M38 33 C45 22 51 40 60 30 C69 20 75 40 82 29" fill="none" stroke="rgba(184,255,244,.35)" stroke-width="6" stroke-linecap="round"/>
      <path d="M38 33 C45 22 51 40 60 30 C69 20 75 40 82 29" fill="none" stroke="var(--chest-gem)" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="18 7"/>
    </g>`;
  }
  if (chestId === 'styleChest') {
    return `<g class="chest-emblem chest-emblem-styles">
      <circle cx="46" cy="31" r="4.4" fill="#ffd166"/>
      <circle cx="60" cy="24" r="5" fill="#aef4ff"/>
      <circle cx="74" cy="31" r="4.4" fill="#ffb3c7"/>
      <path d="M42 36 C50 42 70 42 78 36" fill="none" stroke="var(--chest-gem)" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
    </g>`;
  }
  if (chestId === 'silverChest') {
    return `<g class="chest-emblem chest-emblem-silver">
      <path d="M60 19 L68 28 L60 39 L52 28 Z" fill="var(--chest-gem)" stroke="#fff" stroke-width="1.2"/>
      <path d="M60 22 L64.5 28 L60 35 L55.5 28 Z" fill="#fff" opacity=".55"/>
      <path d="M40 29 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z" fill="#fff" opacity=".9"/>
      <path d="M80 25 l1.2 2.8 2.8 1.2 -2.8 1.2 -1.2 2.8 -1.2 -2.8 -2.8 -1.2 2.8 -1.2z" fill="#fff" opacity=".8"/>
    </g>`;
  }
  return `<g class="chest-emblem chest-emblem-wooden">
    <path d="M41 29 C48 24 53 34 60 28 C67 22 72 32 79 27" fill="none" stroke="var(--chest-trim-2)" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>
    <path d="M45 34 C51 30 55 38 61 33 C67 28 71 36 76 32" fill="none" stroke="var(--chest-trim-2)" stroke-width="1.8" stroke-linecap="round" opacity=".45"/>
  </g>`;
}

/** Рисованный сундук (SVG): крышка в `.chest-lid` открывается анимацией в модалке награды. */
function chestArtMarkup(chest: ChestDef, opts: { opening?: boolean; compact?: boolean } = {}): string {
  const uid = `chestArt${++chestArtSeq}`;
  const sparkles = [
    [16, 22, 1.15, '0s'],
    [104, 18, 0.95, '0.5s'],
    [99, 5, 0.7, '0.9s'],
    [23, 6, 0.65, '1.3s'],
    [112, 38, 0.6, '0.7s'],
    [7, 40, 0.55, '1.1s'],
  ]
    .map(
      ([x, y, s, d]) =>
        `<path class="chest-sparkle" style="--d:${d}" transform="translate(${x} ${y}) scale(${s})" d="M0 -4 L1.1 -1.1 L4 0 L1.1 1.1 L0 4 L-1.1 1.1 L-4 0 L-1.1 -1.1 Z"/>`,
    )
    .join('');
  return `<span class="chest-art chest-art-${chest.id}${opts.opening ? ' chest-art-opening' : ''}${opts.compact ? ' chest-art-compact' : ''}" aria-hidden="true">
    <span class="chest-art-glow"></span>
    <svg class="chest-svg" viewBox="0 0 120 100" focusable="false">
      <defs>
        <clipPath id="${uid}-lid"><path d="M14 46 C14 25 30 12 60 12 C90 12 106 25 106 46 Z"/></clipPath>
      </defs>
      <ellipse class="chest-shadow" cx="60" cy="91" rx="38" ry="6"/>
      <g class="chest-burst-rays">
        ${Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          const x1 = 60 + Math.cos(a) * 25;
          const y1 = 46 + Math.sin(a) * 20;
          const x2 = 60 + Math.cos(a) * 50;
          const y2 = 46 + Math.sin(a) * 42;
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
        }).join('')}
      </g>
      <ellipse class="chest-inner-glow" cx="60" cy="46" rx="38" ry="10"/>
      <g class="chest-body">
        <rect class="chest-panel" x="16" y="44" width="88" height="43" rx="11"/>
        <rect class="chest-panel-hi" x="19" y="47" width="82" height="14" rx="7"/>
        <rect class="chest-panel-shade" x="16" y="72" width="88" height="15" rx="8"/>
        <rect class="chest-band" x="25" y="44" width="10" height="43"/>
        <rect class="chest-band" x="85" y="44" width="10" height="43"/>
        <rect class="chest-band-shade" x="33" y="44" width="2.5" height="43" opacity=".45"/>
        <rect class="chest-band-shade" x="93" y="44" width="2.5" height="43" opacity=".45"/>
        <rect class="chest-rim" x="16" y="44" width="88" height="8" rx="4"/>
        <circle class="chest-rivet" cx="30" cy="57" r="1.8"/>
        <circle class="chest-rivet" cx="30" cy="75" r="1.8"/>
        <circle class="chest-rivet" cx="90" cy="57" r="1.8"/>
        <circle class="chest-rivet" cx="90" cy="75" r="1.8"/>
        <rect class="chest-lock-plate" x="50" y="52" width="20" height="25" rx="6"/>
        <circle class="chest-lock-hole" cx="60" cy="61" r="3.4"/>
        <rect class="chest-lock-slit" x="58.7" y="62" width="2.6" height="7" rx="1.3"/>
      </g>
      <g class="chest-lid">
        <path class="chest-lid-shell" d="M14 46 C14 25 30 12 60 12 C90 12 106 25 106 46 Z"/>
        <path class="chest-lid-hi" d="M22 41 C24 27 36 18 56 16 C40 21 31 29 28 42 Z"/>
        <g clip-path="url(#${uid}-lid)">
          <rect class="chest-lid-band" x="25" y="12" width="10" height="35"/>
          <rect class="chest-lid-band" x="85" y="12" width="10" height="35"/>
          <rect class="chest-lid-band-shade" x="33" y="12" width="2.5" height="35" opacity=".45"/>
          <rect class="chest-lid-band-shade" x="93" y="12" width="2.5" height="35" opacity=".45"/>
          ${chestEmblemMarkup(chest.id)}
        </g>
        <rect class="chest-lid-rim" x="12" y="41" width="96" height="9" rx="4.5"/>
        <rect class="chest-hasp" x="52.5" y="37" width="15" height="14" rx="4"/>
        <circle class="chest-hasp-hole" cx="60" cy="44" r="2.6"/>
      </g>
      <g class="chest-sparkles">${sparkles}</g>
    </svg>
  </span>`;
}

function chestOddsText(chest: ChestDef): string {
  const weights = chestRollWeights(chest);
  return RARITY_SEQUENCE.filter((rarity) => weights[rarity] > 0)
    .map((rarity) => `${RARITIES[rarity].name} ${weights[rarity]}%`)
    .join(' · ');
}

const CHEST_TIER_LABEL: Record<string, string> = {
  basic: 'Базовый',
  themed: 'Тематический',
  rare: 'Редкий',
  premium: 'Премиум',
};

function chestCardMarkup(chest: ChestDef): string {
  const test = Boolean(progress.demoUnlockAll);
  const coins = getCoins(progress);
  const poolComplete = chestClosedItems(chest, progress, economy).length === 0;
  const pityLeft = getPityLeft(chest, economy);
  const canAfford = coins >= chest.priceCoins;
  const shortfall = Math.max(0, chest.priceCoins - coins);
  const weights = chestRollWeights(chest);
  const odds = RARITY_SEQUENCE.filter((rarity) => weights[rarity] > 0);
  const segments = odds
    .map(
      (rarity) =>
        `<i style="width:${weights[rarity]}%;background:${RARITIES[rarity].color}" title="${RARITIES[rarity].name} ${weights[rarity]}%"></i>`,
    )
    .join('');
  const legend = odds
    .map(
      (rarity) =>
        `<span class="odds-legend-item"><i style="background:${RARITIES[rarity].color}" aria-hidden="true"></i>${RARITIES[rarity].name} <b>${weights[rarity]}%</b></span>`,
    )
    .join('');
  const pityText =
    pityLeft <= 0
      ? 'Следующий сундук даст новый предмет!'
      : `Гарантия нового предмета: через ${pityLeft} ${plural(pityLeft, ['сундук', 'сундука', 'сундуков'])}`;
  const stateText = test
    ? 'Тестовый режим: экономика отключена'
    : poolComplete
      ? 'Все предметы из этого сундука открыты'
      : pityText;
  const buttonText = test
    ? 'Тестовый режим'
    : poolComplete
      ? 'Все предметы открыты'
      : canAfford
        ? `Открыть за ${chest.priceCoins}`
        : `Не хватает ${shortfall} ${plural(shortfall, ['монеты', 'монет', 'монет'])}`;
  const disabled = test || poolComplete ? 'disabled' : '';
  const tierLabel = CHEST_TIER_LABEL[chest.tier] ?? chest.tier;
  const pityTotal = Math.max(1, chest.pity.afterDuplicateChests);
  const pityFilled = Math.max(0, Math.min(pityTotal, pityTotal - pityLeft));
  const pityPips = Array.from(
    { length: pityTotal },
    (_, i) => `<i class="${i < pityFilled ? 'on' : ''}"></i>`,
  ).join('');
  const topRarity = [...odds].reverse()[0] ?? 'common';
  const affordableClass = canAfford && !test && !poolComplete ? ' affordable' : '';
  return `<article class="chest-card chest-card-${chest.id} rarity-${topRarity} ${poolComplete ? 'complete' : ''} ${test ? 'frozen' : ''}${affordableClass}" data-chest-card="${chest.id}" style="--chest-accent:${chest.accent};--chest-odds:${chestOddsText(chest)}">
      <div class="chest-main">
        <div class="chest-visual">${chestArtMarkup(chest)}</div>
        <div class="chest-head">
          <div class="chest-title">
            <b>${chest.name}</b>
            <small>${chest.tagline}</small>
            <span class="chest-tier">${tierLabel}</span>
          </div>
        </div>
      </div>
      <p class="chest-desc">${chest.description}</p>
      <div class="chest-odds">
        <div class="chest-odds-bar" aria-hidden="true">${segments}</div>
        <div class="chest-odds-legend" aria-label="Шансы: ${chestOddsText(chest)}">${legend}</div>
      </div>
      <div class="chest-pity-row">
        <div class="chest-pity ${pityLeft <= 0 && !poolComplete && !test ? 'ready' : ''}">${stateText}</div>
        ${!test && !poolComplete ? `<span class="chest-pity-pips" aria-hidden="true">${pityPips}</span>` : ''}
      </div>
      <button type="button" class="chest-open-btn ${canAfford || test || poolComplete ? '' : 'poor'}" data-chest="${chest.id}" ${disabled}>
        <span class="coin-ico" aria-hidden="true">${ICON.coin}</span>${buttonText}
      </button>
    </article>`;
}

type BundleMetal = 'bronze' | 'silver' | 'gold';

const BUNDLE_METAL: Record<string, BundleMetal> = {
  thanks_099: 'bronze',
  friend_249: 'silver',
  patron_499: 'gold',
};

const BUNDLE_BADGE_NAME: Record<string, string> = {
  thanks: 'Спасибо',
  friend: 'Друг',
  patron: 'Меценат',
};

const BUNDLE_LINE_ICON = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.5 15.2c3.4-8.6 6.4 3.6 9.6-2.4 1.7-3.2 3.6-2.8 4.7-.2 1 2.3 1.9 3.4 2.7 2.2" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="3.5" cy="15.2" r="1.7" fill="currentColor"/><circle cx="20.5" cy="14.8" r="1.7" fill="currentColor"/></svg>`;

let bundleArtSeq = 0;

/** Медаль набора: лента + металл (бронза / серебро / золото) + герб (сердце / звезда / корона). */
function bundleMedalMarkup(bundleId: string): string {
  const uid = `bundleArt${++bundleArtSeq}`;
  const metal = BUNDLE_METAL[bundleId] ?? 'bronze';
  const glyph =
    metal === 'bronze'
      ? `<path d="M0 7.2 C-1.7 4.6 -8.9 0.9 -8.9 -4.2 C-8.9 -8.1 -4 -9.8 0 -5.5 C4 -9.8 8.9 -8.1 8.9 -4.2 C8.9 0.9 1.7 4.6 0 7.2 Z"/>`
      : metal === 'silver'
        ? `<path d="M0 -9.8 L2.9 -3.2 L10 -2.6 L4.6 2.1 L6.2 9.1 L0 5.5 L-6.2 9.1 L-4.6 2.1 L-10 -2.6 L-2.9 -3.2 Z"/>`
        : `<g><path d="M-10 4.6 L-11.6 -4.7 L-5.4 -0.4 L0 -8.4 L5.4 -0.4 L11.6 -4.7 L10 4.6 Z"/><rect x="-8.8" y="6.2" width="17.6" height="2.7" rx="1.35"/><circle cx="-11.6" cy="-5.8" r="1.7"/><circle cx="0" cy="-9.7" r="1.9"/><circle cx="11.6" cy="-5.8" r="1.7"/></g>`;
  const sparkles = [
    [10, 25, 0.95, '0s'],
    [75, 19, 0.75, '0.55s'],
    [77, 66, 0.6, '0.95s'],
    [8, 63, 0.55, '1.35s'],
  ]
    .map(
      ([x, y, s, d]) =>
        `<g transform="translate(${x} ${y}) scale(${s})"><path class="bundle-sparkle" style="--d:${d}" d="M0 -4 L1.1 -1.1 L4 0 L1.1 1.1 L0 4 L-1.1 1.1 L-4 0 L-1.1 -1.1 Z"/></g>`,
    )
    .join('');
  return `<span class="bundle-art" aria-hidden="true">
    <span class="bundle-art-glow"></span>
    <svg class="bundle-medal-svg" viewBox="0 0 84 86" focusable="false">
      <defs>
        <linearGradient id="${uid}-metal" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stop-color="var(--m-hi)"/>
          <stop offset="0.48" stop-color="var(--m-mid)"/>
          <stop offset="1" stop-color="var(--m-lo)"/>
        </linearGradient>
      </defs>
      <path class="medal-ribbon" d="M27 5 L36.5 5 L45 36 L36 36 Z"/>
      <path class="medal-ribbon-shade" d="M33 5 L36.5 5 L45 36 L41.5 36 Z"/>
      <path class="medal-ribbon" d="M47.5 5 L57 5 L48 36 L39 36 Z"/>
      <path class="medal-ribbon-shade" d="M47.5 5 L51 5 L42 36 L38.5 36 Z"/>
      <circle class="medal-edge" cx="42" cy="52" r="23.4"/>
      <circle cx="42" cy="52" r="22.6" fill="url(#${uid}-metal)"/>
      <circle class="medal-ring" cx="42" cy="52" r="18.6"/>
      <circle class="medal-face" cx="42" cy="52" r="16.4"/>
      <g class="medal-glyph" transform="translate(42 52)">${glyph}</g>
      <path class="medal-shine" d="M27.5 41 A17 17 0 0 1 38 34.6"/>
      ${sparkles}
    </svg>
  </span>`;
}

function bundleCardMarkup(bundle: (typeof MVP_BUNDLES)[number], index = 0): string {
  const metal = BUNDLE_METAL[bundle.id] ?? 'bronze';
  const badgeName = bundle.contents.badges.map((badge) => BUNDLE_BADGE_NAME[badge] ?? badge).join(', ');
  const perks: string[] = [];
  if (bundle.contents.coins > 0) {
    perks.push(
      `<span class="bundle-perk coins"><span class="bundle-perk-ico" aria-hidden="true">${ICON.coin}</span>${bundle.contents.coins.toLocaleString('ru-RU')} ${plural(bundle.contents.coins, ['монета', 'монеты', 'монет'])}</span>`,
    );
  }
  if (bundle.contents.stylePicks > 0) {
    perks.push(
      `<span class="bundle-perk"><span class="bundle-perk-ico" aria-hidden="true">${ICON.palette}</span>выбор стиля ×${bundle.contents.stylePicks}</span>`,
    );
  }
  if (bundle.contents.linePicks > 0) {
    perks.push(
      `<span class="bundle-perk"><span class="bundle-perk-ico" aria-hidden="true">${BUNDLE_LINE_ICON}</span>выбор линии ×${bundle.contents.linePicks}</span>`,
    );
  }
  if (badgeName) {
    perks.push(
      `<span class="bundle-perk badge"><span class="bundle-perk-ico" aria-hidden="true">${ICON.star}</span>значок «${badgeName}»</span>`,
    );
  }
  const locked = !isBundleUnlocked(progress, bundle);
  return `<article class="bundle-card bundle-card-${bundle.id} metal-${metal}${locked ? ' locked' : ''}" data-bundle="${bundle.id}" style="--fd:${(index * 0.55).toFixed(2)}s">
      <div class="bundle-main">
        <div class="bundle-visual">${bundleMedalMarkup(bundle.id)}</div>
        <div class="bundle-info">
          <div class="bundle-head">
            <b class="bundle-name">${bundle.name}</b>
            <span class="bundle-price">$${bundle.priceUsd.toFixed(2)}</span>
          </div>
          <small class="bundle-tagline">${bundle.tagline}</small>
          ${
            locked
              ? `<small class="bundle-req"><span class="bundle-req-ico" aria-hidden="true">${ICON.lock}</span>Доступен с ${bundle.minCompletedLevels}-го уровня</small>`
              : ''
          }
        </div>
      </div>
      <div class="bundle-perks">${perks.join('')}</div>
      <div class="bundle-buy" aria-disabled="true"><span class="bundle-buy-ico" aria-hidden="true">${ICON.lock}</span>Покупки в приложении для Android</div>
    </article>`;
}

function showChestsModal(): void {
  const coins = getCoins(progress);
  const ad = getAdStatus(progress, economy);
  const collectionComplete = isCollectionComplete(progress, economy);
  const chestsMarkup = MVP_CHESTS.map(chestCardMarkup).join('');
  const bundlesMarkup = MVP_BUNDLES.map((bundle, index) => bundleCardMarkup(bundle, index)).join('');
  let adText: string;
  if (ad.testMode) adText = 'Тестовый режим: реклама и экономика отключены.';
  else if (collectionComplete) adText = 'Коллекция собрана — реклама больше не нужна и отключена.';
  else if (ad.left <= 0) adText = 'На сегодня реклама всё — возвращайся завтра.';
  else
    adText = `До ${ADS_RULES.dailyCap} просмотров в день, сегодня осталось ${ad.left}. Реклама доступна в приложении для Android.`;

  showOverlay(`
    <div class="modal chests-modal themed-modal">
      <div class="modal-head chests-head">
        <div class="chests-head-main">
          <span class="chests-head-ico" aria-hidden="true">${ICON.chest}</span>
          <div class="chests-head-copy">
            <h2 class="modal-title left">Сундуки</h2>
            <div class="modal-sub left chests-balance">
              <span class="bal-chip"><span class="coin-ico" aria-hidden="true">${ICON.coin}</span>Монеты: <b id="chestsCoins">${coins}</b></span>
              <span class="bal-chip dust"><i class="dust-spark" aria-hidden="true"></i>Пыль: <b id="chestsDust">${economy.dust}</b></span>
            </div>
          </div>
        </div>
        <button class="icon-btn" id="btnChestsClose" aria-label="Закрыть">${ICON.close}</button>
      </div>
      ${
        progress.demoUnlockAll
          ? '<div class="chests-note test">Тестовый режим: экономика отключена — монеты, пыль и сундуки не меняются.</div>'
          : collectionComplete
            ? `<div class="chests-note done">Коллекция собрана: ${ITEMS.length} из ${ITEMS.length}! Новые сундуки появятся с новыми коллекциями.</div>`
            : '<div class="chests-note">Монеты выпадают за уровни, задания и рекламу. Сундуки дают стили и линии; дубликаты превращаются в пыль для Мастерской.</div>'
      }
      <div class="chests-list">${chestsMarkup}</div>
      <div class="ad-card">
        <span class="ad-ico" aria-hidden="true">${ICON.play}</span>
        <div class="ad-copy">
          <div class="ad-head"><b>Реклама за монеты</b><span class="ad-pill">+${ADS_RULES.rewardCoins} монет</span></div>
          <p>${adText}</p>
        </div>
      </div>
      <div class="bundles-block">
        <div class="bundles-head">
          <span class="bundles-head-ico" aria-hidden="true">${ICON.star}</span>
          <div>
            <div class="chests-subtitle">Наборы</div>
            <p class="bundles-note">Разовые покупки через Google Play. Без подписки и случайных предметов. Покупки доступны в приложении для Android.</p>
          </div>
        </div>
        <div class="bundles-grid">${bundlesMarkup}</div>
      </div>
    </div>`);

  const close = (): void => {
    hideOverlay();
    renderHome();
  };
  $('#btnChestsClose').onclick = close;
  const ov = overlayRoot.querySelector('.overlay');
  if (ov) {
    ov.addEventListener('pointerdown', (ev) => {
      if (ev.target === ov) close();
    });
  }
  overlayRoot.querySelectorAll<HTMLButtonElement>('.chest-open-btn').forEach((btn) => {
    btn.onclick = () =>
      handleOpenChest(btn.dataset.chest ?? '', {
        animateCard: btn.closest('.chest-card') as HTMLElement | null,
      });
  });
}

const CHEST_OPEN_ANIM_MS = 420;
let chestOpeningBusy = false;

function handleOpenChest(chestId: string, opts: { animateCard?: HTMLElement | null } = {}): void {
  if (chestOpeningBusy) return;
  const result = openChest(progress, economy, chestId);
  if (!result.ok) {
    if (result.error === 'insufficient-funds') {
      const shortfall = result.shortfall ?? 0;
      showToast(`Не хватает ${shortfall} ${plural(shortfall, ['монеты', 'монет', 'монет'])}`, 'info');
    } else if (result.error === 'pool-complete') {
      showToast('Все предметы из этого сундука открыты', 'info');
      showChestsModal();
    } else if (result.error === 'test-mode') {
      showToast('Тестовый режим: экономика отключена', 'info');
    } else {
      showToast('Сундук сейчас недоступен', 'error');
    }
    return;
  }
  const card = opts.animateCard;
  const reduceMotion =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (card && !reduceMotion) {
    chestOpeningBusy = true;
    const cardEl = card;
    cardEl.classList.remove('opening');
    // Перезапуск CSS-анимации, если карточку открывают повторно.
    void cardEl.offsetWidth;
    cardEl.classList.add('opening');
    sound.chestOpening();
    window.setTimeout(() => {
      chestOpeningBusy = false;
      showChestResultModal(result);
    }, CHEST_OPEN_ANIM_MS);
    return;
  }
  showChestResultModal(result);
}

function chestResultPreview(item: EconomyItem): string {
  if (item.kind === 'style') {
    const design = DESIGN_STYLES.find((entry) => entry.id === item.id);
    return `<span class="style-swatch chest-result-swatch" style="background:${design?.sw ?? '#9db4c8'}"></span>`;
  }
  return `<span class="line-swatch chest-result-swatch line-${item.id}"></span>`;
}

function chestConfettiMarkup(rarity: Rarity): string {
  const count = rarity === 'legendary' ? 18 : rarity === 'epic' ? 13 : rarity === 'rare' ? 9 : 5;
  const pieces = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + 0.3;
    const dist = 54 + (i % 3) * 17;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist * 0.62 - 16;
    const rot = (i % 2 ? 1 : -1) * (120 + i * 23);
    const color = i % 3 === 0 ? 'var(--rarity)' : i % 3 === 1 ? '#ffe08a' : 'var(--chest-gem, #fff)';
    return `<i style="--dx:${dx.toFixed(1)}px;--dy:${dy.toFixed(1)}px;--rot:${rot}deg;--delay:${(i * 0.032).toFixed(2)}s;--cc:${color}"></i>`;
  }).join('');
  return `<span class="chest-confetti" aria-hidden="true">${pieces}</span>`;
}

function showChestResultModal(result: OpenChestSuccess): void {
  const item = result.item;
  const rarity = RARITIES[result.rarity];
  const rarityId = result.rarity;
  const isStyle = item.kind === 'style';
  const kindLabel = isStyle ? 'Стиль оформления' : 'Стиль линии';
  const note = result.isNew
    ? result.guaranteed
      ? 'Сработала гарантия: новый предмет!'
      : 'Новый предмет коллекции'
    : `Уже открыто — превращено в +${result.dustGained} пыли`;
  const stillAvailable = isChestAvailable(result.chest, progress, economy);
  const coins = getCoins(progress);
  const shortfall = Math.max(0, result.chest.priceCoins - coins);
  const canAgain = stillAvailable && coins >= result.chest.priceCoins;
  const rarityPips = `${'◆'.repeat(Math.max(1, rarity.order))}${'◇'.repeat(Math.max(0, 4 - rarity.order))}`;

  showOverlay(`
    <div class="modal chest-result-modal themed-modal rarity-${rarityId} chest-${result.chest.id} ${result.isNew ? 'is-new' : 'is-dup'}" data-chest-result="${result.chest.id}" data-rarity="${rarityId}" style="--rarity:${rarity.color};--chest-accent:${result.chest.accent}">
      <div class="chest-stage" aria-hidden="true">
        <span class="chest-stage-rays"></span>
        ${chestArtMarkup(result.chest, { opening: true })}
        ${result.isNew ? chestConfettiMarkup(rarityId) : ''}
      </div>
      <div class="chest-result-top ${result.isNew ? 'new' : 'dup'}">
        <span class="chest-result-badge">${result.isNew ? 'Новое!' : 'Дубликат'}</span>
        <div class="chest-result-preview">
          <span class="chest-result-rays" aria-hidden="true"></span>
          ${chestResultPreview(item)}
          <span class="chest-result-shine" aria-hidden="true"></span>
        </div>
        <div class="chest-result-kind">${kindLabel}</div>
        <h2 class="modal-title">${item.name}</h2>
        <div class="chest-result-rarity"><i aria-hidden="true"></i>${rarity.name}<span class="rarity-pips" aria-hidden="true">${rarityPips}</span></div>
        <div class="chest-result-note">${note}</div>
      </div>
      <div class="chest-result-balance">
        <span class="bal-chip"><span class="coin-ico" aria-hidden="true">${ICON.coin}</span>Монеты: <b>${result.coinsBalance}</b></span>
        <span class="bal-chip dust"><i class="dust-spark" aria-hidden="true"></i>Пыль: <b>${result.dustBalance}</b></span>
      </div>
      <div class="chest-result-actions">
        ${
          canAgain
            ? `<button class="btn btn-primary btn-with-ico" id="btnChestAgain"><span class="coin-ico" aria-hidden="true">${ICON.coin}</span>Открыть ещё за ${result.chest.priceCoins}</button>`
            : `<button class="btn btn-primary btn-with-ico" id="btnChestBack">${
                stillAvailable
                  ? `Не хватает ${shortfall} ${plural(shortfall, ['монеты', 'монет', 'монет'])}`
                  : 'Все предметы открыты'
              } · К сундукам</button>`
        }
        <div class="modal-links">
          ${canAgain ? `<button class="link-btn" id="btnChestBack">К сундукам</button><span class="dot-sep">·</span>` : ''}
          <button class="link-btn" id="btnChestTake">Забрать</button>
        </div>
      </div>
    </div>`);
  sound.chestOpen(rarity.order ?? 1, result.isNew);

  const again = document.getElementById('btnChestAgain');
  if (again) again.onclick = () => handleOpenChest(result.chest.id);
  const back = document.getElementById('btnChestBack');
  if (back) back.onclick = () => showChestsModal();
  $('#btnChestTake').onclick = () => {
    hideOverlay();
    renderHome();
  };
}

// ---------- Задания ----------
function renderTasksScreen(tab: string = TASKS_TAB_NOW): void {
  currentView = 'tasks';
  currentLevel = null;
  stopClock();
  tasksTab = tab;
  document.title = 'Пополам · Задания';
  runChallengeCompletion();
  progress.tasksUi.seenCompletions = completionKeys(tracker);
  progress.tasksUi.activeCategory = tab;
  saveAll();
  const now = Date.now();
  const statuses = getChallengeStatuses(tracker, now);
  app.innerHTML = tasksScreenMarkup({ statuses, tracker, activeTab: tab, now });
  const back = document.getElementById('btnTasksBack');
  if (back) back.onclick = () => renderHome();
  app.querySelectorAll<HTMLButtonElement>('.task-chip').forEach((btn) => {
    btn.onclick = () => switchTasksTab(btn.dataset.tab ?? TASKS_TAB_NOW);
  });
}

function switchTasksTab(tab: string): void {
  if (tab === tasksTab) return;
  tasksTab = tab;
  progress.tasksUi.activeCategory = tab;
  saveAll();
  const now = Date.now();
  const statuses = getChallengeStatuses(tracker, now);
  app.querySelectorAll<HTMLButtonElement>('.task-chip').forEach((btn) => {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  });
  const list = document.getElementById('tasksList');
  if (list) list.innerHTML = tasksListMarkup(tab, statuses, tracker, now);
  const scroller = document.getElementById('tasksScroll');
  if (scroller) scroller.scrollTop = 0;
}

window.addEventListener('resize', () => {
  wrapRectCache = null;
});
window.addEventListener('orientationchange', () => {
  wrapRectCache = null;
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (currentView !== 'tasks') return;
  const scroller = document.getElementById('tasksScroll');
  const scrollTop = scroller ? scroller.scrollTop : 0;
  renderTasksScreen(tasksTab);
  const nextScroller = document.getElementById('tasksScroll');
  if (nextScroller) nextScroller.scrollTop = scrollTop;
});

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

/**
 * Только для локальной разработки: `?coins=10000` начисляет указанную сумму
 * монет в текущем браузере и убирает параметр из адресной строки.
 * В продакшн-сборке не работает.
 */
function applyDevCoinGrant(): void {
  if (!import.meta.env.DEV) return;
  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get('coins');
    if (raw === null) return;
    const amount = Number(raw);
    if (Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000) {
      progress.coins = Math.floor(amount);
    }
    url.searchParams.delete('coins');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

async function boot(): Promise<void> {
  await Promise.all([applyDesignStyle(), applyLineStyleCss()]);
  applyMotionStyle();
  applySymbols();
  runChallengeCompletion();
  applyDevCoinGrant();
  saveAll();
  renderHome();
  sound.autoStart();
}
void boot();
