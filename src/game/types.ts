import type { ChallengeStats, TasksUiState } from './challenges/types';

/** Цвета клеток: R — красный, Y — жёлтый, T — бирюзовый, B — синий, P — фиолетовый (пятый цвет). */
export type ColorKey = 'R' | 'Y' | 'T' | 'B' | 'P';

export type Point = [number, number];

/** Тип уровня. Не задан или 'classic' — обычный «Пополам»; 'blocks' — монолиты; 'tri' — «Натрое». */
export type LevelMode = 'classic' | 'blocks' | 'tri';

/** Линия режима «Натрое»: пара засечек и эталонный путь между ними. */
export interface TriCut {
  start: Point;
  end: Point;
  solution: Point[];
}

export interface LevelMeta {
  attempts?: number;
  steps?: number;
  turns?: number;
  counts?: Record<string, number>;
  loadBearing?: boolean;
  anchorBlocks?: number;
  baseSolutions?: number | string;
  blockShapes?: string[];
}

export interface Level {
  id: number;
  size: number;
  orientation?: 'v' | 'h';
  mode?: LevelMode;
  colors: ColorKey[];
  rows: string[];
  start: Point;
  end: Point;
  solution: Point[];
  /** Номер главы (см. src/game/chapters.ts); 1..8. */
  chapter?: number;
  /** Оценка сложности 1..10 (для списка уровней и баланса). */
  difficulty?: number;
  /** Только для mode === 'blocks': массивы индексов клеток (r * size + c). */
  blocks?: number[][];
  /** Только для mode === 'tri' («Натрое»): две линии разреза на три равные части. */
  cuts?: TriCut[];
  /** Особый уровень без фона и рамки поля с самого старта. */
  noBg?: boolean;
  meta?: LevelMeta;
}

export interface LevelsFile {
  version: number;
  seed: number;
  generatedAt: string;
  levels: Level[];
}

export interface ChapterDef {
  id: number;
  title: string;
  subtitle: string;
  /** Короткая метка для чипа в шапке уровня. */
  short: string;
}

export interface LevelResult {
  timeMs: number;
  /** Устаревшее поле старых сохранений (подсказки удалены из игры). */
  hints?: number;
  stars: number;
}

/** Назначение операции с монетами (хранится в леджере). */
export type CoinReason =
  | 'level-first'
  | 'level-improve'
  | 'challenge'
  | 'spend'
  | 'shop'
  | 'chest'
  | 'refund'
  | 'adjustment'
  /** Награда за просмотр рекламы (будущий модуль рекламы). */
  | 'ads'
  /** Покупка набора/пакета (монеты + сундук/предмет). */
  | 'bundle'
  /** Подарок/промо-начисление. */
  | 'gift';

/** Необязательные машиночитаемые детали операции. */
export type CoinMeta = Record<string, string | number | boolean>;

/** Запись леджера: одна операция начисления или списания. */
export interface CoinLedgerEntry {
  id: number;
  ts: number;
  delta: number;
  reason: CoinReason;
  balance: number;
  ref?: string;
  meta?: CoinMeta;
}

/** Учёт награды за уровень: сколько звёзд уже учтено и сколько монет выплачено. */
export interface LevelRewardRecord {
  stars: number;
  coins: number;
  /** Наследие старых сохранений: уровень был пройден с подсказкой (монеты не начислены). */
  hinted?: boolean;
}

/** Учёт награды за задание/испытание (идемпотентность). */
export interface ChallengeRewardRecord {
  coins: number;
  ts: number;
}

export interface DailyRecord {
  /** Дата в формате YYYY-MM-DD (локальная). */
  date: string;
  bestMs: number;
}

export interface ProgressMeta {
  everDemoUsed: boolean;
  statsStartedAt: number;
  migratedFromV1At?: number;
  v1Imported: boolean;
  /** Версия порядка уровней (id): 4 — 330 уровней (4+4 первых 4×4, 3×3 «Натрое», 6×6, 8×8). */
  levelOrder?: number;
}

export interface Progress {
  version: 2;
  completed: Record<string, LevelResult>;
  demoUnlockAll?: boolean;
  meta: ProgressMeta;
  stats: ChallengeStats;
  tasksUi: TasksUiState;
  /** Текущий баланс монет (целое неотрицательное число). */
  coins: number;
  /** История операций (ограничена по длине, новые в конце). */
  coinLedger: CoinLedgerEntry[];
  /** Награды за уровни: ключ — id уровня. */
  levelRewards: Record<string, LevelRewardRecord>;
  /** Выданные награды за задания: ключ — id задания или `<id>@<period>`. */
  challengeRewards: Record<string, ChallengeRewardRecord>;
  /** Лучшее время «Испытания дня» за текущую дату. */
  daily?: DailyRecord;
}

export interface CutValidation {
  valid: boolean;
  /** 'block' — линия прошла по внутреннему шву монолита; 'colors' — не поровну. */
  reason?: 'ok' | 'colors' | 'block';
  /** Номер разрезанного монолита (при reason === 'block'). */
  brokenBlock?: number;
  side: Int8Array;
  left: Record<string, number>;
  right: Record<string, number>;
}
