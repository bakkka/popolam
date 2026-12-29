import type { ChallengeStats, TasksUiState } from './challenges/types';

export type ColorKey = 'R' | 'Y' | 'T' | 'B';

export type Point = [number, number];

/** Тип уровня. Не задан или 'classic' — обычный «Пополам»; 'blocks' — монолиты. */
export type LevelMode = 'classic' | 'blocks';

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
  /** Только для mode === 'blocks': массивы индексов клеток (r * size + c). */
  blocks?: number[][];
  meta?: LevelMeta;
}

export interface LevelsFile {
  version: number;
  seed: number;
  generatedAt: string;
  levels: Level[];
}

export interface LevelResult {
  timeMs: number;
  hints: number;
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
