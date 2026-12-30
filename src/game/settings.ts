import { NEW_LINE_STYLE_IDS, NEW_LINE_STYLE_META, type NewLineStyleId } from './new-lines';
import { NEW_LINE20_STYLE_IDS, NEW_LINE20_STYLE_META, type NewLine20StyleId } from './new-lines-20';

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
  | 'confection'
  | 'noir'
  | 'fiesta'
  | 'picnic'
  | 'jungle'
  | 'opart'
  | 'gzhel'
  | 'mail'
  | 'stadium'
  | 'chalkboard'
  | 'rosemaling'
  | 'provence'
  | 'zellige'
  | 'chess'
  | 'terminal'
  | 'pirates'
  | 'shadow'
  | 'fireflies'
  | 'tiki'
  | 'cinema'
  | 'vitrage';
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
  | NewLineStyleId
  | NewLine20StyleId;
export type PanelStyleId = 'set';
/** Оформление победы: остался только «Контур» (тёмный канал убран). */
export type WinStyleId = 'outline';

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
  // ---- 20 новых стилей (new20) ----
  { id: 'noir', name: 'Нуарный детектив', short: 'Нуар', sw: 'linear-gradient(135deg,#1f2328 0 34%,#e7e1d5 34% 62%,#a83438 62% 82%,#c89733 82%)' },
  { id: 'fiesta', name: 'Фиеста в Мехико', short: 'Фиеста', sw: 'linear-gradient(135deg,#2e58c6 0 25%,#f5b625 25% 50%,#e6454f 50% 75%,#0e8a75 75%)' },
  { id: 'picnic', name: 'Пикник в клетку', short: 'Пикник', sw: 'linear-gradient(135deg,#fff8ee 0 28%,#d44e48 28% 48%,#3b8763 48% 72%,#f2c64b 72%)' },
  { id: 'jungle', name: 'Тропические заросли', short: 'Джунгли', sw: 'linear-gradient(135deg,#0f513f 0 28%,#147d6a 28% 52%,#f2c94c 52% 74%,#dc4b3d 74%)' },
  { id: 'opart', name: 'Оп-арт', short: 'Оп-арт', sw: 'linear-gradient(135deg,#f7f6f1 0 24%,#111216 24% 42%,#ff4f47 42% 62%,#ffd12e 62% 78%,#3f6dff 78%)' },
  { id: 'gzhel', name: 'Гжельский фарфор', short: 'Гжель', sw: 'linear-gradient(135deg,#f7fbff 0 30%,#2f4fbd 30% 62%,#8cb8ea 62% 82%,#e6b24a 82%)' },
  { id: 'mail', name: 'Авиапочта', short: 'Почта', sw: 'repeating-linear-gradient(135deg,#d34b45 0 10px,#fff8ea 10px 18px,#30469f 18px 28px,#fff8ea 28px 36px)' },
  { id: 'stadium', name: 'Матч на стадионе', short: 'Стадион', sw: 'linear-gradient(135deg,#147a52 0 30%,#f1f7ee 30% 48%,#d9443b 48% 72%,#f5c93f 72%)' },
  { id: 'chalkboard', name: 'Школьная доска', short: 'Доска', sw: 'linear-gradient(135deg,#1e3a32 0 45%,#f5dc72 45% 57%,#f08a7f 57% 72%,#6fd2bd 72% 86%,#8fa9f0 86%)' },
  { id: 'rosemaling', name: 'Северная роспись', short: 'Роспись', sw: 'linear-gradient(135deg,#f5ecd9 0 24%,#3452a6 24% 44%,#c54b43 44% 66%,#e2ad4e 66% 82%,#357d6e 82%)' },
  { id: 'provence', name: 'Лавандовый Прованс', short: 'Прованс', sw: 'linear-gradient(135deg,#efe9fa 0 26%,#7f7cc9 26% 52%,#ebc052 52% 72%,#79a88a 72%)' },
  { id: 'zellige', name: 'Марракеш', short: 'Марракеш', sw: 'linear-gradient(135deg,#2c56b4 0 28%,#f0b63a 28% 50%,#d55a3f 50% 72%,#1fa58a 72%)' },
  { id: 'chess', name: 'Шахматный клуб', short: 'Шахматы', sw: 'linear-gradient(135deg,#f5f0e3 0 25%,#2d2620 25% 45%,#1f5a4d 45% 67%,#dfb154 67% 83%,#b64b55 83%)' },
  { id: 'terminal', name: 'Фосфорный терминал', short: 'Терминал', sw: 'linear-gradient(135deg,#06130e 0 38%,#3bf0a5 38% 60%,#ffd447 60% 74%,#5aa7ff 74%)' },
  { id: 'pirates', name: 'Пиратская карта', short: 'Карта', sw: 'linear-gradient(135deg,#efdcb6 0 30%,#7a5a32 30% 42%,#c64b3f 42% 62%,#3a4d9e 62% 82%,#3f9188 82%)' },
  { id: 'shadow', name: 'Театр теней', short: 'Тени', sw: 'linear-gradient(135deg,#17162e 0 32%,#f4b23f 32% 54%,#5a78d6 54% 72%,#df5b4e 72% 86%,#2fa58f 86%)' },
  { id: 'fireflies', name: 'Лес светлячков', short: 'Светлячки', sw: 'linear-gradient(135deg,#0b2324 0 34%,#4fd6b0 34% 52%,#ffd35c 52% 70%,#f26a5a 70% 85%,#6c9cff 85%)' },
  { id: 'tiki', name: 'Тики-бар', short: 'Тики', sw: 'linear-gradient(135deg,#231812 0 30%,#e8614c 30% 52%,#f4b23e 52% 70%,#2fa58f 70% 86%,#4e7dc9 86%)' },
  { id: 'cinema', name: 'Киносеанс', short: 'Кино', sw: 'linear-gradient(135deg,#32121c 0 28%,#d8535a 28% 50%,#f2c14e 50% 72%,#1f7f76 72% 86%,#fff4de 86%)' },
  { id: 'vitrage', name: 'Готический витраж', short: 'Витраж', sw: 'linear-gradient(135deg,#11131d 0 24%,#d23a55 24% 44%,#f2b544 44% 60%,#238a76 60% 76%,#3f6dcc 76%)' },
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
  // третья волна (new-lines-20.ts)
  ...NEW_LINE20_STYLE_IDS.map((id) => {
    const m = NEW_LINE20_STYLE_META[id];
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
  /** Фоновая музыка (отдельно от звуковых эффектов). */
  music: boolean;
  /** Символы-подсказки на клетках: форма дублирует цвет (для дальтонизма). */
  symbols: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  designStyle: 'classic',
  lineStyle: 'ribbon',
  panelStyle: 'set',
  winStyle: 'outline',
  sound: true,
  music: true,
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
      // «Тёмный канал» убран: старые сохранения с channel мягко переходят на «Контур».
      winStyle: 'outline',
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_SETTINGS.sound,
      music: typeof parsed.music === 'boolean' ? parsed.music : DEFAULT_SETTINGS.music,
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
