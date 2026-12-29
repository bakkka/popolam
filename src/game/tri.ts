import type { Level, Point, TriCut } from './types';
import { COLORS } from './colors';
import { pointKey, samePoint } from './board';

/**
 * «Натрое» (mode === 'tri'): на поле две пары засечек — линия 1 и линия 2.
 * Обе линии ведутся по рёбрам сетки, не пересекаются и не делят общие узлы.
 * Вместе они разрезают поле на ТРИ связные области; победа, если в каждой области
 * каждого цвета поровну (по 1/3 от общего количества).
 *
 * Уровни «Натрое» входят в общую кампанию (src/data/levels.json, 56 уровней; исходный набор —
 * src/data/levels-tri.json). Для каждого уровня заданы cuts[0] и cuts[1] с засечками
 * и эталонным решением; start/end/solution дублируют первую линию.
 */

export const TRI_DEFAULT_STATUS = 'Проведи две линии — поле разделится на три равные части';
export const TRI_PARTS_COUNT = 3;

export interface TriLineState {
  start: Point;
  end: Point;
  solution: Point[];
}

export type TriReason = 'ok' | 'lines' | 'parts' | 'colors';

export interface TriValidation {
  valid: boolean;
  reason: TriReason;
  /** 0..2 — номер области для клетки (r * size + c). */
  side: Int8Array;
  /** parts[region][color] = количество клеток цвета в области. */
  parts: Array<Record<string, number>>;
  /** Цвета, доли которых в областях не совпали. */
  mismatch: string[];
}

export function isTriLevel(level: Level | null | undefined): boolean {
  return Boolean(level && level.mode === 'tri' && Array.isArray(level.cuts) && level.cuts.length === 2);
}

/** Линии уровня «Натрое» (для обычных уровней — пустой массив). */
export function triLines(level: Level): TriLineState[] {
  if (!isTriLevel(level)) return [];
  return (level.cuts as TriCut[]).map((cut) => ({ start: cut.start, end: cut.end, solution: cut.solution }));
}

/** Совпадает ли текущая линия с эталонным решением этой линии (в любом направлении). */
export function isTriLineSolved(path: Point[], line: TriLineState): boolean {
  if (path.length !== line.solution.length) return false;
  const forward = path.every((p, i) => samePoint(p, line.solution[i]));
  if (forward) return true;
  const n = path.length;
  return path.every((p, i) => samePoint(p, line.solution[n - 1 - i]));
}

/** Есть ли у двух линий общий узел решётки (включая засечки). */
export function triLinesIntersect(a: Point[], b: Point[]): boolean {
  if (!a.length || !b.length) return false;
  const set = new Set<string>();
  for (const p of a) set.add(pointKey(p));
  for (const p of b) if (set.has(pointKey(p))) return true;
  return false;
}

function edgeKeyOf(a: Point, b: Point): string {
  const ka = pointKey(a);
  const kb = pointKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/**
 * Проверяет пару линий «Натрое»: линии не должны иметь общих узлов, а вместе —
 * делить поле ровно на три связные области, в каждой из которых каждого цвета поровну.
 */
export function validateTriCut(level: Level, paths: [Point[], Point[]]): TriValidation {
  const n = level.size;
  const cells = n * n;
  const side = new Int8Array(cells).fill(-1);
  const emptyCounts = (): Record<string, number> => {
    const o: Record<string, number> = {};
    for (const c of level.colors) o[c] = 0;
    return o;
  };
  const fail = (reason: TriReason, parts: Array<Record<string, number>> = []): TriValidation => ({
    valid: false,
    reason,
    side,
    parts,
    mismatch: [],
  });

  const [pathA, pathB] = paths;
  if (!pathA || !pathB || pathA.length < 2 || pathB.length < 2) return fail('parts');
  if (triLinesIntersect(pathA, pathB)) return fail('lines');

  // Рёбра обеих линий — границы областей.
  const blocked = new Set<string>();
  for (const path of paths) {
    for (let i = 0; i + 1 < path.length; i++) blocked.add(edgeKeyOf(path[i], path[i + 1]));
  }
  const edgeBlocked = (a: Point, b: Point): boolean => blocked.has(edgeKeyOf(a, b));

  // Связные компоненты клеток.
  const queue: number[] = [];
  const comps: number[][] = [];
  for (let start = 0; start < cells; start++) {
    if (side[start] !== -1) continue;
    const id = comps.length;
    const comp: number[] = [];
    side[start] = id;
    queue.length = 0;
    queue.push(start);
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head];
      comp.push(cell);
      const r = Math.floor(cell / n);
      const c = cell % n;
      const visit = (nc: number, nr: number, a: Point, b: Point): void => {
        if (nc < 0 || nc >= n || nr < 0 || nr >= n) return;
        const k = nr * n + nc;
        if (side[k] !== -1) return;
        if (edgeBlocked(a, b)) return;
        side[k] = id;
        queue.push(k);
      };
      visit(c + 1, r, [c + 1, r], [c + 1, r + 1]); // вправо
      visit(c - 1, r, [c, r], [c, r + 1]); // влево
      visit(c, r + 1, [c, r + 1], [c + 1, r + 1]); // вниз
      visit(c, r - 1, [c, r], [c + 1, r]); // вверх
    }
    comps.push(comp);
  }

  const parts = comps.map(() => emptyCounts());
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const idx = r * n + c;
      const part = parts[side[idx]];
      const ch = level.rows[r][c];
      part[ch] = (part[ch] ?? 0) + 1;
    }
  }

  if (comps.length !== TRI_PARTS_COUNT) return fail('parts', parts);

  const mismatch: string[] = [];
  for (const ch of level.colors) {
    const counts = parts.map((p) => p[ch] ?? 0);
    const first = counts[0];
    if (first <= 0 || counts.some((v) => v !== first)) mismatch.push(ch);
  }
  if (mismatch.length > 0) {
    return { valid: false, reason: 'colors', side, parts, mismatch };
  }
  return { valid: true, reason: 'ok', side, parts, mismatch: [] };
}

/** Понятное объяснение, почему разрез «Натрое» не засчитан. */
export function triMismatchText(validation: TriValidation): string {
  if (validation.reason === 'lines') return 'Линии не должны пересекаться или проходить через общие точки';
  if (validation.reason === 'parts' || validation.parts.length === 0) {
    return 'Проведи обе линии от засечек — они должны разделить поле на три части';
  }
  const chunks: string[] = [];
  for (const ch of validation.mismatch) {
    const raw = COLORS[ch as keyof typeof COLORS]?.name ?? ch;
    const name = raw.charAt(0).toUpperCase() + raw.slice(1);
    const counts = validation.parts.map((p) => p[ch] ?? 0);
    chunks.push(`${name} — ${counts.join(', ')}`);
  }
  if (chunks.length === 0) return 'Почти! Попробуй ещё раз';
  return `Не поровну на три части: ${chunks.join('; ')}`;
}

/**
 * Подсказка для одной линии «Натрое»: обрезает её до общего префикса с эталоном
 * (в том направлении, в котором линия начата) и добавляет следующий отрезок.
 */
export function withHintForLine(path: Point[], line: TriLineState): Point[] {
  const fromEnd = path.length > 0 && samePoint(path[0], line.end);
  const sol = fromEnd ? [...line.solution].reverse() : line.solution;
  let common = 0;
  while (common < path.length && common < sol.length && samePoint(path[common], sol[common])) {
    common++;
  }
  common = Math.min(common, sol.length - 1);
  return sol.slice(0, Math.max(2, common + 1));
}
