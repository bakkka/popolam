export type ColorKey = 'R' | 'Y' | 'T' | 'B';

export type Point = [number, number];

export interface LevelMeta {
  attempts?: number;
  steps?: number;
  turns?: number;
  counts?: Record<string, number>;
}

export interface Level {
  id: number;
  size: number;
  orientation?: 'v' | 'h';
  colors: ColorKey[];
  rows: string[];
  start: Point;
  end: Point;
  solution: Point[];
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

export interface Progress {
  completed: Record<string, LevelResult>;
  demoUnlockAll?: boolean;
}

export interface CutValidation {
  valid: boolean;
  side: Int8Array;
  left: Record<string, number>;
  right: Record<string, number>;
}
