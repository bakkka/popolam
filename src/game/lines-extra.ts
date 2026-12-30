// Дополнительные стили линии: «Молния», «Цепь», «Мелок», «Змейка», «Паровозик», «Ручей», «Свет».
// Изолированный модуль: рисует свою линию в отдельном слое `.extra-line-layer` внутри
// существующего SVG разреза (`svg.cut-layer`), не трогая группу `.markers`.
//
// Производительность:
//  * никаких SVG-фильтров (feGaussianBlur/feDropShadow) — свечение и тени собраны слоями
//    полупрозрачных обводок, градиентами и CSS-переменными;
//  * геометрия обновляется ИНКРЕМЕНТАЛЬНО: на каждом шаге пути пересобираются только
//    изменившиеся сегменты/последний прогон цепи/новые шпалы/ромбики/пылинки, остальные
//    DOM-узлы переиспользуются (см. syncGeom);
//  * всё «живое» (ручки, блики, пузырьки, искры, бегущие импульсы) живёт в постоянном
//    слое `.xln-fx` и при шаге только переставляется атрибутами — бесконечные
//    CSS-анимации не перезапускаются;
//  * CSS анимирует только transform / opacity / stroke-dashoffset.

export type ExtraLineStyleId = 'bolt' | 'chain' | 'chalk' | 'snake' | 'train' | 'water' | 'glow';

export interface ExtraLineRenderOptions {
  solved: boolean;
  invalid: boolean;
  /** Пользователь ведёт палец по полю (линия ещё рисуется). Влияет на живость анимаций. */
  drawing?: boolean;
}

export const EXTRA_LINE_STYLE_IDS: readonly ExtraLineStyleId[] = [
  'bolt',
  'chain',
  'chalk',
  'snake',
  'train',
  'water',
  'glow',
];

export const EXTRA_LINE_STYLE_META: Record<
  ExtraLineStyleId,
  { name: string; short: string; hint: string; accent: string }
> = {
  bolt: { name: 'Молния', short: 'Молния', hint: 'Неоновый разряд: живой зигзаг, бегущие импульсы, искры и плазменный шар', accent: '#7c6bff' },
  chain: { name: 'Цепь', short: 'Цепь', hint: 'Стальная цепь: звенья, кольца на поворотах и карабин', accent: '#8fa6b0' },
  chalk: { name: 'Мелок', short: 'Мелок', hint: 'Белый мел по грифельной подложке: крошка, пыль, шероховатость', accent: '#79cfc6' },
  snake: { name: 'Змейка', short: 'Змейка', hint: 'Зелёная змейка с ромбиками и головой-ручкой', accent: '#63cd55' },
  train: { name: 'Паровозик', short: 'Паровозик', hint: 'Игрушечная железная дорога: шпалы, рельсы и паровозик с трубой', accent: '#f2a43a' },
  water: { name: 'Ручей', short: 'Ручей', hint: 'Полупрозрачная бирюзовая струя с бликами, пузырьками и каплей', accent: '#2ea5ea' },
  glow: { name: 'Свет', short: 'Свет', hint: 'Тёплое золотое свечение, как раскалённая нить внутри плитки: блики, искры, огонёк', accent: '#ffc233' },
};

export function isExtraLineStyle(id: string): id is ExtraLineStyleId {
  return (EXTRA_LINE_STYLE_IDS as readonly string[]).includes(id);
}

/* =====================================================================================
 *  Геометрия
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

function tr(p: Pt): string {
  return `translate(${f(p[0])} ${f(p[1])})`;
}

function rotateVec(x: number, y: number, deg: number): Pt {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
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
  nx: number;
  ny: number;
  ang: number;
  seg: number;
}

// nx, ny — нормаль «влево» по ходу движения на экране: (uy, -ux)
function atPoint(S: Seg[], d: number): AtPoint {
  let rest = clamp(d, 0, S[S.length - 1].start + S[S.length - 1].len);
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

// Параллельная полилиния на расстоянии dist (dist > 0 — в сторону nx, ny).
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
      const mx = (nx + px) / k;
      const my = (ny + py) / k;
      out.push([s.a[0] + mx * dist, s.a[1] + my * dist]);
    }
    if (i === S.length - 1) out.push([s.b[0] + nx * dist, s.b[1] + ny * dist]);
  }
  return out;
}

// Внутренние точки шероховатого сегмента (без концов): вершины-изломы остаются на месте.
function roughSeg(s: Seg, step: number, amp: number, r: () => number, lo: number, hi: number): Pt[] {
  const k = Math.max(2, Math.ceil(s.len / step));
  const out: Pt[] = [];
  for (let i = 1; i < k; i++) {
    const t = i / k;
    const env = Math.pow(Math.sin(Math.PI * t), 0.55);
    const off = (r() * 2 - 1) * amp * env + (r() < 0.12 ? (r() - 0.5) * amp * 1.6 * env : 0);
    const x = s.a[0] + s.ux * s.len * t + s.uy * off;
    const y = s.a[1] + s.uy * s.len * t - s.ux * off;
    out.push([clamp(x, lo, hi), clamp(y, lo, hi)]);
  }
  return out;
}

function starD(cx: number, cy: number, rO: number, rI: number, n = 4, rot = 0): string {
  const pts: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? rO : rI;
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return polyD(pts, true);
}

// Четырёхлучевая «искра» с вогнутыми сторонами (как в референсе «Свет»).
function sparkD(R: number): string {
  const k = R * 0.14;
  return `M0 ${f(-R)} Q${f(k)} ${f(-k)} ${f(R)} 0 Q${f(k)} ${f(k)} 0 ${f(R)} Q${f(-k)} ${f(k)} ${f(-R)} 0 Q${f(-k)} ${f(-k)} 0 ${f(-R)} Z`;
}

// Капля: острый носик в (0, apex), круглая часть радиуса r с центром в (0, 0).
function dropD(r: number, apex: number): string {
  return `M0 ${f(apex)} C ${f(r * 0.28)} ${f(apex * 0.56)} ${f(r)} ${f(-r * 0.34)} ${f(r)} 0 A ${f(r)} ${f(r)} 0 0 1 ${f(-r)} 0 C ${f(-r)} ${f(-r * 0.34)} ${f(-r * 0.28)} ${f(apex * 0.56)} 0 ${f(apex)} Z`;
}

function arcD(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p0: Pt = [cx + r * Math.cos((a0 * Math.PI) / 180), cy + r * Math.sin((a0 * Math.PI) / 180)];
  const p1: Pt = [cx + r * Math.cos((a1 * Math.PI) / 180), cy + r * Math.sin((a1 * Math.PI) / 180)];
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  const sweep = a1 > a0 ? 1 : 0;
  return `M${f(p0[0])} ${f(p0[1])} A${f(r)} ${f(r)} 0 ${large} ${sweep} ${f(p1[0])} ${f(p1[1])}`;
}

function rrectD(x: number, y: number, w: number, h: number, r: number): string {
  return `M${f(x + r)} ${f(y)} H${f(x + w - r)} A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)} V${f(y + h - r)} A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)} H${f(x + r)} A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)} V${f(y + r)} A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)} Z`;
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
  tipUx: number;
  tipUy: number;
  corners: number[];
  state: LineState;
  /** Сколько начальных вершин пути совпадает с предыдущим вызовом. */
  pref: number;
  /** Длина неизменной части пути (до начала первого изменившегося сегмента). */
  stableArc: number;
  /** Индекс первого изменившегося сегмента (S.length — если все сегменты прежние). */
  firstSeg: number;
}

function makeCtx(uid: string, n: number, pts: Pt[], state: LineState, prev: Pt[]): DrawCtx {
  const S = segsOf(pts);
  const last = S[S.length - 1];
  const L = last.start + last.len;
  const corners: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const ax = pts[i][0] - pts[i - 1][0];
    const ay = pts[i][1] - pts[i - 1][1];
    const bx = pts[i + 1][0] - pts[i][0];
    const by = pts[i + 1][1] - pts[i][1];
    if (Math.abs(ax * by - ay * bx) > 1e-6) corners.push(i);
  }
  const pref = commonPrefix(prev, pts);
  const stableArc = pref >= pts.length ? L : pref >= 2 ? S[Math.min(pref - 1, S.length - 1)].start : 0;
  const firstSeg = Math.min(S.length, pref >= pts.length ? S.length : Math.max(0, pref - 1));
  return {
    uid,
    n,
    pts,
    S,
    L,
    start: pts[0],
    tip: pts[pts.length - 1],
    tipAng: last.ang,
    tipUx: last.ux,
    tipUy: last.uy,
    corners,
    state,
    pref,
    stableArc,
    firstSeg,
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

function appendNodes(host: Element, markup: string): Element[] {
  const t = template(markup);
  const out = Array.from(t.children);
  for (const n of out) host.appendChild(n);
  return out;
}

function setPoints(list: Array<Element | null | undefined>, str: string): void {
  for (const el of list) if (el) el.setAttribute('points', str);
}

/* =====================================================================================
 *  DEFS (без фильтров; цвета — через CSS-переменные для состояний invalid)
 * ===================================================================================== */

function buildDefs(style: ExtraLineStyleId, uid: string): string {
  switch (style) {
    case 'bolt':
      return `<defs>
        <linearGradient id="${uid}-boltGrad" data-x="gBoltGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--xln-bolt-c1,#9df3ff)"/><stop offset="0.45" style="stop-color:var(--xln-bolt-c2,#55c8ff)"/><stop offset="1" style="stop-color:var(--xln-bolt-c3,#7d86ff)"/>
        </linearGradient>
        <radialGradient id="${uid}-boltOrbFill" cx="0.36" cy="0.3" r="0.82">
          <stop offset="0" style="stop-color:var(--xln-bolt-orb0,#ffffff)"/><stop offset="0.34" style="stop-color:var(--xln-bolt-orb1,#b6f4ff)"/><stop offset="0.72" style="stop-color:var(--xln-bolt-orb2,#5f86ff)"/><stop offset="1" style="stop-color:var(--xln-bolt-orb3,#3a2bd6)"/>
        </radialGradient>
        <radialGradient id="${uid}-boltOrbGlow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--xln-bolt-haloC,#8a78ff);stop-opacity:0.62"/><stop offset="0.5" style="stop-color:var(--xln-bolt-haloC,#8a78ff);stop-opacity:0.3"/><stop offset="1" style="stop-color:var(--xln-bolt-haloC,#8a78ff);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
    case 'chain':
      return `<defs>
        <linearGradient id="${uid}-chainFace" x1="0.1" y1="0" x2="0.85" y2="1">
          <stop offset="0" style="stop-color:var(--xln-chn-f0,#ffffff)"/><stop offset="0.28" style="stop-color:var(--xln-chn-f1,#dfe8eb)"/><stop offset="0.56" style="stop-color:var(--xln-chn-f2,#93a8b2)"/><stop offset="0.78" style="stop-color:var(--xln-chn-f3,#cfdadd)"/><stop offset="1" style="stop-color:var(--xln-chn-f4,#7b919c)"/>
        </linearGradient>
        <linearGradient id="${uid}-chainEdge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--xln-chn-e0,#f4f8f9)"/><stop offset="0.45" style="stop-color:var(--xln-chn-e1,#a9bcc4)"/><stop offset="1" style="stop-color:var(--xln-chn-e2,#627985)"/>
        </linearGradient>
        <linearGradient id="${uid}-chainRing" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" style="stop-color:var(--xln-chn-r0,#ffffff)"/><stop offset="0.4" style="stop-color:var(--xln-chn-r1,#c3d2d8)"/><stop offset="0.7" style="stop-color:var(--xln-chn-r2,#7e949f)"/><stop offset="1" style="stop-color:var(--xln-chn-r3,#d4dfe3)"/>
        </linearGradient>
        <linearGradient id="${uid}-chainEnamel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--xln-chn-n0,#8ceee6)"/><stop offset="0.45" style="stop-color:var(--xln-chn-n1,#2fb9b4)"/><stop offset="1" style="stop-color:var(--xln-chn-n2,#187f85)"/>
        </linearGradient>
        <radialGradient id="${uid}-chainRivet" cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" style="stop-color:var(--xln-chn-v0,#ffffff)"/><stop offset="0.4" style="stop-color:var(--xln-chn-v1,#cfdadd)"/><stop offset="1" style="stop-color:var(--xln-chn-v2,#7a909b)"/>
        </radialGradient>
      </defs>`;
    case 'chalk':
      return `<defs>
        <linearGradient id="${uid}-chkStick" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fbf6ea"/><stop offset="1" stop-color="#e8dfcc"/>
        </linearGradient>
        <linearGradient id="${uid}-chkBand" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#5cbfb6"/><stop offset="0.5" stop-color="#8fdcd3"/><stop offset="1" stop-color="#56b7ae"/>
        </linearGradient>
      </defs>`;
    case 'snake':
      return `<defs>
        <linearGradient id="${uid}-snkBody" data-x="gSnkBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--xln-snk-c1,#96e765)"/><stop offset="0.45" style="stop-color:var(--xln-snk-c2,#63cd55)"/><stop offset="1" style="stop-color:var(--xln-snk-c3,#41ac4a)"/>
        </linearGradient>
        <radialGradient id="${uid}-snkHead" cx="0.36" cy="0.26" r="0.86">
          <stop offset="0" style="stop-color:var(--xln-snk-h0,#b3f07f)"/><stop offset="0.45" style="stop-color:var(--xln-snk-h1,#74d65c)"/><stop offset="1" style="stop-color:var(--xln-snk-h2,#46b14b)"/>
        </radialGradient>
      </defs>`;
    case 'train':
      return `<defs>
        <linearGradient id="${uid}-trnWood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style="stop-color:var(--xln-trn-w0,#d79a64)"/><stop offset="0.5" style="stop-color:var(--xln-trn-w1,#b9774a)"/><stop offset="1" style="stop-color:var(--xln-trn-w2,#96582f)"/>
        </linearGradient>
        <linearGradient id="${uid}-trnRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff8866"/><stop offset="0.55" stop-color="#e8563d"/><stop offset="1" stop-color="#cf422e"/>
        </linearGradient>
        <linearGradient id="${uid}-trnAmber" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffe08a"/><stop offset="0.5" stop-color="#f8b144"/><stop offset="1" stop-color="#e8912b"/>
        </linearGradient>
        <radialGradient id="${uid}-trnPuff" cx="0.4" cy="0.34" r="0.78">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#f3f6f7"/><stop offset="1" stop-color="#d7e0e4"/>
        </radialGradient>
        <radialGradient id="${uid}-trnLamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#fff6c9" stop-opacity="0.95"/><stop offset="0.55" stop-color="#ffe27a" stop-opacity="0.5"/><stop offset="1" stop-color="#ffe27a" stop-opacity="0"/>
        </radialGradient>
      </defs>`;
    case 'water':
      return `<defs>
        <linearGradient id="${uid}-watAqua" data-x="gWatAqua" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--xln-wat-wt0,#7ee0fd)"/><stop offset="0.5" style="stop-color:var(--xln-wat-wt1,#35aeee)"/><stop offset="1" style="stop-color:var(--xln-wat-wt2,#2486dc)"/>
        </linearGradient>
        <linearGradient id="${uid}-watDropBig" x1="0.15" y1="0" x2="0.8" y2="1">
          <stop offset="0" style="stop-color:var(--xln-wat-wd0,#e9fbff)"/><stop offset="0.3" style="stop-color:var(--xln-wat-wd1,#8fe1ff)"/><stop offset="0.68" style="stop-color:var(--xln-wat-wd2,#35aeee)"/><stop offset="1" style="stop-color:var(--xln-wat-wd3,#1b78cf)"/>
        </linearGradient>
        <linearGradient id="${uid}-watDropSmall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--xln-wat-ws0,#aeeaff)"/><stop offset="1" style="stop-color:var(--xln-wat-ws1,#2a9be6)"/>
        </linearGradient>
      </defs>`;
    case 'glow':
      return `<defs>
        <linearGradient id="${uid}-glwBody" data-x="gGlowBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--xln-glw-g1,#ffb42a)"/><stop offset="0.5" style="stop-color:var(--xln-glw-g2,#ffe36b)"/><stop offset="1" style="stop-color:var(--xln-glw-g3,#ffbe35)"/>
        </linearGradient>
        <radialGradient id="${uid}-glwOrb" cx="0.38" cy="0.34" r="0.8">
          <stop offset="0" style="stop-color:var(--xln-glw-o0,#ffffff)"/><stop offset="0.36" style="stop-color:var(--xln-glw-o1,#fff6c2)"/><stop offset="0.72" style="stop-color:var(--xln-glw-o2,#ffd24a)"/><stop offset="1" style="stop-color:var(--xln-glw-o3,#ff9d1f)"/>
        </radialGradient>
        <radialGradient id="${uid}-glwHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style="stop-color:var(--xln-glw-haloC,#ffd23f);stop-opacity:0.56"/><stop offset="0.5" style="stop-color:var(--xln-glw-haloC,#ffd23f);stop-opacity:0.24"/><stop offset="1" style="stop-color:var(--xln-glw-haloC,#ffd23f);stop-opacity:0"/>
        </radialGradient>
      </defs>`;
  }
}

/* =====================================================================================
 *  Состояния геометрии по стилям
 * ===================================================================================== */

interface BoltState {
  segInner: Pt[][];
  layers: Element[];
  forkHost: SVGGElement;
  forkKey: string;
  zip: string;
}
interface ChainRunState {
  start: number;
  end: number;
  count: number;
  idxStart: number;
  faces: Element[];
  edges: Element[];
}
interface ChainState {
  runs: ChainRunState[];
  rings: Map<number, Element>;
  facesHost: SVGGElement;
  ringsHost: SVGGElement;
  edgesHost: SVGGElement;
  shadow: Element;
}
interface Anchored {
  d: number;
  el: Element;
}
interface ChalkState {
  inner: Pt[][][];
  lines: Element[];
  scuffs: Anchored[];
  dust: Anchored[];
  grain: Anchored[];
  crumbs: Map<number, Element>;
  scuffHost: SVGGElement;
  grainHost: SVGGElement;
  dustHost: SVGGElement;
  crumbHost: SVGGElement;
}
interface SnakeState {
  spots: Anchored[];
  tail: Anchored[];
  spotsHost: SVGGElement;
  tailHost: SVGGElement;
  lines: Element[];
}
interface TrainState {
  sleepers: Array<{ d: number; el: Element | null }>;
  sleeperHost: SVGGElement;
  lines: Element[];
}
interface GlowState {
  layers: Element[];
  sparks: Map<number, Element>;
  sparkHost: SVGGElement;
  zip: string;
}

/* =====================================================================================
 *  Скелеты геометрии (создаются один раз при создании слоя)
 * ===================================================================================== */

function initGeom(style: ExtraLineStyleId, geom: SVGGElement, uid: string): unknown {
  switch (style) {
    case 'bolt': {
      geom.innerHTML = `<g class="xln-bolt-aura">
          <polyline class="xln-bolt-aura-far" points="" fill="none" stroke="var(--xln-bolt-auraF,#6b4dff)" stroke-width="0.34" stroke-linecap="round" stroke-linejoin="round" opacity="0.34"/>
          <polyline class="xln-bolt-aura-near" points="" fill="none" stroke="var(--xln-bolt-auraN,#4fd2ff)" stroke-width="0.195" stroke-linecap="round" stroke-linejoin="round" opacity="0.62"/>
        </g>
        <g class="xln-bolt-body">
          <g class="xln-bolt-forks" fill="none" stroke-linecap="round" stroke-linejoin="round"></g>
          <polyline points="" fill="none" stroke="var(--xln-bolt-outline,#2a1c78)" stroke-width="0.15" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline points="" fill="none" stroke="var(--xln-bolt-mid,#3f86ff)" stroke-width="0.1" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline points="" fill="none" stroke="url(#${uid}-boltGrad)" stroke-width="0.086" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline points="" fill="none" stroke="var(--xln-bolt-core,#ffffff)" stroke-width="0.04" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`;
      return {
        segInner: [],
        layers: Array.from(geom.querySelectorAll('polyline')),
        forkHost: geom.querySelector('.xln-bolt-forks') as SVGGElement,
        forkKey: '',
        zip: '',
      } as BoltState;
    }
    case 'chain': {
      geom.innerHTML = `<polyline class="xln-chain-shadow" points="" transform="translate(0 0.045)" fill="none" stroke="var(--xln-chn-shadow,rgba(16,36,44,0.24))" stroke-width="0.2" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="xln-chain-body">
          <g class="xln-chain-faces"></g>
          <g class="xln-chain-rings"></g>
          <g class="xln-chain-edges"></g>
        </g>`;
      return {
        runs: [],
        rings: new Map<number, Element>(),
        facesHost: geom.querySelector('.xln-chain-faces') as SVGGElement,
        ringsHost: geom.querySelector('.xln-chain-rings') as SVGGElement,
        edgesHost: geom.querySelector('.xln-chain-edges') as SVGGElement,
        shadow: geom.querySelector('.xln-chain-shadow') as Element,
      } as ChainState;
    }
    case 'chalk': {
      geom.innerHTML = `<g class="xln-chk-body">
          <polyline class="xln-chk-cast" points="" transform="translate(0 0.05)" fill="none" stroke="var(--xln-chk-cast,rgba(29,54,64,0.26))" stroke-width="0.3" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline class="xln-chk-slate" points="" fill="none" style="stroke:var(--xln-chk-slate,#26434b)" stroke-width="0.3" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline class="xln-chk-slate xln-chk-slate2" points="" fill="none" style="stroke:var(--xln-chk-slate2,#2d4d55)" stroke-width="0.272" stroke-linecap="round" stroke-linejoin="round"/>
          <g class="xln-chk-scuff"></g>
          <polyline class="xln-chk-mint" points="" fill="none" style="stroke:var(--xln-chk-mint,#8fd9d2)" stroke-width="0.222" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1.1 0.03 0.5 0.025 0.8 0.04"/>
          <polyline class="xln-chk-white xln-chk-white1" points="" fill="none" style="stroke:var(--xln-chk-white,#fffdf4)" stroke-width="0.196" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1.35 0.035 0.55 0.03 0.85 0.045 0.4 0.03"/>
          <polyline class="xln-chk-white xln-chk-white2" points="" fill="none" style="stroke:var(--xln-chk-white,#fffdf4)" stroke-width="0.11" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.5 0.06 0.9 0.045 0.3 0.05" opacity="0.95"/>
          <g class="xln-chk-grain"></g>
          <g class="xln-chk-crumb"></g>
          <g class="xln-chk-crumbs"></g>
        </g>`;
      return {
        inner: [],
        lines: Array.from(geom.querySelectorAll('polyline')) as Element[],
        scuffs: [],
        dust: [],
        grain: [],
        crumbs: new Map<number, Element>(),
        scuffHost: geom.querySelector('.xln-chk-scuff') as SVGGElement,
        grainHost: geom.querySelector('.xln-chk-grain') as SVGGElement,
        dustHost: geom.querySelector('.xln-chk-crumbs') as SVGGElement,
        crumbHost: geom.querySelector('.xln-chk-crumb') as SVGGElement,
      } as ChalkState;
    }
    case 'snake': {
      geom.innerHTML = `<polyline class="xln-snk-cast" points="" transform="translate(0 0.05)" fill="none" stroke="var(--xln-snk-shadow,rgba(20,60,40,0.24))" stroke-width="0.25" stroke-linecap="round" stroke-linejoin="round" opacity="0.78"/>
        <g class="xln-snk-bodywrap">
          <polyline class="xln-snk-outline" points="" fill="none" stroke="var(--xln-snk-outline,#1d5636)" stroke-width="0.25" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline class="xln-snk-fill" points="" fill="none" stroke="url(#${uid}-snkBody)" stroke-width="0.2" stroke-linecap="round" stroke-linejoin="round"/>
          <g class="xln-snk-tail"></g>
          <g class="xln-snk-spots"></g>
        </g>`;
      return {
        spots: [],
        tail: [],
        spotsHost: geom.querySelector('.xln-snk-spots') as SVGGElement,
        tailHost: geom.querySelector('.xln-snk-tail') as SVGGElement,
        lines: Array.from(geom.querySelectorAll('polyline')) as Element[],
      } as SnakeState;
    }
    case 'train': {
      const rail = `<g class="xln-trn-rail">
          <polyline points="" fill="none" stroke="var(--xln-trn-railD,#2b3a42)" stroke-width="0.078" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline points="" fill="none" stroke="var(--xln-trn-railS,#dfe8eb)" stroke-width="0.046" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline points="" fill="none" stroke="var(--xln-trn-railH,#ffffff)" stroke-width="0.016" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
        </g>`;
      geom.innerHTML = `<polyline class="xln-trn-cast" points="" transform="translate(0 0.05)" fill="none" stroke="var(--xln-trn-shadow,rgba(36,22,12,0.22))" stroke-width="0.42" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="xln-trn-ballast"><polyline points="" fill="none" stroke="var(--xln-trn-ballast,#3a2a1c)" stroke-width="0.34" stroke-linecap="round" stroke-linejoin="round"/></g>
        <g class="xln-trn-sleepers"></g>
        <g class="xln-trn-rails">${rail}${rail}</g>`;
      return {
        sleepers: [],
        sleeperHost: geom.querySelector('.xln-trn-sleepers') as SVGGElement,
        lines: Array.from(geom.querySelectorAll('polyline')) as Element[],
      } as TrainState;
    }
    case 'water': {
      geom.innerHTML = `<g class="xln-wat-body">
          <polyline class="xln-wat-cast" points="" transform="translate(0 0.05)" fill="none" stroke="var(--xln-wat-shadow,rgba(15,54,104,0.24))" stroke-width="0.3" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>
          <polyline class="xln-wat-outline" points="" fill="none" stroke="var(--xln-wat-outline,#17407a)" stroke-width="0.286" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
          <polyline class="xln-wat-fill" points="" fill="none" stroke="url(#${uid}-watAqua)" stroke-width="0.226" stroke-linecap="round" stroke-linejoin="round" opacity="0.93"/>
          <polyline class="xln-wat-shade" points="" fill="none" stroke="var(--xln-wat-shade,#1668c2)" stroke-width="0.054" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>
          <polyline class="xln-wat-light" points="" fill="none" stroke="var(--xln-wat-light,#a8ecff)" stroke-width="0.06" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>
        </g>`;
      return { lines: Array.from(geom.querySelectorAll('polyline')) as Element[] };
    }
    case 'glow': {
      geom.innerHTML = `<g class="xln-glow-aura">
          <polyline class="xln-glow-h1" points="" fill="none" stroke="var(--xln-glw-h1,#ffb12b)" stroke-width="0.36" stroke-linecap="round" stroke-linejoin="round" opacity="0.16"/>
          <polyline class="xln-glow-h2" points="" fill="none" stroke="var(--xln-glw-h2,#ffc43d)" stroke-width="0.27" stroke-linecap="round" stroke-linejoin="round" opacity="0.26"/>
        </g>
        <g class="xln-glow-body">
          <polyline class="xln-glow-rim" points="" fill="none" stroke="var(--xln-glw-rim,#8a4c07)" stroke-width="0.222" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>
          <polyline class="xln-glow-h3" points="" fill="none" stroke="var(--xln-glw-h3,#ffd75a)" stroke-width="0.178" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>
          <polyline class="xln-glow-fill" points="" fill="none" stroke="url(#${uid}-glwBody)" stroke-width="0.136" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline class="xln-glow-core" points="" fill="none" stroke="var(--xln-glw-core,#fffbe4)" stroke-width="0.072" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline class="xln-glow-hot" points="" fill="none" stroke="var(--xln-glw-hot,#ffffff)" stroke-width="0.032" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>
        </g>
        <g class="xln-glow-sparks"></g>`;
      return {
        layers: Array.from(geom.querySelectorAll('polyline')) as Element[],
        sparks: new Map<number, Element>(),
        sparkHost: geom.querySelector('.xln-glow-sparks') as SVGGElement,
        zip: '',
      } as GlowState;
    }
  }
}

/* =====================================================================================
 *  Синхронизация геометрии (инкрементальная)
 * ===================================================================================== */

// Универсальная синхронизация «привязанных к длине дуги» элементов: массив растёт с конца,
// существующие узлы не трогаются; позиции вычисляются детерминированно по индексу.
function syncAnchored(
  arr: Anchored[],
  host: SVGGElement,
  ctx: DrawCtx,
  limit: number,
  stableMargin: number,
  prm: { start: number; step: number; jitter: number; seed: number },
  make: (p: AtPoint, r: () => number, d: number, i: number) => string,
): void {
  const cut = ctx.stableArc - stableMargin;
  while (arr.length && arr[arr.length - 1].d > cut) arr.pop()!.el.remove();
  for (let i = arr.length; ; i++) {
    const r = rng(prm.seed + i * 7919);
    const d = prm.start + i * prm.step + (r() - 0.5) * prm.jitter;
    if (d > limit) break;
    const p = atPoint(ctx.S, d);
    const el = makeNode(make(p, r, d, i));
    host.appendChild(el);
    arr.push({ d, el });
  }
}

// Синхронизация элементов, привязанных к вершинам-изломам (кольца, искры, крошки).
function syncCorners<T extends Element>(
  map: Map<number, T>,
  ctx: DrawCtx,
  host: SVGGElement,
  create: (ci: number) => Element,
): void {
  const ok = ctx.pref >= ctx.pts.length ? ctx.pts.length : ctx.pref;
  const want = new Set<number>();
  for (const ci of ctx.corners) if (ci <= ok - 1) want.add(ci);
  for (const [ci, el] of Array.from(map.entries())) {
    if (!want.has(ci)) {
      el.remove();
      map.delete(ci);
    }
  }
  for (const ci of ctx.corners) {
    if (ci > ok - 1 || map.has(ci)) continue;
    const el = create(ci);
    host.appendChild(el);
    map.set(ci, el as T);
  }
}

/* ---------- 1. Молния ---------- */

function boltSeg(s: Seg, n: number, idx: number): Pt[] {
  const r = rng(0xb017 + (idx + 1) * 2654435761);
  const nx = s.uy;
  const ny = -s.ux;
  const m = Math.max(2, Math.round(s.len / 0.16));
  let sign = idx % 2 === 0 ? -1 : 1;
  const out: Pt[] = [];
  for (let k = 1; k < m; k++) {
    const t = (k + (r() - 0.5) * 0.5) / m;
    const d = Math.max(0.045, Math.min(s.len - 0.045, t * s.len));
    sign = -sign;
    const edge = k <= 1 || k >= m - 1 ? 0.62 : 1;
    const amp = (0.052 + r() * 0.046) * edge;
    out.push([
      clamp(s.a[0] + s.ux * d + nx * sign * amp, 0.07, n - 0.07),
      clamp(s.a[1] + s.uy * d + ny * sign * amp, 0.07, n - 0.07),
    ]);
  }
  return out;
}

function buildBoltForks(ctx: DrawCtx, st: BoltState): string {
  let out = '';
  for (const ci of ctx.corners.slice(0, 4)) {
    const inner = st.segInner[ci - 1];
    if (!inner || !inner.length) continue;
    const z0 = inner[inner.length - 1];
    const zPrev = inner.length > 1 ? inner[inner.length - 2] : ctx.pts[ci - 1];
    const dx = z0[0] - zPrev[0];
    const dy = z0[1] - zPrev[1];
    const dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl;
    const uy = dy / dl;
    const nx = uy;
    const ny = -ux;
    const fr = rng(0xf04c + ci * 7919);
    const side = fr() < 0.5 ? 1 : -1;
    let bx = nx * side + ux * 0.5;
    let by = ny * side + uy * 0.5;
    const bl = Math.hypot(bx, by) || 1;
    bx /= bl;
    by /= bl;
    const px = -by;
    const py = bx;
    const raw: Array<[number, number]> = [
      [0, 0],
      [0.1 + fr() * 0.02, 0.026],
      [0.19 + fr() * 0.02, -0.02],
      [0.27 + fr() * 0.03, 0.018],
    ];
    const bp: Pt[] = raw.map(([d, o]) => [
      clamp(z0[0] + bx * d + px * o, 0.05, ctx.n - 0.05),
      clamp(z0[1] + by * d + py * o, 0.05, ctx.n - 0.05),
    ]);
    if (Math.hypot(bp[3][0] - bp[0][0], bp[3][1] - bp[0][1]) < 0.13) continue;
    const col = ci % 2 ? 'var(--xln-bolt-forkY,#ffe56b)' : 'var(--xln-bolt-forkC,#69dcff)';
    const p = ptsStr(bp);
    out += `<polyline points="${p}" fill="none" stroke="var(--xln-bolt-outline,#2a1c78)" stroke-width="0.072" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${p}" fill="none" stroke="${col}" stroke-width="0.032" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}

function syncBolt(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as BoltState;
  const S = ctx.S;
  if (st.segInner.length > S.length) st.segInner.length = S.length;
  for (let i = ctx.firstSeg; i < S.length; i++) st.segInner[i] = boltSeg(S[i], ctx.n, i);

  const z: Pt[] = [[ctx.pts[0][0], ctx.pts[0][1]]];
  for (let i = 0; i < S.length; i++) {
    const inner = st.segInner[i];
    for (const p of inner) z.push(p);
    z.push([ctx.pts[i + 1][0], ctx.pts[i + 1][1]]);
  }
  const zip = ptsStr(z);
  st.zip = zip;
  setPoints(st.layers, zip);

  const key = ctx.corners.slice(0, 4).join(',');
  if (key !== st.forkKey) {
    st.forkKey = key;
    st.forkHost.innerHTML = buildBoltForks(ctx, st);
  }
}

/* ---------- 2. Цепь ---------- */

interface ChainRunMeta {
  start: number;
  end: number;
  count: number;
  len: number;
  ang: number;
  ux: number;
  uy: number;
  ax: number;
  ay: number;
  rl: number;
  trim: number;
}

function chainRunsMeta(ctx: DrawCtx): ChainRunMeta[] {
  const pts = ctx.pts;
  const bounds: number[] = [0, ...ctx.corners, pts.length - 1];
  const out: ChainRunMeta[] = [];
  for (let k = 0; k < bounds.length - 1; k++) {
    const ia = bounds[k];
    const ib = bounds[k + 1];
    const a = pts[ia];
    const b = pts[ib];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const trim = Math.min(0.11, len * 0.3);
    const rl = len - trim * 2;
    if (rl < 0.1) continue;
    out.push({
      start: ia,
      end: ib,
      count: Math.max(2, Math.round(rl / 0.15)),
      len,
      ang: (Math.atan2(dy, dx) * 180) / Math.PI,
      ux: dx / len,
      uy: dy / len,
      ax: a[0],
      ay: a[1],
      rl,
      trim,
    });
  }
  return out;
}

function chainFlyVars(px: number, py: number, angDeg: number, mid: AtPoint, r: () => number): string {
  let ox = px - mid.x;
  let oy = py - mid.y;
  const ol = Math.hypot(ox, oy) || 1;
  ox /= ol;
  oy /= ol;
  const dist = 0.5 + r() * 0.55;
  const [lx, ly] = rotateVec(ox * dist, oy * dist, -angDeg);
  return `--rx:${f(lx)};--ry:${f(ly)};--rr:${Math.round((r() - 0.5) * 260)}`;
}

function chainRunMarkup(meta: ChainRunMeta, idxStart: number, mid: AtPoint, uid: string): { faces: string; edges: string } {
  let faces = '';
  let edges = '';
  for (let i = 0; i < meta.count; i++) {
    const idx = idxStart + i;
    const dist = meta.trim + meta.rl * ((i + 0.5) / meta.count);
    const x = meta.ax + meta.ux * dist;
    const y = meta.ay + meta.uy * dist;
    const r = rng(0xc4a1 + idx * 7919);
    const open = `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(meta.ang)})"><g class="xln-chain-link ${idx % 2 === 0 ? 'face' : 'edge'}" style="--i:${idx};${chainFlyVars(x, y, meta.ang, mid, r)}">`;
    if (idx % 2 === 0) {
      faces += `${open}<path d="${rrectD(-0.135, -0.094, 0.27, 0.188, 0.094)} ${rrectD(-0.08, -0.044, 0.16, 0.088, 0.044)}" fill="url(#${uid}-chainFace)" fill-rule="evenodd" stroke="var(--xln-chn-dark,#22313a)" stroke-width="0.028" stroke-linejoin="round"/><path d="M-0.092 -0.064 H0.028" fill="none" stroke="var(--xln-chn-hi,#ffffff)" stroke-width="0.02" stroke-linecap="round" opacity="0.9"/><path d="M0.088 0.066 H-0.02" fill="none" stroke="var(--xln-chn-lo,#5d7480)" stroke-width="0.014" stroke-linecap="round" opacity="0.55"/></g></g>`;
    } else {
      const inlay =
        idx % 3 === 0
          ? `<rect x="-0.031" y="-0.037" width="0.062" height="0.074" rx="0.018" fill="url(#${uid}-chainEnamel)" stroke="var(--xln-chn-dark,#22313a)" stroke-width="0.016"/><path d="M-0.019 -0.012 H0.007" fill="none" stroke="var(--xln-chn-hi,#ffffff)" stroke-width="0.012" stroke-linecap="round" opacity="0.75"/>`
          : '';
      edges += `${open}<rect x="-0.112" y="-0.038" width="0.224" height="0.076" rx="0.038" fill="url(#${uid}-chainEdge)" stroke="var(--xln-chn-dark,#22313a)" stroke-width="0.026"/>${inlay}<path d="M-0.078 -0.016 H-0.048" fill="none" stroke="var(--xln-chn-hi,#ffffff)" stroke-width="0.018" stroke-linecap="round" opacity="0.88"/></g></g>`;
    }
  }
  return { faces, edges };
}

function syncChain(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as ChainState;
  const metas = chainRunsMeta(ctx);
  const old = st.runs;
  const mid = atPoint(ctx.S, ctx.L / 2);

  // 1. Какой префикс прогонов остался прежним?
  let keep = 0;
  let idxStart = 0;
  while (keep < old.length && keep < metas.length) {
    const o = old[keep];
    const m = metas[keep];
    if (o.start !== m.start || o.end !== m.end || o.count !== m.count || o.idxStart !== idxStart || m.end > ctx.pref - 1) break;
    idxStart += m.count;
    keep++;
  }
  // 2. Убираем изменившиеся прогоны.
  for (let r = keep; r < old.length; r++) {
    for (const el of old[r].faces) el.remove();
    for (const el of old[r].edges) el.remove();
  }
  old.length = keep;
  // 3. Достраиваем новые прогоны.
  for (let r = keep; r < metas.length; r++) {
    const m = metas[r];
    const mk = chainRunMarkup(m, idxStart, mid, ctx.uid);
    const faces = mk.faces ? appendNodes(st.facesHost, mk.faces) : [];
    const edges = mk.edges ? appendNodes(st.edgesHost, mk.edges) : [];
    old.push({ start: m.start, end: m.end, count: m.count, idxStart, faces, edges });
    idxStart += m.count;
  }
  // 4. Кольца на изломах.
  syncCorners(st.rings, ctx, st.ringsHost, (ci) => {
    const [x, y] = ctx.pts[ci];
    return makeNode(`<g transform="translate(${f(x)} ${f(y)})"><g class="xln-chain-ring" style="--i:0"><circle r="0.09" fill="none" stroke="var(--xln-chn-dark,#22313a)" stroke-width="0.076"/><circle r="0.09" fill="none" stroke="url(#${ctx.uid}-chainRing)" stroke-width="0.042"/><path d="M-0.068 -0.05 A0.09 0.09 0 0 1 0.03 -0.085" fill="none" stroke="var(--xln-chn-hi,#ffffff)" stroke-width="0.018" stroke-linecap="round" opacity="0.9"/></g></g>`);
  });
  // 5. Тень под цепью.
  st.shadow.setAttribute('points', ptsStr(ctx.pts));
}

/* ---------- 3. Мелок ---------- */

const CHALK_V: Array<{ step: number; amp: number }> = [
  { step: 0.09, amp: 0.016 },
  { step: 0.11, amp: 0.021 },
  { step: 0.08, amp: 0.018 },
  { step: 0.065, amp: 0.022 },
  { step: 0.055, amp: 0.026 },
];

function syncChalk(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as ChalkState;
  const S = ctx.S;
  const lo = 0.03;
  const hi = ctx.n - 0.03;

  for (let v = 0; v < CHALK_V.length; v++) {
    const conf = CHALK_V[v];
    const segsArr = st.inner;
    if (!segsArr[v]) segsArr[v] = [];
    segsArr[v].length = S.length; // отбрасываем сегменты за пределами нового пути
    for (let i = ctx.firstSeg; i < S.length; i++) {
      segsArr[v][i] = roughSeg(S[i], conf.step, conf.amp, rng(0x9c4a1 + (v + 1) * 7919 + (i + 1) * 104729), lo, hi);
    }
    const flat: Pt[] = [[ctx.pts[0][0], ctx.pts[0][1]]];
    for (let i = 0; i < S.length; i++) {
      for (const p of segsArr[v][i]) flat.push(p);
      const b = ctx.pts[i + 1];
      flat.push([b[0], b[1]]);
    }
    st.lines[v].setAttribute('points', ptsStr(flat));
  }

  // Царапины-штрихи грифеля
  syncAnchored(st.scuffs, st.scuffHost, ctx, ctx.L - 0.02, 0.03, { start: 0.09, step: 0.3, jitter: 0.14, seed: 0x5c0f }, (p, r) => {
    const len = 0.05 + r() * 0.12;
    const off = (r() - 0.5) * 0.2;
    const skew = (r() - 0.5) * 0.45;
    const x1 = p.x + p.nx * off - p.ux * (len / 2);
    const y1 = p.y + p.ny * off - p.uy * (len / 2);
    const x2 = p.x + p.nx * (off + len * skew) + p.ux * (len / 2);
    const y2 = p.y + p.ny * (off + len * skew) + p.uy * (len / 2);
    const light = r() < 0.6;
    const col = light ? 'var(--xln-chk-scuffL,#9adfd7)' : 'var(--xln-chk-scuffD,#17313a)';
    return `<path d="M${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)}" fill="none" style="stroke:${col}" stroke-width="${f(0.011 + r() * 0.012)}" stroke-linecap="round" opacity="${f(0.26 + r() * 0.3)}"/>`;
  });

  // Крупинки внутри меловой полосы
  syncAnchored(st.grain, st.grainHost, ctx, ctx.L - 0.06, 0.03, { start: 0.1, step: 0.34, jitter: 0.16, seed: 0x9a17 }, (p, r) => {
    const off = (r() - 0.5) * 0.15;
    const x = clamp(p.x + p.nx * off, 0.035, ctx.n - 0.035);
    const y = clamp(p.y + p.ny * off, 0.035, ctx.n - 0.035);
    const rad = 0.007 + r() * 0.009;
    const dark = r() < 0.35;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="${dark ? '#26434b' : 'var(--xln-chk-white,#fffdf4)'}" opacity="${f(dark ? 0.3 : 0.75)}"/>`;
  });

  // Крошки покрупнее у поворотов
  syncCorners(st.crumbs, ctx, st.crumbHost, (ci) => {
    const [cx, cy] = ctx.pts[ci];
    const r = rng(0xcf0 + ci * 7919);
    let s = '';
    for (let k = 0; k < 2; k++) {
      const a = r() * Math.PI * 2;
      const dist = 0.2 + r() * 0.08;
      const x = clamp(cx + Math.cos(a) * dist, 0.06, ctx.n - 0.06);
      const y = clamp(cy + Math.sin(a) * dist, 0.06, ctx.n - 0.06);
      const rad = 0.016 + r() * 0.01;
      s += `<path d="${starD(x, y, rad * 1.6, rad * 0.8, 3, r() * 60)}" style="fill:var(--xln-chk-dustA,#fffdf4)" opacity="0.9"/>`;
    }
    return makeNode(s);
  });

  // Пыль вокруг мела
  syncAnchored(st.dust, st.dustHost, ctx, ctx.L - 0.02, 0.03, { start: 0.06, step: 0.2, jitter: 0.1, seed: 0xd057 }, (p, r) => {
    const side = r() < 0.5 ? -1 : 1;
    const dist = 0.2 + r() * r() * 0.22;
    const x = clamp(p.x + p.nx * side * dist + (r() - 0.5) * 0.05, 0.035, ctx.n - 0.035);
    const y = clamp(p.y + p.ny * side * dist + (r() - 0.5) * 0.05, 0.035, ctx.n - 0.035);
    const rad = 0.006 + r() * 0.011;
    const kind = r();
    if (kind < 0.55) return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" style="fill:var(--xln-chk-dustA,#fffdf4)" opacity="${f(0.72 + r() * 0.25)}"/>`;
    if (kind < 0.82) return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" style="fill:var(--xln-chk-dustB,#a9e3dc)" opacity="${f(0.6 + r() * 0.25)}"/>`;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="#31505a" opacity="${f(0.4 + r() * 0.25)}"/>`;
  });
}

/* ---------- 4. Змейка ---------- */

function snakeSpotMarkup(p: AtPoint, r: () => number): string {
  const lat = 0.06 + r() * 0.008;
  return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><rect x="-0.043" y="-0.043" width="0.086" height="0.086" rx="0.018" transform="rotate(45)" fill="var(--xln-snk-spot,#f8f2ae)" stroke="var(--xln-snk-spotS,#1d5636)" stroke-width="0.014"/><rect x="-0.018" y="-0.018" width="0.036" height="0.036" rx="0.01" transform="rotate(45)" fill="var(--xln-snk-spotHi,#fffbd6)" opacity="0.85"/><circle cx="0" cy="${f(lat)}" r="0.016" fill="var(--xln-snk-spotDot,#2e8a45)" opacity="0.85"/><circle cx="0" cy="${f(-lat)}" r="0.016" fill="var(--xln-snk-spotDot,#2e8a45)" opacity="0.85"/></g>`;
}

function syncSnake(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as SnakeState;
  const str = ptsStr(ctx.pts);
  setPoints(st.lines, str);

  syncAnchored(st.spots, st.spotsHost, ctx, ctx.L - 0.34, 0.02, { start: 0.26, step: 0.25, jitter: 0, seed: 0x5a4e }, (p, r) => snakeSpotMarkup(p, r));
  syncAnchored(st.tail, st.tailHost, ctx, Math.min(ctx.L - 0.2, 0.2), 0.02, { start: 0.08, step: 0.05, jitter: 0, seed: 0x7a17 }, (p) => {
    return `<path d="M0 -0.06 L0 0.06" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})" fill="none" stroke="var(--xln-snk-spot,#f8f2ae)" stroke-width="0.022" stroke-linecap="round" opacity="0.65"/>`;
  });
}

/* ---------- 5. Паровозик ---------- */

function trainSleeperMarkup(p: AtPoint, uid: string): string {
  return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="xln-trn-sleeper"><rect x="-0.052" y="-0.2" width="0.104" height="0.4" rx="0.03" fill="url(#${uid}-trnWood)" stroke="var(--xln-trn-woodS,#4a2a16)" stroke-width="0.024"/><rect x="-0.036" y="-0.172" width="0.02" height="0.344" rx="0.01" fill="var(--xln-trn-woodH,#f0c08f)" opacity="0.6"/><path d="M-0.006 -0.12 V-0.05 M0.008 0.03 V0.11" fill="none" stroke="var(--xln-trn-woodG,#74401f)" stroke-width="0.013" stroke-linecap="round" opacity="0.55"/></g></g>`;
}

function syncTrain(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as TrainState;
  const pts = ctx.pts;
  st.lines[0].setAttribute('points', ptsStr(pts)); // cast
  st.lines[1].setAttribute('points', ptsStr(pts)); // ballast
  const railL = offsetPolyline(pts, 0.095);
  const railR = offsetPolyline(pts, -0.095);
  for (let k = 0; k < 3; k++) {
    st.lines[2 + k].setAttribute('points', ptsStr(railL));
    st.lines[5 + k].setAttribute('points', ptsStr(railR));
  }

  const cut = ctx.stableArc - 0.14;
  while (st.sleepers.length && st.sleepers[st.sleepers.length - 1].d > cut) {
    const last = st.sleepers.pop()!;
    if (last.el) last.el.remove();
  }
  for (let i = st.sleepers.length; ; i++) {
    const d = 0.1 + i * 0.2;
    if (d > ctx.L - 0.04) break;
    const p = atPoint(ctx.S, d);
    let el: Element | null = null;
    const nearCorner = ctx.corners.some((ci) => Math.hypot(p.x - pts[ci][0], p.y - pts[ci][1]) < 0.12);
    if (!nearCorner) {
      el = makeNode(trainSleeperMarkup(p, ctx.uid));
      st.sleeperHost.appendChild(el);
    }
    st.sleepers.push({ d, el });
  }
}

/* ---------- 6. Ручей ---------- */

function syncWater(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as { lines: Element[] };
  const pts = ctx.pts;
  const str = ptsStr(pts);
  const lower = ptsStr(offsetPolyline(pts, -0.06));
  const light = ptsStr(offsetPolyline(pts, 0.048));
  st.lines[0].setAttribute('points', str); // cast
  st.lines[1].setAttribute('points', str); // outline
  st.lines[2].setAttribute('points', str); // fill
  st.lines[3].setAttribute('points', lower); // shade
  st.lines[4].setAttribute('points', light); // light band
}

/* ---------- 7. Свет ---------- */

function glowSparkMarkup(x: number, y: number, r: () => number): string {
  const R = 0.072 + r() * 0.042;
  const rot = Math.round((r() - 0.5) * 30);
  return `<g transform="translate(${f(x)} ${f(y)})"><g transform="rotate(${rot})"><path d="${sparkD(R)}" fill="var(--xln-glw-star,#fff8d8)"/><circle cx="${f(R * 0.95)}" cy="${f(-R * 0.85)}" r="${f(0.018 + r() * 0.014)}" fill="var(--xln-glw-star2,#ffe680)"/></g></g>`;
}

function syncGlow(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as GlowState;
  const zip = ptsStr(ctx.pts);
  st.zip = zip;
  setPoints(st.layers, zip);
  syncCorners(st.sparks, ctx, st.sparkHost, (ci) => {
    const r = rng(0x9107 + ci * 7919);
    const x = clamp(ctx.pts[ci][0] + (r() - 0.5) * 0.08, 0.06, ctx.n - 0.06);
    const y = clamp(ctx.pts[ci][1] + (r() - 0.5) * 0.08, 0.06, ctx.n - 0.06);
    return makeNode(glowSparkMarkup(x, y, r));
  });
}

function syncGeom(c: LayerCache, ctx: DrawCtx): void {
  switch (c.style) {
    case 'bolt':
      syncBolt(c, ctx);
      break;
    case 'chain':
      syncChain(c, ctx);
      break;
    case 'chalk':
      syncChalk(c, ctx);
      break;
    case 'snake':
      syncSnake(c, ctx);
      break;
    case 'train':
      syncTrain(c, ctx);
      break;
    case 'water':
      syncWater(c, ctx);
      break;
    case 'glow':
      syncGlow(c, ctx);
      break;
  }
}

/* =====================================================================================
 *  FX: постоянные анимированные узлы (создаются один раз)
 * ===================================================================================== */

function boltFx(uid: string): string {
  const glyph = (() => {
    const src: Pt[] = [
      [0.18, -0.5],
      [-0.34, 0.06],
      [0.02, 0.06],
      [-0.18, 0.5],
      [0.36, -0.1],
      [0.0, -0.1],
    ];
    return polyD(src.map(([x, y]) => [x * 0.21, y * 0.21] as Pt), true);
  })();
  const arcs: Array<{ d: string; c: string }> = [
    { d: 'M0.25 -0.16 L0.31 -0.12 L0.28 -0.07 L0.34 -0.03', c: 'var(--xln-bolt-arc1,#ffe56b)' },
    { d: 'M-0.25 0.15 L-0.315 0.11 L-0.28 0.065 L-0.34 0.02', c: 'var(--xln-bolt-arc1,#ffe56b)' },
    { d: 'M-0.12 -0.27 L-0.07 -0.32 L-0.025 -0.27 L0.03 -0.33', c: 'var(--xln-bolt-arc2,#8ff0ff)' },
  ];
  const arcsHtml = arcs
    .map((a) => `<path d="${a.d}" stroke="var(--xln-bolt-outline,#2a1c78)" stroke-width="0.062"/><path d="${a.d}" stroke="${a.c}" stroke-width="0.03"/>`)
    .join('');
  const starRad = [0.062, 0.05, 0.042, 0.054, 0.04];
  const starRot = [10, 35, 20, 0, 28];
  const starDelay = [-0.4, -1.05, -0.72, -1.3, -0.2];
  let tw = '';
  for (let i = 0; i < 5; i++) {
    tw += `<g data-x="boltTw${i}" class="xln-bolt-sparkpos"><g class="xln-bolt-twinkle" style="animation-delay:${starDelay[i]}s"><path d="${starD(0, 0, starRad[i], starRad[i] * 0.32, 4, starRot[i])}" fill="var(--xln-bolt-forkY,#ffe56b)" stroke="var(--xln-bolt-outline,#2a1c78)" stroke-width="0.015" stroke-linejoin="round"/></g></g>`;
  }
  let dust = '';
  const dustRad = [0.016, 0.012, 0.02, 0.013, 0.018, 0.011];
  for (let i = 0; i < 6; i++) {
    dust += `<g data-x="boltDust${i}" class="xln-bolt-dustpos"><circle r="${dustRad[i]}" fill="${i % 2 ? 'var(--xln-bolt-forkC,#9df1ff)' : 'var(--xln-bolt-forkY,#ffe56b)'}" opacity="0.85"/></g>`;
  }
  return `<g class="xln-fx">
    <polyline data-x="boltFlow1" class="xln-bolt-flow f1" points="" fill="none" stroke="#ffffff" stroke-width="0.05" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.16 0.84 0.08 1.12" opacity="0.9"/>
    <polyline data-x="boltFlow2" class="xln-bolt-flow f2" points="" fill="none" stroke="#b6f5ff" stroke-width="0.03" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.06 0.6 0.2 0.94" opacity="0.85"/>
    ${tw}${dust}
    <g data-x="boltPos" class="xln-bolt-pos">
      <circle class="xln-bolt-halo" r="0.44" fill="url(#${uid}-boltOrbGlow)"/>
      <g class="xln-bolt-pulse p1"><circle r="0.21" fill="none" stroke="var(--xln-bolt-p1,#8fe9ff)" stroke-width="0.03"/></g>
      <g class="xln-bolt-pulse p2"><circle r="0.21" fill="none" stroke="var(--xln-bolt-p2,#b7a9ff)" stroke-width="0.026"/></g>
      <g class="xln-bolt-arcs" fill="none" stroke-linecap="round" stroke-linejoin="round">${arcsHtml}</g>
      <g class="xln-bolt-orb">
        <circle r="0.205" fill="url(#${uid}-boltOrbFill)" stroke="var(--xln-bolt-outline,#2a1c78)" stroke-width="0.04"/>
        <circle r="0.16" fill="none" stroke="var(--xln-bolt-core,#ffffff)" stroke-width="0.02" opacity="0.45"/>
        <path d="M-0.148 -0.082 A0.17 0.17 0 0 1 -0.02 -0.168" fill="none" stroke="var(--xln-bolt-core,#ffffff)" stroke-width="0.036" stroke-linecap="round" opacity="0.92"/>
        <path d="${glyph}" fill="var(--xln-bolt-glyphF,#fffbe0)" stroke="var(--xln-bolt-outline,#2a1c78)" stroke-width="0.022" stroke-linejoin="round"/>
        <circle cx="-0.07" cy="0.095" r="0.022" fill="var(--xln-bolt-core,#ffffff)" opacity="0.55"/>
      </g>
      <g class="xln-bolt-flash">
        <circle r="0.3" fill="none" stroke="var(--xln-bolt-flash1,#ffe56b)" stroke-width="0.07"/>
        <circle r="0.34" fill="none" stroke="var(--xln-bolt-flash2,#8ef0ff)" stroke-width="0.04"/>
        <circle r="0.2" fill="var(--xln-bolt-flashCore,#ffffff)" opacity="0.92"/>
      </g>
    </g>
  </g>`;
}

function chainFx(uid: string): string {
  return `<g class="xln-fx">
    <g data-x="chainPos" class="xln-chain-pos">
      <g class="xln-chain-pulse"><circle r="0.265" fill="none" stroke="var(--xln-chn-pulse,#e9f1f3)" stroke-width="0.03"/></g>
      <g class="xln-chain-swing">
        <circle r="0.2" fill="none" stroke="var(--xln-chn-dark,#22313a)" stroke-width="0.126"/>
        <circle r="0.2" fill="none" stroke="url(#${uid}-chainRing)" stroke-width="0.08"/>
        <path d="M-0.04 -0.2 A0.2 0.2 0 0 1 0.11 -0.167" fill="none" stroke="var(--xln-chn-hi,#ffffff)" stroke-width="0.032" stroke-linecap="round" opacity="0.92"/>
        <path d="M-0.128 0.153 A0.2 0.2 0 0 1 -0.19 0.062" fill="none" stroke="var(--xln-chn-hi,#ffffff)" stroke-width="0.022" stroke-linecap="round" opacity="0.6"/>
        <g transform="rotate(22)">
          <rect x="0.158" y="-0.178" width="0.092" height="0.356" rx="0.046" fill="url(#${uid}-chainEnamel)" stroke="var(--xln-chn-dark,#22313a)" stroke-width="0.034"/>
          <rect x="0.178" y="-0.13" width="0.026" height="0.17" rx="0.013" fill="var(--xln-chn-hi,#ffffff)" opacity="0.6"/>
          <path d="M0.18 0.09 H0.226" stroke="var(--xln-chn-enD,#176a70)" stroke-width="0.022" stroke-linecap="round"/>
          <circle cx="0.204" cy="-0.135" r="0.036" fill="var(--xln-chn-dark,#22313a)"/><circle cx="0.204" cy="-0.135" r="0.019" fill="var(--xln-chn-e0,#eef3f5)"/>
          <circle cx="0.204" cy="0.137" r="0.03" fill="var(--xln-chn-dark,#22313a)"/><circle cx="0.204" cy="0.137" r="0.014" fill="var(--xln-chn-e0,#eef3f5)"/>
        </g>
        <circle cx="-0.2" cy="0" r="0.05" fill="url(#${uid}-chainRivet)" stroke="var(--xln-chn-dark,#22313a)" stroke-width="0.03"/>
        <circle cx="-0.2" cy="0" r="0.017" fill="var(--xln-chn-n1,#2fb3b0)"/>
      </g>
    </g>
  </g>`;
}

function chalkFx(uid: string): string {
  const br = rng(0xb0057);
  let burst = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (br() - 0.5) * 0.4;
    const dist = 0.14 + br() * 0.24;
    const dx = Math.cos(a) * dist;
    const dy = Math.sin(a) * dist - 0.04;
    const rad = 0.012 + br() * 0.014;
    burst += `<circle class="xln-chk-burst-i" style="--dx:${f(dx)};--dy:${f(dy)};--i:${i};fill:var(--xln-chk-dustA,#fffdf4)" r="${f(rad)}" opacity="0.9"/>`;
  }
  return `<g class="xln-fx">
    <g data-x="chkPuff0" class="xln-chk-puffpos"><g class="xln-chk-puff p1"><circle r="0.075" style="fill:var(--xln-chk-puff,#fffdf4)" opacity="0.7"/></g></g>
    <g data-x="chkPuff1" class="xln-chk-puffpos"><g class="xln-chk-puff p2"><circle r="0.062" style="fill:var(--xln-chk-puff,#fffdf4)" opacity="0.62"/></g></g>
    <g data-x="chkPuff2" class="xln-chk-puffpos"><g class="xln-chk-puff p3"><circle r="0.085" style="fill:var(--xln-chk-puff,#fffdf4)" opacity="0.66"/></g></g>
    <g data-x="chkStickPos" class="xln-chk-stickpos">
      <g class="xln-chk-stick-anim">
        <ellipse cx="0.03" cy="0.19" rx="0.26" ry="0.068" fill="var(--xln-chk-stickSh,rgba(29,54,64,0.24))"/>
        <g class="xln-chk-stick" transform="rotate(-6)">
          <rect x="-0.27" y="-0.1" width="0.54" height="0.2" rx="0.058" style="fill:var(--xln-chk-stick,#fffdf4);stroke:var(--xln-chk-stickS,#26434b)" stroke-width="0.034"/>
          <path d="M-0.27 -0.064 L-0.222 -0.1 H-0.27 Z" fill="#d9cfba"/>
          <rect x="-0.05" y="-0.1" width="0.2" height="0.2" rx="0.012" fill="url(#${uid}-chkBand)" stroke="var(--xln-chk-stickS,#26434b)" stroke-width="0.024"/>
          <path d="M-0.01 -0.1 V0.1 M0.06 -0.1 V0.1" fill="none" stroke="#fffdf4" stroke-width="0.016" opacity="0.75"/>
          <path d="M-0.01 0.05 H0.06" fill="none" stroke="#2b746f" stroke-width="0.018"/>
          <rect x="-0.235" y="-0.072" width="0.47" height="0.03" rx="0.015" fill="#ffffff" opacity="0.72"/>
          <circle cx="0.222" cy="-0.016" r="0.014" style="fill:var(--xln-chk-puff,#fffdf4)" stroke="var(--xln-chk-stickS,#26434b)" stroke-width="0.009"/>
          <circle cx="0.176" cy="0.05" r="0.011" style="fill:var(--xln-chk-puff,#fffdf4)" stroke="var(--xln-chk-stickS,#26434b)" stroke-width="0.008"/>
        </g>
      </g>
    </g>
    <g data-x="chkBurstPos" class="xln-chk-burstpos"><g class="xln-chk-burst">${burst}</g></g>
  </g>`;
}

function snakeFx(uid: string): string {
  const joy = (k: number, rad: number, rot: number, dly: number): string =>
    `<g data-x="snkJoy${k}" class="xln-snk-joypos j${k + 1}"><g class="xln-snk-joy" style="animation-delay:${dly}s"><path d="${starD(0, 0, rad, rad * 0.45, 5, rot)}" fill="${k === 1 ? 'var(--xln-snk-star2,#fff3a8)' : 'var(--xln-snk-star,#ffe06a)'}" stroke="var(--xln-snk-outline,#1d5636)" stroke-width="0.016" stroke-linejoin="round"/></g></g>`;
  return `<g class="xln-fx">
    <polyline data-x="snkSheen" class="xln-snk-sheen" points="" fill="none" stroke="var(--xln-snk-sheenC,#e9ffbf)" stroke-width="0.046" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" stroke-dasharray="0.24 0.72 0.12 0.9"/>
    ${joy(0, 0.095, 12, 0)}
    ${joy(1, 0.08, 30, 0.08)}
    ${joy(2, 0.07, 0, 0.16)}
    <g data-x="snkPos" class="xln-snk-pos">
      <g class="xln-snk-head-anim">
        <g class="xln-snk-head">
          <ellipse cx="0" cy="0" rx="0.225" ry="0.21" fill="url(#${uid}-snkHead)" stroke="var(--xln-snk-outline,#1d5636)" stroke-width="0.044"/>
          <ellipse cx="-0.072" cy="-0.12" rx="0.072" ry="0.031" transform="rotate(-24 -0.072 -0.12)" fill="var(--xln-snk-brow,#e9ffc4)" opacity="0.6"/>
          <ellipse cx="-0.163" cy="0.074" rx="0.043" ry="0.028" fill="var(--xln-snk-cheek,#ff8d8d)" opacity="0.62"/>
          <ellipse cx="0.163" cy="0.074" rx="0.043" ry="0.028" fill="var(--xln-snk-cheek,#ff8d8d)" opacity="0.62"/>
          <g class="xln-snk-eyes">
            <circle cx="-0.086" cy="-0.037" r="0.064" fill="var(--xln-snk-eyeW,#fffef4)" stroke="var(--xln-snk-outline,#1d5636)" stroke-width="0.025"/>
            <circle cx="0.086" cy="-0.037" r="0.064" fill="var(--xln-snk-eyeW,#fffef4)" stroke="var(--xln-snk-outline,#1d5636)" stroke-width="0.025"/>
            <g class="xln-snk-pupils">
              <circle cx="-0.082" cy="-0.008" r="0.035" fill="var(--xln-snk-pupil,#152f1d)"/><circle cx="-0.094" cy="-0.022" r="0.013" fill="#ffffff"/>
              <circle cx="0.082" cy="-0.008" r="0.035" fill="var(--xln-snk-pupil,#152f1d)"/><circle cx="0.07" cy="-0.022" r="0.013" fill="#ffffff"/>
            </g>
          </g>
          <g class="xln-snk-xeyes" fill="none" stroke="var(--xln-snk-xeye,#173a25)" stroke-width="0.032" stroke-linecap="round">
            <path d="M-0.115 -0.068 L-0.057 -0.01 M-0.057 -0.068 L-0.115 -0.01"/>
            <path d="M0.057 -0.068 L0.115 -0.01 M0.115 -0.068 L0.057 -0.01"/>
          </g>
          <circle cx="-0.029" cy="0.09" r="0.012" fill="var(--xln-snk-outline,#1d5636)"/>
          <circle cx="0.029" cy="0.09" r="0.012" fill="var(--xln-snk-outline,#1d5636)"/>
          <path d="M-0.054 0.126 Q 0 0.168 0.054 0.126" fill="none" stroke="var(--xln-snk-outline,#1d5636)" stroke-width="0.024" stroke-linecap="round"/>
          <g class="xln-snk-tongue">
            <path d="M0 0.165 V 0.282 M0 0.236 L-0.052 0.298 M0 0.236 L0.052 0.298" fill="none" stroke="var(--xln-snk-outline,#1d5636)" stroke-width="0.064" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M0 0.165 V 0.282 M0 0.236 L-0.052 0.298 M0 0.236 L0.052 0.298" fill="none" stroke="var(--xln-snk-tongue,#ff5a5a)" stroke-width="0.034" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
        </g>
      </g>
    </g>
  </g>`;
}

function trainWheel(cx: number, cy: number, r: number, cls: string, k: number): string {
  return `<g transform="translate(${f(cx)} ${f(cy)})"><g class="xln-trn-wheel ${cls}" style="--k:${k}">
    <circle r="${f(r)}" fill="#fff4de" stroke="#3e2412" stroke-width="0.034"/>
    <circle r="${f(r * 0.76)}" fill="none" stroke="#f2a93e" stroke-width="${f(r * 0.17)}"/>
    <path d="M${f(-r * 0.62)} 0 H${f(r * 0.62)} M0 ${f(-r * 0.62)} V${f(r * 0.62)}" fill="none" stroke="#c98a3a" stroke-width="0.024" stroke-linecap="round"/>
    <circle r="${f(r * 0.36)}" fill="#f8b64a" stroke="#3e2412" stroke-width="0.026"/>
    <circle cx="${f(-r * 0.1)}" cy="${f(-r * 0.12)}" r="${f(r * 0.1)}" fill="#fff6da" opacity="0.9"/>
  </g></g>`;
}

function trainFx(uid: string): string {
  const puff = (k: number, x: number, y: number, r: number): string =>
    `<g transform="translate(${f(x)} ${f(y)})"><g class="xln-trn-puff p${k + 1}"><circle r="${f(r)}" style="fill:var(--xln-trn-puff,#eef3f5);stroke:var(--xln-trn-puffS,#8fa1a8)" stroke-width="0.024"/></g></g>`;
  const cheer = (k: number, r: number, star: boolean): string =>
    `<g data-x="trnCheer${k}" class="xln-trn-cheer-pos c${k + 1}"><g class="xln-trn-burst"><circle r="${f(r)}" fill="var(--xln-trn-puffG,#f1f5f6)" stroke="var(--xln-trn-puffS,#8fa1a8)" stroke-width="0.026"/></g>${star ? `<path class="xln-trn-star" d="${starD(0, 0, 0.088, 0.04, 5, 12)}" fill="#ffd95e" stroke="#3e2412" stroke-width="0.016" stroke-linejoin="round"/>` : ''}</g>`;

  const rig = `
    <ellipse cx="0.02" cy="0.21" rx="0.44" ry="0.18" fill="#20130a" opacity="0.28"/>
    ${trainWheel(-0.155, 0.168, 0.086, 'big', 0)}
    ${trainWheel(0.03, 0.168, 0.086, 'big', 1)}
    ${trainWheel(0.225, 0.185, 0.062, 'small', 2)}
    <g class="xln-trn-rod">
      <rect x="-0.2" y="0.148" width="0.26" height="0.038" rx="0.019" fill="#f1f5f6" stroke="#3e2412" stroke-width="0.024"/>
      <circle cx="-0.155" cy="0.167" r="0.02" fill="#3e2412"/><circle cx="0.035" cy="0.167" r="0.02" fill="#3e2412"/>
    </g>
    <rect x="-0.335" y="0.08" width="0.67" height="0.068" rx="0.034" fill="#3e2a1c" stroke="#2a1a0e" stroke-width="0.022"/>
    <rect x="-0.3" y="0.087" width="0.56" height="0.018" rx="0.009" fill="#7a583c" opacity="0.7"/>
    <rect x="-0.31" y="-0.245" width="0.225" height="0.345" rx="0.052" fill="url(#${uid}-trnRed)" stroke="#3e2412" stroke-width="0.034"/>
    <rect x="-0.268" y="-0.19" width="0.135" height="0.125" rx="0.032" fill="#c9f0fa" stroke="#3e2412" stroke-width="0.026"/>
    <path d="M-0.246 -0.105 L-0.196 -0.17" stroke="#ffffff" stroke-width="0.022" stroke-linecap="round" opacity="0.8"/>
    <rect x="-0.345" y="-0.302" width="0.295" height="0.074" rx="0.035" fill="#3f6f7a" stroke="#3e2412" stroke-width="0.03"/>
    <path d="M-0.31 -0.278 H-0.115" stroke="#8fc3cb" stroke-width="0.02" stroke-linecap="round" opacity="0.8"/>
    <rect x="-0.11" y="-0.116" width="0.395" height="0.226" rx="0.113" fill="url(#${uid}-trnAmber)" stroke="#3e2412" stroke-width="0.034"/>
    <path d="M-0.045 -0.088 H0.15" stroke="#fff3cf" stroke-width="0.024" stroke-linecap="round" opacity="0.8"/>
    <rect x="0.128" y="-0.114" width="0.03" height="0.222" rx="0.012" fill="#d6811f" stroke="#3e2412" stroke-width="0.02"/>
    <path d="M-0.04 -0.112 A0.046 0.056 0 0 1 0.052 -0.112 Z" fill="url(#${uid}-trnAmber)" stroke="#3e2412" stroke-width="0.028" stroke-linejoin="round"/>
    <path d="M0.128 -0.11 L0.142 -0.243 H0.198 L0.212 -0.11 Z" fill="#46606e" stroke="#3e2412" stroke-width="0.032" stroke-linejoin="round"/>
    <rect x="0.12" y="-0.286" width="0.102" height="0.052" rx="0.022" fill="#ffcf66" stroke="#3e2412" stroke-width="0.03"/>
    <path d="M0.148 -0.21 L0.155 -0.14" stroke="#8fa9b6" stroke-width="0.016" stroke-linecap="round" opacity="0.8"/>
    <circle cx="0.266" cy="0" r="0.094" fill="#46606e" stroke="#3e2412" stroke-width="0.034"/>
    <circle cx="0.266" cy="0" r="0.048" fill="url(#${uid}-trnAmber)" stroke="#3e2412" stroke-width="0.024"/>
    <circle cx="0.252" cy="-0.014" r="0.012" fill="#fff1c9" opacity="0.85"/>
    <circle cx="0.232" cy="-0.15" r="0.07" fill="url(#${uid}-trnLamp)"/>
    <rect x="0.204" y="-0.178" width="0.056" height="0.062" rx="0.022" fill="#ffe27a" stroke="#3e2412" stroke-width="0.026"/>
    <path d="M0.262 0.082 L0.35 0.152 H0.252 Z" fill="#46606e" stroke="#3e2412" stroke-width="0.03" stroke-linejoin="round"/>`;

  return `<g class="xln-fx">
    <g data-x="trnPos" class="xln-trn-pos">
      <g class="xln-trn-bounce">
        <g transform="translate(-0.24 0) scale(1.12)">${rig}</g>
      </g>
    </g>
    <g data-x="trnSmoke" class="xln-trn-smokepos">
      ${puff(0, -0.05, 0.04, 0.085)}
      ${puff(1, 0.02, -0.035, 0.105)}
      ${puff(2, 0.1, -0.11, 0.128)}
      ${puff(3, 0.17, -0.2, 0.095)}
    </g>
    <g data-x="trnAlertPos" class="xln-trn-alertpos">
      <g class="xln-trn-alert">
        <circle r="0.104" fill="#ff6a55" stroke="#3e2412" stroke-width="0.034"/>
        <path d="M0 -0.06 V 0.012" fill="none" stroke="#fff8ec" stroke-width="0.038" stroke-linecap="round"/>
        <circle cx="0" cy="0.056" r="0.023" fill="#fff8ec"/>
        <path d="M-0.072 -0.012 A0.102 0.102 0 0 1 -0.02 -0.086" fill="none" stroke="#ffffff" stroke-width="0.02" stroke-linecap="round" opacity="0.6"/>
      </g>
    </g>
    ${cheer(0, 0.13, true)}
    ${cheer(1, 0.16, true)}
    ${cheer(2, 0.15, true)}
    ${cheer(3, 0.14, false)}
    ${cheer(4, 0.1, false)}
  </g>`;
}

function waterFx(uid: string): string {
  const bead = (k: number, rot: number, r: number, delay: number): string =>
    `<g data-x="watBead${k}" class="xln-wat-beadpos"><g class="xln-wat-bead" style="animation-delay:${delay}s"><g transform="rotate(${rot})"><path d="${dropD(r, -r * 1.95)}" fill="url(#${uid}-watDropSmall)" stroke="var(--xln-wat-dropS,#17407a)" stroke-width="0.022"/><circle cx="${f(-r * 0.3)}" cy="${f(-r * 0.05)}" r="${f(r * 0.22)}" fill="#ffffff" opacity="0.9"/></g></g></g>`;
  let spray = '';
  for (let i = 0; i < 10; i++) {
    spray += `<g transform="rotate(${i * 36 + 8})"><g class="xln-wat-spray-dot" style="--i:${i % 5}"><path d="${dropD(0.042, -0.108)}" fill="${i % 2 ? 'var(--xln-wat-spray1,#8fe1ff)' : 'var(--xln-wat-spray2,#4fc3f5)'}" stroke="var(--xln-wat-dropS,#17407a)" stroke-width="0.02" stroke-linejoin="round"/></g></g>`;
  }
  return `<g class="xln-fx">
    <g class="xln-wat-glints">
      <polyline data-x="watG1" class="xln-wat-glint g1" points="" fill="none" stroke="var(--xln-wat-gl1,#e9fbff)" stroke-width="0.036" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.46 0.32 0.14 0.46"/>
      <polyline data-x="watG2" class="xln-wat-glint g2" points="" fill="none" stroke="var(--xln-wat-gl2,#ffffff)" stroke-width="0.02" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.2 0.54 0.32 0.44" opacity="0.8"/>
    </g>
    <g data-x="watBubbles" class="xln-wat-bubbles"></g>
    ${bead(0, 24, 0.056, -0.3)}
    ${bead(1, -38, 0.05, -1.1)}
    ${bead(2, 52, 0.046, -1.7)}
    ${bead(3, -18, 0.04, -0.8)}
    <g data-x="watPos" class="xln-wat-pos">
      <g class="xln-wat-ripple r1"><ellipse cx="0" cy="0.07" rx="0.27" ry="0.23" fill="none" stroke="var(--xln-wat-rip,#8fdcff)" stroke-width="0.03"/></g>
      <g class="xln-wat-ripple r2"><ellipse cx="0" cy="0.07" rx="0.27" ry="0.23" fill="none" stroke="var(--xln-wat-rip2,#c8f1ff)" stroke-width="0.024"/></g>
      <g class="xln-wat-drop">
        <g transform="translate(0 0.03)">
          <ellipse cx="0" cy="0.12" rx="0.17" ry="0.11" fill="var(--xln-wat-dropSh,rgba(12,42,86,0.24))"/>
          <path d="${dropD(0.2, -0.275)}" fill="url(#${uid}-watDropBig)" stroke="var(--xln-wat-dropS,#17407a)" stroke-width="0.04"/>
          <ellipse cx="-0.078" cy="-0.038" rx="0.062" ry="0.034" transform="rotate(-38 -0.078 -0.038)" fill="#ffffff" opacity="0.92"/>
          <circle cx="-0.118" cy="0.04" r="0.022" fill="#ffffff" opacity="0.75"/>
          <path d="${arcD(0, 0, 0.15, 38, 112)}" fill="none" stroke="var(--xln-wat-dropA,#c9f1ff)" stroke-width="0.026" stroke-linecap="round" opacity="0.7"/>
          <path d="${arcD(0, 0, 0.165, 140, 172)}" fill="none" stroke="var(--xln-wat-dropB,#0f5bb0)" stroke-width="0.024" stroke-linecap="round" opacity="0.45"/>
        </g>
      </g>
    </g>
    <g data-x="watSprayPos" class="xln-wat-spray-pos">
      <g class="xln-wat-spray-ring"><circle r="0.2" fill="none" stroke="var(--xln-wat-ring,#bff0ff)" stroke-width="0.036"/></g>
      ${spray}
    </g>
  </g>`;
}

function glowFx(uid: string): string {
  let tw = '';
  const R = [0.072, 0.058, 0.086, 0.05, 0.066];
  const delay = [-0.3, -1.1, -0.7, -1.6, -0.9];
  for (let i = 0; i < 5; i++) {
    tw += `<g data-x="glowTw${i}" class="xln-glow-twpos"><g class="xln-glow-twinkle" style="animation-delay:${delay[i]}s"><path d="${sparkD(R[i])}" fill="var(--xln-glw-star,#fff8d8)"/></g></g>`;
  }
  let spray = '';
  for (let i = 0; i < 8; i++) {
    spray += `<g transform="rotate(${i * 45 + 10})"><g class="xln-glow-ember" style="--i:${i % 4}"><path d="${sparkD(i % 2 ? 0.05 : 0.042)}" transform="translate(0 -0.03)" fill="${i % 2 ? 'var(--xln-glw-star2,#ffe680)' : 'var(--xln-glw-star,#fff8d8)'}"/></g></g>`;
  }
  for (let i = 0; i < 6; i++) {
    spray += `<g transform="rotate(${i * 60 + 32})"><g class="xln-glow-ember" style="--i:${(i + 2) % 4}"><circle cy="-0.03" r="0.028" fill="var(--xln-glw-ember,#ffd75a)" stroke="var(--xln-glw-orbS,#7a4406)" stroke-width="0.012"/></g></g>`;
  }
  return `<g class="xln-fx">
    <polyline data-x="glowFlow1" class="xln-glow-flow f1" points="" fill="none" stroke="var(--xln-glw-flow1,#fffbe6)" stroke-width="0.056" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.18 0.82 0.08 1.02" opacity="0.95"/>
    <polyline data-x="glowFlow2" class="xln-glow-flow f2" points="" fill="none" stroke="var(--xln-glw-flow2,#ffe27a)" stroke-width="0.11" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.3 1.3 0.16 1.44" opacity="0.45"/>
    <polyline data-x="glowPulse" class="xln-glow-pulse" points="" fill="none" stroke="var(--xln-glw-pulseC,#fff0b0)" stroke-width="0.21" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 1.75" opacity="0.4"/>
    ${tw}
    <g data-x="glowPos" class="xln-glow-pos">
      <circle class="xln-glow-halo" r="0.46" fill="url(#${uid}-glwHalo)"/>
      <g class="xln-glow-pulse-ring p1"><circle r="0.21" fill="none" stroke="var(--xln-glw-p1,#fff3b0)" stroke-width="0.03"/></g>
      <g class="xln-glow-pulse-ring p2"><circle r="0.21" fill="none" stroke="var(--xln-glw-p2,#ffd75a)" stroke-width="0.026"/></g>
      <g class="xln-glow-orb">
        <circle r="0.19" fill="url(#${uid}-glwOrb)" stroke="var(--xln-glw-orbS,#7a4406)" stroke-width="0.036"/>
        <circle r="0.15" fill="none" stroke="var(--xln-glw-hot,#ffffff)" stroke-width="0.018" opacity="0.5"/>
        <path d="${sparkD(0.115)}" fill="var(--xln-glw-glyph,#fffdf2)"/>
        <circle cx="-0.07" cy="0.085" r="0.02" fill="#ffffff" opacity="0.6"/>
      </g>
      <g class="xln-glow-flash">
        <circle r="0.28" fill="none" stroke="var(--xln-glw-flashC,#fff3b0)" stroke-width="0.07"/>
        <circle r="0.2" fill="var(--xln-glw-hot,#fffdf2)" opacity="0.95"/>
      </g>
    </g>
    <g data-x="glowSpray" class="xln-glow-spray">
      <g class="xln-glow-spark-ring"><circle r="0.2" fill="none" stroke="var(--xln-glw-flashC,#fff3b0)" stroke-width="0.036"/></g>
      ${spray}
    </g>
  </g>`;
}

function buildFx(style: ExtraLineStyleId, uid: string): string {
  switch (style) {
    case 'bolt':
      return boltFx(uid);
    case 'chain':
      return chainFx(uid);
    case 'chalk':
      return chalkFx(uid);
    case 'snake':
      return snakeFx(uid);
    case 'train':
      return trainFx(uid);
    case 'water':
      return waterFx(uid);
    case 'glow':
      return glowFx(uid);
  }
}

/* =====================================================================================
 *  Обновление FX (только атрибуты; узлы не пересоздаются)
 * ===================================================================================== */

function nodeGetter(c: LayerCache): (key: string) => Element | undefined {
  const map = c.nodes;
  return (key: string) => map.get(key);
}

function clampLateral(p: AtPoint, lat: number, n: number, pad: number): Pt {
  return [clamp(p.x + p.nx * lat, pad, n - pad), clamp(p.y + p.ny * lat, pad, n - pad)];
}

function updateBoltFx(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as BoltState;
  const u = nodeGetter(c);
  const g = u('gBoltGrad');
  if (g) {
    g.setAttribute('x1', f(ctx.start[0]));
    g.setAttribute('y1', f(ctx.start[1]));
    g.setAttribute('x2', f(ctx.tip[0]));
    g.setAttribute('y2', f(ctx.tip[1]));
  }
  setPoints([u('boltFlow1'), u('boltFlow2')], st.zip);
  u('boltPos')?.setAttribute('transform', tr(ctx.tip));

  const shrink = ctx.L < 0.7 ? 0.55 : 1;
  const fracs = [0.14, 0.3, 0.5, 0.68, 0.85];
  const lats = [0.23, -0.24, 0.26, -0.23, 0.24];
  for (let i = 0; i < 5; i++) {
    const node = u(`boltTw${i}`);
    if (!node) continue;
    const d = clamp(ctx.L * fracs[i], 0.08, Math.max(0.08, ctx.L - 0.04));
    const pt = clampLateral(atPoint(ctx.S, d), lats[i] * shrink, ctx.n, 0.08);
    node.setAttribute('transform', tr(pt));
  }
  const latsD = [0.29, -0.31, 0.33, -0.28, 0.3, -0.32];
  const fracD = [0.08, 0.22, 0.36, 0.52, 0.7, 0.9];
  for (let i = 0; i < 6; i++) {
    const node = u(`boltDust${i}`);
    if (!node) continue;
    const d = clamp(ctx.L * fracD[i], 0.05, Math.max(0.05, ctx.L - 0.02));
    const pt = clampLateral(atPoint(ctx.S, d), latsD[i] * shrink, ctx.n, 0.06);
    node.setAttribute('transform', tr(pt));
  }
}

function updateChainFx(c: LayerCache, ctx: DrawCtx): void {
  nodeGetter(c)('chainPos')?.setAttribute('transform', tr(ctx.tip));
}

function updateChalkFx(c: LayerCache, ctx: DrawCtx): void {
  const u = nodeGetter(c);
  const ang = ctx.tipAng - 90 - 32;
  u('chkStickPos')?.setAttribute('transform', `translate(${f(ctx.tip[0])} ${f(ctx.tip[1])}) rotate(${f(ang)})`);
  const offs: Array<[number, number]> = [
    [-0.17, 0.16],
    [0.16, 0.18],
    [0.02, 0.27],
  ];
  for (let i = 0; i < 3; i++) {
    const pt: Pt = [clamp(ctx.tip[0] + offs[i][0], 0.1, ctx.n - 0.1), clamp(ctx.tip[1] + offs[i][1], 0.1, ctx.n - 0.1)];
    u(`chkPuff${i}`)?.setAttribute('transform', tr(pt));
  }
  u('chkBurstPos')?.setAttribute('transform', tr(ctx.tip));
}

function updateSnakeFx(c: LayerCache, ctx: DrawCtx): void {
  const u = nodeGetter(c);
  const g = u('gSnkBody');
  if (g) {
    g.setAttribute('x1', f(ctx.start[0]));
    g.setAttribute('y1', f(ctx.start[1]));
    g.setAttribute('x2', f(ctx.tip[0]));
    g.setAttribute('y2', f(ctx.tip[1]));
  }
  u('snkSheen')?.setAttribute('points', ptsStr(offsetPolyline(ctx.pts, 0.05)));
  u('snkPos')?.setAttribute('transform', `translate(${f(ctx.tip[0])} ${f(ctx.tip[1])}) rotate(${f(ctx.tipAng - 90)})`);
  const fracs = [0.28, 0.42, 0.2];
  const lats = [0.3, -0.3, 0.32];
  for (let k = 0; k < 3; k++) {
    const node = u(`snkJoy${k}`);
    if (!node) continue;
    const d = clamp(ctx.L - fracs[k], 0.06, ctx.L);
    const p = atPoint(ctx.S, d);
    node.setAttribute('transform', tr([clamp(p.x + p.nx * lats[k], 0.1, ctx.n - 0.1), clamp(p.y + p.ny * lats[k], 0.1, ctx.n - 0.1)]));
  }
}

function updateTrainFx(c: LayerCache, ctx: DrawCtx): void {
  const u = nodeGetter(c);
  const [tx, ty] = ctx.tip;
  u('trnPos')?.setAttribute('transform', `translate(${f(tx)} ${f(ty)}) rotate(${f(ctx.tipAng)})`);
  // труба паровозика: локальные координаты (0.171, -0.33) * 1.12 + сдвиг (-0.24, 0)
  const [cx, cy] = rotateVec(-0.049, -0.37, ctx.tipAng);
  u('trnSmoke')?.setAttribute('transform', tr([tx + cx, ty + cy]));

  const inside = (p: Pt): boolean => p[0] > 0.14 && p[0] < ctx.n - 0.14 && p[1] > 0.14 && p[1] < ctx.n - 0.14;
  const a: Pt = [tx + ctx.tipUy * 0.42, ty - ctx.tipUx * 0.42];
  const b: Pt = [tx - ctx.tipUy * 0.42, ty + ctx.tipUx * 0.42];
  const chosen = inside(a) ? a : inside(b) ? b : ([clamp(a[0], 0.14, ctx.n - 0.14), clamp(a[1], 0.14, ctx.n - 0.14)] as Pt);
  u('trnAlertPos')?.setAttribute('transform', tr(chosen));

  const ex = tx - ctx.tipUx * 0.24;
  const ey = ty - ctx.tipUy * 0.24;
  const offs: Array<[number, number]> = [
    [-0.05, -0.42],
    [0.34, -0.26],
    [-0.36, -0.22],
    [0.3, 0.22],
    [-0.26, 0.24],
  ];
  for (let k = 0; k < 5; k++) {
    u(`trnCheer${k}`)?.setAttribute('transform', tr([clamp(ex + offs[k][0], 0.12, ctx.n - 0.12), clamp(ey + offs[k][1], 0.12, ctx.n - 0.12)]));
  }
}

function waterBubbles(c: LayerCache, ctx: DrawCtx): void {
  const host = c.nodes.get('watBubbles') as SVGGElement | undefined;
  if (!host) return;
  const START = 0.26;
  const STEP = 0.42;
  const need = ctx.L - 0.06 > START ? Math.floor((ctx.L - 0.06 - START) / STEP) + 1 : 0;
  while (c.bubbles.length < need) {
    const i = c.bubbles.length;
    const r = rng(0xba0b1e + i * 7919);
    const rad = 0.022 + r() * 0.02;
    const delay = -((i * 0.37) % 2.6);
    const wrap = document.createElementNS(SVG_NS, 'g') as SVGGElement;
    wrap.setAttribute('class', 'xln-wat-bubblepos');
    wrap.innerHTML = `<g class="xln-wat-bubble" style="animation-delay:${delay.toFixed(2)}s"><circle r="${f(rad)}" fill="rgba(255,255,255,0.34)" stroke="var(--xln-wat-bubS,#e8f9ff)" stroke-width="${f(0.012 + rad * 0.1)}"/><circle cx="${f(-rad * 0.32)}" cy="${f(-rad * 0.32)}" r="${f(rad * 0.3)}" fill="#ffffff"/></g>`;
    host.appendChild(wrap);
    c.bubbles.push(wrap);
  }
  for (let i = 0; i < c.bubbles.length; i++) {
    const wrap = c.bubbles[i];
    if (i >= need) {
      if (wrap.style.display !== 'none') wrap.style.display = 'none';
      continue;
    }
    if (wrap.style.display === 'none') wrap.style.display = '';
    const r = rng(0xba0b1e + i * 7919);
    r(); // radius
    const lat = (r() - 0.5) * 0.1;
    const p = atPoint(ctx.S, START + i * STEP);
    wrap.setAttribute('transform', tr([clamp(p.x + p.nx * lat, 0.06, ctx.n - 0.06), clamp(p.y + p.ny * lat, 0.06, ctx.n - 0.06)]));
  }
}

function updateWaterFx(c: LayerCache, ctx: DrawCtx): void {
  const u = nodeGetter(c);
  const g = u('gWatAqua');
  if (g) {
    g.setAttribute('x1', f(ctx.start[0]));
    g.setAttribute('y1', f(ctx.start[1]));
    g.setAttribute('x2', f(ctx.tip[0]));
    g.setAttribute('y2', f(ctx.tip[1]));
  }
  u('watG1')?.setAttribute('points', ptsStr(offsetPolyline(ctx.pts, 0.058)));
  u('watG2')?.setAttribute('points', ptsStr(offsetPolyline(ctx.pts, -0.062)));
  waterBubbles(c, ctx);
  u('watPos')?.setAttribute('transform', tr(ctx.tip));
  u('watSprayPos')?.setAttribute('transform', tr(ctx.tip));

  const locs: Array<[number, number]> = [
    [-0.24, 0.3],
    [-0.12, -0.3],
    [-0.44, 0.27],
    [-0.36, -0.25],
  ];
  const shrink = Math.min(1, ctx.L / 0.5);
  for (let k = 0; k < 4; k++) {
    const along = locs[k][0] * shrink;
    const lat = locs[k][1] * (0.55 + 0.45 * shrink);
    const x = ctx.tip[0] + ctx.tipUx * along + ctx.tipUy * lat;
    const y = ctx.tip[1] + ctx.tipUy * along - ctx.tipUx * lat;
    u(`watBead${k}`)?.setAttribute('transform', tr([clamp(x, 0.07, ctx.n - 0.07), clamp(y, 0.07, ctx.n - 0.07)]));
  }
}

function updateGlowFx(c: LayerCache, ctx: DrawCtx): void {
  const st = c.gs as GlowState;
  const u = nodeGetter(c);
  const g = u('gGlowBody');
  if (g) {
    g.setAttribute('x1', f(ctx.start[0]));
    g.setAttribute('y1', f(ctx.start[1]));
    g.setAttribute('x2', f(ctx.tip[0]));
    g.setAttribute('y2', f(ctx.tip[1]));
  }
  setPoints([u('glowFlow1'), u('glowFlow2'), u('glowPulse')], st.zip);
  u('glowPos')?.setAttribute('transform', tr(ctx.tip));
  u('glowSpray')?.setAttribute('transform', tr(ctx.tip));

  const shrink = ctx.L < 0.7 ? 0.55 : 1;
  const fracs = [0.13, 0.29, 0.47, 0.65, 0.83];
  const lats = [0.25, -0.27, 0.29, -0.25, 0.27];
  for (let i = 0; i < 5; i++) {
    const node = u(`glowTw${i}`);
    if (!node) continue;
    const d = clamp(ctx.L * fracs[i], 0.08, Math.max(0.08, ctx.L - 0.04));
    const pt = clampLateral(atPoint(ctx.S, d), lats[i] * shrink, ctx.n, 0.08);
    node.setAttribute('transform', tr(pt));
  }
}

function updateFx(c: LayerCache, ctx: DrawCtx): void {
  switch (c.style) {
    case 'bolt':
      updateBoltFx(c, ctx);
      break;
    case 'chain':
      updateChainFx(c, ctx);
      break;
    case 'chalk':
      updateChalkFx(c, ctx);
      break;
    case 'snake':
      updateSnakeFx(c, ctx);
      break;
    case 'train':
      updateTrainFx(c, ctx);
      break;
    case 'water':
      updateWaterFx(c, ctx);
      break;
    case 'glow':
      updateGlowFx(c, ctx);
      break;
  }
}

/* =====================================================================================
 *  Слои, кэш и публичный API
 * ===================================================================================== */

interface LayerCache {
  style: ExtraLineStyleId;
  uid: string;
  layer: SVGGElement;
  geom: SVGGElement;
  fx: SVGGElement;
  nodes: Map<string, Element>;
  gs: unknown;
  pts: Pt[];
  sig: string;
  n: number;
  bubbles: SVGGElement[];
}

const cache = new WeakMap<SVGSVGElement, LayerCache>();
let uidSeq = 0;

function hideBuiltins(svgEl: SVGSVGElement): void {
  const selectors = ['.line-group', '#segmentsLayer', '#tipHandle'];
  for (const sel of selectors) {
    const node = svgEl.querySelector(sel) as SVGElement | null;
    if (node && node.style.display !== 'none') node.style.display = 'none';
  }
}

function restoreBuiltins(svgEl: SVGSVGElement): void {
  const selectors = ['.line-group', '#segmentsLayer', '#tipHandle'];
  for (const sel of selectors) {
    const node = svgEl.querySelector(sel) as SVGElement | null;
    if (node) node.style.display = '';
  }
}

function createLayer(svgEl: SVGSVGElement, style: ExtraLineStyleId): LayerCache {
  uidSeq += 1;
  const uid = `xlna${uidSeq}`;
  const n0 = svgEl.viewBox?.baseVal?.width || 6;
  const tpl = template(`${buildDefs(style, uid)}<g class="xln-geom"></g>${buildFx(style, uid)}`);
  const layer = document.createElementNS(SVG_NS, 'g') as SVGGElement;
  while (tpl.firstChild) layer.appendChild(tpl.firstChild);
  layer.setAttribute('class', 'extra-line-layer');
  layer.setAttribute('data-extra-style', style);
  layer.setAttribute('aria-hidden', 'true');
  svgEl.appendChild(layer);

  const geom = layer.querySelector('.xln-geom') as SVGGElement;
  const fx = layer.querySelector('.xln-fx') as SVGGElement;
  const nodes = new Map<string, Element>();
  layer.querySelectorAll('[data-x]').forEach((node) => {
    nodes.set(node.getAttribute('data-x') as string, node);
  });
  const gs = initGeom(style, geom, uid);
  return { style, uid, layer, geom, fx, nodes, gs, pts: [], sig: '', n: n0, bubbles: [] };
}

/**
 * Рисует / обновляет линию дополнительного стиля в уже существующем SVG разреза.
 * Вызывать для стилей из `ExtraLineStyleId` (удобно — в самом конце `renderLine()`).
 * Встроенные `.line-group`, `#segmentsLayer`, `#tipHandle` скрываются, `.markers` не трогаются.
 * При каждом шаге пути пересобирается только изменившаяся часть геометрии.
 */
export function renderExtraLine(
  svgEl: SVGSVGElement,
  style: ExtraLineStyleId,
  path: Array<[number, number]>,
  opts: ExtraLineRenderOptions,
): void {
  if (!svgEl) return;
  if (!isExtraLineStyle(style)) {
    clearExtraLine(svgEl);
    return;
  }

  hideBuiltins(svgEl);
  if (svgEl.dataset.extra !== style) svgEl.dataset.extra = style;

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
  const maxCoord = pts.reduce((m, p) => Math.max(m, p[0], p[1]), 0);
  const n = Math.max(nView > 0 ? nView : 1, maxCoord);
  let sig = `${f(n)}|${state}|${drawing ? 1 : 0}|`;
  for (const p of pts) sig += `${f(p[0])},${f(p[1])};`;
  if (sig === c.sig) return;
  c.sig = sig;

  const ctx = makeCtx(c.uid, n, pts, state, c.pts);
  c.n = n;
  syncGeom(c, ctx);
  updateFx(c, ctx);
  c.pts = pts;
}

/**
 * Полностью убирает дополнительный слой и возвращает встроенным элементам линии
 * исходное управление (вызывать при переключении на встроенный стиль classic/ribbon/thread/dashed).
 */
export function clearExtraLine(svgEl: SVGSVGElement): void {
  if (!svgEl) return;
  // Если слой этой волны не активен, не трогаем встроенные элементы и не ищем их в DOM.
  if (!cache.has(svgEl) && svgEl.dataset.extra === undefined) return;
  const c = cache.get(svgEl);
  if (c && c.layer.parentNode === svgEl) c.layer.remove();
  cache.delete(svgEl);
  delete svgEl.dataset.extra;
  svgEl.classList.remove('success', 'invalid');
  restoreBuiltins(svgEl);
}
