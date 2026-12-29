import type { ChapterDef, Level } from './types';

/**
 * Главы набора уровней. Порядок и id стабильны; привязка уровня к главе хранится
 * в поле `chapter` в levels.json (проставляется скриптом scripts/assemble-levels.mjs).
 */
export const CHAPTERS: ChapterDef[] = [
  { id: 1, title: 'Первые шаги', subtitle: '3×3 «Натрое» и 4×4 · три, четыре и пять цветов', short: 'Старт' },
  { id: 2, title: 'Разминка 4×4', subtitle: '4×4 · прямые, ломаные и пять цветов', short: '4×4' },
  { id: 3, title: 'Монолиты 4×4', subtitle: 'плиты, которые нельзя разрезать · 4×4', short: 'Монолиты' },
  { id: 4, title: 'Шесть на шесть: основы', subtitle: '6×6 · классика, пять цветов и «Натрое»', short: '6×6' },
  { id: 5, title: 'Шесть на шесть: тонкости', subtitle: '6×6 · классика, пять цветов и «Натрое»', short: '6×6' },
  { id: 6, title: 'Шесть на шесть: мастерство', subtitle: '6×6 · классика, пять цветов и «Натрое»', short: '6×6' },
  { id: 7, title: 'Монолиты 6×6', subtitle: 'плиты, которые нельзя разрезать · 6×6', short: 'Монолиты' },
  { id: 8, title: 'Большое поле 8×8', subtitle: '4 и 5 цветов · 64 клетки · классика и монолиты', short: '8×8' },
];

const CHAPTER_BY_ID = new Map(CHAPTERS.map((c) => [c.id, c]));

export function getChapter(id: number | undefined): ChapterDef {
  return CHAPTER_BY_ID.get(id ?? 1) ?? CHAPTERS[0];
}

/** Группирует уровни по главам в порядке CHAPTERS; пустые главы пропускаются. */
export function groupByChapters<T extends { level: Level }>(
  items: T[],
): Array<{ chapter: ChapterDef; items: Array<T & { index: number }> }> {
  const groups: Array<{ chapter: ChapterDef; items: Array<T & { index: number }> }> = [];
  for (const chapter of CHAPTERS) {
    const list: Array<T & { index: number }> = [];
    items.forEach((item, index) => {
      if ((item.level.chapter ?? 1) === chapter.id) list.push({ ...item, index });
    });
    if (list.length) groups.push({ chapter, items: list });
  }
  return groups;
}

/** Словесная ступень сложности для подписи (1..10). */
export function difficultyLabel(d: number | undefined): string {
  const v = Math.max(1, Math.min(10, Math.round(d ?? 1)));
  if (v <= 2) return 'очень легко';
  if (v <= 4) return 'легко';
  if (v <= 6) return 'средне';
  if (v <= 8) return 'сложно';
  return 'очень сложно';
}
