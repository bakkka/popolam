import raw from '../data/star-times.json';
import type { Level } from './types';

export interface StarTimes {
  three: number;
  two: number;
  one: number;
}

interface StarTimesFile {
  version: number;
  levels: Array<{ id: number; three: number; two: number; one: number }>;
}

const STAR_TIMES = new Map<number, StarTimes>();
for (const row of (raw as StarTimesFile).levels ?? []) {
  if (Number.isFinite(row.three) && Number.isFinite(row.two) && Number.isFinite(row.one)) {
    STAR_TIMES.set(row.id, { three: row.three, two: row.two, one: row.one });
  }
}

/** Запасные нормативы, если для уровня нет записи в star-times.json (например, хардкор 9×9/10×10). */
export function fallbackStarTimes(level: Pick<Level, 'size' | 'difficulty' | 'mode'>): StarTimes {
  const base =
    level.size <= 4 ? 18 : level.size <= 6 ? 55 : level.size <= 8 ? 110 : level.size === 9 ? 125 : 155;
  const diff = Math.max(1, Math.min(10, level.difficulty ?? 1));
  const mult = level.mode === 'tri' ? 1.35 : level.mode === 'blocks' ? 1.2 : 1;
  const three = Math.round(base * (0.55 + diff * 0.11) * mult) * 1000;
  return { three, two: Math.round((three * 1.8) / 1000) * 1000, one: Math.round((three * 2.8) / 1000) * 1000 };
}

/** Нормативы времени на 3★ / 2★ / 1★ для конкретного уровня (мс). */
export function starTimesForLevel(level: Pick<Level, 'id' | 'size' | 'difficulty' | 'mode'>): StarTimes {
  return STAR_TIMES.get(level.id) ?? fallbackStarTimes(level);
}

/** Звёзды за время прохождения: 3 — уложился в three, 2 — в two, 1 — в one, иначе 0. */
export function starsForTime(timeMs: number, times: StarTimes): number {
  if (!Number.isFinite(timeMs) || timeMs < 0) return 0;
  if (timeMs <= times.three) return 3;
  if (timeMs <= times.two) return 2;
  if (timeMs <= times.one) return 1;
  return 0;
}
