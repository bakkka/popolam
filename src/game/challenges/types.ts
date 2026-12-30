export type ChallengeRecurrence = 'once' | 'daily' | 'weekly' | 'monthly' | 'seasonal';

export interface ChallengeSchedule {
  period: 'day' | 'week' | 'month' | 'season';
  season?: 'winter' | 'spring' | 'summer' | 'autumn';
}

export interface Challenge {
  id: string;
  title: string;
  short: string;
  description: string;
  category: string;
  categoryTitle: string;
  tier: number;
  difficulty: string;
  hidden: boolean;
  recurrence: ChallengeRecurrence;
  schedule: ChallengeSchedule | null;
  condition: Record<string, any>;
  events?: string[];
  progress?: string;
  tracking?: string[];
  edge_cases?: string[];
  reward?: string;
  coinValueSuggestion?: number;
  tags?: string[];
  notes?: string;
}

export interface ChallengeStatus {
  met: boolean;
  value: number;
  target: number;
  done: boolean;
  active?: boolean;
  periodKey?: string | null;
  covered?: number;
  total?: number;
  parts?: unknown[];
}

/**
 * Состояние движка заданий в том виде, в каком оно хранится в прогрессе.
 * Внутренние поля (levelMeta, registry, filterDefs) не сохраняются и
 * восстанавливаются из каталога при загрузке.
 */
export type ChallengeStats = Record<string, any>;

export interface TasksUiState {
  /** Ключи выполнений, уже показанные на экране «Задания». */
  seenCompletions: string[];
  activeCategory?: string;
  introSeen?: boolean;
}

export interface SolveEventData {
  levelId: number;
  timeMs: number;
  /** Наследие: подсказок в игре больше нет, всегда 0. */
  hints?: number;
  /** Звёзды за время прохождения уровня (0..3). */
  stars?: number;
  undoCount: number;
  resetCount: number;
  invalidCount: number;
  strokes: number;
  startedAtNotch: 'start' | 'end';
  designStyle: string;
  lineStyle: string;
  winStyle: string;
  sound: boolean;
  at: number;
  demoUnlockAll: boolean;
}
