// =====================================================================================
// «Пополам» — 10 новых стилей линии разреза (вторая волна):
//   laser   — Лазер        rainbow — Радуга      aurora — Сияние     vine — Лоза
//   soap    — Пузырь       crystal — Кристалл    candy  — Карамель   piano — Пианино
//   metro   — Метро        circuit — Микросхема
//
// Изолированный модуль по образцу `src/game/lines-extra.ts`: рисует свою линию в слое
// `.new-line-layer` внутри существующего SVG разреза (`svg.cut-layer`), не трогая `.markers`.
//
// Производительность:
//  * НИ ОДНОГО SVG-фильтра (feGaussianBlur/feDropShadow) и ни одного CSS filter — свечение,
//    тени и «стекло» собраны слоями полупрозрачных обводок, градиентами и CSS-переменными;
//  * геометрия обновляется ИНКРЕМЕНТАЛЬНО: при шаге пути пересобираются только изменившиеся
//    элементы (декорации привязаны к длине дуги и индексу, узлы переиспользуются);
//  * бесконечные CSS-анимации висят только на постоянных узлах (не пересоздаются при шаге);
//  * CSS анимирует только transform / opacity / stroke-dashoffset;
//  * все цвета вынесены в CSS-переменные `--nl-<стиль>-*`, чтобы состояние invalid меняло
//    палитру без перерисовки геометрии.
// =====================================================================================

export type NewLineStyleId =
  | 'laser'
  | 'rainbow'
  | 'aurora'
  | 'vine'
  | 'soap'
  | 'crystal'
  | 'candy'
  | 'piano'
  | 'metro'
  | 'circuit';

export interface NewLineRenderOptions {
  solved: boolean;
  invalid: boolean;
  /** Пользователь ведёт палец/мышь по полю (линия ещё рисуется). Ускоряет «живые» анимации. */
  drawing?: boolean;
}

export interface NewLineStyleMeta {
  name: string;
  short: string;
  hint: string;
  /** Акцентный цвет для карточек/иконок выбора стиля. */
  accent: string;
  /** Видимая полуширина линии в единицах клетки (для зазора от кубиков). */
  halfWidth: number;
}

export const NEW_LINE_STYLE_IDS: readonly NewLineStyleId[] = [
  'laser',
  'rainbow',
  'aurora',
  'vine',
  'soap',
  'crystal',
  'candy',
  'piano',
  'metro',
  'circuit',
];

export const NEW_LINE_STYLE_META: Record<NewLineStyleId, NewLineStyleMeta> = {
  laser: {
    name: 'Лазер',
    short: 'Лазер',
    hint: 'Алый луч с раскалённой сердцевиной, бегущими импульсами и прицелом-ручкой',
    accent: '#ff2d55',
    halfWidth: 0.15,
  },
  rainbow: {
    name: 'Радуга',
    short: 'Радуга',
    hint: 'Семицветная лента с улыбчивым облачком на конце',
    accent: '#ff8a3c',
    halfWidth: 0.12,
  },
  aurora: {
    name: 'Сияние',
    short: 'Сияние',
    hint: 'Волнистая лента северного сияния: изумруд, бирюза и сирень, звёзды и месяц',
    accent: '#3ed6c4',
    halfWidth: 0.15,
  },
  vine: {
    name: 'Лоза',
    short: 'Лоза',
    hint: 'Живая зелёная лоза с листочками и цветком-ручкой',
    accent: '#3fb65a',
    halfWidth: 0.17,
  },
  soap: {
    name: 'Пузырь',
    short: 'Пузырь',
    hint: 'Радужная мыльная плёнка с бликами, парящими пузырьками и большим пузырём',
    accent: '#ff86cf',
    halfWidth: 0.16,
  },
  crystal: {
    name: 'Кристалл',
    short: 'Кристалл',
    hint: 'Гранёная ледяная нить с искрами и кристаллом-ручкой',
    accent: '#4aa8ff',
    halfWidth: 0.14,
  },
  candy: {
    name: 'Карамель',
    short: 'Карамель',
    hint: 'Полосатая мятная карамель с сахарными искорками и леденцом на палочке',
    accent: '#ee4258',
    halfWidth: 0.13,
  },
  piano: {
    name: 'Пианино',
    short: 'Пианино',
    hint: 'Клавиатура рояля: белые и чёрные клавиши, а ручка — золотая нотка',
    accent: '#f5a623',
    halfWidth: 0.13,
  },
  metro: {
    name: 'Метро',
    short: 'Метро',
    hint: 'Оранжевая линия метро со станциями-кольцами и вагоном поезда впереди',
    accent: '#ff7a1f',
    halfWidth: 0.12,
  },
  circuit: {
    name: 'Микросхема',
    short: 'Микросхема',
    hint: 'Золотая дорожка печатной платы с контактными площадками и чипом-ручкой',
    accent: '#ffd35c',
    halfWidth: 0.12,
  },
};

export function isNewLineStyle(id: string): id is NewLineStyleId {
  return (NEW_LINE_STYLE_IDS as readonly string[]).includes(id);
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
      // k → 0 при развороте на 180°: чтобы не получить NaN/бесконечность, просто смещаем
      // точку по нормали текущего сегмента (стык двух параллельных ветвей).
      if (k < 0.25) out.push([s.a[0] + nx * dist, s.a[1] + ny * dist]);
      else out.push([s.a[0] + ((nx + px) / k) * dist, s.a[1] + ((ny + py) / k) * dist]);
    }
    if (i === S.length - 1) out.push([s.b[0] + nx * dist, s.b[1] + ny * dist]);
  }
  return out;
}

/** Волна вдоль пути: смещение по нормали amp·sin(2πs/λ + phase). При λ = 0.5 волна проходит
 *  через нули в целых координатах, поэтому на углах сетки линия остаётся непрерывной. */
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

function sparkD(R: number): string {
  const k = R * 0.17;
  return `M0 ${f(-R)} Q${f(k)} ${f(-k)} ${f(R)} 0 Q${f(k)} ${f(k)} 0 ${f(R)} Q${f(-k)} ${f(k)} ${f(-R)} 0 Q${f(-k)} ${f(-k)} 0 ${f(-R)} Z`;
}

function spiralD(cx: number, cy: number, rMax: number, turns: number, steps = 64): string {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = rMax * Math.pow(t, 0.88);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return polyD(pts);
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
  // Первый рендер (prev пуст): считаем, что весь путь новый, иначе декор на изломах
  // (кольца, площадки, ромбики) не появился бы при вызове renderNewLine сразу с целым путём.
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
  // Отрезаем всё, что правее неизменной части пути ИЛИ правее текущего предела: так состав
  // декораций после отката/ведения всегда совпадает со свежим рендером того же пути.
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

/** Синхронизация элементов на вершинах-изломах. */
function syncCorners(map: Map<number, Element>, ctx: DrawCtx, host: Element, make: (ci: number) => string): void {
  const ok = (ctx.pref >= ctx.pts.length ? ctx.pts.length : ctx.pref) - 1;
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

/* =====================================================================================
 *  DEFS: градиенты (без фильтров; цвета — через CSS-переменные для состояния invalid)
 * ===================================================================================== */

function buildDefs(style: NewLineStyleId, u: string): string {
  switch (style) {
    case 'laser':
      return `<defs>
        <linearGradient id="${u}-lasBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-las-c1,#ffb45c)"/><stop offset="0.5" style="stop-color:var(--nl-las-c2,#ff2d55)"/><stop offset="1" style="stop-color:var(--nl-las-c3,#c9184a)"/>
        </linearGradient>
        <radialGradient id="${u}-lasOrb" cx="0.38" cy="0.34" r="0.82">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.38" style="stop-color:var(--nl-las-orb1,#ffd6c8)"/><stop offset="0.78" style="stop-color:var(--nl-las-c2,#ff2d55)"/><stop offset="1" style="stop-color:var(--nl-las-c3,#7d0e2a)"/>
        </radialGradient>
        <radialGradient id="${u}-lasHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--nl-las-h2,#ff5a3c);stop-opacity:0.55"/><stop offset="0.55" style="stop-color:var(--nl-las-h1,#ff2450);stop-opacity:0.24"/><stop offset="1" style="stop-color:var(--nl-las-h1,#ff2450);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'rainbow':
      return `<defs>
        <linearGradient id="${u}-rnbCloud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--nl-rnb-cloud0,#ffffff)"/><stop offset="1" style="stop-color:var(--nl-rnb-cloud1,#dbe8fb)"/>
        </linearGradient>
      </defs>`;
    case 'aurora':
      return `<defs>
        <linearGradient id="${u}-auBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-au-c1,#74f7c4)"/><stop offset="0.38" style="stop-color:var(--nl-au-c2,#36cfd6)"/><stop offset="0.7" style="stop-color:var(--nl-au-c3,#6aa8ff)"/><stop offset="1" style="stop-color:var(--nl-au-c4,#9b7bff)"/>
        </linearGradient>
        <radialGradient id="${u}-auHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--nl-au-glow,#7dffd2);stop-opacity:0.6"/><stop offset="0.55" style="stop-color:var(--nl-au-glow,#7dffd2);stop-opacity:0.24"/><stop offset="1" style="stop-color:var(--nl-au-glow,#7dffd2);stop-opacity:0"/>
        </radialGradient>
        <linearGradient id="${u}-auStar" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stop-color="#fffef0"/><stop offset="0.55" style="stop-color:var(--nl-au-s1,#c9ffe9)"/><stop offset="1" style="stop-color:var(--nl-au-s2,#9fe6ff)"/>
        </linearGradient>
      </defs>`;
    case 'vine':
      return `<defs>
        <linearGradient id="${u}-vinStem" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-vin-s1,#8fe070)"/><stop offset="0.5" style="stop-color:var(--nl-vin-s2,#3aa856)"/><stop offset="1" style="stop-color:var(--nl-vin-s3,#1f7c45)"/>
        </linearGradient>
        <linearGradient id="${u}-vinPetal" gradientUnits="userSpaceOnUse" x1="0" y1="-0.21" x2="0" y2="0.05">
          <stop offset="0" style="stop-color:var(--nl-vin-p1,#fff8e6)"/><stop offset="0.55" style="stop-color:var(--nl-vin-p2,#ffd28c)"/><stop offset="1" style="stop-color:var(--nl-vin-p3,#ff9d6b)"/>
        </linearGradient>
        <radialGradient id="${u}-vinCore" cx="0.4" cy="0.34" r="0.8">
          <stop offset="0" style="stop-color:var(--nl-vin-c1,#fff4a8)"/><stop offset="0.6" style="stop-color:var(--nl-vin-c2,#ffb52e)"/><stop offset="1" style="stop-color:var(--nl-vin-c3,#d9741a)"/>
        </radialGradient>
      </defs>`;
    case 'soap':
      return `<defs>
        <linearGradient id="${u}-soFilm" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-so-c1,#4ad8f4)"/><stop offset="0.26" style="stop-color:var(--nl-so-c2,#ff8ad4)"/><stop offset="0.5" style="stop-color:var(--nl-so-c3,#ffe477)"/><stop offset="0.74" style="stop-color:var(--nl-so-c4,#a592ff)"/><stop offset="1" style="stop-color:var(--nl-so-c1,#4ad8f4)"/>
        </linearGradient>
        <linearGradient id="${u}-soIri" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.5" style="stop-color:var(--nl-so-c2,#ff8ad4)"/><stop offset="1" stop-color="#ffffff"/>
        </linearGradient>
        <radialGradient id="${u}-soBubble" cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" style="stop-color:#ffffff;stop-opacity:0.96"/><stop offset="0.34" style="stop-color:var(--nl-so-b1,#c4f2ff);stop-opacity:0.82"/><stop offset="0.66" style="stop-color:var(--nl-so-b2,#ffb9ec);stop-opacity:0.6"/><stop offset="0.86" style="stop-color:var(--nl-so-b3,#bcaaff);stop-opacity:0.62"/><stop offset="1" style="stop-color:var(--nl-so-b4,#7fdcff);stop-opacity:0.72"/>
        </radialGradient>
        <radialGradient id="${u}-soHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--nl-so-c2,#ff8ad4);stop-opacity:0.42"/><stop offset="0.6" style="stop-color:var(--nl-so-c1,#4ad8f4);stop-opacity:0.2"/><stop offset="1" style="stop-color:var(--nl-so-c1,#4ad8f4);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'crystal':
      return `<defs>
        <linearGradient id="${u}-crBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-cr-c1,#e4f6ff)"/><stop offset="0.5" style="stop-color:var(--nl-cr-c2,#86cbff)"/><stop offset="1" style="stop-color:var(--nl-cr-c3,#3f95ea)"/>
        </linearGradient>
        <radialGradient id="${u}-crGlow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--nl-cr-c2,#86cbff);stop-opacity:0.55"/><stop offset="0.6" style="stop-color:var(--nl-cr-c2,#86cbff);stop-opacity:0.2"/><stop offset="1" style="stop-color:var(--nl-cr-c2,#86cbff);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'candy':
      return `<defs></defs>`;
    case 'piano':
      return `<defs>
        <linearGradient id="${u}-piaKeys" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-pia-k0,#fffef8)"/><stop offset="0.55" style="stop-color:var(--nl-pia-k1,#f2ead7)"/><stop offset="1" style="stop-color:var(--nl-pia-k2,#fffdf5)"/>
        </linearGradient>
        <linearGradient id="${u}-piaGold" gradientUnits="userSpaceOnUse" x1="-0.14" y1="-0.18" x2="0.14" y2="0.14">
          <stop offset="0" style="stop-color:var(--nl-pia-g1,#fff0a0)"/><stop offset="0.5" style="stop-color:var(--nl-pia-g2,#f8ac2c)"/><stop offset="1" style="stop-color:var(--nl-pia-g3,#e0861a)"/>
        </linearGradient>
      </defs>`;
    case 'metro':
      return `<defs>
        <linearGradient id="${u}-metLine" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-met-c1,#ffc04d)"/><stop offset="0.5" style="stop-color:var(--nl-met-c2,#ff7f1f)"/><stop offset="1" style="stop-color:var(--nl-met-c3,#f25a18)"/>
        </linearGradient>
        <linearGradient id="${u}-metCar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--nl-met-car0,#fbfdff)"/><stop offset="0.55" style="stop-color:var(--nl-met-car1,#d6e1ec)"/><stop offset="1" style="stop-color:var(--nl-met-car2,#b2c2d4)"/>
        </linearGradient>
        <radialGradient id="${u}-metLamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--nl-met-lampC,#fff3a6);stop-opacity:0.85"/><stop offset="0.5" style="stop-color:var(--nl-met-lampC,#fff3a6);stop-opacity:0.32"/><stop offset="1" style="stop-color:var(--nl-met-lampC,#fff3a6);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'circuit':
      return `<defs>
        <linearGradient id="${u}-pcbGold" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--nl-pcb-g1,#ffe98c)"/><stop offset="0.36" style="stop-color:var(--nl-pcb-g2,#f4b740)"/><stop offset="0.7" style="stop-color:var(--nl-pcb-g3,#ffd35c)"/><stop offset="1" style="stop-color:var(--nl-pcb-g4,#d98a24)"/>
        </linearGradient>
        <linearGradient id="${u}-pcbChip" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--nl-pcb-chip0,#3d4f4b)"/><stop offset="0.5" style="stop-color:var(--nl-pcb-chip1,#1d2b28)"/><stop offset="1" style="stop-color:var(--nl-pcb-chip2,#111a18)"/>
        </linearGradient>
        <radialGradient id="${u}-pcbLed" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--nl-pcb-led,#ffb347);stop-opacity:0.85"/><stop offset="0.5" style="stop-color:var(--nl-pcb-led,#ffb347);stop-opacity:0.3"/><stop offset="1" style="stop-color:var(--nl-pcb-led,#ffb347);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
  }
}

/* =====================================================================================
 *  Разметка слоёв по стилям (создаётся один раз при создании слоя)
 * ===================================================================================== */

const LINE = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';

function buildGeom(style: NewLineStyleId, u: string): string {
  switch (style) {
    case 'laser':
      return `
        <polyline data-x="h1" ${LINE} stroke="var(--nl-las-h1,#ff2450)" stroke-width="0.3" opacity="0.15"/>
        <polyline data-x="h2" ${LINE} stroke="var(--nl-las-h2,#ff5a3c)" stroke-width="0.2" opacity="0.34"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-lasBody)" stroke-width="0.122"/>
        <polyline data-x="core" ${LINE} stroke="var(--nl-las-core,#fff1ec)" stroke-width="0.06"/>
        <polyline data-x="flow" class="nl-las-flow" ${LINE} stroke="var(--nl-las-flowC,#ffffff)" stroke-width="0.05" stroke-dasharray="0.26 0.62" opacity="0.95"/>`;
    case 'rainbow':
      return `
        <g data-x="stars"></g>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-rnb-outline,#22305a)" stroke-width="0.226"/>
        <polyline data-x="rim" ${LINE} stroke="var(--nl-rnb-rim,#fffaf0)" stroke-width="0.2"/>
        <polyline data-x="b1" ${LINE} stroke="var(--nl-rnb-r,#ff4d5a)" stroke-width="0.176"/>
        <polyline data-x="b2" ${LINE} stroke="var(--nl-rnb-o,#ff9a3c)" stroke-width="0.142"/>
        <polyline data-x="b3" ${LINE} stroke="var(--nl-rnb-y,#ffd93b)" stroke-width="0.108"/>
        <polyline data-x="b4" ${LINE} stroke="var(--nl-rnb-g,#3ecf6e)" stroke-width="0.076"/>
        <polyline data-x="b5" ${LINE} stroke="var(--nl-rnb-b,#2f8fff)" stroke-width="0.046"/>
        <polyline data-x="shine" class="nl-rnb-shine" ${LINE} stroke="#ffffff" stroke-width="0.02" stroke-dasharray="0.2 0.42" opacity="0.85"/>`;
    case 'aurora':
      return `
        <g data-x="stars"></g>
        <polyline data-x="glow" ${LINE} stroke="var(--nl-au-glowL,#5ef0c8)" stroke-width="0.276" opacity="0.13"/>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-au-outline,#122a44)" stroke-width="0.21" opacity="0.92"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-auBody)" stroke-width="0.184" opacity="0.96"/>
        <polyline data-x="f1" class="nl-au-fold f1" ${LINE} stroke="var(--nl-au-f1,#d6fff0)" stroke-width="0.05" stroke-dasharray="0.42 0.3" opacity="0.9"/>
        <polyline data-x="f2" class="nl-au-fold f2" ${LINE} stroke="var(--nl-au-f2,#b9a4ff)" stroke-width="0.038" stroke-dasharray="0.16 0.46" opacity="0.9"/>`;
    case 'vine':
      return `
        <polyline data-x="stemO" ${LINE} stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.108"/>
        <polyline data-x="stem" ${LINE} stroke="url(#${u}-vinStem)" stroke-width="0.07"/>
        <polyline data-x="stemHi" class="nl-vin-hi" ${LINE} stroke="var(--nl-vin-hi,#c8f59a)" stroke-width="0.02" stroke-dasharray="0.16 0.12" opacity="0.8"/>
        <g data-x="leaves"></g>`;
    case 'soap':
      return `
        <g data-x="bubbles"></g>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-so-outline,#232a72)" stroke-width="0.226"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-soFilm)" stroke-width="0.19" opacity="0.96"/>
        <polyline data-x="sheen" ${LINE} stroke="var(--nl-so-sheen,#ffffff)" stroke-width="0.046" opacity="0.5"/>
        <polyline data-x="rim" class="nl-so-rim" ${LINE} stroke="#ffffff" stroke-width="0.026" stroke-dasharray="0.26 0.16" opacity="0.88"/>
        <polyline data-x="irid" class="nl-so-iri" ${LINE} stroke="url(#${u}-soIri)" stroke-width="0.072" stroke-dasharray="0.16 0.34" opacity="0.8"/>`;
    case 'crystal':
      return `
        <polyline data-x="shadow" transform="translate(0 0.042)" ${LINE} stroke="var(--nl-cr-shadow,rgba(8,24,60,0.24))" stroke-width="0.2"/>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-cr-outline,#0e2a55)" stroke-width="0.206"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-crBody)" stroke-width="0.168"/>
        <g data-x="facets"></g>
        <polyline data-x="shine" class="nl-cr-shine" ${LINE} stroke="#ffffff" stroke-width="0.028" stroke-dasharray="0.22 0.5" opacity="0.9"/>
        <g data-x="sparks"></g>
        <g data-x="studs"></g>`;
    case 'candy':
      return `
        <polyline data-x="cast" transform="translate(0 0.045)" ${LINE} stroke="var(--nl-cnd-shadow,rgba(60,18,24,0.24))" stroke-width="0.186"/>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-cnd-outline,#4a1a24)" stroke-width="0.214"/>
        <polyline data-x="body" ${LINE} stroke="var(--nl-cnd-body,#fff6ea)" stroke-width="0.172"/>
        <polyline data-x="stripes" class="nl-cnd-stripes" fill="none" stroke="var(--nl-cnd-red,#ee4258)" stroke-width="0.172" stroke-dasharray="0.066 0.102"/>
        <polyline data-x="shade" ${LINE} stroke="var(--nl-cnd-shade,#b3344a)" stroke-width="0.026" opacity="0.32"/>
        <polyline data-x="gloss" class="nl-cnd-gloss" ${LINE} stroke="var(--nl-cnd-gloss,#ffffff)" stroke-width="0.032" opacity="0.8" stroke-dasharray="0.3 0.02"/>
        <g data-x="sugar"></g>`;
    case 'piano':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--nl-pia-shadow,rgba(10,10,20,0.22))" stroke-width="0.19"/>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-pia-outline,#15151c)" stroke-width="0.208"/>
        <polyline data-x="keys" ${LINE} stroke="url(#${u}-piaKeys)" stroke-width="0.164"/>
        <g data-x="seps"></g>
        <g data-x="blacks"></g>
        <polyline data-x="rim" ${LINE} stroke="var(--nl-pia-rimHi,#ffffff)" stroke-width="0.018" opacity="0.55"/>`;
    case 'metro':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--nl-met-shadow,rgba(12,18,40,0.22))" stroke-width="0.188"/>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.208"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-metLine)" stroke-width="0.152"/>
        <polyline data-x="hi" class="nl-met-hi" ${LINE} stroke="var(--nl-met-hiC,#ffe0a8)" stroke-width="0.032" stroke-dasharray="0.24 0.32" opacity="0.9"/>
        <g data-x="stations"></g>
        <g data-x="hubs"></g>`;
    case 'circuit':
      return `
        <polyline data-x="cast" transform="translate(0 0.04)" ${LINE} stroke="var(--nl-pcb-shadow,rgba(4,26,20,0.26))" stroke-width="0.186"/>
        <polyline data-x="outline" ${LINE} stroke="var(--nl-pcb-outline,#0b3327)" stroke-width="0.202"/>
        <polyline data-x="body" ${LINE} stroke="url(#${u}-pcbGold)" stroke-width="0.152"/>
        <polyline data-x="hi" ${LINE} stroke="var(--nl-pcb-hiC,#fff2b8)" stroke-width="0.034" opacity="0.72"/>
        <polyline data-x="flow" class="nl-pcb-flow" ${LINE} stroke="var(--nl-pcb-flowC,#fffbe6)" stroke-width="0.05" stroke-dasharray="0.14 0.46" opacity="0.9"/>
        <g data-x="pads"></g>
        <g data-x="vias"></g>`;
  }
}

function buildStart(style: NewLineStyleId, u: string): string {
  switch (style) {
    case 'laser':
      return `<circle r="0.066" fill="var(--nl-las-outline,#2a0c16)"/><circle r="0.038" fill="var(--nl-las-c2,#ff2d55)"/><circle cx="-0.012" cy="-0.012" r="0.013" fill="#fff" opacity="0.8"/>`;
    case 'rainbow':
      return `<path d="${sparkD(0.09)}" fill="var(--nl-rnb-starS,#ffd24d)" stroke="var(--nl-rnb-outline,#22305a)" stroke-width="0.024" stroke-linejoin="round"/>`;
    case 'aurora':
      return `<path d="M0.03 -0.075 A0.082 0.082 0 1 0 0.03 0.075 A0.066 0.066 0 1 1 0.03 -0.075 Z" fill="var(--nl-au-moon,#ffe9a8)" stroke="var(--nl-au-outline,#122a44)" stroke-width="0.022" stroke-linejoin="round"/>`;
    case 'vine':
      return `<g transform="rotate(18)"><path d="M0 0 C0.03 -0.1 0.135 -0.1 0.125 -0.025 C0.118 0.03 0.05 0.03 0.05 -0.015" fill="none" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.06" stroke-linecap="round"/><path d="M0 0 C0.03 -0.1 0.135 -0.1 0.125 -0.025 C0.118 0.03 0.05 0.03 0.05 -0.015" fill="none" stroke="var(--nl-vin-s1,#7fd35b)" stroke-width="0.028" stroke-linecap="round"/></g>`;
    case 'soap':
      return `<circle r="0.062" fill="var(--nl-so-b1,#c4f2ff)" fill-opacity="0.8" stroke="var(--nl-so-outline,#232a72)" stroke-width="0.026"/><circle cx="-0.02" cy="-0.022" r="0.016" fill="#fff"/>`;
    case 'crystal':
      return `<circle r="0.078" fill="var(--nl-cr-outline,#0e2a55)"/><rect x="-0.044" y="-0.044" width="0.088" height="0.088" rx="0.012" transform="rotate(45)" fill="url(#${u}-crBody)"/><rect x="-0.04" y="-0.04" width="0.04" height="0.04" transform="rotate(45)" fill="#fff" opacity="0.7"/>`;
    case 'candy':
      return `<circle r="0.068" fill="var(--nl-cnd-body,#fff6ea)" stroke="var(--nl-cnd-outline,#4a1a24)" stroke-width="0.028"/><circle r="0.032" fill="var(--nl-cnd-red,#ee4258)"/>`;
    case 'piano':
      return `<circle r="0.066" fill="var(--nl-pia-outline,#15151c)"/><circle r="0.038" fill="var(--nl-pia-gold1,#ffe27a)"/>`;
    case 'metro':
      return `<circle r="0.072" fill="var(--nl-met-outline,#1a2440)"/><circle r="0.046" fill="var(--nl-met-stF,#fffdf6)"/>`;
    case 'circuit':
      return `<circle r="0.08" fill="var(--nl-pcb-outline,#0b3327)"/><circle r="0.056" fill="var(--nl-pcb-via,#ffd35c)"/><circle r="0.025" fill="var(--nl-pcb-viaH,#0b3327)"/>`;
  }
}

function buildHandle(style: NewLineStyleId, u: string): string {
  switch (style) {
    case 'laser':
      return `
        <circle class="nl-las-halo" r="0.25" fill="url(#${u}-lasHalo)" opacity="0.55"/>
        <circle class="nl-las-pulse" r="0.19" fill="none" stroke="var(--nl-las-h2,#ff5a3c)" stroke-width="0.028"/>
        <g class="nl-las-ring"><circle r="0.172" fill="none" stroke="var(--nl-las-ringC,#ff3b5c)" stroke-width="0.036" stroke-dasharray="0.2 0.07"/></g>
        <circle r="0.108" fill="url(#${u}-lasOrb)" stroke="var(--nl-las-outline,#2a0c16)" stroke-width="0.024"/>
        <g class="nl-las-ticks"><path d="M0.205 0 H0.125 M-0.205 0 H-0.125 M0 0.205 V0.125 M0 -0.205 V-0.125" fill="none" stroke="var(--nl-las-tickC,#fff3f0)" stroke-width="0.03" stroke-linecap="round"/></g>
        <rect x="-0.046" y="-0.046" width="0.092" height="0.092" rx="0.014" transform="rotate(45)" fill="var(--nl-las-gem,#fff8f5)" stroke="var(--nl-las-ringC,#ff3b5c)" stroke-width="0.022"/>`;
    case 'rainbow':
      return `
        <path d="M0.12 -0.037 H0.097 A0.148 0.148 0 1 0 -0.046 0.148 H0.12 A0.0925 0.0925 0 0 0 0.12 -0.037 Z" fill="url(#${u}-rnbCloud)" stroke="var(--nl-rnb-cloudS,#22305a)" stroke-width="0.03" stroke-linejoin="round"/>
        <path d="M-0.1 0.115 Q-0.03 0.135 0.06 0.118" fill="none" stroke="var(--nl-rnb-cloudSh,#b9cdee)" stroke-width="0.022" stroke-linecap="round" opacity="0.85"/>
        <g class="nl-rnb-face">
          <circle cx="-0.02" cy="0.036" r="0.017" fill="var(--nl-rnb-cloudS,#22305a)"/>
          <circle cx="0.057" cy="0.036" r="0.017" fill="var(--nl-rnb-cloudS,#22305a)"/>
          <path d="M-0.022 0.076 Q0.018 0.112 0.059 0.076" fill="none" stroke="var(--nl-rnb-cloudS,#22305a)" stroke-width="0.017" stroke-linecap="round"/>
        </g>
        <g class="nl-rnb-sad">
          <circle cx="-0.02" cy="0.036" r="0.017" fill="var(--nl-rnb-cloudS,#22305a)"/>
          <circle cx="0.057" cy="0.036" r="0.017" fill="var(--nl-rnb-cloudS,#22305a)"/>
          <path d="M-0.018 0.102 Q0.02 0.07 0.057 0.102" fill="none" stroke="var(--nl-rnb-cloudS,#22305a)" stroke-width="0.017" stroke-linecap="round"/>
        </g>`;
    case 'aurora':
      return `
        <circle r="0.24" fill="url(#${u}-auHalo)"/>
        <g class="nl-au-starwrap">
          <path d="${sparkD(0.2)}" fill="url(#${u}-auStar)" stroke="var(--nl-au-outline,#122a44)" stroke-width="0.028" stroke-linejoin="round"/>
          <path d="${sparkD(0.09)}" fill="#ffffff" opacity="0.95"/>
        </g>
        <circle class="nl-au-orbit" cx="0.15" cy="-0.13" r="0.026" fill="var(--nl-au-s1,#c9ffe9)"/>
        <circle class="nl-au-orbit o2" cx="-0.16" cy="0.11" r="0.02" fill="var(--nl-au-moon,#ffe9a8)"/>`;
    case 'vine':
      return `
        <g class="nl-vin-head">
          <path d="M0 -0.03 C-0.06 -0.02 -0.09 0.03 -0.07 0.07 C-0.03 0.06 -0.01 0.04 0 0.02 C0.01 0.04 0.03 0.06 0.07 0.07 C0.09 0.03 0.06 -0.02 0 -0.03 Z" fill="var(--nl-vin-l2,#3fb65a)" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.02" stroke-linejoin="round"/>
          <g class="nl-vin-petals">
            <g transform="rotate(0)"><path class="nl-vin-petal" d="M0 -0.03 C-0.075 -0.07 -0.09 -0.165 0 -0.205 C0.09 -0.165 0.075 -0.07 0 0.03 Z" fill="url(#${u}-vinPetal)" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.022" stroke-linejoin="round"/></g>
            <g transform="rotate(72)"><path class="nl-vin-petal" d="M0 -0.03 C-0.075 -0.07 -0.09 -0.165 0 -0.205 C0.09 -0.165 0.075 -0.07 0 0.03 Z" fill="url(#${u}-vinPetal)" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.022" stroke-linejoin="round"/></g>
            <g transform="rotate(144)"><path class="nl-vin-petal" d="M0 -0.03 C-0.075 -0.07 -0.09 -0.165 0 -0.205 C0.09 -0.165 0.075 -0.07 0 0.03 Z" fill="url(#${u}-vinPetal)" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.022" stroke-linejoin="round"/></g>
            <g transform="rotate(216)"><path class="nl-vin-petal" d="M0 -0.03 C-0.075 -0.07 -0.09 -0.165 0 -0.205 C0.09 -0.165 0.075 -0.07 0 0.03 Z" fill="url(#${u}-vinPetal)" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.022" stroke-linejoin="round"/></g>
            <g transform="rotate(288)"><path class="nl-vin-petal" d="M0 -0.03 C-0.075 -0.07 -0.09 -0.165 0 -0.205 C0.09 -0.165 0.075 -0.07 0 0.03 Z" fill="url(#${u}-vinPetal)" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.022" stroke-linejoin="round"/></g>
          </g>
          <circle class="nl-vin-core" r="0.066" fill="url(#${u}-vinCore)" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.024"/>
          <circle cx="-0.022" cy="-0.022" r="0.012" fill="#fff" opacity="0.75"/>
        </g>`;
    case 'soap':
      return `
        <circle class="nl-so-halo" r="0.26" fill="url(#${u}-soHalo)"/>
        <g class="nl-so-bubblewrap">
          <circle r="0.196" fill="url(#${u}-soBubble)" stroke="var(--nl-so-outline,#232a72)" stroke-width="0.03"/>
          <circle class="nl-so-bring" r="0.15" fill="none" stroke="url(#${u}-soIri)" stroke-width="0.034" opacity="0.8"/>
          <path d="M-0.118 -0.05 A0.132 0.132 0 0 1 -0.032 -0.122" fill="none" stroke="#ffffff" stroke-width="0.036" stroke-linecap="round" opacity="0.95"/>
          <path d="M0.068 0.11 A0.132 0.132 0 0 0 0.118 0.062" fill="none" stroke="#ffffff" stroke-width="0.024" stroke-linecap="round" opacity="0.7"/>
          <path d="${sparkD(0.05)}" transform="translate(0.088 -0.082)" fill="#ffffff" opacity="0.95"/>
        </g>`;
    case 'crystal':
      return `
        <circle class="nl-cr-glow" r="0.24" fill="url(#${u}-crGlow)"/>
        <g class="nl-cr-gem">
          <path d="M0.2 0 L0.06 -0.132 L-0.12 -0.132 L-0.2 0 L-0.12 0.132 L0.06 0.132 Z" fill="url(#${u}-crBody)" stroke="var(--nl-cr-outline,#0e2a55)" stroke-width="0.032" stroke-linejoin="round"/>
          <path d="M0.2 0 L0.06 -0.132 L-0.02 -0.045 Z" fill="var(--nl-cr-gl,#f4fbff)" opacity="0.95"/>
          <path d="M0.2 0 L0.06 0.132 L-0.02 0.045 Z" fill="var(--nl-cr-gm,#2f7fd8)" opacity="0.88"/>
          <path d="M-0.2 0 L-0.12 -0.132 L-0.02 -0.045 L-0.02 0.045 L-0.12 0.132 Z" fill="var(--nl-cr-gb,#8fd0ff)" opacity="0.9"/>
          <path d="M-0.2 0 L-0.02 0.045 L0.06 0.132 L-0.12 0.132 Z" fill="var(--nl-cr-gd,#3b8de6)" opacity="0.86"/>
          <path d="M0.2 0 L-0.02 -0.045 L-0.12 -0.132 L0.06 -0.132 Z" fill="var(--nl-cr-gc,#d6f1ff)" opacity="0.95"/>
          <path d="M-0.02 -0.045 L0.2 0 L-0.02 0.045 M-0.02 -0.045 V0.045 M-0.02 -0.045 L-0.12 -0.132 M-0.02 0.045 L-0.12 0.132" fill="none" stroke="var(--nl-cr-gs,#ffffff)" stroke-width="0.016" stroke-linejoin="round" opacity="0.75"/>
          <path d="M-0.15 -0.07 L-0.07 -0.085" fill="none" stroke="#fff" stroke-width="0.022" stroke-linecap="round" opacity="0.9"/>
        </g>
        <path class="nl-cr-tw" d="${sparkD(0.075)}" transform="translate(0.15 -0.13)" fill="#ffffff" stroke="var(--nl-cr-outline,#0e2a55)" stroke-width="0.016" stroke-linejoin="round"/>`;
    case 'candy':
      return `
        <rect x="-0.3" y="-0.03" width="0.22" height="0.06" rx="0.03" fill="var(--nl-cnd-body,#fff6ea)" stroke="var(--nl-cnd-outline,#4a1a24)" stroke-width="0.026"/>
        <g transform="translate(0.03 0)">
          <g class="nl-cnd-ball">
            <circle r="0.186" fill="var(--nl-cnd-body,#fff6ea)" stroke="var(--nl-cnd-outline,#4a1a24)" stroke-width="0.036"/>
            <path d="${spiralD(0, 0, 0.142, 2.3)}" fill="none" stroke="var(--nl-cnd-red,#ee4258)" stroke-width="0.05" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M-0.125 -0.07 A0.145 0.145 0 0 1 -0.035 -0.135" fill="none" stroke="#ffffff" stroke-width="0.032" stroke-linecap="round" opacity="0.9"/>
            <circle cx="0.05" cy="0.105" r="0.018" fill="#ffffff" opacity="0.65"/>
          </g>
        </g>`;
    case 'piano':
      return `
        <g class="nl-pia-note">
          <path d="M0.03 -0.17 C0.12 -0.145 0.16 -0.08 0.14 -0.005 C0.128 -0.062 0.092 -0.092 0.03 -0.102 Z" fill="url(#${u}-piaGold)" stroke="var(--nl-pia-noteS,#2a1a0c)" stroke-width="0.028" stroke-linejoin="round"/>
          <rect x="0.006" y="-0.176" width="0.036" height="0.25" rx="0.014" fill="url(#${u}-piaGold)" stroke="var(--nl-pia-noteS,#2a1a0c)" stroke-width="0.026"/>
          <ellipse cx="-0.052" cy="0.076" rx="0.088" ry="0.064" transform="rotate(-22 -0.052 0.076)" fill="url(#${u}-piaGold)" stroke="var(--nl-pia-noteS,#2a1a0c)" stroke-width="0.03"/>
          <ellipse cx="-0.07" cy="0.062" rx="0.036" ry="0.02" transform="rotate(-24 -0.07 0.062)" fill="#ffffff" opacity="0.65"/>
          <path class="nl-pia-tw" d="${sparkD(0.062)}" transform="translate(0.165 -0.15)" fill="#fff6c2" stroke="var(--nl-pia-noteS,#2a1a0c)" stroke-width="0.016" stroke-linejoin="round"/>
        </g>`;
    case 'metro':
      return `
        <circle class="nl-met-beacon" cx="0.2" cy="0" r="0.14" fill="url(#${u}-metLamp)"/>
        <g class="nl-met-car">
          <rect x="-0.2" y="-0.106" width="0.38" height="0.212" rx="0.086" fill="url(#${u}-metCar)" stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.032"/>
          <path d="M-0.16 -0.072 H0.05 M-0.16 0.072 H0.05" fill="none" stroke="url(#${u}-metLine)" stroke-width="0.028" stroke-linecap="round"/>
          <path d="M0.072 -0.072 Q0.138 -0.062 0.154 -0.03 V0.03 Q0.138 0.062 0.072 0.072 Z" fill="var(--nl-met-glass,#223f6e)" stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.02" stroke-linejoin="round"/>
          <path d="M0.088 -0.05 Q0.118 -0.046 0.134 -0.028" fill="none" stroke="#ffffff" stroke-width="0.016" stroke-linecap="round" opacity="0.7"/>
          <path d="M-0.11 -0.042 H0.04 M-0.11 0.042 H0.04" fill="none" stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.016" stroke-linecap="round" opacity="0.32"/>
          <path d="M-0.055 -0.088 V0.088" fill="none" stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.016" opacity="0.3"/>
          <rect x="-0.15" y="-0.034" width="0.085" height="0.068" rx="0.02" fill="var(--nl-met-outline,#1a2440)" opacity="0.18"/>
          <circle class="nl-met-lamp" cx="0.16" cy="-0.056" r="0.024" fill="var(--nl-met-lampF,#ffe36b)" stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.014"/>
          <circle class="nl-met-lamp l2" cx="0.16" cy="0.056" r="0.024" fill="var(--nl-met-lampF,#ffe36b)" stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.014"/>
          <rect x="-0.214" y="-0.058" width="0.03" height="0.116" rx="0.012" fill="var(--nl-met-outline,#1a2440)" opacity="0.55"/>
        </g>`;
    case 'circuit':
      return `
        <circle class="nl-pcb-ledglow" cx="0.085" cy="-0.08" r="0.085" fill="url(#${u}-pcbLed)"/>
        <g class="nl-pcb-chip">
          <g fill="url(#${u}-pcbGold)" stroke="var(--nl-pcb-outline,#0b3327)" stroke-width="0.016">
            <rect x="-0.092" y="-0.172" width="0.036" height="0.07" rx="0.012"/><rect x="-0.018" y="-0.172" width="0.036" height="0.07" rx="0.012"/><rect x="0.056" y="-0.172" width="0.036" height="0.07" rx="0.012"/>
            <rect x="-0.092" y="0.102" width="0.036" height="0.07" rx="0.012"/><rect x="-0.018" y="0.102" width="0.036" height="0.07" rx="0.012"/><rect x="0.056" y="0.102" width="0.036" height="0.07" rx="0.012"/>
          </g>
          <rect x="-0.132" y="-0.112" width="0.264" height="0.224" rx="0.034" fill="url(#${u}-pcbChip)" stroke="var(--nl-pcb-goldS,#ffd35c)" stroke-width="0.026"/>
          <rect x="-0.132" y="-0.112" width="0.264" height="0.224" rx="0.034" fill="none" stroke="var(--nl-pcb-outline,#0b3327)" stroke-width="0.012" opacity="0.6"/>
          <rect x="-0.068" y="-0.062" width="0.136" height="0.124" rx="0.02" fill="url(#${u}-pcbGold)" stroke="var(--nl-pcb-outline,#0b3327)" stroke-width="0.018"/>
          <path d="M-0.05 -0.018 h0.022 l0.012 -0.02 l0.016 0.04 l0.012 -0.02 h0.038" fill="none" stroke="var(--nl-pcb-outline,#0b3327)" stroke-width="0.014" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="-0.1" cy="-0.08" r="0.016" fill="var(--nl-pcb-outline,#0b3327)"/>
          <circle class="nl-pcb-led" cx="0.085" cy="-0.08" r="0.024" fill="var(--nl-pcb-led,#ffb347)" stroke="var(--nl-pcb-outline,#0b3327)" stroke-width="0.012"/>
          <path d="M-0.1 0.08 h0.035 M-0.05 0.08 h0.02" fill="none" stroke="var(--nl-pcb-goldS,#ffd35c)" stroke-width="0.016" stroke-linecap="round" opacity="0.8"/>
        </g>`;
  }
}

function buildBurst(style: NewLineStyleId): string {
  const rainbow = ['#ff4d5a', '#ff9a3c', '#ffd93b', '#3ecf6e', '#2f8fff', '#a06bff'];
  let out = '<g class="nl-burst">';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    const dist = 0.36 + (i % 3) * 0.11;
    const dx = Math.cos(a) * dist;
    const dy = Math.sin(a) * dist - 0.05;
    let shape: string;
    switch (style) {
      case 'laser':
        shape = `<path d="${sparkD(0.05)}" fill="${i % 2 ? '#ffe1d6' : '#ff8a7a'}"/>`;
        break;
      case 'rainbow':
        shape = `<circle r="0.04" fill="${rainbow[i % rainbow.length]}"/>`;
        break;
      case 'aurora':
        shape = `<path d="${sparkD(0.048)}" fill="${['#c9ffe9', '#fff3c4', '#c9b8ff'][i % 3]}"/>`;
        break;
      case 'vine':
        shape = `<path d="M0 -0.055 C0.048 -0.03 0.048 0.03 0 0.055 C-0.048 0.03 -0.048 -0.03 0 -0.055 Z" fill="${['#8ade6f', '#ffd36b', '#ffa3b5'][i % 3]}" stroke="#1f5a30" stroke-width="0.012"/>`;
        break;
      case 'soap':
        shape = `<circle r="0.042" fill="#d9f5ff" fill-opacity="0.35" stroke="#eafaff" stroke-width="0.02"/><circle cx="-0.014" cy="-0.014" r="0.01" fill="#fff"/>`;
        break;
      case 'crystal':
        shape = `<rect x="-0.032" y="-0.032" width="0.064" height="0.064" rx="0.008" transform="rotate(45)" fill="#e8f7ff" stroke="#2c6bb5" stroke-width="0.012"/>`;
        break;
      case 'candy':
        shape = `<rect x="-0.05" y="-0.017" width="0.1" height="0.034" rx="0.017" transform="rotate(${i * 37})" fill="${['#ff5a6e', '#3ecf6e', '#ffd93b', '#3fa9ff', '#ff9a3c'][i % 5]}" stroke="#4a1a24" stroke-width="0.01"/>`;
        break;
      case 'piano':
        shape = `<g transform="rotate(${(i % 2 ? 1 : -1) * 16})"><ellipse cx="-0.014" cy="0.026" rx="0.036" ry="0.026" transform="rotate(-20 -0.014 0.026)" fill="${['#ffd45a', '#5ad1e6', '#ff8a9a'][i % 3]}"/><path d="M0.012 0.02 V-0.046 Q0.044 -0.036 0.04 -0.008 Q0.034 -0.022 0.012 -0.024" fill="none" stroke="${['#ffd45a', '#5ad1e6', '#ff8a9a'][i % 3]}" stroke-width="0.013" stroke-linecap="round"/></g>`;
        break;
      case 'metro':
        shape = `<rect x="-0.032" y="-0.032" width="0.064" height="0.064" rx="0.016" transform="rotate(${i * 30})" fill="${['#ffb347', '#fffdf6', '#ff7a1f', '#5ad1e6'][i % 4]}" stroke="#1a2440" stroke-width="0.012"/>`;
        break;
      case 'circuit':
        shape = `<rect x="-0.03" y="-0.03" width="0.06" height="0.06" rx="0.012" transform="rotate(45)" fill="${i % 2 ? '#ffe08a' : '#ffb347'}" stroke="#0b3327" stroke-width="0.014"/>`;
        break;
    }
    out += `<g class="nl-bp" style="--i:${i};--dx:${f(dx)};--dy:${f(dy)};--rr:${i * 47 + 30}">${shape}</g>`;
  }
  return out + '</g>';
}

/* =====================================================================================
 *  Состояние слоя и синхронизация геометрии (инкрементальная, по стилям)
 * ===================================================================================== */

interface StyleState {
  hosts: Record<string, Element>;
  stars?: Anchored[];
  leaves?: Anchored[];
  bubbles?: Anchored[];
  facets?: Anchored[];
  sparks?: Anchored[];
  sugar?: Anchored[];
  seps?: Anchored[];
  blacks?: Anchored[];
  stations?: Anchored[];
  pads?: Anchored[];
  studs?: Map<number, Element>;
  hubs?: Map<number, Element>;
  vias?: Map<number, Element>;
}

function initState(style: NewLineStyleId, layer: Element): StyleState {
  const gs: StyleState = { hosts: {} };
  const hostNames: Partial<Record<NewLineStyleId, string[]>> = {
    rainbow: ['stars'],
    aurora: ['stars'],
    vine: ['leaves'],
    soap: ['bubbles'],
    crystal: ['facets', 'sparks', 'studs'],
    candy: ['sugar'],
    piano: ['seps', 'blacks'],
    metro: ['stations', 'hubs'],
    circuit: ['pads', 'vias'],
  };
  for (const name of hostNames[style] ?? []) {
    gs.hosts[name] = layer.querySelector(`[data-x="${name}"]`) as Element;
  }
  switch (style) {
    case 'rainbow':
    case 'aurora':
      gs.stars = [];
      break;
    case 'vine':
      gs.leaves = [];
      break;
    case 'soap':
      gs.bubbles = [];
      break;
    case 'crystal':
      gs.facets = [];
      gs.sparks = [];
      gs.studs = new Map();
      break;
    case 'candy':
      gs.sugar = [];
      break;
    case 'piano':
      gs.seps = [];
      gs.blacks = [];
      break;
    case 'metro':
      gs.stations = [];
      gs.hubs = new Map();
      break;
    case 'circuit':
      gs.pads = [];
      gs.vias = new Map();
      break;
    default:
      break;
  }
  return gs;
}

function N(c: LayerCache, name: string): Element {
  return c.nodes.get(name) as Element;
}

function setPts(c: LayerCache, names: string[], str: string): void {
  for (const n of names) N(c, n).setAttribute('points', str);
}

/* ---------- 1. Лазер ---------- */

function syncLaser(c: LayerCache, ctx: DrawCtx): void {
  setPts(c, ['h1', 'h2', 'body', 'core', 'flow'], ptsStr(ctx.pts));
}

/* ---------- 2. Радуга ---------- */

function syncRainbow(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['outline', 'rim', 'b1', 'b2', 'b3', 'b4', 'b5', 'shine'], ptsStr(ctx.pts));
  const cols = ['var(--nl-rnb-sp1,#ffe680)', 'var(--nl-rnb-sp2,#fff6ea)', 'var(--nl-rnb-sp3,#ffd0e0)'];
  syncAnchored(gs.stars!, gs.hosts.stars, ctx, ctx.L - 0.06, 0.05, { start: 0.34, step: 0.5, jitter: 0.3, seed: 0x5701 }, (p, r, _d, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const dist = 0.15 + r() * 0.07;
    const x = clamp(p.x + p.nx * side * dist, 0.09, ctx.n - 0.09);
    const y = clamp(p.y + p.ny * side * dist, 0.09, ctx.n - 0.09);
    const R = 0.034 + r() * 0.03;
    return `<g transform="translate(${f(x)} ${f(y)})"><path class="nl-rnb-star" style="--i:${i};animation-delay:${f(-((i * 0.37) % 2.4))}s" d="${sparkD(R)}" fill="${cols[i % 3]}" stroke="var(--nl-rnb-outline,#22305a)" stroke-width="0.014" stroke-linejoin="round"/></g>`;
  });
}

/* ---------- 3. Сияние ---------- */

function syncAurora(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const w = ptsStr(wavyPts(ctx.S, ctx.L, 0.034, 0, 0.5, 0.05));
  setPts(c, ['glow', 'outline', 'body', 'f1', 'f2'], w);
  const cols = ['var(--nl-au-starA,#f4ffe9)', 'var(--nl-au-starB,#b8ffe6)', 'var(--nl-au-starC,#d9ccff)'];
  syncAnchored(gs.stars!, gs.hosts.stars, ctx, ctx.L - 0.05, 0.05, { start: 0.22, step: 0.44, jitter: 0.3, seed: 0xa001 }, (p, r, _d, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const dist = 0.13 + r() * 0.1;
    const x = clamp(p.x + p.nx * side * dist, 0.08, ctx.n - 0.08);
    const y = clamp(p.y + p.ny * side * dist, 0.08, ctx.n - 0.08);
    const R = 0.032 + r() * 0.036;
    return `<g transform="translate(${f(x)} ${f(y)})"><path class="nl-au-star" style="--i:${i};animation-delay:${f(-((i * 0.43) % 2.6))}s" d="${sparkD(R)}" fill="${cols[i % 3]}" stroke="var(--nl-au-outline,#122a44)" stroke-width="0.012" stroke-linejoin="round"/></g>`;
  });
}

/* ---------- 4. Лоза ---------- */

function syncVine(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['stemO', 'stem', 'stemHi'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  syncAnchored(gs.leaves!, gs.hosts.leaves, ctx, ctx.L - 0.28, 0.3, { start: 0.2, step: 0.245, jitter: 0.03, seed: 0xb100 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.14)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    let tilt = side * (64 + (r() - 0.5) * 22);
    const sc = 0.82 + r() * 0.24;
    const a = ((p.ang + tilt) * Math.PI) / 180;
    const tx = p.x + Math.cos(a) * 0.2 * sc;
    const ty = p.y + Math.sin(a) * 0.2 * sc;
    if (tx < 0.03 || tx > ctx.n - 0.03 || ty < 0.03 || ty > ctx.n - 0.03) {
      tilt = -tilt;
      const a2 = ((p.ang + tilt) * Math.PI) / 180;
      const tx2 = p.x + Math.cos(a2) * 0.2 * sc;
      const ty2 = p.y + Math.sin(a2) * 0.2 * sc;
      if (tx2 < 0.03 || tx2 > ctx.n - 0.03 || ty2 < 0.03 || ty2 > ctx.n - 0.03) return '';
    }
    const fly = flyVars(tx, ty, mid, r, 0.3, 0.65);
    const cls = `l${1 + (i % 3)}`;
    return `<g class="nl-vin-leafg" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang + tilt)}) scale(${f(sc)})"><g class="nl-vin-leaffly" style="--i:${i};--droop:${-side * 30}deg;${fly}"><path class="nl-vin-leaf ${cls}" d="M0 0 C0.035 -0.062 0.12 -0.07 0.19 -0.008 C0.125 0.06 0.045 0.055 0 0 Z" stroke="var(--nl-vin-outline,#0f3a22)" stroke-width="0.02" stroke-linejoin="round"/><path class="nl-vin-rib" d="M0.022 -0.002 C0.075 -0.012 0.125 -0.01 0.168 -0.006" fill="none" stroke="var(--nl-vin-rib,#d8f7b0)" stroke-width="0.013" stroke-linecap="round" opacity="0.8"/></g></g>`;
  });
}

/* ---------- 5. Пузырь ---------- */

function syncSoap(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  const str = ptsStr(pts);
  setPts(c, ['outline', 'body', 'irid'], str);
  N(c, 'sheen').setAttribute('points', ptsStr(offsetPolyline(pts, 0.048)));
  N(c, 'rim').setAttribute('points', ptsStr(offsetPolyline(pts, -0.074)));
  syncAnchored(gs.bubbles!, gs.hosts.bubbles, ctx, ctx.L - 0.2, 0.16, { start: 0.24, step: 0.3, jitter: 0.16, seed: 0x50a9 }, (p, r, d, i) => {
    if (nearCorner(ctx, d, 0.12)) return '';
    const side = i % 2 === 0 ? 1 : -1;
    const dist = 0.105 + r() * 0.09;
    const x = clamp(p.x + p.nx * side * dist, 0.09, ctx.n - 0.09);
    const y = clamp(p.y + p.ny * side * dist, 0.09, ctx.n - 0.09);
    const rad = 0.028 + r() * 0.036;
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl-so-bub" style="--i:${i};animation-delay:${f(-((i * 0.41) % 2.8))}s"><circle r="${f(rad)}" fill="var(--nl-so-bubF,#d6f4ff)" fill-opacity="0.28" stroke="var(--nl-so-bubS,#ffffff)" stroke-width="0.02"/><circle cx="${f(-rad * 0.34)}" cy="${f(-rad * 0.34)}" r="${f(rad * 0.26)}" fill="#ffffff" opacity="0.9"/></g></g>`;
  });
}

/* ---------- 6. Кристалл ---------- */

function crystalCrossesCorner(ctx: DrawCtx, s0: number, s1: number): boolean {
  for (const ca of ctx.cornerArcs) if (ca > s0 - 0.035 && ca < s1 + 0.035) return true;
  return false;
}

function syncCrystal(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['shadow', 'outline', 'body', 'shine'], ptsStr(ctx.pts));
  const mid = atPoint(ctx.S, ctx.L / 2);
  const h = 0.079;
  syncAnchored(gs.facets!, gs.hosts.facets, ctx, ctx.L - 0.03, 0.2, { start: 0.06, step: 0.15, jitter: 0, seed: 0xc0f1 }, (p, r, d, i) => {
    const s1 = d + 0.138;
    if (s1 > ctx.L - 0.01) return '';
    if (crystalCrossesCorner(ctx, d, s1)) return '';
    const q = atPoint(ctx.S, s1);
    const A: Pt = [p.x + p.nx * h, p.y + p.ny * h];
    const B: Pt = [p.x - p.nx * h, p.y - p.ny * h];
    const C: Pt = [q.x - q.nx * h, q.y - q.ny * h];
    const D: Pt = [q.x + q.nx * h, q.y + q.ny * h];
    const fly = flyVars((p.x + q.x) / 2, (p.y + q.y) / 2, mid, r, 0.28, 0.62);
    return `<g class="nl-cr-facet" style="--i:${i};${fly}"><path class="nl-cr-fd" d="M${f(A[0])} ${f(A[1])} L${f(B[0])} ${f(B[1])} L${f(C[0])} ${f(C[1])} Z"/><path class="nl-cr-fl" d="M${f(A[0])} ${f(A[1])} L${f(C[0])} ${f(C[1])} L${f(D[0])} ${f(D[1])} Z"/></g>`;
  });
  syncAnchored(gs.sparks!, gs.hosts.sparks, ctx, ctx.L - 0.05, 0.08, { start: 0.3, step: 0.56, jitter: 0.26, seed: 0x5fa7 }, (p, r, _d, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const dist = 0.14 + r() * 0.055;
    const x = clamp(p.x + p.nx * side * dist, 0.08, ctx.n - 0.08);
    const y = clamp(p.y + p.ny * side * dist, 0.08, ctx.n - 0.08);
    const R = 0.03 + r() * 0.036;
    return `<g transform="translate(${f(x)} ${f(y)})"><path class="nl-cr-star" style="--i:${i};animation-delay:${f(-((i * 0.39) % 2.4))}s" d="${sparkD(R)}" fill="var(--nl-cr-starC,#ffffff)" stroke="var(--nl-cr-outline,#0e2a55)" stroke-width="0.012" stroke-linejoin="round"/></g>`;
  });
  syncCorners(gs.studs!, ctx, gs.hosts.studs, (ci) => {
    const [x, y] = ctx.pts[ci];
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl-cr-stud" style="--i:${ci}"><rect x="-0.05" y="-0.05" width="0.1" height="0.1" rx="0.012" transform="rotate(45)" fill="url(#${ctx.uid}-crBody)" stroke="var(--nl-cr-outline,#0e2a55)" stroke-width="0.028"/><path d="M-0.03 -0.02 L-0.004 -0.036 L0.012 -0.012 L-0.014 0.022 L-0.03 0.012 Z" fill="#ffffff" opacity="0.6"/></g></g>`;
  });
}

/* ---------- 7. Карамель ---------- */

function syncCandy(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  setPts(c, ['cast', 'outline', 'body', 'stripes'], ptsStr(pts));
  N(c, 'shade').setAttribute('points', ptsStr(offsetPolyline(pts, -0.06)));
  N(c, 'gloss').setAttribute('points', ptsStr(offsetPolyline(pts, 0.052)));
  syncAnchored(gs.sugar!, gs.hosts.sugar, ctx, ctx.L - 0.05, 0.06, { start: 0.16, step: 0.42, jitter: 0.22, seed: 0x506a }, (p, r, _d, i) => {
    const x = p.x;
    const y = p.y;
    let dots = '';
    for (let k = 0; k < 3; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const dist = 0.06 + r() * 0.045;
      const ds = (r() - 0.5) * 0.1;
      const dx = clamp(x + p.nx * side * dist + p.ux * ds, 0.05, ctx.n - 0.05);
      const dy = clamp(y + p.ny * side * dist + p.uy * ds, 0.05, ctx.n - 0.05);
      dots += `<circle cx="${f(dx - x)}" cy="${f(dy - y)}" r="${f(0.011 + r() * 0.007)}" fill="#ffffff"/>`;
    }
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl-cnd-sug" style="--i:${i};animation-delay:${f(-((i * 0.47) % 2.2))}s">${dots}</g></g>`;
  });
}

/* ---------- 8. Пианино ---------- */

function syncPiano(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'outline', 'keys', 'rim'], ptsStr(ctx.pts));
  syncAnchored(gs.seps!, gs.hosts.seps, ctx, ctx.L - 0.04, 0.06, { start: 0.05, step: 0.1, jitter: 0, seed: 0x91a0 }, (p, _r, d, i) => {
    if (nearCorner(ctx, d, 0.052)) return '';
    const h = 0.08;
    return `<path class="nl-pia-sep" style="--i:${i}" d="M${f(p.x + p.nx * h)} ${f(p.y + p.ny * h)} L${f(p.x - p.nx * h)} ${f(p.y - p.ny * h)}"/>`;
  });
  syncAnchored(gs.blacks!, gs.hosts.blacks, ctx, ctx.L - 0.04, 0.06, { start: 0.05, step: 0.1, jitter: 0, seed: 0x91a1 }, (p, _r, d, i) => {
    if (i % 7 === 2 || i % 7 === 6) return '';
    if (nearCorner(ctx, d, 0.052)) return '';
    const cx = p.x + p.nx * 0.045;
    const cy = p.y + p.ny * 0.045;
    return `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(p.ang)})"><g class="nl-pia-bk" style="--i:${i}"><rect class="nl-pia-bkf" x="-0.029" y="-0.062" width="0.058" height="0.124" rx="0.016"/><rect x="-0.018" y="-0.048" width="0.012" height="0.05" rx="0.006" fill="#ffffff" opacity="0.22"/></g></g>`;
  });
}

/* ---------- 9. Метро ---------- */

function stationMarkup(x: number, y: number, scale: number, i: number): string {
  return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl-met-stwrap" style="--i:${i}"><g class="nl-met-st" transform="scale(${f(scale)})"><circle r="0.092" fill="var(--nl-met-stF,#fffdf6)" stroke="var(--nl-met-outline,#1a2440)" stroke-width="0.042"/><circle class="nl-met-ring" r="0.066" fill="none" stroke="var(--nl-met-stR,#ff7a1f)" stroke-width="0.03"/><circle r="0.026" fill="var(--nl-met-outline,#1a2440)"/></g></g></g>`;
}

function syncMetro(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  setPts(c, ['cast', 'outline', 'body', 'hi'], ptsStr(ctx.pts));
  syncAnchored(gs.stations!, gs.hosts.stations, ctx, ctx.L - 0.34, 0.4, { start: 0.46, step: 0.62, jitter: 0, seed: 0x3e70 }, (p, _r, d, i) => {
    if (d < 0.28 || ctx.L - d < 0.34) return '';
    if (nearCorner(ctx, d, 0.36)) return '';
    return stationMarkup(p.x, p.y, 0.86, i + 1);
  });
  syncCorners(gs.hubs!, ctx, gs.hosts.hubs, (ci) => {
    const [x, y] = ctx.pts[ci];
    return stationMarkup(x, y, 1, ci);
  });
}

/* ---------- 10. Микросхема ---------- */

function syncCircuit(c: LayerCache, ctx: DrawCtx): void {
  const gs = c.gs;
  const pts = ctx.pts;
  setPts(c, ['cast', 'outline', 'body', 'flow'], ptsStr(pts));
  N(c, 'hi').setAttribute('points', ptsStr(offsetPolyline(pts, 0.036)));
  syncAnchored(gs.pads!, gs.hosts.pads, ctx, ctx.L - 0.3, 0.27, { start: 0.52, step: 0.74, jitter: 0, seed: 0x9ad5 }, (p, _r, d, i) => {
    if (d < 0.34 || ctx.L - d < 0.3) return '';
    if (nearCorner(ctx, d, 0.24)) return '';
    return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="nl-pcb-pad" style="--i:${i}"><rect x="-0.054" y="-0.08" width="0.108" height="0.16" rx="0.034" fill="var(--nl-pcb-outline,#0b3327)"/><rect x="-0.03" y="-0.054" width="0.06" height="0.108" rx="0.018" fill="var(--nl-pcb-via,#ffd35c)"/><rect x="-0.018" y="-0.04" width="0.022" height="0.04" rx="0.008" fill="#ffffff" opacity="0.55"/></g></g>`;
  });
  syncCorners(gs.vias!, ctx, gs.hosts.vias, (ci) => {
    const [x, y] = ctx.pts[ci];
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="nl-pcb-via" style="--i:${ci}"><circle r="0.09" fill="var(--nl-pcb-outline,#0b3327)"/><circle r="0.064" fill="var(--nl-pcb-via,#ffd35c)"/><circle r="0.029" fill="var(--nl-pcb-viaH,#0b3327)"/><path d="M-0.042 -0.032 A0.052 0.052 0 0 1 0.006 -0.052" fill="none" stroke="#ffffff" stroke-width="0.016" stroke-linecap="round" opacity="0.8"/></g></g>`;
  });
}

function syncGeom(c: LayerCache, ctx: DrawCtx): void {
  switch (c.style) {
    case 'laser':
      syncLaser(c, ctx);
      break;
    case 'rainbow':
      syncRainbow(c, ctx);
      break;
    case 'aurora':
      syncAurora(c, ctx);
      break;
    case 'vine':
      syncVine(c, ctx);
      break;
    case 'soap':
      syncSoap(c, ctx);
      break;
    case 'crystal':
      syncCrystal(c, ctx);
      break;
    case 'candy':
      syncCandy(c, ctx);
      break;
    case 'piano':
      syncPiano(c, ctx);
      break;
    case 'metro':
      syncMetro(c, ctx);
      break;
    case 'circuit':
      syncCircuit(c, ctx);
      break;
  }
  c.start.setAttribute('transform', `translate(${f(ctx.start[0])} ${f(ctx.start[1])})`);
  const rot = HANDLE_ROTATES[c.style];
  c.handle.setAttribute('transform', `translate(${f(ctx.tip[0])} ${f(ctx.tip[1])})${rot ? ` rotate(${f(ctx.tipAng)})` : ''}`);
}

/** Ручка поворачивается по направлению линии (вагон, чип, кристалл, леденец, прицел);
 *  «вертикальные» ручки (облачко, цветок, пузырь, звезда, нотка) остаются прямыми. */
const HANDLE_ROTATES: Record<NewLineStyleId, boolean> = {
  laser: true,
  rainbow: false,
  aurora: false,
  vine: false,
  soap: false,
  crystal: true,
  candy: true,
  piano: false,
  metro: true,
  circuit: true,
};

/* =====================================================================================
 *  Слои, кэш и публичный API
 * ===================================================================================== */

interface LayerCache {
  style: NewLineStyleId;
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

function createLayer(svgEl: SVGSVGElement, style: NewLineStyleId): LayerCache {
  uidSeq += 1;
  const uid = `nln${uidSeq}`;
  const n0 = svgEl.viewBox?.baseVal?.width || 6;
  const layer = document.createElementNS(SVG_NS, 'g') as SVGGElement;
  layer.setAttribute('class', 'new-line-layer');
  layer.setAttribute('data-new-line-style', style);
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML =
    `${buildDefs(style, uid)}` +
    `<g class="nl-geom">${buildGeom(style, uid)}<g class="nl-start">${buildStart(style, uid)}</g></g>` +
    `<g class="nl-fx"><g class="nl-handle"><g class="nl-handle-art">${buildHandle(style, uid)}</g>${buildBurst(style)}</g></g>`;
  svgEl.appendChild(layer);
  const nodes = new Map<string, Element>();
  layer.querySelectorAll('[data-x]').forEach((node) => nodes.set(node.getAttribute('data-x') as string, node));
  const gs = initState(style, layer);
  return {
    style,
    uid,
    layer,
    geom: layer.querySelector('.nl-geom') as SVGGElement,
    handle: layer.querySelector('.nl-handle') as SVGGElement,
    start: layer.querySelector('.nl-start') as SVGGElement,
    nodes,
    gs,
    pts: [],
    sig: '',
    n: n0,
  };
}

/**
 * Рисует / обновляет линию нового стиля в уже существующем SVG разреза (`svg.cut-layer`).
 * Вызывать в конце `renderLine()` для стилей из `NewLineStyleId` (см. README).
 * Встроенные `.line-group`, `#segmentsLayer`, `#tipHandle` скрываются, `.markers` не трогаются.
 * Состояние (normal/invalid/success) задаётся через классы `invalid`/`success` на `svgEl`
 * (так же, как их выставляет `renderLine` в PopolamApp).
 */
export function renderNewLine(
  svgEl: SVGSVGElement,
  style: NewLineStyleId,
  path: Array<[number, number]>,
  opts: NewLineRenderOptions,
): void {
  if (!svgEl) return;
  if (!isNewLineStyle(style)) {
    clearNewLine(svgEl);
    return;
  }

  hideBuiltins(svgEl);
  if (svgEl.dataset.newLine !== style) svgEl.dataset.newLine = style;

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
    // Храним последнюю точку, чтобы при новой линии с другой засечки
    // stableArc стал 0 и старый декор был полностью сброшен.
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
 * Полностью убирает слой нового стиля и возвращает встроенным элементам линии исходное
 * управление (вызывать при переключении на встроенный или старый extra-стиль).
 */
export function clearNewLine(svgEl: SVGSVGElement): void {
  if (!svgEl) return;
  if (!cache.has(svgEl) && svgEl.dataset.newLine === undefined) return;
  const c = cache.get(svgEl);
  if (c && c.layer.parentNode === svgEl) c.layer.remove();
  cache.delete(svgEl);
  delete svgEl.dataset.newLine;
  svgEl.classList.remove('success', 'invalid');
  restoreBuiltins(svgEl);
}

