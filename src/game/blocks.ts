import type { Level, Point } from './types';

/**
 * «Монолиты» (mode === 'blocks'): несколько клеток одного цвета, слипшихся в прямоугольную плиту.
 * Внутри плиты нет шва — разрез по её внутренним рёбрам запрещён, плита целиком уходит в одну половину
 * и считается как все свои клетки (rows/colors не меняются, поэтому подсчёт половин прежний).
 *
 * Старые уровни (без mode/blocks) ведут себя ровно как раньше: isBlocksLevel → false,
 * edgeKeys пуст, ни одна функция ничего не запрещает.
 */

export interface BlockLookup {
  /** Для каждой клетки (r * size + c) — номер монолита или -1. */
  blockOf: Int16Array;
  /** Ключи внутренних швов монолитов: рёбра решётки, которые разрез не может пересекать. */
  edgeKeys: Set<string>;
}

export interface BlockPlate {
  index: number;
  cells: number[];
  /** Прямоугольник плиты в клетках (row/col — верхний левый угол). */
  row: number;
  col: number;
  rows: number;
  cols: number;
  /** Буква цвета (R/Y/T/B) из rows[row][col]. */
  color: string;
}

const cache = new WeakMap<Level, BlockLookup>();

export function pointKey(p: Point): string {
  return `${p[0]},${p[1]}`;
}

/** Канонический ключ ребра решётки между соседними узлами a и b. */
export function edgeKey(a: Point, b: Point): string {
  const ka = pointKey(a);
  const kb = pointKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/** Режим уровня: старые уровни без mode/blocks — обычный «Пополам». */
export function isBlocksLevel(level: Level): boolean {
  return level.mode === 'blocks' && Array.isArray(level.blocks) && level.blocks.length > 0;
}

export function blockLookup(level: Level): BlockLookup {
  const hit = cache.get(level);
  if (hit) return hit;
  const n = level.size;
  const total = n * n;
  const blockOf = new Int16Array(total).fill(-1);
  const edgeKeys = new Set<string>();
  if (isBlocksLevel(level)) {
    for (const block of level.blocks as number[][]) {
      const set = new Set(block);
      for (const idx of block) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= total) continue;
        blockOf[idx] = 0; // временно; номер проставим ниже
        const r = Math.floor(idx / n);
        const c = idx % n;
        // сосед справа: общий вертикальный отрезок (c+1, r) — (c+1, r+1)
        if (c + 1 < n && set.has(idx + 1)) edgeKeys.add(edgeKey([c + 1, r], [c + 1, r + 1]));
        // сосед снизу: общий горизонтальный отрезок (c, r+1) — (c+1, r+1)
        if (r + 1 < n && set.has(idx + n)) edgeKeys.add(edgeKey([c, r + 1], [c + 1, r + 1]));
      }
    }
    (level.blocks as number[][]).forEach((block, bi) => {
      for (const idx of block) {
        if (Number.isInteger(idx) && idx >= 0 && idx < total) blockOf[idx] = bi;
      }
    });
  }
  const lookup: BlockLookup = { blockOf, edgeKeys };
  cache.set(level, lookup);
  return lookup;
}

/** Пересекает ли шаг линии a → b внутренний шов монолита. */
export function isBlockedStep(level: Level, a: Point, b: Point): boolean {
  const { edgeKeys } = blockLookup(level);
  return edgeKeys.size > 0 && edgeKeys.has(edgeKey(a, b));
}

/** Номер монолита, который пытались разрезать шагом a → b (−1, если такого нет). */
export function blockAtStep(level: Level, a: Point, b: Point): number {
  const { blockOf } = blockLookup(level);
  const n = level.size;
  const candidates: number[] = [];
  if (a[0] === b[0]) {
    const x = a[0];
    const r = Math.min(a[1], b[1]);
    candidates.push(r * n + (x - 1), r * n + x);
  } else if (a[1] === b[1]) {
    const y = a[1];
    const c = Math.min(a[0], b[0]);
    candidates.push((y - 1) * n + c, y * n + c);
  }
  for (const idx of candidates) {
    if (idx >= 0 && idx < blockOf.length && blockOf[idx] >= 0) return blockOf[idx];
  }
  return -1;
}

/** Прямоугольники-плиты для отрисовки (монолиты всегда прямоугольные). */
export function blockPlates(level: Level): BlockPlate[] {
  if (!isBlocksLevel(level)) return [];
  const n = level.size;
  const out: BlockPlate[] = [];
  (level.blocks as number[][]).forEach((cells, index) => {
    if (!cells.length) return;
    let r0 = n;
    let r1 = -1;
    let c0 = n;
    let c1 = -1;
    for (const idx of cells) {
      const r = Math.floor(idx / n);
      const c = idx % n;
      r0 = Math.min(r0, r);
      r1 = Math.max(r1, r);
      c0 = Math.min(c0, c);
      c1 = Math.max(c1, c);
    }
    const color = level.rows[r0]?.[c0] ?? '';
    out.push({ index, cells, row: r0, col: c0, rows: r1 - r0 + 1, cols: c1 - c0 + 1, color });
  });
  return out;
}

/** Пояснение к ошибке «монолит разрезан» (для status). */
export const BLOCK_ERROR_TEXT = 'Монолит нельзя разрезать — у него нет шва';
