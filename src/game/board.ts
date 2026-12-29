import type { CutValidation, Level, Point } from './types';
import { COLORS } from './colors';
import { BLOCK_ERROR_TEXT, blockAtStep, blockLookup } from './blocks';

export const samePoint = (a: Point, b: Point): boolean => a[0] === b[0] && a[1] === b[1];

export const pointKey = (p: Point): string => `${p[0]},${p[1]}`;

export const isAdjacent = (a: Point, b: Point): boolean =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

export function isBoundaryPoint(p: Point, size: number): boolean {
  return p[0] === 0 || p[0] === size || p[1] === 0 || p[1] === size;
}

/**
 * Проверяет, что линия разрезает поле на две связные части
 * и каждого цвета в обеих частях поровну.
 */
export function validateCut(level: Level, path: Point[]): CutValidation {
  const n = level.size;
  const cells = n * n;
  const emptyCounts = (): Record<string, number> => {
    const o: Record<string, number> = {};
    for (const c of level.colors) o[c] = 0;
    return o;
  };

  if (path.length < 2) {
    return { valid: false, reason: 'colors', side: new Int8Array(cells).fill(-1), left: emptyCounts(), right: emptyCounts() };
  }

  // «Монолиты»: разрез не может идти по внутреннему шву слипшихся клеток.
  // Для обычных уровней edgeKeys пуст — проверка ничего не меняет.
  const { edgeKeys } = blockLookup(level);
  if (edgeKeys.size > 0) {
    for (let i = 0; i + 1 < path.length; i++) {
      if (edgeKeys.has(edgeKeyOf(path[i], path[i + 1]))) {
        return {
          valid: false,
          reason: 'block',
          brokenBlock: blockAtStep(level, path[i], path[i + 1]),
          side: new Int8Array(cells).fill(-1),
          left: emptyCounts(),
          right: emptyCounts(),
        };
      }
    }
  }

  // blocked edge keys between lattice vertices
  const blocked = new Set<string>();
  const vKey = (p: Point) => `${p[0]},${p[1]}`;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = pointKey(path[i]);
    const b = pointKey(path[i + 1]);
    blocked.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }
  const edgeBlocked = (a: Point, b: Point): boolean => {
    const ka = vKey(a);
    const kb = vKey(b);
    return blocked.has(ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`);
  };

  const side = new Int8Array(cells).fill(-1);
  const queue: number[] = [0];
  side[0] = 0;
  let head = 0;
  while (head < queue.length) {
    const cell = queue[head++];
    const r = Math.floor(cell / n);
    const c = cell % n;

    // right: shared edge (c+1,r)-(c+1,r+1)
    if (c + 1 < n && side[cell + 1] === -1 && !edgeBlocked([c + 1, r], [c + 1, r + 1])) {
      side[cell + 1] = 0;
      queue.push(cell + 1);
    }
    // left: shared edge (c,r)-(c,r+1)
    if (c - 1 >= 0 && side[cell - 1] === -1 && !edgeBlocked([c, r], [c, r + 1])) {
      side[cell - 1] = 0;
      queue.push(cell - 1);
    }
    // down: shared edge (c,r+1)-(c+1,r+1)
    if (r + 1 < n && side[cell + n] === -1 && !edgeBlocked([c, r + 1], [c + 1, r + 1])) {
      side[cell + n] = 0;
      queue.push(cell + n);
    }
    // up: shared edge (c,r)-(c+1,r)
    if (r - 1 >= 0 && side[cell - n] === -1 && !edgeBlocked([c, r], [c + 1, r])) {
      side[cell - n] = 0;
      queue.push(cell - n);
    }
  }

  let hasRight = false;
  for (let i = 0; i < cells; i++) {
    if (side[i] === -1) {
      side[i] = 1;
      hasRight = true;
    }
  }

  const left = emptyCounts();
  const right = emptyCounts();
  for (let r = 0; r < n; r++) {
    const row = level.rows[r];
    for (let c = 0; c < n; c++) {
      const ch = row[c];
      if (side[r * n + c] === 0) left[ch] = (left[ch] ?? 0) + 1;
      else right[ch] = (right[ch] ?? 0) + 1;
    }
  }

  const valid = hasRight && level.colors.every((ch) => (left[ch] ?? 0) === (right[ch] ?? 0) && (left[ch] ?? 0) > 0);
  return { valid, reason: valid ? 'ok' : 'colors', side, left, right };
}

/** Ключ ребра решётки в том же формате, что и в blockLookup: «x1,y1|x2,y2». */
function edgeKeyOf(a: Point, b: Point): string {
  const ka = pointKey(a);
  const kb = pointKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/**
 * Возвращает путь с подсказкой: обрезает текущую линию до общего префикса
 * с решением и добавляет следующий правильный отрезок.
 */
export function withHint(level: Level, path: Point[]): Point[] {
  // Линию можно вести с любого конца: если путь начат с финиша, подсказка идёт по решению назад.
  const fromEnd = path.length > 0 && samePoint(path[0], level.end);
  const sol = fromEnd ? [...level.solution].reverse() : level.solution;
  let common = 0;
  while (common < path.length && common < sol.length && samePoint(path[common], sol[common])) {
    common++;
  }
  common = Math.min(common, sol.length - 1);
  return sol.slice(0, Math.max(2, common + 1));
}

export function mismatchText(level: Level, validation: CutValidation): string {
  if (validation.reason === 'block') return BLOCK_ERROR_TEXT;
  const horizontal =
    level.orientation === 'h' ||
    (!level.orientation &&
      (level.start[0] === 0 ||
        level.start[0] === level.size ||
        level.end[0] === 0 ||
        level.end[0] === level.size));
  const firstSide = horizontal ? 'сверху' : 'слева';
  const secondSide = horizontal ? 'снизу' : 'справа';
  const parts: string[] = [];
  for (const ch of level.colors) {
    const a = validation.left[ch] ?? 0;
    const b = validation.right[ch] ?? 0;
    if (a !== b) {
      const name = COLORS[ch as keyof typeof COLORS]?.name ?? ch;
      parts.push(`${name} — ${firstSide} ${a}, ${secondSide} ${b}`);
    }
  }
  if (parts.length === 0) return 'Почти! Попробуй ещё раз';
  return `Не поровну: ${parts.join('; ')}`;
}

/** Русское склонение: plural(1, ['звезда', 'звезды', 'звёзд']) → «звезда». */
export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(Math.trunc(n)) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function starsForResult(hints: number): number {
  if (hints === 0) return 3;
  if (hints <= 2) return 2;
  return 1;
}
