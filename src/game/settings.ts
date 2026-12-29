import { NEW_LINE_STYLE_IDS, NEW_LINE_STYLE_META, type NewLineStyleId } from './new-lines';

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
  | 'graffiti'
  | 'cosmos'
  | 'steam'
  | 'origami'
  | 'winter'
  | 'artdeco'
  | 'arcade'
  | 'neon'
  | 'seabreeze'
  | 'collage'
  | 'confection';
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
  | 'water'
  | 'glow'
  | NewLineStyleId;
export type PanelStyleId = 'set';
export type WinStyleId = 'outline' | 'channel';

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
  { id: 'cosmos', name: 'Космическая одиссея', short: 'Космос', sw: 'linear-gradient(135deg,#1b1464 0%,#7b3cff 34%,#ff5d8f 62%,#39d9c8 100%)' },
  { id: 'steam', name: 'Паровая мастерская', short: 'Пар', sw: 'linear-gradient(135deg,#2a1810 0%,#c98b33 52%,#3f9c8f 100%)' },
  { id: 'origami', name: 'Бумажное оригами', short: 'Оригами', sw: 'linear-gradient(135deg,#f9f4e8 0 30%,#e2604a 30% 55%,#5168a8 55% 80%,#5fa894 80%)' },
  { id: 'winter', name: 'Зимняя сказка', short: 'Зима', sw: 'linear-gradient(135deg,#0d2347 0%,#2a5a94 36%,#8fd8f0 68%,#ffd27a 100%)' },
  { id: 'artdeco', name: 'Ар-деко', short: 'Ар-деко', sw: 'linear-gradient(135deg,#141210 0 30%,#d4a548 30% 62%,#1f6f5c 62% 82%,#a8324a 82%)' },
  { id: 'arcade', name: 'Пиксельная аркада', short: 'Аркада', sw: 'linear-gradient(135deg,#0b0f2e 0 22%,#ff5a5f 22% 40%,#ffd93d 40% 58%,#2ee6a6 58% 76%,#4d8dff 76%)' },
  { id: 'neon', name: 'Ночной неон', short: 'Неон', sw: 'linear-gradient(135deg,#0a061c 0%,#ff3cac 38%,#8a5cff 62%,#00f0ff 100%)' },
  { id: 'seabreeze', name: 'Морской бриз', short: 'Бриз', sw: 'linear-gradient(135deg,#fbf8f0 0 28%,#39b6d6 28% 54%,#1e3a66 54% 76%,#f8c650 76%)' },
  { id: 'collage', name: 'Бумажный коллаж', short: 'Коллаж', sw: 'linear-gradient(135deg,#d9bf95 0 30%,#d9483b 30% 54%,#2f8f8a 54% 76%,#e3a72f 76%)' },
  { id: 'confection', name: 'Конфетная лавка', short: 'Конфетная', sw: 'linear-gradient(135deg,#ffe3ee 0 26%,#ff6f91 26% 52%,#ffd166 52% 72%,#4fd1c5 72%)' },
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
  { id: 'glow', name: 'Свет', short: 'Свет', hint: 'Тёплое свечение, как внутри плитки: золотая нить, искры и мягкий ореол' },
  // вторая волна (new-lines.ts)
  ...NEW_LINE_STYLE_IDS.map((id) => {
    const m = NEW_LINE_STYLE_META[id];
    return { id, name: m.name, short: m.short, hint: m.hint };
  }),
];

export interface PanelStyleInfo {
  id: PanelStyleId;
  name: string;
  short: string;
}

export const PANEL_STYLES: PanelStyleInfo[] = [
  { id: 'set', name: 'Набор', short: 'Набор' },
];

export interface Settings {
  designStyle: DesignStyleId;
  lineStyle: LineStyleId;
  panelStyle: PanelStyleId;
  winStyle: WinStyleId;
  sound: boolean;
  /** Символы-подсказки на клетках: форма дублирует цвет (для дальтонизма). */
  symbols: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  designStyle: 'classic',
  lineStyle: 'ribbon',
  panelStyle: 'set',
  winStyle: 'channel',
  sound: true,
  symbols: false,
};

const KEY = 'popolam.settings.v1';

const VALID_DESIGNS = new Set<string>(DESIGN_STYLES.map((s) => s.id));
const VALID_STYLES = new Set<string>(LINE_STYLES.map((s) => s.id));
const VALID_PANELS = new Set<string>(PANEL_STYLES.map((s) => s.id));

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
          ? (parsed.panelStyle as PanelStyleId)
          : DEFAULT_SETTINGS.panelStyle,
      winStyle: parsed.winStyle === 'outline' ? 'outline' : 'channel',
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_SETTINGS.sound,
      symbols: typeof parsed.symbols === 'boolean' ? parsed.symbols : DEFAULT_SETTINGS.symbols,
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
