import type { ColorKey } from './types';

export interface ColorInfo {
  name: string;
  hex: string;
  soft: string;
}

export const COLORS: Record<ColorKey, ColorInfo> = {
  R: { name: 'красный', hex: '#ee6b5c', soft: '#fbe1dc' },
  Y: { name: 'жёлтый', hex: '#f2b94c', soft: '#fdf0d2' },
  T: { name: 'бирюзовый', hex: '#3f98a4', soft: '#d9eef0' },
  B: { name: 'синий', hex: '#4f75c4', soft: '#dee7f8' },
  /** Пятый цвет: фиолетовый. В стилях может называться иначе (см. FIVE_COLORS_REPORT.md). */
  P: { name: 'фиолетовый', hex: '#8a5fd0', soft: '#e9e0f8' },
};

export function colorInfo(key: string): ColorInfo {
  return COLORS[key as ColorKey] ?? { name: key, hex: '#888888', soft: '#eeeeee' };
}
