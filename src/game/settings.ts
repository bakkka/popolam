export type DesignStyleId =
  | 'classic'
  | 'clay'
  | 'sumi'
  | 'herbarium'
  | 'bauhaus'
  | 'crystals'
  | 'knit'
  | 'aquarium'
  | 'blueprint'
  | 'toy'
  | 'graffiti';
export type LineStyleId =
  | 'classic'
  | 'ribbon'
  | 'thread'
  | 'dashed'
  | 'bolt'
  | 'chain'
  | 'chalk'
  | 'snake'
  | 'train'
  | 'water';
export type PanelStyleId =
  | 'set'
  | 'halves'
  | 'dice'
  | 'strip'
  | 'pair'
  | 'scales'
  | 'glasses'
  | 'pie'
  | 'mosaic';
export type MotionStyleId = 'soft' | 'spring' | 'snap' | 'wave' | 'float' | 'none';

export interface DesignStyleInfo {
  id: DesignStyleId;
  name: string;
  short: string;
  sw: string;
}

export const DESIGN_STYLES: DesignStyleInfo[] = [
  { id: 'classic', name: 'Классика', short: 'Классика', sw: 'linear-gradient(135deg,#f2b94c 0 33%,#3f98a4 33% 66%,#ee6b5c 66%)' },
  { id: 'clay', name: 'Глина и глазурь', short: 'Глина', sw: 'linear-gradient(135deg,#c97852,#5fc1b3)' },
  { id: 'sumi', name: 'Суми-э', short: 'Суми-э', sw: 'linear-gradient(135deg,#25211c,#c24732)' },
  { id: 'herbarium', name: 'Гербарий', short: 'Гербарий', sw: 'linear-gradient(135deg,#3e503e,#c9a35f)' },
  { id: 'bauhaus', name: 'Баухаус', short: 'Баухаус', sw: 'linear-gradient(90deg,#f2b705 0 25%,#e33a24 25% 50%,#1d8e86 50% 75%,#2b4fbe 75%)' },
  { id: 'crystals', name: 'Кристаллы', short: 'Кристаллы', sw: 'linear-gradient(135deg,#34c6a8,#7180f4,#e85f76)' },
  { id: 'knit', name: 'Бабушкин плед', short: 'Плед', sw: 'linear-gradient(135deg,#efbf5b 0 50%,#df8069 50% 100%)' },
  { id: 'aquarium', name: 'Аквариум', short: 'Аквариум', sw: 'linear-gradient(135deg,#8ce8df,#ffd569 50%,#ff917c)' },
  { id: 'blueprint', name: 'Чертёж', short: 'Чертёж', sw: 'linear-gradient(135deg,#135180,#6bf2dd 60%,#ffd45c)' },
  { id: 'toy', name: 'Деревянная игрушка', short: 'Игрушка', sw: 'linear-gradient(135deg,#eec793,#f8cb5e 50%,#72c2b0)' },
  { id: 'graffiti', name: 'Уличное граффити', short: 'Граффити', sw: 'linear-gradient(135deg,#e8f74a 0 25%,#ff539c 25% 50%,#4be9dc 50% 75%,#a07bff 75%)' },
];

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
  { id: 'bolt', name: 'Молния', short: 'Молния', hint: 'Живой электрический разряд: зигзаг, искры и плазменный шар' },
  { id: 'chain', name: 'Цепь', short: 'Цепь', hint: 'Стальная цепь со звеньями, кольцами на поворотах и карабином' },
  { id: 'chalk', name: 'Мелок', short: 'Мелок', hint: 'Белый школьный мел по грифельной подложке: крошится и пылит' },
  { id: 'snake', name: 'Змейка', short: 'Змейка', hint: 'Добрая зелёная змейка: тело в ромбиках и голова-ручка с язычком' },
  { id: 'train', name: 'Паровозик', short: 'Паровозик', hint: 'Игрушечная железная дорога: шпалы, рельсы и паровозик впереди' },
  { id: 'water', name: 'Ручей', short: 'Ручей', hint: 'Струя воды с бликами, пузырьками и каплей-ручкой' },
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
  { id: 'pair', name: 'Две плитки', short: 'Плитки' },
  { id: 'scales', name: 'Весы', short: 'Весы' },
  { id: 'glasses', name: 'Два стаканчика', short: 'Стаканы' },
  { id: 'pie', name: 'Пирог пополам', short: 'Пирог' },
  { id: 'mosaic', name: 'Мозаика 2×2', short: 'Мозаика' },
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
  designStyle: DesignStyleId;
  lineStyle: LineStyleId;
  panelStyle: PanelStyleId;
  motionStyle: MotionStyleId;
  sound: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  designStyle: 'classic',
  lineStyle: 'ribbon',
  panelStyle: 'set',
  motionStyle: 'soft',
  sound: true,
};

const KEY = 'popolam.settings.v1';

const VALID_DESIGNS = new Set<string>(DESIGN_STYLES.map((s) => s.id));
const VALID_STYLES = new Set<string>(LINE_STYLES.map((s) => s.id));
const VALID_PANELS = new Set<string>(PANEL_STYLES.map((s) => s.id));
const VALID_MOTIONS = new Set<string>(MOTION_STYLES.map((s) => s.id));

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      designStyle:
        typeof parsed.designStyle === 'string' && VALID_DESIGNS.has(parsed.designStyle)
          ? (parsed.designStyle as DesignStyleId)
          : DEFAULT_SETTINGS.designStyle,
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

export type SegmentStyleId = 'ribbon' | 'thread' | 'dashed';

export const SEGMENT_STYLES: Record<SegmentStyleId, SegmentStyle> = {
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
