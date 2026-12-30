// =====================================================================================
// «Пополам» — 20 новых стилей линии разреза (третья волна):
//   zipper — Застёжка     paws — Лапки        road — Шоссе        brick — Кладка
//   rope — Канат          magnet — Магнит      equalizer — Эквалайзер
//   feather — Перо        phone — Телефон      thermometer — Термометр
//   braid — Коса          beads — Бусы         dna — ДНК           vitrage — Витраж
//   honey — Мёд           garland — Гирлянда   film — Киноплёнка   puzzle — Пазл
//   octopus — Осьминог    magma — Магма
//
// Изолированный модуль по образцу `src/game/new-lines.ts`: рисует свою линию в слое
// `.nl20-layer` внутри существующего SVG разреза (`svg.cut-layer`), не трогая `.markers`.
// Атрибут `data-new-line20` на svg.cut-layer включает стили модуля и скрывает встроенные
// слои; CSS-переменные `--n20-<код>-*` отвечают за палитру (в т.ч. invalid-состояние).
//
// Производительность:
//  * НИ ОДНОГО SVG-фильтра (feGaussianBlur/feDropShadow) и ни одного CSS filter;
//    свечение, тени, стекло и объём собраны слоями полупрозрачных обводок,
//    градиентами и CSS-переменными;
//  * геометрия обновляется ИНКРЕМЕНТАЛЬНО: при шаге пути пересобираются только
//    изменившиеся элементы (декорации привязаны к длине дуги и индексу);
//  * бесконечные CSS-анимации висят только на постоянных/переиспользуемых узлах;
//  * CSS анимирует только transform / opacity / stroke-dashoffset;
//  * всё скоупнуто через `.cut-layer[data-new-line20="<id>"] .nl20-layer`.
// =====================================================================================

export type NewLine20StyleId =
  | 'zipper'
  | 'paws'
  | 'road'
  | 'brick'
  | 'rope'
  | 'magnet'
  | 'equalizer'
  | 'feather'
  | 'phone'
  | 'thermometer'
  | 'braid'
  | 'beads'
  | 'dna'
  | 'vitrage'
  | 'honey'
  | 'garland'
  | 'film'
  | 'puzzle'
  | 'octopus'
  | 'magma';

export interface NewLine20RenderOptions {
  solved: boolean;
  invalid: boolean;
  /** Пользователь ведёт палец/мышь по полю (линия ещё рисуется). Ускоряет «живые» анимации. */
  drawing?: boolean;
}

export interface NewLine20StyleMeta {
  name: string;
  short: string;
  hint: string;
  /** Акцентный цвет для карточек/иконок выбора стиля. */
  accent: string;
  /** Видимая полуширина линии в единицах клетки (для зазора от кубиков). */
  halfWidth: number;
}

export const NEW_LINE20_STYLE_IDS: readonly NewLine20StyleId[] = [
  'zipper',
  'paws',
  'road',
  'brick',
  'rope',
  'magnet',
  'equalizer',
  'feather',
  'phone',
  'thermometer',
  'braid',
  'beads',
  'dna',
  'vitrage',
  'honey',
  'garland',
  'film',
  'puzzle',
  'octopus',
  'magma',
];

export const NEW_LINE20_STYLE_META: Record<NewLine20StyleId, NewLine20StyleMeta> = {
  zipper: {
    name: 'Застёжка',
    short: 'Застёжка',
    hint: 'Застёжка с цветными тесёмками, золотыми зубчиками и бегунком-ручкой',
    accent: '#f0a838',
    halfWidth: 0.15,
  },
  paws: {
    name: 'Лапки',
    short: 'Лапки',
    hint: 'Тропинка из кошачьих лапок, а впереди — рыжий кот-ручка',
    accent: '#ff9f4a',
    halfWidth: 0.13,
  },
  road: {
    name: 'Шоссе',
    short: 'Шоссе',
    hint: 'Асфальтовая дорога с жёлтой разметкой, столбиками и знаком-ручкой',
    accent: '#5c6b7a',
    halfWidth: 0.18,
  },
  brick: {
    name: 'Кладка',
    short: 'Кладка',
    hint: 'Тёплая кирпичная кладка со швами раствора и мастерком-ручкой',
    accent: '#c96a45',
    halfWidth: 0.15,
  },
  rope: {
    name: 'Канат',
    short: 'Канат',
    hint: 'Пеньковый канат с витым узором, узлами на изгибах и бухтой-ручкой',
    accent: '#c49a5a',
    halfWidth: 0.15,
  },
  magnet: {
    name: 'Магнит',
    short: 'Магнит',
    hint: 'Красно-синий магнит с силовыми дугами и подковообразной ручкой',
    accent: '#e63946',
    halfWidth: 0.18,
  },
  equalizer: {
    name: 'Эквалайзер',
    short: 'Эквалайзер',
    hint: 'Неоновая звуковая волна из прыгающих столбиков эквалайзера',
    accent: '#37e6ff',
    halfWidth: 0.18,
  },
  feather: {
    name: 'Перо',
    short: 'Перо',
    hint: 'Павлинье перо: бирюзовый стержень, пух и радужный глазок-ручка',
    accent: '#2ec4b6',
    halfWidth: 0.16,
  },
  phone: {
    name: 'Телефон',
    short: 'Телефон',
    hint: 'Винтажный телефонный шнур-пружинка с алой трубкой-ручкой',
    accent: '#e04843',
    halfWidth: 0.15,
  },
  thermometer: {
    name: 'Термометр',
    short: 'Термометр',
    hint: 'Стеклянная трубка с ртутью и делениями: на конце — солнышко, а при ошибке — снежинка',
    accent: '#ff4d4a',
    halfWidth: 0.12,
  },
  braid: {
    name: 'Коса',
    short: 'Коса',
    hint: 'Золотистая коса из трёх прядей с алыми резинками и бантом на конце',
    accent: '#d9963d',
    halfWidth: 0.13,
  },
  beads: {
    name: 'Бусы',
    short: 'Бусы',
    hint: 'Жемчужные бусы на шёлковой нити с золотым кулоном-ручкой',
    accent: '#e85d8a',
    halfWidth: 0.1,
  },
  dna: {
    name: 'ДНК',
    short: 'ДНК',
    hint: 'Двойная спираль ДНК с цветными перемычками и светящейся капсулой',
    accent: '#4f8df7',
    halfWidth: 0.15,
  },
  vitrage: {
    name: 'Витраж',
    short: 'Витраж',
    hint: 'Цветные стёкла в свинцовой оправе с розетками на поворотах и на конце',
    accent: '#e0485a',
    halfWidth: 0.14,
  },
  honey: {
    name: 'Мёд',
    short: 'Мёд',
    hint: 'Золотые соты с каплями мёда и горшочком-ручкой с деревянной ложкой',
    accent: '#f2a922',
    halfWidth: 0.17,
  },
  garland: {
    name: 'Гирлянда',
    short: 'Гирлянда',
    hint: 'Гирлянда из разноцветных лампочек на проводе с золотой звездой на конце',
    accent: '#ffcf4a',
    halfWidth: 0.26,
  },
  film: {
    name: 'Киноплёнка',
    short: 'Кино',
    hint: 'Чёрная киноплёнка с кадрами, перфорацией и хлопушкой-ручкой',
    accent: '#f5c542',
    halfWidth: 0.14,
  },
  puzzle: {
    name: 'Пазл',
    short: 'Пазл',
    hint: 'Разноцветные детали пазла, сцепленные в линию, с большой деталью-ручкой',
    accent: '#ff7a59',
    halfWidth: 0.17,
  },
  octopus: {
    name: 'Осьминог',
    short: 'Осьминог',
    hint: 'Фиолетовое щупальце с присосками и весёлым осьминогом-ручкой',
    accent: '#9b5de5',
    halfWidth: 0.15,
  },
  magma: {
    name: 'Магма',
    short: 'Магма',
    hint: 'Тёмная вулканическая корка с раскалёнными трещинами лавы, искрами и вулканом',
    accent: '#ff6b1a',
    halfWidth: 0.18,
  },
};

export function isNewLine20Style(id: string): id is NewLine20StyleId {
  return (NEW_LINE20_STYLE_IDS as readonly string[]).includes(id);
}

/* =====================================================================================
 *  Геометрия (общие помощники)
 * ===================================================================================== */

type Pt = [number, number];
type LineState = 'normal' | 'invalid' | 'success';
const SVG_NS = 'http://www.w3.org/2000/svg';

function f(v: number): string {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function ptsStr(pts: Pt[]): string {
  return pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' ');
}

function polyD(pts: Pt[], close = false): string {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join(' ') + (close ? ' Z' : '');
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function cleanPath(path: Array<[number, number]>): Pt[] {
  const out: Pt[] = [];
  if (!Array.isArray(path)) return out;
  for (const p of path) {
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const last = out[out.length - 1];
    if (!last || Math.abs(last[0] - p[0]) > 1e-6 || Math.abs(last[1] - p[1]) > 1e-6) out.push([p[0], p[1]]);
  }
  return out;
}

function commonPrefix(a: Pt[], b: Pt[]): number {
  let k = 0;
  const m = Math.min(a.length, b.length);
  while (k < m && a[k][0] === b[k][0] && a[k][1] === b[k][1]) k++;
  return k;
}

interface Seg {
  a: Pt;
  b: Pt;
  len: number;
  ux: number;
  uy: number;
  ang: number;
  start: number;
}

function segsOf(pts: Pt[]): Seg[] {
  const out: Seg[] = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    out.push({ a, b, len, ux: dx / len, uy: dy / len, ang: (Math.atan2(dy, dx) * 180) / Math.PI, start: acc });
    acc += len;
  }
  return out;
}

interface AtPoint {
  x: number;
  y: number;
  ux: number;
  uy: number;
  /** Нормаль «влево» по ходу движения на экране: (uy, -ux). */
  nx: number;
  ny: number;
  ang: number;
  seg: number;
}

function atPoint(S: Seg[], d: number): AtPoint {
  const total = S[S.length - 1].start + S[S.length - 1].len;
  let rest = clamp(d, 0, total);
  for (let i = 0; i < S.length; i++) {
    const s = S[i];
    if (rest <= s.len + 1e-9 || i === S.length - 1) {
      const t = Math.min(rest, s.len);
      return { x: s.a[0] + s.ux * t, y: s.a[1] + s.uy * t, ux: s.ux, uy: s.uy, nx: s.uy, ny: -s.ux, ang: s.ang, seg: i };
    }
    rest -= s.len;
  }
  const s = S[0];
  return { x: s.a[0], y: s.a[1], ux: s.ux, uy: s.uy, nx: s.uy, ny: -s.ux, ang: s.ang, seg: 0 };
}

/** Параллельная полилиния на расстоянии dist (dist > 0 — в сторону nx, ny). */
function offsetPolyline(pts: Pt[], dist: number): Pt[] {
  const S = segsOf(pts);
  const out: Pt[] = [];
  if (!S.length) return pts.map((p) => [p[0], p[1]] as Pt);
  for (let i = 0; i < S.length; i++) {
    const s = S[i];
    const nx = s.uy;
    const ny = -s.ux;
    if (i === 0) out.push([s.a[0] + nx * dist, s.a[1] + ny * dist]);
    else {
      const p = S[i - 1];
      const px = p.uy;
      const py = -p.ux;
      const k = 1 + nx * px + ny * py;
      if (k < 0.25) out.push([s.a[0] + nx * dist, s.a[1] + ny * dist]);
      else out.push([s.a[0] + ((nx + px) / k) * dist, s.a[1] + ((ny + py) / k) * dist]);
    }
    if (i === S.length - 1) out.push([s.b[0] + nx * dist, s.b[1] + ny * dist]);
  }
  return out;
}

/** Волна вдоль пути: смещение по нормали amp·sin(2πs/λ + phase). */
function wavyPts(S: Seg[], L: number, amp: number, phase: number, lambda = 0.5, step = 0.05): Pt[] {
  const cnt = Math.max(2, Math.ceil(L / step));
  const out: Pt[] = [];
  for (let i = 0; i <= cnt; i++) {
    const s = (i / cnt) * L;
    const p = atPoint(S, s);
    const off = amp * Math.sin((2 * Math.PI * s) / lambda + phase);
    out.push([p.x + p.nx * off, p.y + p.ny * off]);
  }
  return out;
}

/**
 * Волна, «пришпиленная» к изломам: на каждом прямом прогоне между углами смещение
 * плавно сходит к нулю у концов (fade), поэтому пряди/полосы сходятся точно в вершинах.
 */
function wavyPinned(S: Seg[], L: number, cornerArcs: number[], amp: number, phase: number, lambda: number, step = 0.04, fade = 0.13): Pt[] {
  const bounds = [0, ...cornerArcs.filter((a) => a > 0.001 && a < L - 0.001), L];
  const out: Pt[] = [];
  for (let r = 0; r < bounds.length - 1; r++) {
    const s0 = bounds[r];
    const s1 = bounds[r + 1];
    const len = s1 - s0;
    if (len < 1e-6) continue;
    const cnt = Math.max(2, Math.ceil(len / step));
    const fd = Math.max(0.0001, Math.min(fade, len * 0.45));
    for (let i = out.length ? 1 : 0; i <= cnt; i++) {
      const u = (i / cnt) * len;
      const p = atPoint(S, s0 + u);
      const e = Math.min(1, u / fd, (len - u) / fd);
      const env = e * e * (3 - 2 * e);
      const off = amp * env * Math.sin((2 * Math.PI * u) / lambda + phase);
      out.push([p.x + p.nx * off, p.y + p.ny * off]);
    }
  }
  return out;
}

/**
 * Петли витого телефонного шнура вдоль пути: на каждом прогоне между изломами
 * укладывается целое число петель (трохоида), в концах прогона кривая приходит
 * точно в вершину пути — поэтому углы остаются непрерывными.
 */
function coilPts(S: Seg[], L: number, cornerArcs: number[], b: number, pitchTarget = 0.165, samplesPerLoop = 12): Pt[] {
  const bounds = [0, ...cornerArcs.filter((a) => a > 0.001 && a < L - 0.001), L];
  const out: Pt[] = [];
  for (let r = 0; r < bounds.length - 1; r++) {
    const s0 = bounds[r];
    const s1 = bounds[r + 1];
    const len = s1 - s0;
    if (len < 1e-6) continue;
    const p0 = atPoint(S, s0 + Math.min(0.001, len * 0.25));
    const loops = Math.max(1, Math.round(len / pitchTarget));
    const pitch = len / loops;
    const total = loops * samplesPerLoop;
    for (let j = r === 0 ? 0 : 1; j <= total; j++) {
      const t = j / samplesPerLoop;
      const a = 2 * Math.PI * t;
      const u = pitch * t - b * Math.sin(a);
      const off = b * (1 - Math.cos(a));
      out.push([p0.x + p0.ux * u + p0.nx * off, p0.y + p0.uy * u + p0.ny * off]);
    }
  }
  return out;
}

function sparkD(R: number): string {
  const k = R * 0.17;
  return `M0 ${f(-R)} Q${f(k)} ${f(-k)} ${f(R)} 0 Q${f(k)} ${f(k)} 0 ${f(R)} Q${f(-k)} ${f(k)} ${f(-R)} 0 Q${f(-k)} ${f(-k)} 0 ${f(-R)} Z`;
}

function spiralD(cx: number, cy: number, rMax: number, turns: number, steps = 56): string {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = rMax * Math.pow(t, 0.88);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return polyD(pts);
}

function starD(cx: number, cy: number, rO: number, rI: number, n = 5, rotDeg = -90): string {
  const pts: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? rO : rI;
    const a = ((rotDeg + (i * 180) / n) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return polyD(pts, true);
}

/** Сектор-лепесток розетки: от центра к дуге радиуса r (углы в градусах). */
function petalD(r: number, a0: number, a1: number): string {
  const p0: Pt = [Math.cos((a0 * Math.PI) / 180) * r, Math.sin((a0 * Math.PI) / 180) * r];
  const p1: Pt = [Math.cos((a1 * Math.PI) / 180) * r, Math.sin((a1 * Math.PI) / 180) * r];
  return `M0 0 L${f(p0[0])} ${f(p0[1])} A${f(r)} ${f(r)} 0 0 1 ${f(p1[0])} ${f(p1[1])} Z`;
}

/**
 * Деталь пазла: почти квадрат со скруглёнными углами и одним круглым выступом
 * на верхней (knobSign = -1) или нижней (knobSign = +1) стороне.
 */
function puzzleD(hw: number, h: number, knobSign: -1 | 1): string {
  const r = 0.038;
  const d = 0.026;
  const a = Math.sqrt(r * r - d * d);
  const cr = 0.02;
  if (knobSign === -1) {
    // выступ сверху: идём по часовой стрелке слева направо
    return (
      `M${f(-hw + cr)} ${f(-h)} H${f(-a)} ` +
      `A${f(r)} ${f(r)} 0 1 1 ${f(a)} ${f(-h)} ` +
      `H${f(hw - cr)} Q${f(hw)} ${f(-h)} ${f(hw)} ${f(-h + cr)} V${f(h - cr)} Q${f(hw)} ${f(h)} ${f(hw - cr)} ${f(h)} ` +
      `H${f(-hw + cr)} Q${f(-hw)} ${f(h)} ${f(-hw)} ${f(h - cr)} V${f(-h + cr)} Q${f(-hw)} ${f(-h)} ${f(-hw + cr)} ${f(-h)} Z`
    );
  }
  // выступ снизу
  return (
    `M${f(-hw + cr)} ${f(-h)} H${f(hw - cr)} Q${f(hw)} ${f(-h)} ${f(hw)} ${f(-h + cr)} V${f(h - cr)} Q${f(hw)} ${f(h)} ${f(hw - cr)} ${f(h)} ` +
    `H${f(a)} ` +
    `A${f(r)} ${f(r)} 0 1 1 ${f(-a)} ${f(h)} ` +
    `H${f(-hw + cr)} Q${f(-hw)} ${f(h)} ${f(-hw)} ${f(h - cr)} V${f(-h + cr)} Q${f(-hw)} ${f(-h)} ${f(-hw + cr)} ${f(-h)} Z`
  );
}

interface DrawCtx {
  uid: string;
  n: number;
  pts: Pt[];
  S: Seg[];
  L: number;
  start: Pt;
  tip: Pt;
  tipAng: number;
  corners: number[];
  /** Длины дуги, на которых стоят вершины-изломы. */
  cornerArcs: number[];
  state: LineState;
  pref: number;
  stableArc: number;
}

function nearCorner(ctx: DrawCtx, d: number, radius: number): boolean {
  for (const a of ctx.cornerArcs) if (Math.abs(a - d) < radius) return true;
  return false;
}

function makeCtx(uid: string, n: number, pts: Pt[], state: LineState, prev: Pt[]): DrawCtx {
  const S = segsOf(pts);
  const last = S[S.length - 1];
  const L = last.start + last.len;
  const corners: number[] = [];
  const cornerArcs: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const ax = pts[i][0] - pts[i - 1][0];
    const ay = pts[i][1] - pts[i - 1][1];
    const bx = pts[i + 1][0] - pts[i][0];
    const by = pts[i + 1][1] - pts[i][1];
    if (Math.abs(ax * by - ay * bx) > 1e-6) {
      corners.push(i);
      cornerArcs.push(S[i - 1].start + S[i - 1].len);
    }
  }
  const pref = prev.length === 0 ? pts.length : commonPrefix(prev, pts);
  const stableArc = pref >= pts.length ? L : pref >= 2 ? S[Math.min(pref - 1, S.length - 1)].start : 0;
  return {
    uid,
    n,
    pts,
    S,
    L,
    start: pts[0],
    tip: pts[pts.length - 1],
    tipAng: last.ang,
    corners,
    cornerArcs,
    state,
    pref,
    stableArc,
  };
}

/* =====================================================================================
 *  DOM-хелперы
 * ===================================================================================== */

function template(markup: string): SVGGElement {
  const t = document.createElementNS(SVG_NS, 'g') as SVGGElement;
  t.innerHTML = markup;
  return t;
}

function makeNode(markup: string): Element {
  return template(markup).firstElementChild as Element;
}

interface Anchored {
  d: number;
  el: Element | null;
}

/** Синхронизация декораций, привязанных к длине дуги: массив растёт только с конца. */
function syncAnchored(
  arr: Anchored[],
  host: Element,
  ctx: DrawCtx,
  limit: number,
  stableMargin: number,
  prm: { start: number; step: number; jitter: number; seed: number },
  make: (p: AtPoint, r: () => number, d: number, i: number) => string,
): void {
  const cut = Math.min(ctx.stableArc - stableMargin, limit);
  while (arr.length && arr[arr.length - 1].d > cut) {
    const it = arr.pop()!;
    if (it.el) it.el.remove();
  }
  for (let i = arr.length; ; i++) {
    const base = prm.start + i * prm.step;
    const r = rng(prm.seed + i * 7919);
    const d = base + (r() - 0.5) * prm.jitter;
    if (d > limit) break;
    const p = atPoint(ctx.S, Math.min(d, ctx.L));
    const markup = make(p, r, d, i);
    let el: Element | null = null;
    if (markup) {
      el = makeNode(markup);
      host.appendChild(el);
    }
    arr.push({ d, el });
  }
}

/** Синхронизация элементов на вершинах-изломах (ставим сразу все вершины текущего пути). */
function syncCorners(map: Map<number, Element>, ctx: DrawCtx, host: Element, make: (ci: number) => string): void {
  // Путь сменился целиком (новая линия с другой засечки / сброс): старые угловые
  // украшения могли совпасть по индексу вершины, но стоят на прежнем месте — убираем все.
  if (ctx.stableArc <= 0 && map.size > 0) {
    for (const el of map.values()) el.remove();
    map.clear();
  }
  const ok = ctx.pts.length - 1;
  const want = new Set<number>();
  for (const ci of ctx.corners) if (ci <= ok) want.add(ci);
  for (const [ci, el] of Array.from(map.entries())) {
    if (!want.has(ci)) {
      el.remove();
      map.delete(ci);
    }
  }
  for (const ci of ctx.corners) {
    if (ci > ok || map.has(ci)) continue;
    const markup = make(ci);
    if (!markup) continue;
    const el = makeNode(markup);
    host.appendChild(el);
    map.set(ci, el);
  }
}

/** Переменные «разлёта» для победных анимаций (направление от середины пути). */
function flyVars(x: number, y: number, mid: { x: number; y: number }, r: () => number, dMin = 0.35, dMax = 0.75): string {
  let ox = x - mid.x;
  let oy = y - mid.y;
  const ol = Math.hypot(ox, oy) || 1;
  ox /= ol;
  oy /= ol;
  const dist = dMin + r() * dMax;
  return `--rx:${f(ox * dist)};--ry:${f(oy * dist)};--rr:${Math.round((r() - 0.5) * 240)}`;
}

const LINE = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';

/* =====================================================================================
 *  DEFS: градиенты (без фильтров; цвета — через CSS-переменные для состояния invalid)
 * ===================================================================================== */

function buildDefs(style: NewLine20StyleId, u: string): string {
  switch (style) {
    case 'zipper':
      return `<defs>
        <linearGradient id="${u}-zipMetal" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" style="stop-color:var(--n20-zip-m0,#fff2bf)"/><stop offset="0.45" style="stop-color:var(--n20-zip-m1,#f6c453)"/><stop offset="1" style="stop-color:var(--n20-zip-m2,#cf8a28)"/>
        </linearGradient>
        <linearGradient id="${u}-zipTapeL" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-zip-tl0,#66c8ce)"/><stop offset="1" style="stop-color:var(--n20-zip-tl1,#258b96)"/>
        </linearGradient>
        <linearGradient id="${u}-zipTapeR" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-zip-tr0,#ff9a86)"/><stop offset="1" style="stop-color:var(--n20-zip-tr1,#d95445)"/>
        </linearGradient>
      </defs>`;
    case 'brick':
      return `<defs>
        <linearGradient id="${u}-brkWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--n20-brk-w0,#c98a54)"/><stop offset="1" style="stop-color:var(--n20-brk-w1,#7e4c28)"/>
        </linearGradient>
        <linearGradient id="${u}-brkSteel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.5" style="stop-color:var(--n20-brk-s1,#d5dee5)"/><stop offset="1" style="stop-color:var(--n20-brk-s2,#8fa2ae)"/>
        </linearGradient>
      </defs>`;
    case 'dna':
      return `<defs>
        <linearGradient id="${u}-dnaStrand" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-dna-s1,#2dd4bf)"/><stop offset="0.5" style="stop-color:var(--n20-dna-s2,#4f8df7)"/><stop offset="1" style="stop-color:var(--n20-dna-s3,#a06bff)"/>
        </linearGradient>
        <radialGradient id="${u}-dnaOrb" cx="0.38" cy="0.32" r="0.82">
          <stop offset="0" style="stop-color:var(--n20-dna-orb0,#e8fbff)"/><stop offset="0.4" style="stop-color:var(--n20-dna-s2,#4f8df7)"/><stop offset="1" style="stop-color:var(--n20-dna-orb1,#3a2a9e)"/>
        </radialGradient>
        <radialGradient id="${u}-dnaHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-dna-halo,#7c8cff);stop-opacity:0.6"/><stop offset="0.55" style="stop-color:var(--n20-dna-halo,#7c8cff);stop-opacity:0.24"/><stop offset="1" style="stop-color:var(--n20-dna-halo,#7c8cff);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'equalizer':
      return `<defs>
        <linearGradient id="${u}-eqBase" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-eq-c0,#37e6ff)"/><stop offset="0.5" style="stop-color:var(--n20-eq-c1,#9b7bff)"/><stop offset="1" style="stop-color:var(--n20-eq-c2,#ff5db1)"/>
        </linearGradient>
        <linearGradient id="${u}-eqDisc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-eq-c0,#37e6ff)"/><stop offset="0.52" style="stop-color:var(--n20-eq-c1,#9b7bff)"/><stop offset="1" style="stop-color:var(--n20-eq-c2,#ff5db1)"/>
        </linearGradient>
        <radialGradient id="${u}-eqHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-eq-c2,#ff5db1);stop-opacity:0.55"/><stop offset="0.55" style="stop-color:var(--n20-eq-c0,#37e6ff);stop-opacity:0.22"/><stop offset="1" style="stop-color:var(--n20-eq-c0,#37e6ff);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'magnet':
      return `<defs>
        <linearGradient id="${u}-magRed" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-mag-r0,#ff8a80)"/><stop offset="0.5" style="stop-color:var(--n20-mag-r1,#e63946)"/><stop offset="1" style="stop-color:var(--n20-mag-r2,#a51d2a)"/>
        </linearGradient>
        <linearGradient id="${u}-magBlue" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-mag-b0,#7fb2ff)"/><stop offset="0.5" style="stop-color:var(--n20-mag-b1,#2f6fed)"/><stop offset="1" style="stop-color:var(--n20-mag-b2,#1a3f9e)"/>
        </linearGradient>
        <linearGradient id="${u}-magSteel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.55" style="stop-color:var(--n20-mag-st1,#d3dce4)"/><stop offset="1" style="stop-color:var(--n20-mag-st2,#8c9dab)"/>
        </linearGradient>
        <radialGradient id="${u}-magHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-mag-glow,#ffb703);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-mag-glow,#ffb703);stop-opacity:0.16"/><stop offset="1" style="stop-color:var(--n20-mag-glow,#ffb703);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'braid':
      return `<defs>
        <linearGradient id="${u}-brdBow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-brd-b0,#ff8a8a)"/><stop offset="0.5" style="stop-color:var(--n20-brd-b1,#e04848)"/><stop offset="1" style="stop-color:var(--n20-brd-b2,#a82631)"/>
        </linearGradient>
        <radialGradient id="${u}-brdHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-brd-halo,#ffd27a);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-brd-halo,#ffd27a);stop-opacity:0.16"/><stop offset="1" style="stop-color:var(--n20-brd-halo,#ffd27a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'road':
      return `<defs>
        <linearGradient id="${u}-rdAsphalt" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-rd-a1,#566270)"/><stop offset="1" style="stop-color:var(--n20-rd-a2,#343d48)"/>
        </linearGradient>
        <linearGradient id="${u}-rdSign" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-rd-s1,#5b9bf0)"/><stop offset="1" style="stop-color:var(--n20-rd-s2,#2a62c4)"/>
        </linearGradient>
        <radialGradient id="${u}-rdHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-rd-glow,#ffd23f);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-rd-glow,#ffd23f);stop-opacity:0.15"/><stop offset="1" style="stop-color:var(--n20-rd-glow,#ffd23f);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'rope':
      return `<defs>
        <linearGradient id="${u}-ropBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-rop-l1,#edd29c)"/><stop offset="0.5" style="stop-color:var(--n20-rop-l2,#d8ae69)"/><stop offset="1" style="stop-color:var(--n20-rop-l3,#b98a48)"/>
        </linearGradient>
        <radialGradient id="${u}-ropHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-rop-halo,#ffd89a);stop-opacity:0.45"/><stop offset="0.6" style="stop-color:var(--n20-rop-halo,#ffd89a);stop-opacity:0.14"/><stop offset="1" style="stop-color:var(--n20-rop-halo,#ffd89a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'feather':
      return `<defs>
        <linearGradient id="${u}-fthShaft" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-fth-sh0,#fffaf0)"/><stop offset="1" style="stop-color:var(--n20-fth-sh1,#ffe4a8)"/>
        </linearGradient>
        <radialGradient id="${u}-fthHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-fth-halo,#4be3d0);stop-opacity:0.55"/><stop offset="0.58" style="stop-color:var(--n20-fth-halo,#4be3d0);stop-opacity:0.2"/><stop offset="1" style="stop-color:var(--n20-fth-halo,#4be3d0);stop-opacity:0"/>
        </radialGradient>
        <linearGradient id="${u}-fthGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-fth-g0,#ffe58a)"/><stop offset="0.5" style="stop-color:var(--n20-fth-g1,#f6c343)"/><stop offset="1" style="stop-color:var(--n20-fth-g2,#c98516)"/>
        </linearGradient>
        <radialGradient id="${u}-fthTeal" cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" style="stop-color:var(--n20-fth-t0,#7ff7e4)"/><stop offset="0.55" style="stop-color:var(--n20-fth-t1,#19b8a4)"/><stop offset="1" style="stop-color:var(--n20-fth-t2,#0b6f7a)"/>
        </radialGradient>
        <radialGradient id="${u}-fthBlue" cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" style="stop-color:var(--n20-fth-u0,#8f8cff)"/><stop offset="0.55" style="stop-color:var(--n20-fth-u1,#3b3bd6)"/><stop offset="1" style="stop-color:var(--n20-fth-u2,#1c1670)"/>
        </radialGradient>
      </defs>`;
    case 'beads':
      return `<defs>
        <radialGradient id="${u}-bdPearl" cx="0.36" cy="0.32" r="0.8">
          <stop offset="0" style="stop-color:var(--n20-bd-p0,#ffffff)"/><stop offset="0.55" style="stop-color:var(--n20-bd-p1,#fff3e0)"/><stop offset="1" style="stop-color:var(--n20-bd-p2,#dcc0b4)"/>
        </radialGradient>
        <radialGradient id="${u}-bdGold" cx="0.36" cy="0.32" r="0.8">
          <stop offset="0" style="stop-color:var(--n20-bd-g0,#fff7c2)"/><stop offset="0.55" style="stop-color:var(--n20-bd-g1,#f6c453)"/><stop offset="1" style="stop-color:var(--n20-bd-g2,#c98a24)"/>
        </radialGradient>
        <radialGradient id="${u}-bdGem" cx="0.36" cy="0.3" r="0.82">
          <stop offset="0" style="stop-color:var(--n20-bd-j0,#ffffff)"/><stop offset="0.35" style="stop-color:var(--n20-bd-j1,#ff9bb8)"/><stop offset="0.8" style="stop-color:var(--n20-bd-j2,#d63f6e)"/><stop offset="1" style="stop-color:var(--n20-bd-j3,#8f1f4a)"/>
        </radialGradient>
        <radialGradient id="${u}-bdHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-bd-halo,#ff9bb8);stop-opacity:0.55"/><stop offset="0.6" style="stop-color:var(--n20-bd-halo,#ff9bb8);stop-opacity:0.18"/><stop offset="1" style="stop-color:var(--n20-bd-halo,#ff9bb8);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'vitrage':
      return `<defs>
        <linearGradient id="${u}-vitGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-vit-g0,#fff0a0)"/><stop offset="0.5" style="stop-color:var(--n20-vit-g1,#f6b73c)"/><stop offset="1" style="stop-color:var(--n20-vit-g2,#c98516)"/>
        </linearGradient>
        <radialGradient id="${u}-vitHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-vit-halo,#ffd98a);stop-opacity:0.55"/><stop offset="0.58" style="stop-color:var(--n20-vit-halo,#ffd98a);stop-opacity:0.18"/><stop offset="1" style="stop-color:var(--n20-vit-halo,#ffd98a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'magma':
      return `<defs>
        <linearGradient id="${u}-mgmCrust1" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-mgm-c0,#4c3a3d)"/><stop offset="1" style="stop-color:var(--n20-mgm-c1,#3a2c2e)"/>
        </linearGradient>
        <linearGradient id="${u}-mgmCrust2" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-mgm-c2,#2f2427)"/><stop offset="1" style="stop-color:var(--n20-mgm-c3,#21191b)"/>
        </linearGradient>
        <linearGradient id="${u}-mgmLava" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-mgm-l0,#ffd35c)"/><stop offset="0.5" style="stop-color:var(--n20-mgm-l1,#ff8a2a)"/><stop offset="1" style="stop-color:var(--n20-mgm-l2,#e0440f)"/>
        </linearGradient>
        <linearGradient id="${u}-mgmVolc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--n20-mgm-v0,#4f3c3e)"/><stop offset="1" style="stop-color:var(--n20-mgm-v1,#241a1c)"/>
        </linearGradient>
        <radialGradient id="${u}-mgmHalo" cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-mgm-glow,#ff7a1a);stop-opacity:0.55"/><stop offset="0.6" style="stop-color:var(--n20-mgm-glow,#ff7a1a);stop-opacity:0.18"/><stop offset="1" style="stop-color:var(--n20-mgm-glow,#ff7a1a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'octopus':
      return `<defs>
        <linearGradient id="${u}-octBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-oct-b0,#9a6cf0)"/><stop offset="0.5" style="stop-color:var(--n20-oct-b1,#7a4ce0)"/><stop offset="1" style="stop-color:var(--n20-oct-b2,#5a30bd)"/>
        </linearGradient>
        <radialGradient id="${u}-octHead" cx="0.36" cy="0.28" r="0.85">
          <stop offset="0" style="stop-color:var(--n20-oct-h0,#c3a8ff)"/><stop offset="0.5" style="stop-color:var(--n20-oct-h1,#8a5ce8)"/><stop offset="1" style="stop-color:var(--n20-oct-h2,#5a2fc0)"/>
        </radialGradient>
        <radialGradient id="${u}-octHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-oct-halo,#b07cff);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-oct-halo,#b07cff);stop-opacity:0.16"/><stop offset="1" style="stop-color:var(--n20-oct-halo,#b07cff);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'film':
      return `<defs>
        <linearGradient id="${u}-flmBoard" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--n20-flm-bd0,#3b354a)"/><stop offset="1" style="stop-color:var(--n20-flm-bd1,#1b1725)"/>
        </linearGradient>
        <radialGradient id="${u}-flmHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-flm-halo,#ffd15c);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-flm-halo,#ffd15c);stop-opacity:0.15"/><stop offset="1" style="stop-color:var(--n20-flm-halo,#ffd15c);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'honey':
      return `<defs>
        <linearGradient id="${u}-hnyBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-hny-bd0,#d98e1c)"/><stop offset="1" style="stop-color:var(--n20-hny-bd1,#b56a0e)"/>
        </linearGradient>
        <linearGradient id="${u}-hnyPot" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-hny-p0,#ffd866)"/><stop offset="0.55" style="stop-color:var(--n20-hny-p1,#f2a922)"/><stop offset="1" style="stop-color:var(--n20-hny-p2,#c07412)"/>
        </linearGradient>
        <linearGradient id="${u}-hnyRim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--n20-hny-r0,#ffe9a0)"/><stop offset="1" style="stop-color:var(--n20-hny-r1,#e6a52c)"/>
        </linearGradient>
        <linearGradient id="${u}-hnyWood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-hny-w0,#e0aa70)"/><stop offset="1" style="stop-color:var(--n20-hny-w1,#94602f)"/>
        </linearGradient>
        <linearGradient id="${u}-hnyDrop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--n20-hny-d0,#ffe58a)"/><stop offset="1" style="stop-color:var(--n20-hny-d1,#ffb52e)"/>
        </linearGradient>
        <radialGradient id="${u}-hnyHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-hny-halo,#ffc23d);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-hny-halo,#ffc23d);stop-opacity:0.16"/><stop offset="1" style="stop-color:var(--n20-hny-halo,#ffc23d);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'puzzle':
      return `<defs>
        <linearGradient id="${u}-pzlHero" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-pzl-h0,#ffa680)"/><stop offset="0.55" style="stop-color:var(--n20-pzl-h1,#ff7a59)"/><stop offset="1" style="stop-color:var(--n20-pzl-h2,#e24e2e)"/>
        </linearGradient>
        <radialGradient id="${u}-pzlHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-pzl-halo,#ffb08a);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-pzl-halo,#ffb08a);stop-opacity:0.15"/><stop offset="1" style="stop-color:var(--n20-pzl-halo,#ffb08a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'garland': {
      const bulbs = [0, 1, 2, 3].map((k) => `
          <radialGradient id="${u}-grlB${k}" cx="0.36" cy="0.3" r="0.82">
            <stop offset="0" stop-color="#ffffff"/><stop offset="0.34" style="stop-color:var(--n20-grl-g${k},#ff7a86)"/><stop offset="1" style="stop-color:var(--n20-grl-b${k},#c9303f)"/>
          </radialGradient>`).join('');
      return `<defs>${bulbs}
        <linearGradient id="${u}-grlStar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--n20-grl-s0,#fff3a8)"/><stop offset="0.55" style="stop-color:var(--n20-grl-s1,#ffcf4a)"/><stop offset="1" style="stop-color:var(--n20-grl-s2,#ee961a)"/>
        </linearGradient>
        <linearGradient id="${u}-grlWire" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-grl-w0,#5a8474)"/><stop offset="1" style="stop-color:var(--n20-grl-w1,#2c4646)"/>
        </linearGradient>
        <radialGradient id="${u}-grlHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-grl-s1,#ffcf4a);stop-opacity:0.58"/><stop offset="0.55" style="stop-color:var(--n20-grl-s1,#ffcf4a);stop-opacity:0.2"/><stop offset="1" style="stop-color:var(--n20-grl-s1,#ffcf4a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    }
    case 'thermometer':
      return `<defs>
        <linearGradient id="${u}-trmGlass" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-trm-g0,#ffffff)"/><stop offset="0.55" style="stop-color:var(--n20-trm-g1,#e9f5ff)"/><stop offset="1" style="stop-color:var(--n20-trm-g2,#c6e4fa)"/>
        </linearGradient>
        <linearGradient id="${u}-trmMerc" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-trm-m0,#ff9a8a)"/><stop offset="0.5" style="stop-color:var(--n20-trm-m1,#ff4d4a)"/><stop offset="1" style="stop-color:var(--n20-trm-m2,#d92b2b)"/>
        </linearGradient>
        <radialGradient id="${u}-trmSun" cx="0.38" cy="0.32" r="0.82">
          <stop offset="0" style="stop-color:var(--n20-trm-su0,#fff7a8)"/><stop offset="0.55" style="stop-color:var(--n20-trm-su1,#ffc43d)"/><stop offset="1" style="stop-color:var(--n20-trm-su2,#f28a1a)"/>
        </radialGradient>
        <radialGradient id="${u}-trmHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-trm-halo1,#ffe08a);stop-opacity:0.55"/><stop offset="0.58" style="stop-color:var(--n20-trm-halo2,#ff9a5a);stop-opacity:0.18"/><stop offset="1" style="stop-color:var(--n20-trm-halo2,#ff9a5a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'phone':
      return `<defs>
        <linearGradient id="${u}-phnCord" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-phn-c0,#ff8a78)"/><stop offset="0.5" style="stop-color:var(--n20-phn-c1,#e04843)"/><stop offset="1" style="stop-color:var(--n20-phn-c2,#ad2829)"/>
        </linearGradient>
        <linearGradient id="${u}-phnBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--n20-phn-b0,#ff8f7c)"/><stop offset="0.5" style="stop-color:var(--n20-phn-b1,#e04843)"/><stop offset="1" style="stop-color:var(--n20-phn-b2,#ad2829)"/>
        </linearGradient>
        <radialGradient id="${u}-phnHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-phn-halo,#ff9a7a);stop-opacity:0.45"/><stop offset="0.6" style="stop-color:var(--n20-phn-halo,#ff9a7a);stop-opacity:0.14"/><stop offset="1" style="stop-color:var(--n20-phn-halo,#ff9a7a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'paws':
      return `<defs>
        <linearGradient id="${u}-pawFur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--n20-paw-f0,#ffc56e)"/><stop offset="0.55" style="stop-color:var(--n20-paw-f1,#ff9f4a)"/><stop offset="1" style="stop-color:var(--n20-paw-f2,#ee842f)"/>
        </linearGradient>
        <radialGradient id="${u}-pawHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--n20-paw-halo,#ffbe7a);stop-opacity:0.5"/><stop offset="0.6" style="stop-color:var(--n20-paw-halo,#ffbe7a);stop-opacity:0.15"/><stop offset="1" style="stop-color:var(--n20-paw-halo,#ffbe7a);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
  }
}

/* =====================================================================================
 *  Разметка слоёв по стилям (создаётся один раз при создании слоя)
 * ===================================================================================== */

function buildGeom(style: NewLine20StyleId, u: string): string {
  switch (style) {
    case 'zipper':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-zip-shadow,rgba(20,10,8,0.22))" stroke-width="0.25"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-zip-outline,#2a1a16)" stroke-width="0.295"/>
        <polyline data-x="tapeL" ${LINE} stroke="url(#${u}-zipTapeL)" stroke-width="0.125"/>
        <polyline data-x="tapeR" ${LINE} stroke="url(#${u}-zipTapeR)" stroke-width="0.125"/>
        <polyline data-x="stL" class="nl20-zip-stitch" ${LINE} stroke="var(--n20-zip-stitchC,#fff3da)" stroke-width="0.02" stroke-dasharray="0.055 0.06" opacity="0.8"/>
        <polyline data-x="stR" class="nl20-zip-stitch s2" ${LINE} stroke="var(--n20-zip-stitchC,#fff3da)" stroke-width="0.02" stroke-dasharray="0.055 0.06" opacity="0.8"/>
        <g data-x="teeth"></g>`;
    case 'brick':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-brk-shadow,rgba(40,20,10,0.22))" stroke-width="0.255"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-brk-outline,#3a211c)" stroke-width="0.285"/>
        <polyline data-x="mortar" ${LINE} stroke="var(--n20-brk-mortar,#efe2c8)" stroke-width="0.245"/>
        <g data-x="bricksTop"></g>
        <g data-x="bricksBot"></g>`;
    case 'dna':
      return `
        <g data-x="rungs"></g>
        <polyline data-x="outA" ${LINE} stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.096"/>
        <polyline data-x="outB" ${LINE} stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.096"/>
        <polyline data-x="strA" ${LINE} stroke="url(#${u}-dnaStrand)" stroke-width="0.054"/>
        <polyline data-x="strB" ${LINE} stroke="url(#${u}-dnaStrand)" stroke-width="0.054"/>
        <polyline data-x="flowA" class="nl20-dna-flow" ${LINE} stroke="var(--n20-dna-hi,#eaffff)" stroke-width="0.018" stroke-dasharray="0.1 0.16" opacity="0.85"/>
        <polyline data-x="flowB" class="nl20-dna-flow f2" ${LINE} stroke="var(--n20-dna-hi,#eaffff)" stroke-width="0.018" stroke-dasharray="0.08 0.18" opacity="0.85"/>`;
    case 'equalizer':
      return `
        <polyline data-x="cast" transform="translate(0 0.035)" ${LINE} stroke="var(--n20-eq-shadow,rgba(10,8,40,0.26))" stroke-width="0.11"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-eq-outline,#141026)" stroke-width="0.088"/>
        <polyline data-x="base" ${LINE} stroke="url(#${u}-eqBase)" stroke-width="0.04"/>
        <polyline data-x="flow" class="nl20-eq-flow" ${LINE} stroke="var(--n20-eq-flowC,#ffffff)" stroke-width="0.024" stroke-dasharray="0.1 0.24" opacity="0.9"/>
        <g data-x="bars"></g>`;
    case 'magnet':
      return `
        <g data-x="field"></g>
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-mag-shadow,rgba(13,20,50,0.22))" stroke-width="0.2"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-mag-outline,#1b1b3a)" stroke-width="0.24"/>
        <polyline data-x="red" ${LINE} stroke="url(#${u}-magRed)" stroke-width="0.105"/>
        <polyline data-x="blue" ${LINE} stroke="url(#${u}-magBlue)" stroke-width="0.105"/>
        <polyline data-x="seam" ${LINE} stroke="var(--n20-mag-seam,#fff6ea)" stroke-width="0.022"/>
        <polyline data-x="hiR" class="nl20-mag-flow" ${LINE} stroke="#ffffff" stroke-width="0.02" stroke-dasharray="0.12 0.26" opacity="0.65"/>
        <polyline data-x="hiB" class="nl20-mag-flow f2" ${LINE} stroke="#ffffff" stroke-width="0.02" stroke-dasharray="0.12 0.26" opacity="0.65"/>`;
    case 'braid':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-brd-shadow,rgba(40,22,8,0.22))" stroke-width="0.2"/>
        <polyline data-x="o1" ${LINE} stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.092"/>
        <polyline data-x="c1" ${LINE} stroke="var(--n20-brd-c1,#f2c35b)" stroke-width="0.05"/>
        <polyline data-x="o2" ${LINE} stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.092"/>
        <polyline data-x="c2" ${LINE} stroke="var(--n20-brd-c2,#d9963d)" stroke-width="0.05"/>
        <polyline data-x="o3" ${LINE} stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.092"/>
        <polyline data-x="c3" ${LINE} stroke="var(--n20-brd-c3,#b56b32)" stroke-width="0.05"/>
        <polyline data-x="h1" class="nl20-brd-flow f1" ${LINE} stroke="var(--n20-brd-hi,#fff0c4)" stroke-width="0.018" stroke-dasharray="0.09 0.15" opacity="0.85"/>
        <polyline data-x="h2" class="nl20-brd-flow f2" ${LINE} stroke="var(--n20-brd-hi,#fff0c4)" stroke-width="0.018" stroke-dasharray="0.09 0.15" opacity="0.85"/>
        <polyline data-x="h3" class="nl20-brd-flow f3" ${LINE} stroke="var(--n20-brd-hi,#fff0c4)" stroke-width="0.018" stroke-dasharray="0.09 0.15" opacity="0.85"/>
        <g data-x="ties"></g>`;
    case 'road':
      return `
        <g data-x="posts"></g>
        <polyline data-x="cast" transform="translate(0 0.045)" ${LINE} stroke="var(--n20-rd-shadow,rgba(8,12,20,0.24))" stroke-width="0.25"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-rd-outline,#161a20)" stroke-width="0.285"/>
        <polyline data-x="asphalt" ${LINE} stroke="url(#${u}-rdAsphalt)" stroke-width="0.245"/>
        <polyline data-x="edgeA" ${LINE} stroke="var(--n20-rd-edge,#f4efe2)" stroke-width="0.022" opacity="0.9"/>
        <polyline data-x="edgeB" ${LINE} stroke="var(--n20-rd-edge,#f4efe2)" stroke-width="0.022" opacity="0.9"/>
        <polyline data-x="dash" class="nl20-rd-flow" ${LINE} stroke="var(--n20-rd-yellow,#ffd23f)" stroke-width="0.038" stroke-dasharray="0.15 0.14"/>`;
    case 'rope':
      return `
        <polyline data-x="cast" transform="translate(0 0.045)" ${LINE} stroke="var(--n20-rop-shadow,rgba(40,24,8,0.24))" stroke-width="0.215"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-rop-outline,#3a2817)" stroke-width="0.225"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-ropBody)" stroke-width="0.185"/>
        <polyline data-x="w1" ${LINE} stroke="var(--n20-rop-dark,#9a6b34)" stroke-width="0.026"/>
        <polyline data-x="w2" ${LINE} stroke="var(--n20-rop-dark,#9a6b34)" stroke-width="0.026"/>
        <polyline data-x="w3" ${LINE} stroke="var(--n20-rop-dark,#9a6b34)" stroke-width="0.026"/>
        <polyline data-x="flow" class="nl20-rop-flow" ${LINE} stroke="var(--n20-rop-hi,#ffe9bd)" stroke-width="0.022" stroke-dasharray="0.1 0.2" opacity="0.85"/>
        <g data-x="knots"></g>`;
    case 'feather':
      return `
        <polyline data-x="cast" transform="translate(0 0.032)" ${LINE} stroke="var(--n20-fth-shadow,rgba(10,40,44,0.2))" stroke-width="0.07"/>
        <g data-x="barbs"></g>
        <polyline data-x="shaftO" ${LINE} stroke="var(--n20-fth-outline,#0c3a3e)" stroke-width="0.078"/>
        <polyline data-x="shaft" ${LINE} stroke="url(#${u}-fthShaft)" stroke-width="0.042"/>
        <polyline data-x="flow" class="nl20-fth-flow" ${LINE} stroke="var(--n20-fth-hi,#8ff5e6)" stroke-width="0.018" stroke-dasharray="0.1 0.18" opacity="0.9"/>
        <g data-x="eyes"></g>`;
    case 'beads':
      return `
        <polyline data-x="threadO" ${LINE} stroke="var(--n20-bd-outline,#2c2434)" stroke-width="0.064"/>
        <polyline data-x="thread" ${LINE} stroke="var(--n20-bd-thread,#c94a6a)" stroke-width="0.03"/>
        <polyline data-x="flow" class="nl20-bd-flow" ${LINE} stroke="var(--n20-bd-hi,#ffe6ef)" stroke-width="0.016" stroke-dasharray="0.08 0.14" opacity="0.85"/>
        <g data-x="beads"></g>`;
    case 'vitrage':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-vit-shadow,rgba(12,8,24,0.28))" stroke-width="0.235"/>
        <polyline data-x="frame" ${LINE} stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.24"/>
        <polyline data-x="inner" ${LINE} stroke="var(--n20-vit-lead2,#33304a)" stroke-width="0.19"/>
        <g data-x="panes"></g>
        <polyline data-x="flow" class="nl20-vit-flow" ${LINE} stroke="var(--n20-vit-hi,#fff7d6)" stroke-width="0.026" stroke-dasharray="0.12 0.34" opacity="0.7"/>
        <g data-x="roses"></g>`;
    case 'magma':
      return `
        <polyline data-x="halo" ${LINE} stroke="var(--n20-mgm-glow,#ff7a1a)" stroke-width="0.34" opacity="0.14"/>
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-mgm-shadow,rgba(20,8,6,0.3))" stroke-width="0.25"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-mgm-outline,#160f11)" stroke-width="0.275"/>
        <polyline data-x="crustTop" ${LINE} stroke="url(#${u}-mgmCrust1)" stroke-width="0.125"/>
        <polyline data-x="crustBot" ${LINE} stroke="url(#${u}-mgmCrust2)" stroke-width="0.125"/>
        <polyline data-x="crustHi" ${LINE} stroke="var(--n20-mgm-rockHi,#7b5a4a)" stroke-width="0.022" opacity="0.7"/>
        <polyline data-x="coreO" ${LINE} stroke="var(--n20-mgm-lavaD,#a82a0c)" stroke-width="0.1"/>
        <polyline data-x="core" ${LINE} stroke="url(#${u}-mgmLava)" stroke-width="0.062"/>
        <polyline data-x="hot" class="nl20-mgm-flow" ${LINE} stroke="var(--n20-mgm-hot,#fff0a8)" stroke-width="0.03" stroke-dasharray="0.1 0.24"/>
        <g data-x="cracks"></g>
        <g data-x="embers"></g>`;
    case 'octopus':
      return `
        <polyline data-x="cast" transform="translate(0 0.045)" ${LINE} stroke="var(--n20-oct-shadow,rgba(30,10,50,0.24))" stroke-width="0.215"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.232"/>
        <polyline data-x="back" ${LINE} stroke="url(#${u}-octBody)" stroke-width="0.186"/>
        <polyline data-x="belly" ${LINE} stroke="var(--n20-oct-belly,#f27ab0)" stroke-width="0.094"/>
        <polyline data-x="hi" class="nl20-oct-flow" ${LINE} stroke="var(--n20-oct-hi,#d7c4ff)" stroke-width="0.026" stroke-dasharray="0.12 0.26" opacity="0.75"/>
        <g data-x="suckers"></g>`;
    case 'film':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-flm-shadow,rgba(8,6,16,0.3))" stroke-width="0.25"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-flm-outline,#0e0c14)" stroke-width="0.27"/>
        <polyline data-x="body" ${LINE} stroke="var(--n20-flm-body,#2b2735)" stroke-width="0.225"/>
        <polyline data-x="sheen" class="nl20-flm-flow" ${LINE} stroke="var(--n20-flm-hi,#ffe7a8)" stroke-width="0.022" stroke-dasharray="0.12 0.34" opacity="0.7"/>
        <g data-x="frames"></g>
        <g data-x="holes"></g>`;
    case 'honey':
      return `
        <polyline data-x="halo" ${LINE} stroke="var(--n20-hny-glow,#ffc23d)" stroke-width="0.35" opacity="0.14"/>
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--n20-hny-shadow,rgba(60,30,0,0.24))" stroke-width="0.245"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.285"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-hnyBody)" stroke-width="0.245"/>
        <g data-x="cellsTop"></g>
        <g data-x="cellsBot"></g>
        <polyline data-x="flow" class="nl20-hny-flow" ${LINE} stroke="var(--n20-hny-hi,#fff3b0)" stroke-width="0.026" stroke-dasharray="0.16 0.34" opacity="0.85"/>
        <g data-x="drips"></g>`;
    case 'puzzle':
      return `
        <polyline data-x="cast" transform="translate(0 0.045)" ${LINE} stroke="var(--n20-pzl-shadow,rgba(20,14,40,0.22))" stroke-width="0.18"/>
        <polyline data-x="rail" ${LINE} stroke="var(--n20-pzl-rail,#2a2338)" stroke-width="0.165"/>
        <g data-x="pieces"></g>
        <g data-x="corners"></g>`;
    case 'garland':
      return `
        <polyline data-x="shadow" transform="translate(0 0.03)" ${LINE} stroke="var(--n20-grl-shadow,rgba(10,20,30,0.22))" stroke-width="0.06"/>
        <polyline data-x="wireO" ${LINE} stroke="var(--n20-grl-outline,#16242a)" stroke-width="0.064"/>
        <polyline data-x="wire" ${LINE} stroke="url(#${u}-grlWire)" stroke-width="0.03"/>
        <polyline data-x="flow" class="nl20-grl-flow" ${LINE} stroke="var(--n20-grl-hi,#fff3c4)" stroke-width="0.016" stroke-dasharray="0.1 0.22" opacity="0.8"/>
        <g data-x="bulbs"></g>`;
    case 'thermometer':
      return `
        <polyline data-x="glow" ${LINE} stroke="var(--n20-trm-glow,#ff6b5a)" stroke-width="0.34" opacity="0.12"/>
        <polyline data-x="cast" transform="translate(0 0.035)" ${LINE} stroke="var(--n20-trm-shadow,rgba(16,30,50,0.2))" stroke-width="0.18"/>
        <polyline data-x="outline" ${LINE} stroke="var(--n20-trm-outline,#1d2a3a)" stroke-width="0.21"/>
        <polyline data-x="glass" ${LINE} stroke="url(#${u}-trmGlass)" stroke-width="0.168"/>
        <polyline data-x="mercO" ${LINE} stroke="var(--n20-trm-mercD,#7a1420)" stroke-width="0.096"/>
        <polyline data-x="merc" ${LINE} stroke="url(#${u}-trmMerc)" stroke-width="0.062"/>
        <polyline data-x="gloss" ${LINE} stroke="#ffffff" stroke-width="0.02" opacity="0.7"/>
        <polyline data-x="flow" class="nl20-trm-flow" ${LINE} stroke="var(--n20-trm-hi,#ffd6d6)" stroke-width="0.022" stroke-dasharray="0.09 0.18" opacity="0.9"/>
        <g data-x="ticks"></g>`;
    case 'phone':
      return `
        <polyline data-x="shadow" transform="translate(0 0.035)" ${LINE} stroke="var(--n20-phn-shadow,rgba(40,12,8,0.2))" stroke-width="0.054" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline data-x="cordO" ${LINE} stroke="var(--n20-phn-outline,#3a1216)" stroke-width="0.064" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline data-x="cord" ${LINE} stroke="url(#${u}-phnCord)" stroke-width="0.038" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline data-x="flow" class="nl20-phn-flow" ${LINE} stroke="var(--n20-phn-hi,#ffd0c4)" stroke-width="0.016" stroke-dasharray="0.09 0.16" opacity="0.9"/>`;
    case 'paws':
      return `
        <polyline data-x="trailO" ${LINE} stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.064" stroke-dasharray="0.004 0.115" opacity="0.34"/>
        <polyline data-x="trail" ${LINE} stroke="var(--n20-paw-trail,#ffdca8)" stroke-width="0.032" stroke-dasharray="0.004 0.115"/>
        <g data-x="prints"></g>`;
  }
}

function buildStart(style: NewLine20StyleId, u: string): string {
  switch (style) {
    case 'zipper':
      return `<rect x="-0.085" y="-0.085" width="0.17" height="0.17" rx="0.045" fill="url(#${u}-zipMetal)" stroke="var(--n20-zip-outline,#2a1a16)" stroke-width="0.03"/><rect x="-0.05" y="-0.045" width="0.1" height="0.09" rx="0.024" fill="var(--n20-zip-outline,#2a1a16)" opacity="0.5"/><circle cx="-0.04" cy="-0.044" r="0.014" fill="#ffffff" opacity="0.7"/>`;
    case 'brick':
      return `<circle r="0.1" fill="var(--n20-brk-outline,#3a211c)"/><rect x="-0.064" y="-0.046" width="0.128" height="0.092" rx="0.022" fill="var(--n20-brk-b0,#c96a45)"/><path d="M -0.04 -0.02 H 0.03" fill="none" stroke="var(--n20-brk-hi,#ffe3c2)" stroke-width="0.014" stroke-linecap="round" opacity="0.6"/>`;
    case 'dna':
      return `<circle cx="-0.045" cy="0.03" r="0.062" fill="var(--n20-dna-s1,#2dd4bf)" stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.026"/><circle cx="0.048" cy="-0.038" r="0.07" fill="var(--n20-dna-s2,#4f8df7)" stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.026"/><circle cx="0.03" cy="0.05" r="0.046" fill="var(--n20-dna-s3,#a06bff)" stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.024"/><circle cx="0.038" cy="-0.056" r="0.02" fill="#ffffff" opacity="0.7"/>`;
    case 'equalizer':
      return `<circle r="0.096" fill="url(#${u}-eqDisc)" stroke="var(--n20-eq-outline,#141026)" stroke-width="0.03"/><path d="M -0.03 -0.046 L 0.052 0 L -0.03 0.046 Z" fill="#ffffff" stroke="var(--n20-eq-outline,#141026)" stroke-width="0.014" stroke-linejoin="round"/>`;
    case 'magnet':
      return `<circle r="0.092" fill="var(--n20-mag-outline,#1b1b3a)"/><path d="M 0 -0.068 A 0.068 0.068 0 0 0 0 0.068 Z" fill="url(#${u}-magRed)"/><path d="M 0 -0.068 A 0.068 0.068 0 0 1 0 0.068 Z" fill="url(#${u}-magBlue)"/><path d="M 0 -0.068 V 0.068" fill="none" stroke="var(--n20-mag-seam,#fff6ea)" stroke-width="0.02" stroke-linecap="round"/>`;
    case 'braid':
      return `<circle r="0.078" fill="var(--n20-brd-tie,#e04848)" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.03"/><circle cx="-0.024" cy="-0.026" r="0.02" fill="#ffffff" opacity="0.6"/><path d="M -0.042 0.03 Q -0.01 0.05 0.036 0.026" fill="none" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.02" stroke-linecap="round" opacity="0.5"/>`;
    case 'road':
      return `<circle r="0.098" fill="var(--n20-rd-outline,#161a20)"/><circle r="0.064" fill="var(--n20-rd-yellow,#ffd23f)"/><circle cx="-0.02" cy="-0.02" r="0.018" fill="#ffffff" opacity="0.75"/>`;
    case 'rope':
      return `<circle r="0.086" fill="var(--n20-rop-outline,#3a2817)"/><circle r="0.062" fill="url(#${u}-ropBody)"/><path d="M -0.058 0 H 0.058 M -0.045 -0.03 H 0.045 M -0.045 0.03 H 0.045" fill="none" stroke="var(--n20-rop-dark,#9a6b34)" stroke-width="0.018" stroke-linecap="round"/>`;
    case 'feather':
      return `<path d="M 0 0.03 Q -0.05 -0.03 -0.03 -0.105 M 0 0.03 Q 0.01 -0.04 0.05 -0.09 M 0 0.03 Q 0.06 -0.01 0.1 -0.04" fill="none" stroke="var(--n20-fth-outline,#0c3a3e)" stroke-width="0.052" stroke-linecap="round"/><path d="M 0 0.03 Q -0.05 -0.03 -0.03 -0.105 M 0 0.03 Q 0.01 -0.04 0.05 -0.09 M 0 0.03 Q 0.06 -0.01 0.1 -0.04" fill="none" stroke="var(--n20-fth-b0,#2ec4b6)" stroke-width="0.026" stroke-linecap="round"/><circle cx="0" cy="0.03" r="0.052" fill="url(#${u}-fthGold)" stroke="var(--n20-fth-outline,#0c3a3e)" stroke-width="0.022"/>`;
    case 'beads':
      return `<circle r="0.08" fill="url(#${u}-bdGold)" stroke="var(--n20-bd-outline,#2c2434)" stroke-width="0.028"/><circle r="0.03" fill="var(--n20-bd-outline,#2c2434)" opacity="0.55"/><circle cx="-0.028" cy="-0.03" r="0.016" fill="#ffffff" opacity="0.8"/>`;
    case 'vitrage':
      return `<path d="M 0 -0.105 L 0.092 0 L 0 0.105 L -0.092 0 Z" fill="url(#${u}-vitGold)" stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.03" stroke-linejoin="round"/><path d="M 0 -0.056 L 0.05 0 L 0 0.056 L -0.05 0 Z" fill="var(--n20-vit-a0,#e0485a)" stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.016" stroke-linejoin="round"/><path d="M -0.038 -0.03 L -0.012 -0.05" fill="none" stroke="#ffffff" stroke-width="0.014" stroke-linecap="round" opacity="0.8"/>`;
    case 'magma':
      return `<path d="M -0.088 0.022 L -0.042 -0.075 L 0.05 -0.06 L 0.092 0.02 L 0.042 0.082 L -0.046 0.07 Z" fill="var(--n20-mgm-rock,#3b2d30)" stroke="var(--n20-mgm-outline,#160f11)" stroke-width="0.03" stroke-linejoin="round"/><path d="M -0.03 0.012 l 0.026 -0.022 l 0.016 0.026 l 0.03 -0.012" fill="none" stroke="var(--n20-mgm-lava,#ff8a2a)" stroke-width="0.026" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'octopus':
      return `<g><path d="${spiralD(0, 0, 0.086, 1.55, 40)}" fill="none" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.1" stroke-linecap="round"/><path d="${spiralD(0, 0, 0.086, 1.55, 40)}" fill="none" stroke="var(--n20-oct-b0,#9a6cf0)" stroke-width="0.064" stroke-linecap="round"/><circle cx="0.04" cy="-0.03" r="0.03" fill="var(--n20-oct-outline,#26124d)"/><circle cx="0.04" cy="-0.03" r="0.019" fill="var(--n20-oct-suck1,#ffe3ee)"/></g>`;
    case 'film':
      return `<circle r="0.098" fill="var(--n20-flm-outline,#0e0c14)"/><circle r="0.074" fill="var(--n20-flm-hole,#f7ecd0)"/><circle r="0.022" fill="var(--n20-flm-outline,#0e0c14)"/><g fill="var(--n20-flm-outline,#0e0c14)"><circle cx="0" cy="-0.044" r="0.018"/><circle cx="0.041" cy="0.014" r="0.018"/><circle cx="-0.041" cy="0.014" r="0.018"/></g><path d="M -0.1 0 A 0.1 0.1 0 0 1 0.07 -0.071" fill="none" stroke="var(--n20-flm-hi,#ffe7a8)" stroke-width="0.022" stroke-linecap="round"/>`;
    case 'honey':
      return `<path d="M 0 -0.11 C 0.072 -0.03 0.094 0.02 0.062 0.062 C 0.032 0.104 -0.032 0.104 -0.062 0.062 C -0.094 0.02 -0.072 -0.03 0 -0.11 Z" fill="url(#${u}-hnyDrop)" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.028" stroke-linejoin="round"/><ellipse cx="-0.026" cy="0.022" rx="0.016" ry="0.028" fill="#ffffff" opacity="0.65"/>`;
    case 'puzzle':
      return `<circle r="0.098" fill="var(--n20-pzl-c2,#ffd166)" stroke="var(--n20-pzl-outline,#2a2338)" stroke-width="0.032"/><circle r="0.048" fill="none" stroke="var(--n20-pzl-outline,#2a2338)" stroke-width="0.022" opacity="0.55"/><circle cx="-0.032" cy="-0.036" r="0.014" fill="#ffffff" opacity="0.6"/>`;
    case 'garland':
      return `<circle r="0.072" fill="var(--n20-grl-outline,#16242a)"/><circle r="0.048" fill="none" stroke="var(--n20-grl-sock,#6b5a4a)" stroke-width="0.03"/><circle cx="0.044" cy="-0.038" r="0.03" fill="var(--n20-grl-g1,#ffd15c)" stroke="var(--n20-grl-outline,#16242a)" stroke-width="0.016"/><circle cx="-0.044" cy="0.04" r="0.026" fill="var(--n20-grl-g0,#ff7a86)" stroke="var(--n20-grl-outline,#16242a)" stroke-width="0.016"/>`;
    case 'thermometer':
      return `<circle r="0.096" fill="var(--n20-trm-outline,#1d2a3a)"/><circle r="0.07" fill="url(#${u}-trmMerc)"/><circle cx="-0.026" cy="-0.028" r="0.02" fill="#ffffff" opacity="0.75"/>`;
    case 'phone':
      return `<rect x="-0.084" y="-0.084" width="0.168" height="0.168" rx="0.044" fill="var(--n20-phn-jack,#fff1df)" stroke="var(--n20-phn-outline,#3a1216)" stroke-width="0.03"/><rect x="-0.042" y="-0.034" width="0.022" height="0.036" rx="0.008" fill="var(--n20-phn-outline,#3a1216)"/><rect x="0.02" y="-0.034" width="0.022" height="0.036" rx="0.008" fill="var(--n20-phn-outline,#3a1216)"/><rect x="-0.036" y="0.03" width="0.072" height="0.014" rx="0.007" fill="var(--n20-phn-outline,#3a1216)" opacity="0.6"/>`;
    case 'paws':
      return `<circle r="0.094" fill="var(--n20-paw-badge,#ffb45c)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.03"/><g transform="translate(0 0.014) scale(0.5)" fill="var(--n20-paw-cream,#fff3e0)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.032"><path d="M 0 0.06 C -0.05 0.062 -0.068 0.02 -0.044 -0.012 C -0.024 -0.032 -0.008 -0.022 0 -0.012 C 0.008 -0.022 0.024 -0.032 0.044 -0.012 C 0.068 0.02 0.05 0.062 0 0.06 Z"/><ellipse cx="-0.056" cy="-0.048" rx="0.022" ry="0.032" transform="rotate(-24 -0.056 -0.048)"/><ellipse cx="-0.02" cy="-0.074" rx="0.023" ry="0.034" transform="rotate(-8 -0.02 -0.074)"/><ellipse cx="0.02" cy="-0.074" rx="0.023" ry="0.034" transform="rotate(8 0.02 -0.074)"/><ellipse cx="0.056" cy="-0.048" rx="0.022" ry="0.032" transform="rotate(24 0.056 -0.048)"/></g>`;
  }
}

function buildHandle(style: NewLine20StyleId, u: string): string {
  switch (style) {
    case 'zipper':
      return `
        <g class="nl20-zip-pull">
          <path d="M -0.06 0 H -0.15" fill="none" stroke="var(--n20-zip-outline,#2a1a16)" stroke-width="0.064" stroke-linecap="round"/>
          <path d="M -0.06 0 H -0.15" fill="none" stroke="var(--n20-zip-m1,#f6c453)" stroke-width="0.032" stroke-linecap="round"/>
          <rect x="-0.315" y="-0.068" width="0.19" height="0.136" rx="0.058" fill="url(#${u}-zipMetal)" stroke="var(--n20-zip-outline,#2a1a16)" stroke-width="0.032"/>
          <circle cx="-0.165" cy="0" r="0.032" fill="var(--n20-zip-outline,#2a1a16)" opacity="0.6"/>
          <path d="M -0.288 -0.028 H -0.205" fill="none" stroke="#ffffff" stroke-width="0.018" stroke-linecap="round" opacity="0.6"/>
        </g>
        <g class="nl20-zip-slider">
          <rect x="-0.075" y="-0.155" width="0.195" height="0.31" rx="0.06" fill="url(#${u}-zipMetal)" stroke="var(--n20-zip-outline,#2a1a16)" stroke-width="0.034"/>
          <rect x="-0.02" y="-0.108" width="0.075" height="0.216" rx="0.03" fill="var(--n20-zip-outline,#2a1a16)" opacity="0.48"/>
          <path d="M -0.045 -0.115 Q -0.06 -0.07 -0.052 -0.03" fill="none" stroke="#ffffff" stroke-width="0.022" stroke-linecap="round" opacity="0.75"/>
        </g>`;
    case 'brick':
      return `
        <g class="nl20-brk-trowel">
          <rect x="-0.275" y="-0.05" width="0.17" height="0.1" rx="0.046" fill="url(#${u}-brkWood)" stroke="var(--n20-brk-outline,#3a211c)" stroke-width="0.032"/>
          <path d="M -0.25 -0.012 H -0.13 M -0.235 0.016 H -0.15" fill="none" stroke="var(--n20-brk-w1,#7e4c28)" stroke-width="0.016" stroke-linecap="round" opacity="0.65"/>
          <rect x="-0.112" y="-0.038" width="0.064" height="0.076" rx="0.018" fill="url(#${u}-brkSteel)" stroke="var(--n20-brk-outline,#3a211c)" stroke-width="0.024"/>
          <path d="M 0.21 0 L -0.03 -0.108 Q -0.086 0 -0.03 0.108 Z" fill="url(#${u}-brkSteel)" stroke="var(--n20-brk-outline,#3a211c)" stroke-width="0.034" stroke-linejoin="round"/>
          <path d="M 0.15 -0.004 L -0.015 -0.062" fill="none" stroke="#ffffff" stroke-width="0.022" stroke-linecap="round" opacity="0.7"/>
          <path d="M -0.012 -0.018 q 0.045 -0.024 0.07 0.006 q -0.02 0.04 -0.066 0.018 Z" fill="var(--n20-brk-mortar,#efe2c8)" stroke="var(--n20-brk-outline,#3a211c)" stroke-width="0.012"/>
        </g>`;
    case 'dna':
      return `
        <circle class="nl20-dna-halo" r="0.265" fill="url(#${u}-dnaHalo)"/>
        <g class="nl20-dna-orbitwrap">
          <ellipse rx="0.208" ry="0.086" fill="none" stroke="var(--n20-dna-s3,#a06bff)" stroke-width="0.022" opacity="0.8"/>
          <circle class="nl20-dna-electron" cx="0.208" cy="0" r="0.032" fill="var(--n20-dna-r1,#ffd43b)" stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.018"/>
        </g>
        <g class="nl20-dna-med">
          <circle r="0.158" fill="url(#${u}-dnaOrb)" stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.036"/>
          <path d="M -0.078 -0.088 C -0.078 -0.03 0.078 0.03 0.078 0.088 M 0.078 -0.088 C 0.078 -0.03 -0.078 0.03 -0.078 0.088" fill="none" stroke="#ffffff" stroke-width="0.028" stroke-linecap="round"/>
          <path d="M -0.05 -0.058 H 0.05 M -0.06 0 H 0.06 M -0.05 0.058 H 0.05" fill="none" stroke="var(--n20-dna-r0,#ff8080)" stroke-width="0.024" stroke-linecap="round"/>
          <path d="M -0.092 -0.064 A 0.11 0.11 0 0 1 -0.03 -0.118" fill="none" stroke="#ffffff" stroke-width="0.02" stroke-linecap="round" opacity="0.6"/>
        </g>`;
    case 'equalizer':
      return `
        <circle class="nl20-eq-halo" r="0.26" fill="url(#${u}-eqHalo)"/>
        <circle class="nl20-eq-pulse" r="0.19" fill="none" stroke="var(--n20-eq-c0,#37e6ff)" stroke-width="0.028"/>
        <circle class="nl20-eq-pulse p2" r="0.19" fill="none" stroke="var(--n20-eq-c2,#ff5db1)" stroke-width="0.028"/>
        <g class="nl20-eq-badge">
          <circle r="0.166" fill="url(#${u}-eqDisc)" stroke="var(--n20-eq-outline,#141026)" stroke-width="0.036"/>
          <circle r="0.118" fill="var(--n20-eq-outline,#141026)" opacity="0.42"/>
          <g class="nl20-eq-glyph">
            <rect class="g0" x="-0.064" y="-0.06" width="0.036" height="0.12" rx="0.018" fill="#ffffff"/>
            <rect class="g1" x="-0.018" y="-0.088" width="0.036" height="0.176" rx="0.018" fill="var(--n20-eq-c0,#37e6ff)"/>
            <rect class="g2" x="0.028" y="-0.05" width="0.036" height="0.1" rx="0.018" fill="var(--n20-eq-c2,#ff5db1)"/>
          </g>
        </g>`;
    case 'magnet':
      return `
        <circle class="nl20-mag-halo" r="0.25" fill="url(#${u}-magHalo)"/>
        <g class="nl20-mag-horse">
          <path d="M 0.115 -0.13 L -0.03 -0.13 A 0.13 0.13 0 0 0 -0.03 0.13 L 0.115 0.13" fill="none" stroke="var(--n20-mag-outline,#1b1b3a)" stroke-width="0.128" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M 0.1 -0.13 L -0.03 -0.13 A 0.13 0.13 0 0 0 -0.16 0" fill="none" stroke="url(#${u}-magRed)" stroke-width="0.072" stroke-linecap="butt" stroke-linejoin="round"/>
          <path d="M -0.16 0 A 0.13 0.13 0 0 0 -0.03 0.13 L 0.1 0.13" fill="none" stroke="url(#${u}-magBlue)" stroke-width="0.072" stroke-linecap="butt" stroke-linejoin="round"/>
          <rect x="0.074" y="-0.18" width="0.086" height="0.1" rx="0.024" fill="url(#${u}-magSteel)" stroke="var(--n20-mag-outline,#1b1b3a)" stroke-width="0.028"/>
          <rect x="0.074" y="0.08" width="0.086" height="0.1" rx="0.024" fill="url(#${u}-magSteel)" stroke="var(--n20-mag-outline,#1b1b3a)" stroke-width="0.028"/>
          <path d="M 0.095 -0.12 H 0.137 M 0.095 0.12 H 0.137" fill="none" stroke="#ffffff" stroke-width="0.018" stroke-linecap="round" opacity="0.7"/>
        </g>
        <path class="nl20-mag-spark s1" d="${sparkD(0.045)}" transform="translate(0.195 -0.14)" fill="var(--n20-mag-glow,#ffb703)"/>
        <path class="nl20-mag-spark s2" d="${sparkD(0.035)}" transform="translate(0.2 0.135)" fill="var(--n20-mag-glow,#ffb703)"/>`;
    case 'braid':
      return `
        <circle class="nl20-brd-halo" r="0.27" fill="url(#${u}-brdHalo)"/>
        <g class="nl20-brd-bow">
          <path d="M -0.03 0.03 C -0.07 0.11 -0.145 0.16 -0.195 0.205 L -0.115 0.195 C -0.06 0.15 -0.02 0.09 0 0.05 Z" fill="var(--n20-brd-b2,#a82631)" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.028" stroke-linejoin="round"/>
          <path d="M 0.03 0.03 C 0.07 0.11 0.145 0.16 0.195 0.205 L 0.115 0.195 C 0.06 0.15 0.02 0.09 0 0.05 Z" fill="var(--n20-brd-b2,#a82631)" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.028" stroke-linejoin="round"/>
          <path d="M -0.012 0 C -0.085 -0.135 -0.255 -0.16 -0.255 -0.008 C -0.255 0.125 -0.1 0.105 -0.012 0 Z" fill="url(#${u}-brdBow)" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.034" stroke-linejoin="round"/>
          <path d="M 0.012 0 C 0.085 -0.135 0.255 -0.16 0.255 -0.008 C 0.255 0.125 0.1 0.105 0.012 0 Z" fill="url(#${u}-brdBow)" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.034" stroke-linejoin="round"/>
          <path d="M -0.205 -0.015 C -0.16 -0.062 -0.1 -0.04 -0.055 -0.008 M 0.205 -0.015 C 0.16 -0.062 0.1 -0.04 0.055 -0.008" fill="none" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.02" stroke-linecap="round" opacity="0.4"/>
          <path d="M -0.21 -0.035 C -0.2 -0.085 -0.15 -0.11 -0.1 -0.1 M 0.21 -0.035 C 0.2 -0.085 0.15 -0.11 0.1 -0.1" fill="none" stroke="#ffffff" stroke-width="0.02" stroke-linecap="round" opacity="0.5"/>
          <rect x="-0.054" y="-0.062" width="0.108" height="0.124" rx="0.042" fill="url(#${u}-brdBow)" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.034"/>
          <path d="M -0.024 -0.03 V 0.03" fill="none" stroke="#ffffff" stroke-width="0.02" stroke-linecap="round" opacity="0.55"/>
        </g>`;
    case 'road':
      return `
        <circle class="nl20-rd-halo" r="0.265" fill="url(#${u}-rdHalo)"/>
        <g class="nl20-rd-sign">
          <circle r="0.178" fill="var(--n20-rd-outline,#161a20)"/>
          <circle r="0.155" fill="var(--n20-rd-signRim,#fffdf6)"/>
          <circle r="0.124" fill="url(#${u}-rdSign)"/>
          <path d="M -0.078 0 H 0.062 M 0.014 -0.052 L 0.066 0 L 0.014 0.052" fill="none" stroke="#ffffff" stroke-width="0.038" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M -0.092 -0.098 A 0.135 0.135 0 0 1 -0.024 -0.132" fill="none" stroke="#ffffff" stroke-width="0.018" stroke-linecap="round" opacity="0.55"/>
        </g>`;
    case 'rope':
      return `
        <circle class="nl20-rop-halo" r="0.25" fill="url(#${u}-ropHalo)"/>
        <g class="nl20-rop-ring">
          <path d="M 0.135 0.095 Q 0.225 0.14 0.165 0.225" fill="none" stroke="var(--n20-rop-outline,#3a2817)" stroke-width="0.072" stroke-linecap="round"/>
          <path d="M 0.135 0.095 Q 0.225 0.14 0.165 0.225" fill="none" stroke="var(--n20-rop-l2,#d8ae69)" stroke-width="0.04" stroke-linecap="round"/>
          <circle r="0.135" fill="none" stroke="var(--n20-rop-outline,#3a2817)" stroke-width="0.118"/>
          <circle r="0.135" fill="none" stroke="url(#${u}-ropBody)" stroke-width="0.082"/>
          <circle r="0.135" fill="none" stroke="var(--n20-rop-dark,#9a6b34)" stroke-width="0.08" stroke-dasharray="0.028 0.06"/>
          <path d="M -0.172 -0.062 A 0.183 0.183 0 0 1 -0.068 -0.168" fill="none" stroke="#ffffff" stroke-width="0.022" stroke-linecap="round" opacity="0.45"/>
          <circle cx="-0.135" cy="0" r="0.032" fill="var(--n20-rop-outline,#3a2817)"/>
        </g>`;
    case 'feather':
      return `
        <circle class="nl20-fth-halo" r="0.27" fill="url(#${u}-fthHalo)"/>
        <g class="nl20-fth-fan">
          <path d="M -0.02 0.17 Q -0.13 0.11 -0.205 0.02 M -0.035 0.12 Q -0.15 0.05 -0.185 -0.06 M 0.02 0.17 Q 0.13 0.11 0.205 0.02 M 0.035 0.12 Q 0.15 0.05 0.185 -0.06 M 0 0.18 Q -0.02 0.08 -0.02 -0.02 M 0 0.18 Q 0.02 0.08 0.02 -0.02" fill="none" stroke="var(--n20-fth-outline,#0c3a3e)" stroke-width="0.056" stroke-linecap="round"/>
          <path d="M -0.02 0.17 Q -0.13 0.11 -0.205 0.02 M -0.035 0.12 Q -0.15 0.05 -0.185 -0.06 M 0.02 0.17 Q 0.13 0.11 0.205 0.02 M 0.035 0.12 Q 0.15 0.05 0.185 -0.06 M 0 0.18 Q -0.02 0.08 -0.02 -0.02 M 0 0.18 Q 0.02 0.08 0.02 -0.02" fill="none" stroke="url(#${u}-fthGold)" stroke-width="0.03" stroke-linecap="round"/>
          <ellipse cx="0" cy="0.01" rx="0.158" ry="0.198" fill="url(#${u}-fthGold)" stroke="var(--n20-fth-outline,#0c3a3e)" stroke-width="0.036"/>
          <ellipse cx="0" cy="0.01" rx="0.11" ry="0.142" fill="url(#${u}-fthTeal)"/>
          <ellipse cx="0" cy="0.01" rx="0.066" ry="0.096" fill="url(#${u}-fthBlue)"/>
          <ellipse cx="0" cy="0.012" rx="0.03" ry="0.05" fill="var(--n20-fth-eyeC,#14123f)"/>
          <ellipse cx="-0.045" cy="-0.055" rx="0.03" ry="0.018" transform="rotate(-35 -0.045 -0.055)" fill="#ffffff" opacity="0.75"/>
          <circle class="nl20-fth-tw" cx="0.135" cy="-0.125" r="0.03" fill="#ffffff" opacity="0.9"/>
        </g>`;
    case 'beads':
      return `
        <circle class="nl20-bd-halo" r="0.26" fill="url(#${u}-bdHalo)"/>
        <g class="nl20-bd-pendant">
          <circle cx="0" cy="-0.075" r="0.046" fill="none" stroke="var(--n20-bd-outline,#2c2434)" stroke-width="0.052"/>
          <circle cx="0" cy="-0.075" r="0.046" fill="none" stroke="var(--n20-bd-g1,#f6c453)" stroke-width="0.028"/>
          <ellipse cx="0" cy="0.07" rx="0.145" ry="0.175" fill="url(#${u}-bdGold)" stroke="var(--n20-bd-outline,#2c2434)" stroke-width="0.036"/>
          <ellipse cx="0" cy="0.07" rx="0.104" ry="0.134" fill="url(#${u}-bdGem)" stroke="var(--n20-bd-g2,#c98a24)" stroke-width="0.018"/>
          <path d="M 0 0.184 V 0.07 M 0 0.07 L -0.102 0.07 M 0 0.07 L 0.102 0.07 M 0 0.07 L 0 -0.062 M -0.058 -0.012 L 0 0.07 L 0.058 -0.012" fill="none" stroke="#ffffff" stroke-width="0.014" stroke-linejoin="round" opacity="0.55"/>
          <ellipse cx="-0.042" cy="0.02" rx="0.028" ry="0.016" transform="rotate(-30 -0.042 0.02)" fill="#ffffff" opacity="0.78"/>
          <circle cx="0" cy="0.256" r="0.024" fill="url(#${u}-bdGold)" stroke="var(--n20-bd-outline,#2c2434)" stroke-width="0.016"/>
          <path class="nl20-bd-tw" d="${sparkD(0.055)}" transform="translate(0.132 -0.012)" fill="#ffffff"/>
        </g>`;
    case 'vitrage': {
      let petals = '';
      for (let k = 0; k < 8; k++) {
        const a0 = -112.5 + k * 45;
        petals += `<path d="${petalD(0.15, a0, a0 + 45)}" fill="var(--n20-vit-p${k % 5})" stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.018" stroke-linejoin="round"/>`;
      }
      return `
        <circle class="nl20-vit-halo" r="0.27" fill="url(#${u}-vitHalo)"/>
        <g class="nl20-vit-rosebig">
          <circle r="0.192" fill="var(--n20-vit-lead,#1b1926)"/>
          <circle r="0.172" fill="url(#${u}-vitGold)"/>
          ${petals}
          <circle r="0.056" fill="url(#${u}-vitGold)" stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.022"/>
          <circle cx="-0.016" cy="-0.018" r="0.014" fill="#ffffff" opacity="0.75"/>
        </g>
        <path class="nl20-vit-tw" d="${sparkD(0.05)}" transform="translate(0.175 -0.165)" fill="#fff6d0"/>`;
    }
    case 'magma':
      return `
        <circle class="nl20-mgm-halo" r="0.27" fill="url(#${u}-mgmHalo)"/>
        <g class="nl20-mgm-volc">
          <g class="nl20-mgm-smoke">
            <circle class="sm1" cx="-0.05" cy="-0.175" r="0.042" fill="var(--n20-mgm-smoke,#8a7c84)" stroke="var(--n20-mgm-outline,#160f11)" stroke-width="0.024"/>
            <circle class="sm2" cx="0.02" cy="-0.208" r="0.052" fill="var(--n20-mgm-smoke,#8a7c84)" stroke="var(--n20-mgm-outline,#160f11)" stroke-width="0.024"/>
            <circle class="sm3" cx="0.082" cy="-0.165" r="0.036" fill="var(--n20-mgm-smoke,#8a7c84)" stroke="var(--n20-mgm-outline,#160f11)" stroke-width="0.024"/>
          </g>
          <path d="M -0.2 0.16 L -0.078 -0.088 Q -0.062 -0.122 0 -0.122 Q 0.062 -0.122 0.078 -0.088 L 0.2 0.16 Z" fill="url(#${u}-mgmVolc)" stroke="var(--n20-mgm-outline,#160f11)" stroke-width="0.036" stroke-linejoin="round"/>
          <path d="M -0.062 -0.072 L -0.14 0.085" fill="none" stroke="#ffffff" stroke-width="0.024" stroke-linecap="round" opacity="0.16"/>
          <ellipse cx="0" cy="-0.112" rx="0.064" ry="0.024" fill="var(--n20-mgm-lava,#ff8a2a)" stroke="var(--n20-mgm-outline,#160f11)" stroke-width="0.022"/>
          <path d="M -0.026 -0.102 Q -0.04 -0.03 -0.086 0.045 L -0.108 0.105" fill="none" stroke="var(--n20-mgm-lava,#ff8a2a)" stroke-width="0.042" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M -0.026 -0.102 Q -0.04 -0.03 -0.086 0.045 L -0.108 0.105" fill="none" stroke="var(--n20-mgm-hot,#fff0a8)" stroke-width="0.016" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
          <path d="M 0.032 -0.102 Q 0.052 -0.022 0.104 0.062" fill="none" stroke="var(--n20-mgm-lava,#ff8a2a)" stroke-width="0.036" stroke-linecap="round"/>
          <path d="M 0.032 -0.102 Q 0.052 -0.022 0.104 0.062" fill="none" stroke="var(--n20-mgm-hot,#fff0a8)" stroke-width="0.014" stroke-linecap="round" opacity="0.85"/>
          <path class="nl20-mgm-spark sp1" d="${sparkD(0.04)}" transform="translate(0.095 -0.185)" fill="var(--n20-mgm-emberC,#ffd35c)"/>
          <path class="nl20-mgm-spark sp2" d="${sparkD(0.03)}" transform="translate(-0.1 -0.155)" fill="var(--n20-mgm-emberC,#ffd35c)"/>
        </g>`;
    case 'octopus':
      return `
        <circle class="nl20-oct-halo" r="0.285" fill="url(#${u}-octHalo)"/>
        <g class="nl20-oct-head">
          <path d="M -0.14 0.09 Q -0.215 0.14 -0.17 0.215 M 0.14 0.09 Q 0.215 0.14 0.17 0.215 M 0 0.15 Q 0.02 0.2 -0.01 0.225" fill="none" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.1" stroke-linecap="round"/>
          <path d="M -0.14 0.09 Q -0.215 0.14 -0.17 0.215 M 0.14 0.09 Q 0.215 0.14 0.17 0.215 M 0 0.15 Q 0.02 0.2 -0.01 0.225" fill="none" stroke="var(--n20-oct-b1,#7a4ce0)" stroke-width="0.064" stroke-linecap="round"/>
          <ellipse cx="0" cy="-0.012" rx="0.186" ry="0.162" fill="url(#${u}-octHead)" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.038"/>
          <path d="M -0.118 -0.082 A 0.142 0.142 0 0 1 -0.028 -0.136" fill="none" stroke="#ffffff" stroke-width="0.026" stroke-linecap="round" opacity="0.45"/>
          <circle class="nl20-oct-bub" cx="0.196" cy="-0.125" r="0.03" fill="none" stroke="var(--n20-oct-hi,#d7c4ff)" stroke-width="0.018"/>
          <circle class="nl20-oct-bub b2" cx="0.228" cy="-0.062" r="0.02" fill="none" stroke="var(--n20-oct-hi,#d7c4ff)" stroke-width="0.016"/>
          <g class="nl20-oct-face">
            <g class="nl20-oct-eyes">
              <ellipse cx="-0.068" cy="-0.026" rx="0.052" ry="0.058" fill="#ffffff" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.022"/>
              <ellipse cx="0.068" cy="-0.026" rx="0.052" ry="0.058" fill="#ffffff" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.022"/>
              <circle cx="-0.057" cy="-0.018" r="0.027" fill="var(--n20-oct-outline,#26124d)"/>
              <circle cx="0.079" cy="-0.018" r="0.027" fill="var(--n20-oct-outline,#26124d)"/>
              <circle cx="-0.066" cy="-0.03" r="0.011" fill="#ffffff"/>
              <circle cx="0.07" cy="-0.03" r="0.011" fill="#ffffff"/>
            </g>
            <circle cx="-0.122" cy="0.046" r="0.03" fill="var(--n20-oct-cheek,#ff8fb1)" opacity="0.6"/>
            <circle cx="0.122" cy="0.046" r="0.03" fill="var(--n20-oct-cheek,#ff8fb1)" opacity="0.6"/>
            <path d="M -0.04 0.064 Q 0 0.1 0.04 0.064" fill="none" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.022" stroke-linecap="round"/>
          </g>
          <g class="nl20-oct-sad">
            <path d="M -0.095 -0.048 L -0.045 -0.01 M -0.095 -0.01 L -0.045 -0.048 M 0.045 -0.048 L 0.095 -0.01 M 0.045 -0.01 L 0.095 -0.048" fill="none" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.026" stroke-linecap="round"/>
            <path d="M -0.036 0.096 Q 0 0.062 0.036 0.096" fill="none" stroke="var(--n20-oct-outline,#26124d)" stroke-width="0.022" stroke-linecap="round"/>
          </g>
        </g>`;
    case 'film':
      return `
        <circle class="nl20-flm-halo" r="0.265" fill="url(#${u}-flmHalo)"/>
        <g class="nl20-flm-clap">
          <rect x="-0.165" y="-0.045" width="0.33" height="0.22" rx="0.03" fill="url(#${u}-flmBoard)" stroke="var(--n20-flm-outline,#0e0c14)" stroke-width="0.036"/>
          <path d="M -0.12 0.02 H 0.045 M -0.12 0.068 H 0.105 M -0.12 0.116 H 0.02" fill="none" stroke="var(--n20-flm-chalk,#f6ecd2)" stroke-width="0.024" stroke-linecap="round" opacity="0.9"/>
          <path d="M 0.078 0.04 L 0.128 0.068 L 0.078 0.096 Z" fill="var(--n20-flm-hi,#ffe7a8)"/>
          <g class="nl20-flm-top">
            <rect x="-0.172" y="-0.135" width="0.344" height="0.078" rx="0.018" fill="var(--n20-flm-chalk,#f6ecd2)" stroke="var(--n20-flm-outline,#0e0c14)" stroke-width="0.032"/>
            <path d="M -0.145 -0.125 L -0.105 -0.125 L -0.129 -0.067 L -0.169 -0.067 Z M -0.058 -0.125 L -0.018 -0.125 L -0.042 -0.067 L -0.082 -0.067 Z M 0.029 -0.125 L 0.069 -0.125 L 0.045 -0.067 L 0.005 -0.067 Z M 0.113 -0.125 L 0.153 -0.125 L 0.129 -0.067 L 0.089 -0.067 Z" fill="var(--n20-flm-outline,#0e0c14)"/>
          </g>
          <circle cx="-0.154" cy="-0.088" r="0.026" fill="var(--n20-flm-hi,#ffe7a8)" stroke="var(--n20-flm-outline,#0e0c14)" stroke-width="0.018"/>
        </g>`;
    case 'honey':
      return `
        <circle class="nl20-hny-halo" r="0.275" fill="url(#${u}-hnyHalo)"/>
        <g class="nl20-hny-pot">
          <path d="M 0.075 -0.038 L 0.152 -0.232" fill="none" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.064" stroke-linecap="round"/>
          <path d="M 0.075 -0.038 L 0.152 -0.232" fill="none" stroke="url(#${u}-hnyWood)" stroke-width="0.036" stroke-linecap="round"/>
          <g transform="translate(0.166 -0.25) rotate(26)">
            <ellipse rx="0.062" ry="0.045" fill="url(#${u}-hnyWood)" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.03"/>
            <path d="M -0.036 -0.02 H 0.036 M -0.042 0 H 0.042 M -0.036 0.02 H 0.036" fill="none" stroke="var(--n20-hny-w1,#94602f)" stroke-width="0.016" stroke-linecap="round" opacity="0.7"/>
            <ellipse cx="0" cy="-0.018" rx="0.034" ry="0.02" fill="var(--n20-hny-drip,#ffc23d)" opacity="0.85"/>
          </g>
          <path d="M -0.148 -0.045 Q -0.19 0.03 -0.142 0.112 Q -0.1 0.178 0 0.184 Q 0.1 0.178 0.142 0.112 Q 0.19 0.03 0.148 -0.045 Z" fill="url(#${u}-hnyPot)" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.036" stroke-linejoin="round"/>
          <path d="M -0.118 0.03 Q -0.13 0.082 -0.088 0.124" fill="none" stroke="#ffffff" stroke-width="0.024" stroke-linecap="round" opacity="0.42"/>
          <path d="M -0.112 -0.03 Q -0.132 0.028 -0.088 0.04 Q -0.048 0.045 -0.058 -0.03 Z" fill="var(--n20-hny-drip,#ffc23d)" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.024" stroke-linejoin="round"/>
          <path d="M 0.045 -0.03 Q 0.03 0.02 0.066 0.03 Q 0.098 0.032 0.092 -0.03 Z" fill="var(--n20-hny-drip,#ffc23d)" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.022" stroke-linejoin="round"/>
          <rect x="-0.168" y="-0.088" width="0.336" height="0.078" rx="0.03" fill="url(#${u}-hnyRim)" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.034"/>
          <path d="M -0.128 -0.062 H 0.0" fill="none" stroke="#ffffff" stroke-width="0.02" stroke-linecap="round" opacity="0.55"/>
        </g>`;
    case 'puzzle':
      return `
        <circle class="nl20-pzl-halo" r="0.275" fill="url(#${u}-pzlHalo)"/>
        <g class="nl20-pzl-hero">
          <g transform="translate(0 0.035)">
            <path d="${puzzleD(0.135, 0.115, -1)}" fill="url(#${u}-pzlHero)" stroke="var(--n20-pzl-outline,#2a2338)" stroke-width="0.04" stroke-linejoin="round"/>
            <path d="M -0.098 -0.072 H -0.02" fill="none" stroke="#ffffff" stroke-width="0.026" stroke-linecap="round" opacity="0.5"/>
            <path d="M 0 0.005 l 0.02 0.042 l 0.046 0.007 l -0.033 0.032 l 0.008 0.046 l -0.041 -0.022 l -0.041 0.022 l 0.008 -0.046 l -0.033 -0.032 l 0.046 -0.007 Z" fill="#ffffff" opacity="0.82"/>
          </g>
          <path class="nl20-pzl-tw" d="${sparkD(0.05)}" transform="translate(0.155 -0.135)" fill="#ffffff"/>
        </g>`;
    case 'garland':
      return `
        <circle class="nl20-grl-halo" r="0.295" fill="url(#${u}-grlHalo)"/>
        <circle class="nl20-grl-pulse" r="0.205" fill="none" stroke="var(--n20-grl-g1,#ffd15c)" stroke-width="0.028"/>
        <g class="nl20-grl-star">
          <path d="${starD(0, 0, 0.2, 0.092, 5, -90)}" fill="url(#${u}-grlStar)" stroke="var(--n20-grl-starS,#6b3d0c)" stroke-width="0.038" stroke-linejoin="round"/>
          <path d="${starD(0, 0, 0.118, 0.052, 5, -90)}" fill="none" stroke="#ffffff" stroke-width="0.022" stroke-linejoin="round" opacity="0.55"/>
          <path d="M -0.06 -0.055 Q -0.02 -0.1 0.03 -0.09" fill="none" stroke="#ffffff" stroke-width="0.022" stroke-linecap="round" opacity="0.7"/>
        </g>
        <path class="nl20-grl-tw t1" d="${sparkD(0.045)}" transform="translate(0.17 -0.15)" fill="#fff6c2"/>
        <path class="nl20-grl-tw t2" d="${sparkD(0.035)}" transform="translate(-0.18 0.1)" fill="#fff6c2"/>
        <circle class="nl20-grl-orb" cx="-0.14" cy="-0.15" r="0.036" fill="var(--n20-grl-g2,#3fe0c5)" stroke="var(--n20-grl-outline,#16242a)" stroke-width="0.016"/>`;
    case 'thermometer': {
      let snow = '';
      for (let k = 0; k < 6; k++) {
        const a = (k * 60 * Math.PI) / 180;
        const x = Math.cos(a) * 0.19;
        const y = Math.sin(a) * 0.19;
        const bx = Math.cos(a) * 0.105;
        const by = Math.sin(a) * 0.105;
        const b1x = bx + Math.cos(a + 0.95) * 0.062;
        const b1y = by + Math.sin(a + 0.95) * 0.062;
        const b2x = bx + Math.cos(a - 0.95) * 0.062;
        const b2y = by + Math.sin(a - 0.95) * 0.062;
        snow += `M0 0 L${f(x)} ${f(y)} M${f(bx)} ${f(by)} L${f(b1x)} ${f(b1y)} M${f(bx)} ${f(by)} L${f(b2x)} ${f(b2y)} `;
      }
      return `
        <circle class="nl20-trm-halo" r="0.27" fill="url(#${u}-trmHalo)"/>
        <g class="nl20-trm-sun">
          <g class="nl20-trm-rays">
            <path d="M 0 -0.155 V -0.225 M 0 0.155 V 0.225 M -0.155 0 H -0.225 M 0.155 0 H 0.225 M -0.11 -0.11 L -0.16 -0.16 M 0.11 -0.11 L 0.16 -0.16 M -0.11 0.11 L -0.16 0.16 M 0.11 0.11 L 0.16 0.16" fill="none" stroke="var(--n20-trm-ray,#ffb020)" stroke-width="0.04" stroke-linecap="round"/>
          </g>
          <circle r="0.128" fill="url(#${u}-trmSun)" stroke="var(--n20-trm-sunS,#8a4a0c)" stroke-width="0.034"/>
          <path d="M -0.075 -0.052 A 0.092 0.092 0 0 1 -0.012 -0.09" fill="none" stroke="#ffffff" stroke-width="0.022" stroke-linecap="round" opacity="0.7"/>
          <circle cx="-0.042" cy="-0.005" r="0.015" fill="var(--n20-trm-sunS,#8a4a0c)"/>
          <circle cx="0.042" cy="-0.005" r="0.015" fill="var(--n20-trm-sunS,#8a4a0c)"/>
          <path d="M -0.036 0.042 Q 0 0.074 0.036 0.042" fill="none" stroke="var(--n20-trm-sunS,#8a4a0c)" stroke-width="0.02" stroke-linecap="round"/>
        </g>
        <g class="nl20-trm-snow">
          <path d="${snow}" fill="none" stroke="var(--n20-trm-snowS,#1c3f6e)" stroke-width="0.076" stroke-linecap="round"/>
          <path d="${snow}" fill="none" stroke="var(--n20-trm-snowC,#d8f1ff)" stroke-width="0.038" stroke-linecap="round"/>
          <circle r="0.05" fill="var(--n20-trm-snowC,#d8f1ff)" stroke="var(--n20-trm-snowS,#1c3f6e)" stroke-width="0.024"/>
        </g>`;
    }
    case 'phone':
      return `
        <circle class="nl20-phn-halo" r="0.275" fill="url(#${u}-phnHalo)"/>
        <g class="nl20-phn-rings">
          <path class="r1" d="M 0.12 -0.2 Q 0.245 -0.165 0.265 -0.045" fill="none" stroke="var(--n20-phn-ringC,#ffb45c)" stroke-width="0.032" stroke-linecap="round"/>
          <path class="r2" d="M 0.15 -0.3 Q 0.325 -0.24 0.35 -0.035" fill="none" stroke="var(--n20-phn-ringC,#ffb45c)" stroke-width="0.028" stroke-linecap="round"/>
        </g>
        <g class="nl20-phn-handset">
          <path d="M -0.03 0 H -0.14" fill="none" stroke="var(--n20-phn-outline,#3a1216)" stroke-width="0.074" stroke-linecap="round"/>
          <path d="M -0.03 0 H -0.14" fill="none" stroke="var(--n20-phn-c1,#e04843)" stroke-width="0.042" stroke-linecap="round"/>
          <path d="M -0.05 -0.2 Q 0.12 -0.165 0.075 -0.055 L 0.075 0.055 Q 0.12 0.165 -0.05 0.2" fill="none" stroke="var(--n20-phn-outline,#3a1216)" stroke-width="0.172" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M -0.05 -0.2 Q 0.12 -0.165 0.075 -0.055 L 0.075 0.055 Q 0.12 0.165 -0.05 0.2" fill="none" stroke="url(#${u}-phnBody)" stroke-width="0.114" stroke-linecap="round" stroke-linejoin="round"/>
          <ellipse cx="-0.05" cy="-0.2" rx="0.082" ry="0.062" fill="var(--n20-phn-cup,#ff9a88)" stroke="var(--n20-phn-outline,#3a1216)" stroke-width="0.026"/>
          <ellipse cx="-0.05" cy="0.2" rx="0.082" ry="0.062" fill="var(--n20-phn-cup,#ff9a88)" stroke="var(--n20-phn-outline,#3a1216)" stroke-width="0.026"/>
          <g fill="var(--n20-phn-outline,#3a1216)" opacity="0.72">
            <circle cx="-0.078" cy="-0.216" r="0.013"/><circle cx="-0.05" cy="-0.216" r="0.013"/><circle cx="-0.022" cy="-0.216" r="0.013"/>
            <circle cx="-0.078" cy="-0.186" r="0.013"/><circle cx="-0.05" cy="-0.186" r="0.013"/><circle cx="-0.022" cy="-0.186" r="0.013"/>
            <circle cx="-0.078" cy="0.216" r="0.013"/><circle cx="-0.05" cy="0.216" r="0.013"/><circle cx="-0.022" cy="0.216" r="0.013"/>
            <circle cx="-0.078" cy="0.186" r="0.013"/><circle cx="-0.05" cy="0.186" r="0.013"/><circle cx="-0.022" cy="0.186" r="0.013"/>
          </g>
          <path d="M 0.125 -0.04 Q 0.144 0 0.125 0.04" fill="none" stroke="#ffffff" stroke-width="0.026" stroke-linecap="round" opacity="0.5"/>
        </g>`;
    case 'paws':
      return `
        <circle class="nl20-paw-halo" r="0.285" fill="url(#${u}-pawHalo)"/>
        <g class="nl20-paw-cat">
          <path d="M -0.13 0.09 Q -0.26 0.12 -0.24 0.0 Q -0.23 -0.06 -0.18 -0.04" fill="none" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.08" stroke-linecap="round"/>
          <path d="M -0.13 0.09 Q -0.26 0.12 -0.24 0.0 Q -0.23 -0.06 -0.18 -0.04" fill="none" stroke="var(--n20-paw-fur2,#e88c34)" stroke-width="0.046" stroke-linecap="round"/>
          <path d="M -0.168 -0.05 L -0.15 -0.215 L -0.045 -0.14 Z" fill="var(--n20-paw-fur2,#e88c34)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.036" stroke-linejoin="round"/>
          <path d="M 0.168 -0.05 L 0.15 -0.215 L 0.045 -0.14 Z" fill="var(--n20-paw-fur2,#e88c34)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.036" stroke-linejoin="round"/>
          <path d="M -0.138 -0.078 L -0.128 -0.168 L -0.078 -0.128 Z" fill="var(--n20-paw-ear,#ffb3b8)"/>
          <path d="M 0.138 -0.078 L 0.128 -0.168 L 0.078 -0.128 Z" fill="var(--n20-paw-ear,#ffb3b8)"/>
          <ellipse cx="0" cy="0" rx="0.18" ry="0.152" fill="url(#${u}-pawFur)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.036"/>
          <path d="M -0.04 -0.142 V -0.098 M 0 -0.148 V -0.1 M 0.04 -0.142 V -0.098" fill="none" stroke="var(--n20-paw-stripe,#c96a20)" stroke-width="0.024" stroke-linecap="round"/>
          <g class="nl20-paw-face">
            <ellipse cx="-0.068" cy="-0.022" rx="0.044" ry="0.048" fill="#ffffff" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.02"/>
            <ellipse cx="0.068" cy="-0.022" rx="0.044" ry="0.048" fill="#ffffff" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.02"/>
            <circle cx="-0.058" cy="-0.018" r="0.03" fill="var(--n20-paw-iris,#8fd14f)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.012"/>
            <circle cx="0.078" cy="-0.018" r="0.03" fill="var(--n20-paw-iris,#8fd14f)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.012"/>
            <ellipse cx="-0.056" cy="-0.018" rx="0.011" ry="0.024" fill="var(--n20-paw-pupil,#1c140c)"/>
            <ellipse cx="0.08" cy="-0.018" rx="0.011" ry="0.024" fill="var(--n20-paw-pupil,#1c140c)"/>
            <circle cx="-0.068" cy="-0.032" r="0.011" fill="#ffffff"/>
            <circle cx="0.068" cy="-0.032" r="0.011" fill="#ffffff"/>
            <path d="M -0.022 0.03 Q 0 0.018 0.022 0.03 Q 0 0.048 0 0.054 Q 0 0.048 -0.022 0.03 Z" fill="var(--n20-paw-nose,#ff8fa3)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.012" stroke-linejoin="round"/>
            <path d="M 0 0.05 Q -0.004 0.078 -0.036 0.076 M 0 0.05 Q 0.004 0.078 0.036 0.076" fill="none" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.018" stroke-linecap="round"/>
            <path d="M -0.115 0.042 L -0.2 0.028 M -0.115 0.064 L -0.196 0.076 M 0.115 0.042 L 0.2 0.028 M 0.115 0.064 L 0.196 0.076" fill="none" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.014" stroke-linecap="round" opacity="0.75"/>
            <circle cx="-0.122" cy="0.032" r="0.03" fill="var(--n20-paw-ear,#ffb3b8)" opacity="0.5"/>
            <circle cx="0.122" cy="0.032" r="0.03" fill="var(--n20-paw-ear,#ffb3b8)" opacity="0.5"/>
          </g>
          <g class="nl20-paw-grump">
            <path d="M -0.105 -0.05 L -0.042 -0.018 M -0.105 -0.018 L -0.042 -0.05 M 0.105 -0.05 L 0.042 -0.018 M 0.105 -0.018 L 0.042 -0.05" fill="none" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.026" stroke-linecap="round"/>
            <path d="M -0.036 0.092 Q 0 0.062 0.036 0.092" fill="none" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.022" stroke-linecap="round"/>
          </g>
        </g>`;
  }
}

function buildBurst(style: NewLine20StyleId): string {
  let out = '<g class="nl20-burst">';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    const dist = 0.36 + (i % 3) * 0.11;
    const dx = Math.cos(a) * dist;
    const dy = Math.sin(a) * dist - 0.05;
    let shape: string;
    switch (style) {
      case 'zipper':
        shape = i % 2
          ? `<rect x="-0.045" y="-0.03" width="0.09" height="0.06" rx="0.018" transform="rotate(${i * 35})" fill="${['#f6c453', '#2fa3ad', '#ef6a5b', '#ffe08a'][i % 4]}" stroke="#2a1a16" stroke-width="0.014"/>`
          : `<rect x="-0.055" y="-0.016" width="0.11" height="0.032" rx="0.014" transform="rotate(${i * 35})" fill="${['#ef6a5b', '#2fa3ad'][i % 2]}" stroke="#2a1a16" stroke-width="0.012"/>`;
        break;
      case 'brick':
        shape = `<g transform="rotate(${i * 40})"><rect x="-0.05" y="-0.03" width="0.1" height="0.06" rx="0.014" fill="${['#c96a45', '#d67b52', '#b85c3a'][i % 3]}" stroke="#3a211c" stroke-width="0.014"/><path d="M -0.03 -0.012 H 0.02" stroke="#ffe3c2" stroke-width="0.012" stroke-linecap="round" opacity="0.6"/></g>`;
        break;
      case 'dna':
        shape = `<rect x="-0.05" y="-0.018" width="0.1" height="0.036" rx="0.018" transform="rotate(${i * 45})" fill="${['#ff6b6b', '#2dd4bf', '#4f8df7', '#a06bff', '#ffd43b'][i % 5]}" stroke="#161a3a" stroke-width="0.012"/>`;
        break;
      case 'equalizer':
        shape = `<rect x="-0.02" y="-0.06" width="0.04" height="0.12" rx="0.016" fill="${['#37e6ff', '#9b7bff', '#ff5db1'][i % 3]}" stroke="#141026" stroke-width="0.012"/>`;
        break;
      case 'magnet':
        shape = i % 2
          ? `<g transform="rotate(${i * 40})"><rect x="-0.05" y="-0.026" width="0.05" height="0.052" rx="0.01" fill="#e63946" stroke="#1b1b3a" stroke-width="0.012"/><rect x="0" y="-0.026" width="0.05" height="0.052" rx="0.01" fill="#2f6fed" stroke="#1b1b3a" stroke-width="0.012"/><rect x="-0.008" y="-0.028" width="0.016" height="0.056" fill="#fff6ea"/></g>`
          : `<path d="${sparkD(0.045)}" fill="${['#ffb703', '#ffd166'][i % 2]}"/>`;
        break;
      case 'braid':
        shape = `<path d="M -0.055 0.01 C -0.03 -0.055 0.04 -0.055 0.03 0 C 0.02 0.05 -0.035 0.045 -0.02 0.005" fill="none" stroke="${['#f2c35b', '#e04848', '#d9963d'][i % 3]}" stroke-width="0.026" stroke-linecap="round"/>`;
        break;
      case 'road':
        shape = i % 2
          ? `<rect x="-0.036" y="-0.036" width="0.072" height="0.072" rx="0.02" transform="rotate(${i * 30})" fill="#ffd23f" stroke="#161a20" stroke-width="0.014"/>`
          : `<circle r="0.04" fill="${['#5b9bf0', '#fffdf6', '#ff8a3c'][i % 3]}" stroke="#161a20" stroke-width="0.014"/>`;
        break;
      case 'rope':
        shape = `<circle r="0.036" fill="none" stroke="${['#d8ae69', '#9a6b34', '#edd29c'][i % 3]}" stroke-width="0.024"/>`;
        break;
      case 'feather':
        shape = `<ellipse rx="0.05" ry="0.026" transform="rotate(${i * 45})" fill="${['#2ec4b6', '#f6c343', '#8fd16a', '#6c7bff'][i % 4]}" stroke="#0c3a3e" stroke-width="0.014"/>`;
        break;
      case 'beads':
        shape = `<circle r="0.04" fill="${['#fff3e0', '#f26d8d', '#2fb8c9', '#f6c453', '#8c6cf0'][i % 5]}" stroke="#2c2434" stroke-width="0.016"/><circle cx="-0.014" cy="-0.014" r="0.011" fill="#ffffff" opacity="0.85"/>`;
        break;
      case 'vitrage':
        shape = `<path d="M 0 -0.055 L 0.045 0 L 0 0.055 L -0.045 0 Z" transform="rotate(${i * 40})" fill="${['#e0485a', '#f6b73c', '#2fb98a', '#3f7fe0', '#8b5cf6'][i % 5]}" stroke="#1b1926" stroke-width="0.016"/>`;
        break;
      case 'magma':
        shape = `<path d="M 0 -0.05 C 0.04 -0.01 0.045 0.03 0 0.045 C -0.045 0.03 -0.04 -0.01 0 -0.05 Z" transform="rotate(${i * 40})" fill="${['#ff7a1a', '#ffd35c', '#e0440f'][i % 3]}" stroke="#160f11" stroke-width="0.014"/>`;
        break;
      case 'octopus':
        shape = i % 2
          ? `<circle r="0.042" fill="none" stroke="${['#ffe3ee', '#b07cff', '#ff8fb1'][i % 3]}" stroke-width="0.024"/>`
          : `<circle r="0.04" fill="${['#9a6cf0', '#f27ab0', '#d7c4ff'][i % 3]}" stroke="#26124d" stroke-width="0.016"/><circle cx="-0.012" cy="-0.012" r="0.011" fill="#ffffff" opacity="0.8"/>`;
        break;
      case 'film':
        shape = i % 2
          ? `<g transform="rotate(${i * 35})"><rect x="-0.05" y="-0.032" width="0.1" height="0.064" rx="0.014" fill="${['#f6b24a', '#4bb8c9', '#e8667a', '#8a78e8'][i % 4]}" stroke="#0e0c14" stroke-width="0.014"/></g>`
          : `<rect x="-0.03" y="-0.024" width="0.06" height="0.048" rx="0.012" transform="rotate(${i * 30})" fill="#f7ecd0" stroke="#0e0c14" stroke-width="0.012"/>`;
        break;
      case 'honey':
        shape = i % 2
          ? `<path d="M 0 -0.05 L 0.043 -0.025 L 0.043 0.025 L 0 0.05 L -0.043 0.025 L -0.043 -0.025 Z" fill="${['#ffd35c', '#ffb52e'][i % 2]}" stroke="#3a2308" stroke-width="0.016"/>`
          : `<path d="M 0 -0.048 C 0.036 -0.006 0.04 0.03 0 0.044 C -0.04 0.03 -0.036 -0.006 0 -0.048 Z" fill="#ffc23d" stroke="#3a2308" stroke-width="0.014"/>`;
        break;
      case 'puzzle':
        shape = `<rect x="-0.036" y="-0.036" width="0.072" height="0.072" rx="0.02" transform="rotate(${i * 42})" fill="${['#ff7a59', '#4cc9f0', '#ffd166', '#43c59e', '#9b7bff'][i % 5]}" stroke="#2a2338" stroke-width="0.016"/>`;
        break;
      case 'garland':
        shape = i % 2
          ? `<path d="${starD(0, 0, 0.05, 0.023, 5, i * 30)}" fill="${['#ffcf4a', '#ff7a86', '#3fe0c5', '#a78bfa'][i % 4]}" stroke="#16242a" stroke-width="0.012"/>`
          : `<circle r="0.038" fill="${['#ff7a86', '#ffd15c', '#3fe0c5', '#a78bfa'][i % 4]}" stroke="#16242a" stroke-width="0.014"/>`;
        break;
      case 'thermometer':
        shape = i % 2
          ? `<circle r="0.038" fill="${['#ff4d4a', '#ff8a7a'][i % 2]}" stroke="#1d2a3a" stroke-width="0.014"/><circle cx="-0.012" cy="-0.012" r="0.01" fill="#ffffff" opacity="0.75"/>`
          : `<path d="${sparkD(0.045)}" fill="${['#ffc43d', '#ffe08a'][i % 2]}"/>`;
        break;
      case 'phone':
        shape = i % 2
          ? `<circle r="0.04" fill="none" stroke="${['#e04843', '#ffb45c', '#ffd0c4'][i % 3]}" stroke-width="0.024"/>`
          : `<rect x="-0.034" y="-0.034" width="0.068" height="0.068" rx="0.02" transform="rotate(${i * 40})" fill="${['#e04843', '#ffb45c'][i % 2]}" stroke="#3a1216" stroke-width="0.014"/>`;
        break;
      case 'paws':
        shape = i % 2
          ? `<g transform="rotate(${i * 30})"><path d="M -0.055 0 Q 0 -0.045 0.04 0 L 0.08 -0.032 V 0.032 L 0.04 0 Q 0 0.045 -0.055 0 Z" fill="#ffb45c" stroke="#3f2415" stroke-width="0.014" stroke-linejoin="round"/></g>`
          : `<circle r="0.036" fill="${['#ff9f4a', '#fff1d6', '#ffd166'][i % 3]}" stroke="#3f2415" stroke-width="0.014"/>`;
        break;
    }
    out += `<g class="nl20-bp" style="--i:${i};--dx:${f(dx)};--dy:${f(dy)};--rr:${i * 47 + 30}">${shape}</g>`;
  }
  return out + '</g>';
}

/* =====================================================================================
 *  Состояние слоя и синхронизация геометрии (инкрементальная, по стилям)
 * ===================================================================================== */

interface StyleState {
  hosts: Record<string, Element>;
  anchors: Record<string, Anchored[]>;
  maps: Record<string, Map<number, Element>>;
}

const HOST_NAMES: Partial<Record<NewLine20StyleId, string[]>> = {
  zipper: ['teeth'],
  brick: ['bricksTop', 'bricksBot'],
  dna: ['rungs'],
  equalizer: ['bars'],
  magnet: ['field'],
  braid: ['ties'],
  road: ['posts'],
  rope: ['knots'],
  feather: ['barbs', 'eyes'],
  beads: ['beads'],
  vitrage: ['panes', 'roses'],
  magma: ['cracks', 'embers'],
  octopus: ['suckers'],
  film: ['frames', 'holes'],
  honey: ['cellsTop', 'cellsBot', 'drips'],
  puzzle: ['pieces', 'corners'],
  garland: ['bulbs'],
  thermometer: ['ticks'],
  paws: ['prints'],
};

const ANCHOR_NAMES: Partial<Record<NewLine20StyleId, string[]>> = {
  zipper: ['teeth'],
  brick: ['bricksTop', 'bricksBot'],
  dna: ['rungs'],
  equalizer: ['bars'],
  magnet: ['field'],
  road: ['posts'],
  feather: ['barbs', 'eyes'],
  beads: ['beads'],
  vitrage: ['panes'],
  magma: ['cracks', 'embers'],
  octopus: ['suckers'],
  film: ['frames', 'holes'],
  honey: ['cellsTop', 'cellsBot', 'drips'],
  puzzle: ['pieces'],
  garland: ['bulbs'],
  thermometer: ['ticks'],
  paws: ['prints'],
};

const MAP_NAMES: Partial<Record<NewLine20StyleId, string[]>> = {
  braid: ['ties'],
  rope: ['knots'],
  vitrage: ['roses'],
  puzzle: ['corners'],
};

function initState(style: NewLine20StyleId, layer: Element): StyleState {
  const gs: StyleState = { hosts: {}, anchors: {}, maps: {} };
  for (const name of HOST_NAMES[style] ?? []) {
    gs.hosts[name] = layer.querySelector(`[data-x="${name}"]`) as Element;
  }
  for (const name of ANCHOR_NAMES[style] ?? []) gs.anchors[name] = [];
  for (const name of MAP_NAMES[style] ?? []) gs.maps[name] = new Map();
  return gs;
}

function N(c: LayerCache, name: string): Element {
  return c.nodes.get(name) as Element;
}

function setPts(c: LayerCache, names: string[], str: string): void {
  for (const n of names) N(c, n).setAttribute('points', str);
}

/* ---------- 1. Застёжка ---------- */

function syncZipper(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  setPts(c, ['cast', 'outline'], ptsStr(pts));
  N(c, 'tapeL').setAttribute('points', ptsStr(offsetPolyline(pts, 0.063)));
  N(c, 'tapeR').setAttribute('points', ptsStr(offsetPolyline(pts, -0.063)));
  N(c, 'stL').setAttribute('points', ptsStr(offsetPolyline(pts, 0.078)));
  N(c, 'stR').setAttribute('points', ptsStr(offsetPolyline(pts, -0.078)));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.teeth, gs.hosts.teeth, ctx, ctx.L - 0.1, 0.1, { start: 0.055, step: 0.082, jitter: 0, seed: 0x2101 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.068)) return '';
    const top = i % 2 === 0;
    const y = top ? -0.046 : -0.016;
    const t = top ? 't1' : 't2';
    const fly = flyVars(p.x, p.y, mid, r, 0.22, 0.52);
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-zip-tooth" style="--i:${i};${fly}"><rect x="-0.05" y="${y}" width="0.1" height="0.062" rx="0.02" fill="var(--n20-zip-${t},#ffe08a)" stroke="var(--n20-zip-outline,#2a1a16)" stroke-width="0.022"/><path d="M -0.022 ${f(y + 0.02)} H 0.018" fill="none" stroke="#ffffff" stroke-width="0.014" stroke-linecap="round" opacity="0.65"/></g></g>`;
  });
}

/* ---------- 2. Лапки ---------- */

function syncPaws(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['trailO', 'trail'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.prints, gs.hosts.prints, ctx, ctx.L - 0.09, 0.14, { start: 0.16, step: 0.26, jitter: 0, seed: 0x9a01 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.08)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    const x = p.x + p.nx * side * 0.04;
    const y = p.y + p.ny * side * 0.04;
    const rot = p.ang + side * 11;
    const sc = 1.02 + r() * 0.14;
    const fly = flyVars(x, y, mid, r, 0.22, 0.55);
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(sc)})"><g class="nl20-paw-printg" style="--i:${i};${fly}"><g class="nl20-paw-print" style="--i:${i};animation-delay:${f(-((i * 0.41) % 2.8))}s"><path d="M 0 0.056 C -0.05 0.058 -0.066 0.02 -0.042 -0.012 C -0.024 -0.032 -0.008 -0.022 0 -0.012 C 0.008 -0.022 0.024 -0.032 0.042 -0.012 C 0.066 0.02 0.05 0.058 0 0.056 Z" fill="var(--n20-paw-pad,#ffa24d)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.022" stroke-linejoin="round"/><g fill="var(--n20-paw-toe,#ffbd66)" stroke="var(--n20-paw-outline,#3f2415)" stroke-width="0.02"><ellipse cx="-0.048" cy="-0.04" rx="0.019" ry="0.027" transform="rotate(-24 -0.048 -0.04)"/><ellipse cx="-0.017" cy="-0.062" rx="0.02" ry="0.029" transform="rotate(-8 -0.017 -0.062)"/><ellipse cx="0.017" cy="-0.062" rx="0.02" ry="0.029" transform="rotate(8 0.017 -0.062)"/><ellipse cx="0.048" cy="-0.04" rx="0.019" ry="0.027" transform="rotate(24 0.048 -0.04)"/></g><path d="M -0.024 -0.004 Q -0.026 0.024 0 0.034" fill="none" stroke="#ffffff" stroke-width="0.014" stroke-linecap="round" opacity="0.6"/></g></g></g>`;
  });
}

/* ---------- 3. Шоссе ---------- */

function syncRoad(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  setPts(c, ['cast', 'outline', 'asphalt', 'dash'], ptsStr(pts));
  N(c, 'edgeA').setAttribute('points', ptsStr(offsetPolyline(pts, 0.088)));
  N(c, 'edgeB').setAttribute('points', ptsStr(offsetPolyline(pts, -0.088)));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.posts, gs.hosts.posts, ctx, ctx.L - 0.22, 0.28, { start: 0.62, step: 0.86, jitter: 0, seed: 0x70ad }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.24)) return '';
    const px = p.x + p.nx * 0.135;
    const py = p.y + p.ny * 0.135;
    const fly = flyVars(px, py, mid, r, 0.25, 0.58);
    return `<g transform="translate(${f(px)} ${f(py)}) rotate(${f(p.ang)})"><g class="nl20-rd-post" style="--i:${i};${fly}"><rect x="-0.027" y="-0.03" width="0.054" height="0.054" rx="0.013" fill="var(--n20-rd-post,#fffdf6)" stroke="var(--n20-rd-outline,#161a20)" stroke-width="0.02"/><rect x="-0.027" y="-0.03" width="0.054" height="0.026" rx="0.01" fill="var(--n20-rd-postTop,#ff8a3c)"/><path d="M -0.012 -0.02 V -0.006" fill="none" stroke="#ffffff" stroke-width="0.012" stroke-linecap="round" opacity="0.6"/></g></g>`;
  });
}

/* ---------- 4. Кладка ---------- */

function syncBrick(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'outline', 'mortar'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  const brickMarkup = (cx: number, cy: number, ang: number, k: number, idx: number, fly: string): string =>
    `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(ang)})"><g class="nl20-brk-brick" style="--i:${idx};${fly}"><rect x="-0.1025" y="-0.043" width="0.205" height="0.086" rx="0.02" fill="var(--n20-brk-b${k})" stroke="var(--n20-brk-outline,#3a211c)" stroke-width="0.02"/><path d="M -0.08 -0.02 H 0.03" fill="none" stroke="var(--n20-brk-hi,#ffe3c2)" stroke-width="0.014" stroke-linecap="round" opacity="0.5"/></g></g>`;
  // Верхний и нижний ряды — отдельные якорные ленты со своим шагом и сдвигом на полкирпича.
  const row = (host: Element, arr: Anchored[], rowIdx: number, start: number, seed: number): void => {
    const off = rowIdx === 0 ? 0.058 : -0.058;
    syncAnchored(arr, host, ctx, ctx.L - 0.06, 0.17, { start, step: 0.235, jitter: 0, seed }, (p, r, d, i) => {
      if (d < 0.11 || nearCorner(ctx, d, 0.165)) return '';
      const cx = p.x + p.nx * off;
      const cy = p.y + p.ny * off;
      const fly = flyVars(cx, cy, mid, r, 0.25, 0.62);
      return brickMarkup(cx, cy, p.ang, (i + rowIdx) % 3, i * 2 + rowIdx, fly);
    });
  };
  row(gs.hosts.bricksTop, gs.anchors.bricksTop, 0, 0.11, 0xb21c);
  row(gs.hosts.bricksBot, gs.anchors.bricksBot, 1, 0.11 + 0.1175, 0xb21d);
}

/* ---------- 5. Канат ---------- */

function syncRope(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'outline', 'body', 'flow'], ptsStr(ctx.pts));
  setPts(c, ['w1'], ptsStr(wavyPts(ctx.S, ctx.L, 0.046, 0, 0.25, 0.035)));
  setPts(c, ['w2'], ptsStr(wavyPts(ctx.S, ctx.L, 0.046, (2 * Math.PI) / 3, 0.25, 0.035)));
  setPts(c, ['w3'], ptsStr(wavyPts(ctx.S, ctx.L, 0.046, (4 * Math.PI) / 3, 0.25, 0.035)));
  syncCorners(gs.maps.knots, ctx, gs.hosts.knots, (ci) => {
    const [x, y] = ctx.pts[ci];
    const rot = ((ci * 37) % 42) - 21;
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})"><g class="nl20-rop-knot" style="--i:${ci}"><ellipse rx="0.115" ry="0.092" fill="url(#${ctx.uid}-ropBody)" stroke="var(--n20-rop-outline,#3a2817)" stroke-width="0.05"/><path d="M -0.07 -0.026 Q -0.02 0.03 0.07 -0.02 M -0.07 0.026 Q 0 -0.035 0.065 0.03" fill="none" stroke="var(--n20-rop-dark,#9a6b34)" stroke-width="0.024" stroke-linecap="round"/><path d="M -0.06 -0.048 Q -0.015 -0.064 0.02 -0.054" fill="none" stroke="var(--n20-rop-hi,#ffe9bd)" stroke-width="0.018" stroke-linecap="round" opacity="0.55"/></g></g>`;
  });
}

/* ---------- 6. Магнит ---------- */

function syncMagnet(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  setPts(c, ['cast', 'outline', 'seam'], ptsStr(pts));
  N(c, 'red').setAttribute('points', ptsStr(offsetPolyline(pts, 0.052)));
  N(c, 'blue').setAttribute('points', ptsStr(offsetPolyline(pts, -0.052)));
  N(c, 'hiR').setAttribute('points', ptsStr(offsetPolyline(pts, 0.078)));
  N(c, 'hiB').setAttribute('points', ptsStr(offsetPolyline(pts, -0.078)));
  syncAnchored(gs.anchors.field, gs.hosts.field, ctx, ctx.L - 0.32, 0.36, { start: 0.46, step: 0.58, jitter: 0, seed: 0x3a91 }, (p, _r, d, i) => {
    if (nearCorner(ctx, d, 0.24)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    const bd = -side; // локальная +y противоположна нормали «влево»
    const c1 = bd * 0.2;
    const c2 = bd * 0.11;
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-mag-fieldwrap" style="--i:${i}"><path d="M -0.2 0 C -0.225 ${f(c1)} 0.225 ${f(c1)} 0.2 0" fill="none" stroke="var(--n20-mag-outline,#1b1b3a)" stroke-width="0.052" stroke-linecap="round" opacity="0.85"/><path d="M -0.2 0 C -0.225 ${f(c1)} 0.225 ${f(c1)} 0.2 0" fill="none" stroke="var(--n20-mag-glow,#ffb703)" stroke-width="0.026" stroke-linecap="round"/><path d="M -0.105 0 C -0.12 ${f(c2)} 0.12 ${f(c2)} 0.105 0" fill="none" stroke="var(--n20-mag-outline,#1b1b3a)" stroke-width="0.044" stroke-linecap="round" opacity="0.85"/><path d="M -0.105 0 C -0.12 ${f(c2)} 0.12 ${f(c2)} 0.105 0" fill="none" stroke="var(--n20-mag-glow,#ffb703)" stroke-width="0.022" stroke-linecap="round"/><circle cx="0" cy="${f(bd * 0.15)}" r="0.022" fill="var(--n20-mag-glow,#ffb703)" stroke="var(--n20-mag-outline,#1b1b3a)" stroke-width="0.012"/></g></g>`;
  });
}

/* ---------- 7. Эквалайзер ---------- */

function syncEqualizer(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'outline', 'base', 'flow'], ptsStr(ctx.pts));
  const pat = [0.062, 0.105, 0.048, 0.13, 0.08, 0.12, 0.055, 0.098];
  syncAnchored(gs.anchors.bars, gs.hosts.bars, ctx, ctx.L - 0.13, 0.12, { start: 0.17, step: 0.108, jitter: 0, seed: 0xe901 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.105)) return '';
    const h = Math.min(0.132, pat[i % 8] * (0.9 + r() * 0.2));
    const k = i % 3;
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-eq-bar" style="--i:${i}"><line x1="0" y1="${f(-h)}" x2="0" y2="${f(h)}" stroke="var(--n20-eq-outline,#141026)" stroke-width="0.082" stroke-linecap="round"/><line x1="0" y1="${f(-h)}" x2="0" y2="${f(h)}" stroke="var(--n20-eq-c${k})" stroke-width="0.05" stroke-linecap="round"/><line x1="0" y1="${f(-h + 0.014)}" x2="0" y2="${f(-h + 0.056)}" stroke="#ffffff" stroke-width="0.018" stroke-linecap="round" opacity="0.55"/></g></g>`;
  });
}

/* ---------- 8. Перо ---------- */

function syncFeather(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'shaftO', 'shaft', 'flow'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.barbs, gs.hosts.barbs, ctx, ctx.L - 0.02, 0.12, { start: 0.075, step: 0.082, jitter: 0, seed: 0xf307 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.105)) return '';
    const fly = flyVars(p.x, p.y, mid, r, 0.22, 0.5);
    const k = i % 3;
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-fth-barbg" style="--i:${i};${fly}"><path class="nl20-fth-barb s1" style="--droop:-28deg" d="M 0 0 Q 0.06 -0.042 0.046 -0.134" fill="none" stroke="var(--n20-fth-b${k},#2ec4b6)" stroke-width="0.022" stroke-linecap="round"/><path class="nl20-fth-barb s2" style="--droop:28deg" d="M 0 0 Q 0.06 0.042 0.046 0.134" fill="none" stroke="var(--n20-fth-b${k},#2ec4b6)" stroke-width="0.022" stroke-linecap="round"/></g></g>`;
  });
  syncAnchored(gs.anchors.eyes, gs.hosts.eyes, ctx, ctx.L - 0.2, 0.26, { start: 0.72, step: 0.95, jitter: 0, seed: 0xf3e1 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.24)) return '';
    const fly = flyVars(p.x, p.y, mid, r, 0.22, 0.5);
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-fth-eyeg" style="--i:${i};${fly}"><g class="nl20-fth-eye" style="animation-delay:${f(-i * 0.33)}s"><ellipse rx="0.086" ry="0.102" fill="url(#${ctx.uid}-fthGold)" stroke="var(--n20-fth-outline,#0c3a3e)" stroke-width="0.026"/><ellipse rx="0.058" ry="0.074" fill="url(#${ctx.uid}-fthTeal)"/><ellipse rx="0.032" ry="0.048" fill="url(#${ctx.uid}-fthBlue)"/><ellipse rx="0.014" ry="0.026" fill="var(--n20-fth-eyeC,#14123f)"/><ellipse cx="-0.02" cy="-0.045" rx="0.014" ry="0.02" fill="#ffffff" opacity="0.8"/></g></g></g>`;
  });
}

/* ---------- 9. Телефон ---------- */

function syncPhone(c: LayerCache, ctx: DrawCtx): void {
  const coil = coilPts(ctx.S, ctx.L, ctx.cornerArcs, 0.054, 0.165, 12);
  setPts(c, ['shadow', 'cordO', 'cord', 'flow'], ptsStr(coil));
}

/* ---------- 10. Термометр ---------- */

function syncThermometer(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['glow', 'cast', 'outline', 'glass', 'mercO', 'merc', 'flow'], ptsStr(ctx.pts));
  N(c, 'gloss').setAttribute('points', ptsStr(offsetPolyline(ctx.pts, 0.056)));
  syncAnchored(gs.anchors.ticks, gs.hosts.ticks, ctx, ctx.L - 0.075, 0.1, { start: 0.115, step: 0.155, jitter: 0, seed: 0x7e12 }, (p, _r, d, i) => {
    if (nearCorner(ctx, d, 0.075)) return '';
    const major = i % 4 === 0;
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><line class="nl20-trm-tick" style="--i:${i}" x1="0" y1="${major ? 0.026 : 0.044}" x2="0" y2="0.076" stroke="var(--n20-trm-tick,#23425e)" stroke-width="${major ? 0.022 : 0.015}" stroke-linecap="round"/></g>`;
  });
}

/* ---------- 11. Коса ---------- */

function syncBraid(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const p1 = wavyPinned(ctx.S, ctx.L, ctx.cornerArcs, 0.072, 0, 0.5, 0.035, 0.12);
  const p2 = wavyPinned(ctx.S, ctx.L, ctx.cornerArcs, 0.072, (2 * Math.PI) / 3, 0.5, 0.035, 0.12);
  const p3 = wavyPinned(ctx.S, ctx.L, ctx.cornerArcs, 0.072, (4 * Math.PI) / 3, 0.5, 0.035, 0.12);
  setPts(c, ['o1', 'c1', 'h1'], ptsStr(p1));
  setPts(c, ['o2', 'c2', 'h2'], ptsStr(p2));
  setPts(c, ['o3', 'c3', 'h3'], ptsStr(p3));
  N(c, 'cast').setAttribute('points', ptsStr(ctx.pts));
  syncCorners(gs.maps.ties, ctx, gs.hosts.ties, (ci) => {
    const [x, y] = ctx.pts[ci];
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl20-brd-tie" style="--i:${ci}"><circle r="0.078" fill="none" stroke="var(--n20-brd-outline,#3a2418)" stroke-width="0.06"/><circle r="0.078" fill="none" stroke="var(--n20-brd-tie,#e04848)" stroke-width="0.034"/><path d="M -0.05 -0.05 A 0.07 0.07 0 0 1 0.03 -0.062" fill="none" stroke="#ffffff" stroke-width="0.016" stroke-linecap="round" opacity="0.55"/></g></g>`;
  });
}

/* ---------- 12. Бусы ---------- */

function syncBeads(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['threadO', 'thread', 'flow'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  const pat: Array<{ r: number; k: number }> = [
    { r: 0.066, k: 0 },
    { r: 0.05, k: 1 },
    { r: 0.054, k: 0 },
    { r: 0.06, k: 3 },
    { r: 0.046, k: 2 },
    { r: 0.058, k: 0 },
    { r: 0.05, k: 4 },
  ];
  const fills = [
    `url(#${ctx.uid}-bdPearl)`,
    'var(--n20-bd-c1,#f26d8d)',
    `url(#${ctx.uid}-bdGold)`,
    'var(--n20-bd-c2,#2fb8c9)',
    'var(--n20-bd-c3,#8c6cf0)',
  ];
  syncAnchored(gs.anchors.beads, gs.hosts.beads, ctx, ctx.L - 0.115, 0.14, { start: 0.115, step: 0.155, jitter: 0, seed: 0xbd01 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.06)) return '';
    const item = pat[i % pat.length];
    const fly = flyVars(p.x, p.y, mid, r, 0.22, 0.55);
    return `<g transform="translate(${f(p.x)} ${f(p.y)})"><g class="nl20-bd-beadg" style="--i:${i};${fly}"><g class="nl20-bd-bead" style="--i:${i};animation-delay:${f(-((i * 0.37) % 2.6))}s"><circle r="${f(item.r)}" fill="${fills[item.k]}" stroke="var(--n20-bd-outline,#2c2434)" stroke-width="0.024"/><circle cx="${f(-item.r * 0.32)}" cy="${f(-item.r * 0.34)}" r="${f(item.r * 0.27)}" fill="#ffffff" opacity="0.85"/><path d="M ${f(item.r * 0.22)} ${f(item.r * 0.42)} A ${f(item.r * 0.52)} ${f(item.r * 0.52)} 0 0 1 ${f(item.r * 0.42)} ${f(item.r * 0.2)}" fill="none" stroke="#ffffff" stroke-width="0.014" stroke-linecap="round" opacity="0.5"/></g></g></g>`;
  });
}

/* ---------- 13. ДНК ---------- */

function syncDna(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const wA = wavyPts(ctx.S, ctx.L, 0.088, 0, 0.5, 0.04);
  const wB = wavyPts(ctx.S, ctx.L, 0.088, Math.PI, 0.5, 0.04);
  const a = ptsStr(wA);
  const b = ptsStr(wB);
  setPts(c, ['outA', 'strA', 'flowA'], a);
  setPts(c, ['outB', 'strB', 'flowB'], b);
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.rungs, gs.hosts.rungs, ctx, ctx.L - 0.04, 0.08, { start: 0.03125, step: 0.0625, jitter: 0, seed: 0xd0a1 }, (p, r, d, i) => {
    const off = 0.088 * Math.sin((2 * Math.PI * d) / 0.5);
    if (Math.abs(off) < 0.036) return '';
    if (nearCorner(ctx, d, 0.07)) return '';
    const ax = p.x + p.nx * off;
    const ay = p.y + p.ny * off;
    const bx = p.x - p.nx * off;
    const by = p.y - p.ny * off;
    const fly = flyVars((ax + bx) / 2, (ay + by) / 2, mid, r, 0.22, 0.55);
    return `<g class="nl20-dna-rung" style="--i:${i};${fly}"><line x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx)}" y2="${f(by)}" stroke="var(--n20-dna-outline,#161a3a)" stroke-width="0.06" stroke-linecap="round"/><line x1="${f(ax)}" y1="${f(ay)}" x2="${f(bx)}" y2="${f(by)}" stroke="var(--n20-dna-r${i % 4})" stroke-width="0.036" stroke-linecap="round"/></g>`;
  });
}

/* ---------- 14. Витраж ---------- */

function syncVitrage(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'frame', 'inner', 'flow'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.panes, gs.hosts.panes, ctx, ctx.L - 0.11, 0.17, { start: 0.12, step: 0.205, jitter: 0, seed: 0x71a9 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.155)) return '';
    const k = i % 5;
    const fly = flyVars(p.x, p.y, mid, r, 0.22, 0.56);
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-vit-pane" style="--i:${i};${fly}"><rect x="-0.0975" y="-0.09" width="0.195" height="0.18" rx="0.02" fill="var(--n20-vit-lead,#1b1926)"/><rect x="-0.082" y="-0.074" width="0.164" height="0.148" rx="0.008" fill="var(--n20-vit-a${k})"/><path d="M 0.082 -0.074 L 0.082 0.074 L -0.082 0.074 Z" fill="var(--n20-vit-b${k})"/><path d="M -0.082 -0.074 L 0.082 0.074" fill="none" stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.016"/><path d="M -0.064 -0.05 L -0.02 -0.058" fill="none" stroke="#ffffff" stroke-width="0.014" stroke-linecap="round" opacity="0.6"/></g></g>`;
  });
  syncCorners(gs.maps.roses, ctx, gs.hosts.roses, (ci) => {
    const [x, y] = ctx.pts[ci];
    let wedges = '';
    for (let k = 0; k < 4; k++) {
      wedges += `<path d="${petalD(0.088, -90 + k * 90, k * 90)}" fill="var(--n20-vit-p${k})" stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.014" stroke-linejoin="round"/>`;
    }
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl20-vit-rose" style="--i:${ci}"><circle r="0.13" fill="var(--n20-vit-lead,#1b1926)"/><circle r="0.11" fill="url(#${ctx.uid}-vitGold)"/>${wedges}<circle r="0.036" fill="var(--n20-vit-c0,#fff3d6)" stroke="var(--n20-vit-lead,#1b1926)" stroke-width="0.016"/></g></g>`;
  });
}

/* ---------- 15. Мёд ---------- */

function syncHoney(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['halo', 'cast', 'outline', 'body', 'flow'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  const L = ctx.L;
  const rHex = 0.058; // шаг сотовой решётки (1.5·rHex между рядами)
  const rDraw = 0.052; // радиус нарисованной ячейки (зазор до соседей)
  const w = Math.sqrt(3) * rHex;
  const hw2 = (Math.sqrt(3) * rDraw) / 2;
  const hh2 = rDraw / 2;
  const hexD = `M0 ${f(-rDraw)} L${f(hw2)} ${f(-hh2)} L${f(hw2)} ${f(hh2)} L0 ${f(rDraw)} L${f(-hw2)} ${f(hh2)} L${f(-hw2)} ${f(-hh2)} Z`;
  const hexMarkup = (cx: number, cy: number, ang: number, colorIdx: number, idx: number, fly: string): string =>
    `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(ang)})"><g class="nl20-hny-hexg" style="--i:${idx};${fly}"><path class="nl20-hny-cell" d="${hexD}" fill="var(--n20-hny-k${colorIdx})" stroke="var(--n20-hny-cellS,#7a4108)" stroke-width="0.02" stroke-linejoin="round"/></g></g>`;
  const hexRow = (host: Element, arr: Anchored[], rowIdx: number, start: number, seed: number): void => {
    const off = rowIdx === 0 ? 0.0435 : -0.0435;
    syncAnchored(arr, host, ctx, L - 0.06, 0.1, { start, step: w, jitter: 0, seed }, (p, r, d, i) => {
      if (d < 0.06 || nearCorner(ctx, d, 0.095)) return '';
      const cx = p.x + p.nx * off;
      const cy = p.y + p.ny * off;
      const fly = flyVars(cx, cy, mid, r, 0.22, 0.55);
      return hexMarkup(cx, cy, p.ang, (i + rowIdx) % 2, i * 2 + rowIdx, fly);
    });
  };
  hexRow(gs.hosts.cellsTop, gs.anchors.cellsTop, 0, 0.06, 0x4e11);
  hexRow(gs.hosts.cellsBot, gs.anchors.cellsBot, 1, 0.06 + w / 2, 0x4e12);
  syncAnchored(gs.anchors.drips, gs.hosts.drips, ctx, L - 0.3, 0.34, { start: 0.55, step: 0.74, jitter: 0, seed: 0xd819 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.26)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    const fly = flyVars(p.x, p.y, mid, r, 0.24, 0.56);
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-hny-dripg" style="--i:${i};${fly}"><g class="nl20-hny-drip" style="animation-delay:${f(-((i * 0.41) % 2.4))}s"><path d="M -0.03 ${f(side * 0.106)} Q -0.04 ${f(side * 0.135)} 0 ${f(side * 0.158)} Q 0.04 ${f(side * 0.135)} 0.03 ${f(side * 0.106)} Z" fill="var(--n20-hny-drip,#ffc23d)" stroke="var(--n20-hny-outline,#3a2308)" stroke-width="0.024" stroke-linejoin="round"/><ellipse cx="-0.012" cy="${f(side * 0.13)}" rx="0.009" ry="0.014" fill="#ffffff" opacity="0.65"/></g></g></g>`;
  });
}

/* ---------- 16. Пазл ---------- */

function syncPuzzle(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'rail'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.pieces, gs.hosts.pieces, ctx, ctx.L - 0.1, 0.15, { start: 0.13, step: 0.19, jitter: 0, seed: 0x92ee }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.14)) return '';
    const knob: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const path = puzzleD(0.0875, 0.085, knob);
    const k = i % 5;
    const fly = flyVars(p.x, p.y, mid, r, 0.22, 0.55);
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-pzl-pieceg" style="--i:${i};${fly}"><g class="nl20-pzl-piece" style="--i:${i};animation-delay:${f(-((i * 0.33) % 2.8))}s"><path d="${path}" fill="var(--n20-pzl-c${k})" stroke="var(--n20-pzl-outline,#2a2338)" stroke-width="0.03" stroke-linejoin="round"/><path d="M -0.058 -0.056 H -0.012" fill="none" stroke="#ffffff" stroke-width="0.018" stroke-linecap="round" opacity="0.45"/></g></g></g>`;
  });
  syncCorners(gs.maps.corners, ctx, gs.hosts.corners, (ci) => {
    const [x, y] = ctx.pts[ci];
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl20-pzl-corner" style="--i:${ci}"><circle r="0.112" fill="var(--n20-pzl-c${(ci + 2) % 5})" stroke="var(--n20-pzl-outline,#2a2338)" stroke-width="0.032"/><circle r="0.06" fill="none" stroke="var(--n20-pzl-outline,#2a2338)" stroke-width="0.022" opacity="0.55"/><path d="M 0 -0.036 l 0.014 0.028 l 0.032 0.005 l -0.023 0.023 l 0.006 0.032 l -0.029 -0.015 l -0.029 0.015 l 0.006 -0.032 l -0.023 -0.023 l 0.032 -0.005 Z" fill="#ffffff" opacity="0.75"/></g></g>`;
  });
}

/* ---------- 17. Гирлянда ---------- */

function syncGarland(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['shadow', 'wireO', 'wire', 'flow'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.bulbs, gs.hosts.bulbs, ctx, ctx.L - 0.08, 0.2, { start: 0.19, step: 0.26, jitter: 0, seed: 0x6a11 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.185)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    const k = i % 4;
    const fly = flyVars(p.x, p.y, mid, r, 0.24, 0.58);
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-grl-bulbg" style="--i:${i};${fly}"><g transform="scale(1 ${side})"><g class="nl20-grl-bulb" style="--i:${i};animation-delay:${f(-((i * 0.41) % 2.4))}s"><circle class="nl20-grl-glow" cx="0" cy="0.15" r="0.115" fill="var(--n20-grl-g${k})" opacity="0.32"/><rect x="-0.035" y="0.008" width="0.07" height="0.064" rx="0.02" fill="var(--n20-grl-sock,#6b5a4a)" stroke="var(--n20-grl-outline,#16242a)" stroke-width="0.022"/><path d="M -0.036 0.05 Q -0.088 0.086 -0.08 0.14 Q -0.064 0.208 0 0.218 Q 0.064 0.208 0.08 0.14 Q 0.088 0.086 0.036 0.05 Z" fill="url(#${ctx.uid}-grlB${k})" stroke="var(--n20-grl-outline,#16242a)" stroke-width="0.024" stroke-linejoin="round"/><ellipse cx="-0.034" cy="0.132" rx="0.018" ry="0.038" transform="rotate(16 -0.034 0.132)" fill="#ffffff" opacity="0.78"/></g></g></g></g>`;
  });
}

/* ---------- 18. Киноплёнка ---------- */

function syncFilm(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'outline', 'body', 'sheen'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.frames, gs.hosts.frames, ctx, ctx.L - 0.2, 0.25, { start: 0.27, step: 0.42, jitter: 0, seed: 0xf11a }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.21)) return '';
    const k = i % 4;
    const fly = flyVars(p.x, p.y, mid, r, 0.24, 0.56);
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-flm-frame" style="--i:${i};${fly}"><rect x="-0.15" y="-0.058" width="0.3" height="0.116" rx="0.016" fill="var(--n20-flm-f${k})" stroke="var(--n20-flm-frameS,#f6c453)" stroke-width="0.018"/><circle cx="-0.085" cy="-0.018" r="0.022" fill="var(--n20-flm-sun,#fff3cf)"/><path d="M -0.134 0.044 Q -0.07 -0.022 -0.01 0.018 Q 0.06 -0.036 0.134 0.034 L 0.134 0.05 H -0.134 Z" fill="var(--n20-flm-hill,#1d1a2a)" opacity="0.42"/><path class="nl20-flm-glint" d="M -0.118 -0.04 L 0.016 -0.048" fill="none" stroke="#ffffff" stroke-width="0.014" stroke-linecap="round" opacity="0.45"/></g></g>`;
  });
  syncAnchored(gs.anchors.holes, gs.hosts.holes, ctx, ctx.L - 0.055, 0.085, { start: 0.05, step: 0.095, jitter: 0, seed: 0xf101 }, (p, _r, d, i) => {
    if (nearCorner(ctx, d, 0.078)) return '';
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl20-flm-hole" style="--i:${i}"><rect x="-0.024" y="-0.098" width="0.048" height="0.038" rx="0.012" fill="var(--n20-flm-hole,#f7ecd0)"/><rect x="-0.024" y="0.06" width="0.048" height="0.038" rx="0.012" fill="var(--n20-flm-hole,#f7ecd0)"/></g></g>`;
  });
}

/* ---------- 19. Осьминог ---------- */

function syncOctopus(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  setPts(c, ['cast', 'outline', 'back'], ptsStr(pts));
  N(c, 'belly').setAttribute('points', ptsStr(offsetPolyline(pts, -0.062)));
  N(c, 'hi').setAttribute('points', ptsStr(offsetPolyline(pts, 0.062)));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.anchors.suckers, gs.hosts.suckers, ctx, ctx.L - 0.14, 0.17, { start: 0.135, step: 0.15, jitter: 0, seed: 0x0c70 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.095)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    const sx = p.x + p.nx * side * 0.105;
    const sy = p.y + p.ny * side * 0.105;
    const fly = flyVars(sx, sy, mid, r, 0.22, 0.55);
    return `<g transform="translate(${f(sx)} ${f(sy)})"><g class="nl20-oct-suckg" style="--i:${i};${fly}"><g class="nl20-oct-suck" style="--i:${i};animation-delay:${f(-((i * 0.29) % 2.4))}s"><circle r="0.043" fill="var(--n20-oct-outline,#26124d)"/><circle r="0.031" fill="var(--n20-oct-suck1,#ffe3ee)"/><circle r="0.016" fill="var(--n20-oct-suck2,#ff8fb1)"/></g></g></g>`;
  });
}

/* ---------- 20. Магма ---------- */

function syncMagma(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  setPts(c, ['halo', 'cast', 'outline', 'coreO', 'core', 'hot'], ptsStr(pts));
  N(c, 'crustTop').setAttribute('points', ptsStr(offsetPolyline(pts, 0.055)));
  N(c, 'crustBot').setAttribute('points', ptsStr(offsetPolyline(pts, -0.055)));
  N(c, 'crustHi').setAttribute('points', ptsStr(offsetPolyline(pts, 0.1)));
  syncAnchored(gs.anchors.cracks, gs.hosts.cracks, ctx, ctx.L - 0.12, 0.2, { start: 0.22, step: 0.31, jitter: 0, seed: 0xc4a1 }, (p, _r, d, i) => {
    if (nearCorner(ctx, d, 0.14)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    const dPath = `M 0 ${f(side * 0.03)} l 0.036 ${f(side * 0.022)} l -0.014 ${f(side * 0.026)} l 0.032 ${f(side * 0.02)} M 0.018 ${f(side * 0.046)} l 0.028 ${f(-side * 0.004)}`;
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><path class="nl20-mgm-crack" style="--i:${i};animation-delay:${f(-((i * 0.43) % 2.4))}s" d="${dPath}" fill="none" stroke="var(--n20-mgm-crackC,#ffb03a)" stroke-width="0.024" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  });
  syncAnchored(gs.anchors.embers, gs.hosts.embers, ctx, ctx.L - 0.15, 0.18, { start: 0.3, step: 0.43, jitter: 0.06, seed: 0xe3b0 }, (p, r, _d, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const dist = 0.125 + r() * 0.02;
    const ex = p.x + p.nx * side * dist;
    const ey = p.y + p.ny * side * dist;
    const R = 0.02 + r() * 0.016;
    const rise = -(0.1 + r() * 0.06);
    return `<g transform="translate(${f(ex)} ${f(ey)})"><g class="nl20-mgm-ember" style="--i:${i};--tx:${f(p.nx * side * 0.03)};--ty:${f(rise)}"><path d="${sparkD(R)}" fill="var(--n20-mgm-emberC,#ffd35c)"/></g></g>`;
  });
}

function syncGeom(c: LayerCache, ctx: DrawCtx): void {
  switch (c.style) {
    case 'zipper':
      syncZipper(c, ctx);
      break;
    case 'paws':
      syncPaws(c, ctx);
      break;
    case 'road':
      syncRoad(c, ctx);
      break;
    case 'brick':
      syncBrick(c, ctx);
      break;
    case 'rope':
      syncRope(c, ctx);
      break;
    case 'magnet':
      syncMagnet(c, ctx);
      break;
    case 'equalizer':
      syncEqualizer(c, ctx);
      break;
    case 'feather':
      syncFeather(c, ctx);
      break;
    case 'phone':
      syncPhone(c, ctx);
      break;
    case 'thermometer':
      syncThermometer(c, ctx);
      break;
    case 'braid':
      syncBraid(c, ctx);
      break;
    case 'beads':
      syncBeads(c, ctx);
      break;
    case 'dna':
      syncDna(c, ctx);
      break;
    case 'vitrage':
      syncVitrage(c, ctx);
      break;
    case 'honey':
      syncHoney(c, ctx);
      break;
    case 'garland':
      syncGarland(c, ctx);
      break;
    case 'film':
      syncFilm(c, ctx);
      break;
    case 'puzzle':
      syncPuzzle(c, ctx);
      break;
    case 'octopus':
      syncOctopus(c, ctx);
      break;
    case 'magma':
      syncMagma(c, ctx);
      break;
  }
  c.start.setAttribute('transform', `translate(${f(ctx.start[0])} ${f(ctx.start[1])})`);
  const rot = HANDLE_ROTATES[c.style];
  c.handle.setAttribute('transform', `translate(${f(ctx.tip[0])} ${f(ctx.tip[1])})${rot ? ` rotate(${f(ctx.tipAng)})` : ''}`);
}

/** Ручка поворачивается по направлению линии (бегунок, мастерок, магнит, знак). */
const HANDLE_ROTATES: Record<NewLine20StyleId, boolean> = {
  zipper: true,
  brick: true,
  dna: false,
  equalizer: false,
  magnet: true,
  braid: false,
  road: true,
  rope: false,
  feather: false,
  beads: false,
  vitrage: false,
  magma: false,
  octopus: false,
  film: false,
  honey: false,
  puzzle: false,
  garland: false,
  thermometer: false,
  phone: false,
  paws: false,
};

/* =====================================================================================
 *  Слои, кэш и публичный API
 * ===================================================================================== */

interface LayerCache {
  style: NewLine20StyleId;
  uid: string;
  layer: SVGGElement;
  geom: SVGGElement;
  handle: SVGGElement;
  start: SVGGElement;
  nodes: Map<string, Element>;
  gs: StyleState;
  pts: Pt[];
  sig: string;
  n: number;
}

const cache = new WeakMap<SVGSVGElement, LayerCache>();
let uidSeq = 0;
const BUILTINS = ['.line-group', '#segmentsLayer', '#tipHandle'];

function hideBuiltins(svgEl: SVGSVGElement): void {
  for (const sel of BUILTINS) {
    const node = svgEl.querySelector(sel) as SVGElement | null;
    if (node && node.style.display !== 'none') node.style.display = 'none';
  }
}

function restoreBuiltins(svgEl: SVGSVGElement): void {
  for (const sel of BUILTINS) {
    const node = svgEl.querySelector(sel) as SVGElement | null;
    if (node) node.style.display = '';
  }
}

function createLayer(svgEl: SVGSVGElement, style: NewLine20StyleId): LayerCache {
  uidSeq += 1;
  const uid = `nl20n${uidSeq}`;
  const n0 = svgEl.viewBox?.baseVal?.width || 6;
  const layer = document.createElementNS(SVG_NS, 'g') as SVGGElement;
  layer.setAttribute('class', 'nl20-layer');
  layer.setAttribute('data-nl20-style', style);
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML =
    `${buildDefs(style, uid)}` +
    `<g class="nl20-geom">${buildGeom(style, uid)}<g class="nl20-start">${buildStart(style, uid)}</g></g>` +
    `<g class="nl20-fx"><g class="nl20-handle"><g class="nl20-handle-art">${buildHandle(style, uid)}</g>${buildBurst(style)}</g></g>`;
  svgEl.appendChild(layer);
  const nodes = new Map<string, Element>();
  layer.querySelectorAll('[data-x]').forEach((node) => nodes.set(node.getAttribute('data-x') as string, node));
  const gs = initState(style, layer);
  return {
    style,
    uid,
    layer,
    geom: layer.querySelector('.nl20-geom') as SVGGElement,
    handle: layer.querySelector('.nl20-handle') as SVGGElement,
    start: layer.querySelector('.nl20-start') as SVGGElement,
    nodes,
    gs,
    pts: [],
    sig: '',
    n: n0,
  };
}

/**
 * Рисует / обновляет линию нового (третьего поколения) стиля в уже существующем
 * SVG разреза (`svg.cut-layer`). Вызывать в `renderLine()` для стилей из `NewLine20StyleId`.
 * Встроенные `.line-group`, `#segmentsLayer`, `#tipHandle` скрываются, `.markers` не трогаются.
 * Состояние (normal/invalid/success) задаётся через классы `invalid`/`success` на `svgEl`.
 */
export function renderNewLine20(
  svgEl: SVGSVGElement,
  style: NewLine20StyleId,
  path: Array<[number, number]>,
  opts: NewLine20RenderOptions,
): void {
  if (!svgEl) return;
  if (!isNewLine20Style(style)) {
    clearNewLine20(svgEl);
    return;
  }

  hideBuiltins(svgEl);
  if (svgEl.dataset.newLine20 !== style) svgEl.dataset.newLine20 = style;

  const solved = Boolean(opts?.solved);
  const invalid = !solved && Boolean(opts?.invalid);
  const drawing = !solved && !invalid && Boolean(opts?.drawing);
  const state: LineState = solved ? 'success' : invalid ? 'invalid' : 'normal';
  svgEl.classList.toggle('success', solved);
  svgEl.classList.toggle('invalid', invalid);

  let c = cache.get(svgEl);
  if (c && (c.style !== style || c.layer.parentNode !== svgEl)) {
    c.layer.remove();
    cache.delete(svgEl);
    c = undefined;
  }
  if (!c) {
    c = createLayer(svgEl, style);
    cache.set(svgEl, c);
  }

  const layer = c.layer;
  if (layer.classList.contains('is-drawing') !== drawing) layer.classList.toggle('is-drawing', drawing);

  const pts = cleanPath(path);
  if (pts.length < 2) {
    // Храним последнюю точку, а не пустой массив: тогда при старте новой линии
    // с другой засечки commonPrefix = 0/1 → stableArc = 0 и весь старый декор
    // (панели, плитки, молнии и т. п.) сбрасывается, не оставаясь на прежнем месте.
    c.pts = pts;
    c.sig = '';
    if (layer.style.display !== 'none') layer.style.display = 'none';
    return;
  }
  if (layer.style.display === 'none') layer.style.display = '';

  const nView = svgEl.viewBox?.baseVal?.width || 0;
  let maxCoord = 0;
  for (const p of pts) maxCoord = Math.max(maxCoord, p[0], p[1]);
  const n = Math.max(nView > 0 ? nView : 1, maxCoord);
  let sig = `${f(n)}|${state}|`;
  for (const p of pts) sig += `${f(p[0])},${f(p[1])};`;
  if (sig === c.sig) return;
  c.sig = sig;

  const ctx = makeCtx(c.uid, n, pts, state, c.pts);
  c.n = n;
  syncGeom(c, ctx);
  c.pts = pts;
}

/**
 * Полностью убирает слой стиля третьей волны и возвращает встроенным элементам линии
 * исходное управление (вызывать при переключении на встроенный/старый стиль).
 */
export function clearNewLine20(svgEl: SVGSVGElement): void {
  if (!svgEl) return;
  if (!cache.has(svgEl) && svgEl.dataset.newLine20 === undefined) return;
  const c = cache.get(svgEl);
  if (c && c.layer.parentNode === svgEl) c.layer.remove();
  cache.delete(svgEl);
  delete svgEl.dataset.newLine20;
  svgEl.classList.remove('success', 'invalid');
  restoreBuiltins(svgEl);
}
