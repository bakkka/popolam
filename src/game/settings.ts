export type LineStyleId = 'classic' | 'ribbon' | 'thread' | 'dashed';
export type PanelStyleId = 'set' | 'halves' | 'dice' | 'strip';
export type MotionStyleId = 'soft' | 'spring' | 'snap' | 'wave' | 'float' | 'none';

export interface LineStyleInfo {
  id: LineStyleId;
  name: string;
  short: string;
  hint: string;
}

export const LINE_STYLES: LineStyleInfo[] = [
  { id: 'classic', name: 'Классика', short: 'Классика', hint: 'Тушь с белым контуром — исходный вариант' },
  { id: 'ribbon', name: 'Лента', short: 'Лента', hint: 'Кремовая лента с бирюзовой строчкой' },
  { id: 'thread', name: 'Золотая нить', short: 'Нить', hint: 'Тёплое свечение и белая сердцевина' },
  { id: 'dashed', name: 'Пунктир', short: 'Пунктир', hint: 'Пунктирный разрез с ножницами на конце' },
];

export interface PanelStyleInfo {
  id: PanelStyleId;
  name: string;
  short: string;
}

export const PANEL_STYLES: PanelStyleInfo[] = [
  { id: 'set', name: 'Набор', short: 'Набор' },
  { id: 'halves', name: 'Равные половины', short: 'Половины' },
  { id: 'dice', name: 'Фишки', short: 'Фишки' },
  { id: 'strip', name: 'Строка', short: 'Строка' },
];

export interface MotionStyleInfo {
  id: MotionStyleId;
  name: string;
  short: string;
  hint: string;
}

export const MOTION_STYLES: MotionStyleInfo[] = [
  { id: 'soft', name: 'Плавно', short: 'Плавно', hint: 'Мягкие спокойные движения' },
  { id: 'spring', name: 'Пружинка', short: 'Пружина', hint: 'Клетки подпрыгивают и пружинят' },
  { id: 'snap', name: 'Щелчок', short: 'Щелчок', hint: 'Рывками, как щелчок механизма' },
  { id: 'wave', name: 'Волна', short: 'Волна', hint: 'Клетки расходятся волной друг за другом' },
  { id: 'float', name: 'Парение', short: 'Парение', hint: 'Разрезанные клетки тихонько парят, как в невесомости' },
  { id: 'none', name: 'Без анимации', short: 'Статика', hint: 'Мгновенные переходы' },
];

export interface Settings {
  lineStyle: LineStyleId;
  panelStyle: PanelStyleId;
  motionStyle: MotionStyleId;
  sound: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  lineStyle: 'ribbon',
  panelStyle: 'set',
  motionStyle: 'soft',
  sound: true,
};

const KEY = 'popolam.settings.v1';

const VALID_STYLES = new Set<string>(LINE_STYLES.map((s) => s.id));
const VALID_PANELS = new Set<string>(PANEL_STYLES.map((s) => s.id));
const VALID_MOTIONS = new Set<string>(MOTION_STYLES.map((s) => s.id));

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      lineStyle:
        typeof parsed.lineStyle === 'string' && VALID_STYLES.has(parsed.lineStyle)
          ? parsed.lineStyle
          : DEFAULT_SETTINGS.lineStyle,
      panelStyle:
        typeof parsed.panelStyle === 'string' && VALID_PANELS.has(parsed.panelStyle)
          ? parsed.panelStyle
          : DEFAULT_SETTINGS.panelStyle,
      motionStyle:
        typeof parsed.motionStyle === 'string' && VALID_MOTIONS.has(parsed.motionStyle)
          ? parsed.motionStyle
          : DEFAULT_SETTINGS.motionStyle,
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_SETTINGS.sound,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

// ---------- Описание слоёв линии для SVG-рендера ----------
export interface SegmentLayer {
  cls: string;
  width: number;
  color: string;
  /** слой рисуется анимацией при добавлении отрезка */
  grow: boolean;
  /** слой с бегущим пунктиром */
  flow?: boolean;
}

export interface SegmentStyle {
  layers: SegmentLayer[];
}

export const SEGMENT_STYLES: Record<Exclude<LineStyleId, 'classic'>, SegmentStyle> = {
  ribbon: {
    layers: [
      { cls: 'lay-halo', width: 0.215, color: '#fffaf0', grow: true },
      { cls: 'lay-core', width: 0.088, color: '#3f8390', grow: true },
      { cls: 'lay-flow', width: 0.042, color: '#f6b24a', grow: false, flow: true },
    ],
  },
  thread: {
    layers: [
      { cls: 'lay-shadow', width: 0.27, color: 'rgba(58,36,8,.25)', grow: true },
      { cls: 'lay-glow', width: 0.175, color: '#f5ad3f', grow: true },
      { cls: 'lay-core', width: 0.068, color: '#fffaf0', grow: true },
      { cls: 'lay-flow', width: 0.032, color: '#fff4d8', grow: false, flow: true },
    ],
  },
  dashed: {
    layers: [
      { cls: 'lay-halo', width: 0.19, color: '#fffaf0', grow: true },
      { cls: 'lay-flow', width: 0.085, color: '#2f5a62', grow: false, flow: true },
    ],
  },
};
