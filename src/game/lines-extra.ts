// Дополнительные стили линии: «Молния», «Цепь», «Мелок», «Змейка», «Паровозик», «Ручей».
// Изолированный модуль: рисует свою линию в отдельном слое `.extra-line-layer` внутри
// существующего SVG разреза (`svg.cut-layer`), не трогая группу `.markers`.
//
// Геометрия пересоздаётся на каждом шаге перетаскивания (`.xln-geom`), а всё «живое» —
// ручки, блики, пузырьки, искры — живёт в постоянном слое `.xln-fx` и только переставляется
// через атрибут transform / points. Поэтому бесконечные CSS-анимации не перезапускаются
// и не выглядят «замороженными» на каждом шаге.
import '../lines-extra.css';

export type ExtraLineStyleId = 'bolt' | 'chain' | 'chalk' | 'snake' | 'train' | 'water';

export interface ExtraLineRenderOptions {
  solved: boolean;
  invalid: boolean;
}

export const EXTRA_LINE_STYLE_IDS: readonly ExtraLineStyleId[] = ['bolt', 'chain', 'chalk', 'snake', 'train', 'water'];

export const EXTRA_LINE_STYLE_META: Record<ExtraLineStyleId, { name: string; short: string; hint: string; accent: string }> = {
  bolt: { name: 'Молния', short: 'Молния', hint: 'Неоновый разряд: зигзаг, искры и плазменный шар', accent: '#7c6bff' },
  chain: { name: 'Цепь', short: 'Цепь', hint: 'Стальная цепь: звенья, кольца на поворотах и карабин', accent: '#8fa6b0' },
  chalk: { name: 'Мелок', short: 'Мелок', hint: 'Белый мел по грифельной подложке: крошка, пыль, шероховатость', accent: '#79cfc6' },
  snake: { name: 'Змейка', short: 'Змейка', hint: 'Зелёная змейка с ромбиками и головой-ручкой', accent: '#63cd55' },
  train: { name: 'Паровозик', short: 'Паровозик', hint: 'Игрушечная железная дорога: шпалы, рельсы и паровозик с трубой', accent: '#f2a43a' },
  water: { name: 'Ручей', short: 'Ручей', hint: 'Полупрозрачная бирюзовая струя с бликами, пузырьками и каплей', accent: '#2ea5ea' },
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

// nx, ny — нормаль «влево» по ходу движения на экране (как в референсах): (uy, -ux)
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

// Шероховатая копия пути: вершины-изломы остаются на месте, внутренние точки дрожат по нормали.
function roughPoly(S: Seg[], step: number, amp: number, r: () => number, lo: number, hi: number): Pt[] {
  const out: Pt[] = [[S[0].a[0], S[0].a[1]]];
  for (const s of S) {
    const k = Math.max(2, Math.ceil(s.len / step));
    for (let i = 1; i < k; i++) {
      const t = i / k;
      const env = Math.pow(Math.sin(Math.PI * t), 0.55);
      const off = (r() * 2 - 1) * amp * env + (r() < 0.12 ? (r() - 0.5) * amp * 1.6 * env : 0);
      const x = s.a[0] + s.ux * s.len * t + s.uy * off;
      const y = s.a[1] + s.uy * s.len * t - s.ux * off;
      out.push([clamp(x, lo, hi), clamp(y, lo, hi)]);
    }
    out.push([s.b[0], s.b[1]]);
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
}

function makeCtx(uid: string, n: number, pts: Pt[], state: LineState): DrawCtx {
  const S = segsOf(pts);
  const last = S[S.length - 1];
  const corners: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const ax = pts[i][0] - pts[i - 1][0];
    const ay = pts[i][1] - pts[i - 1][1];
    const bx = pts[i + 1][0] - pts[i][0];
    const by = pts[i + 1][1] - pts[i][1];
    if (Math.abs(ax * by - ay * bx) > 1e-6) corners.push(i);
  }
  return {
    uid,
    n,
    pts,
    S,
    L: last.start + last.len,
    start: pts[0],
    tip: pts[pts.length - 1],
    tipAng: last.ang,
    tipUx: last.ux,
    tipUy: last.uy,
    corners,
    state,
  };
}

/* =====================================================================================
 *  DEFS
 * ===================================================================================== */

function buildDefs(style: ExtraLineStyleId, uid: string, n: number): string {
  const reg = `filterUnits="userSpaceOnUse" x="-0.8" y="-0.8" width="${f(n + 1.6)}" height="${f(n + 1.6)}"`;
  const hFilt = (id: string, dy = 0.05, sd = 0.04, col = '#10232b', op = 0.42): string =>
    `<filter id="${id}" x="-45%" y="-45%" width="190%" height="200%"><feDropShadow dx="0" dy="${dy}" stdDeviation="${sd}" flood-color="${col}" flood-opacity="${op}"/></filter>`;

  switch (style) {
    case 'bolt':
      return `<defs>
        <linearGradient id="${uid}-boltGrad" data-x="gBoltGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#9df3ff"/><stop offset="0.45" stop-color="#55c8ff"/><stop offset="1" stop-color="#7d86ff"/>
        </linearGradient>
        <radialGradient id="${uid}-boltOrbFill" cx="0.36" cy="0.3" r="0.82">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.34" stop-color="#b6f4ff"/><stop offset="0.72" stop-color="#5f86ff"/><stop offset="1" stop-color="#3a2bd6"/>
        </radialGradient>
        <radialGradient id="${uid}-boltOrbGlow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#8a78ff" stop-opacity="0.7"/><stop offset="0.5" stop-color="#6f5cff" stop-opacity="0.34"/><stop offset="1" stop-color="#6f5cff" stop-opacity="0"/>
        </radialGradient>
        <filter id="${uid}-boltGlowFar" ${reg}><feGaussianBlur stdDeviation="0.07"/></filter>
        <filter id="${uid}-boltGlowNear" ${reg}><feGaussianBlur stdDeviation="0.03"/></filter>
      </defs>`;
    case 'chain':
      return `<defs>
        <linearGradient id="${uid}-chainFace" x1="0.1" y1="0" x2="0.85" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.28" stop-color="#dfe8eb"/><stop offset="0.56" stop-color="#93a8b2"/><stop offset="0.78" stop-color="#cfdadd"/><stop offset="1" stop-color="#7b919c"/>
        </linearGradient>
        <linearGradient id="${uid}-chainEdge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f4f8f9"/><stop offset="0.45" stop-color="#a9bcc4"/><stop offset="1" stop-color="#627985"/>
        </linearGradient>
        <linearGradient id="${uid}-chainRing" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.4" stop-color="#c3d2d8"/><stop offset="0.7" stop-color="#7e949f"/><stop offset="1" stop-color="#d4dfe3"/>
        </linearGradient>
        <linearGradient id="${uid}-chainEnamel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#8ceee6"/><stop offset="0.45" stop-color="#2fb9b4"/><stop offset="1" stop-color="#187f85"/>
        </linearGradient>
        <radialGradient id="${uid}-chainRivet" cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.4" stop-color="#cfdadd"/><stop offset="1" stop-color="#7a909b"/>
        </radialGradient>
        <filter id="${uid}-chainDrop" ${reg}><feDropShadow dx="0" dy="0.035" stdDeviation="0.03" flood-color="#13262e" flood-opacity="0.42"/></filter>
        <filter id="${uid}-chainHDrop" x="-45%" y="-45%" width="190%" height="200%"><feDropShadow dx="0" dy="0.05" stdDeviation="0.045" flood-color="#10232b" flood-opacity="0.45"/></filter>
      </defs>`;
    case 'chalk':
      return `<defs>
        <filter id="${uid}-chkSoft" ${reg}><feGaussianBlur stdDeviation="0.04"/></filter>
        <linearGradient id="${uid}-chkStick" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fbf6ea"/><stop offset="1" stop-color="#e8dfcc"/>
        </linearGradient>
        <linearGradient id="${uid}-chkBand" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#5cbfb6"/><stop offset="0.5" stop-color="#8fdcd3"/><stop offset="1" stop-color="#56b7ae"/>
        </linearGradient>
        ${hFilt(`${uid}-chkHDrop`, 0.05, 0.042, '#1c363f', 0.38)}
      </defs>`;
    case 'snake':
      return `<defs>
        <linearGradient id="${uid}-snkBody" data-x="gSnkBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#96e765"/><stop offset="0.45" stop-color="#63cd55"/><stop offset="1" stop-color="#41ac4a"/>
        </linearGradient>
        <radialGradient id="${uid}-snkHead" cx="0.36" cy="0.26" r="0.86">
          <stop offset="0" stop-color="#b3f07f"/><stop offset="0.45" stop-color="#74d65c"/><stop offset="1" stop-color="#46b14b"/>
        </radialGradient>
        <filter id="${uid}-snkSoft" ${reg}><feGaussianBlur stdDeviation="0.035"/></filter>
        ${hFilt(`${uid}-snkHDrop`, 0.055, 0.045, '#123a26', 0.42)}
      </defs>`;
    case 'train':
      return `<defs>
        <filter id="${uid}-trnSoft" ${reg}><feGaussianBlur stdDeviation="0.038"/></filter>
        <linearGradient id="${uid}-trnWood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#d79a64"/><stop offset="0.5" stop-color="#b9774a"/><stop offset="1" stop-color="#96582f"/>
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
        ${hFilt(`${uid}-trnHDrop`, 0.05, 0.04, '#26160c', 0.42)}
      </defs>`;
    case 'water':
      return `<defs>
        <linearGradient id="${uid}-watAqua" data-x="gWatAqua" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#7ee0fd"/><stop offset="0.5" stop-color="#35aeee"/><stop offset="1" stop-color="#2486dc"/>
        </linearGradient>
        <linearGradient id="${uid}-watDropBig" x1="0.15" y1="0" x2="0.8" y2="1">
          <stop offset="0" stop-color="#e9fbff"/><stop offset="0.3" stop-color="#8fe1ff"/><stop offset="0.68" stop-color="#35aeee"/><stop offset="1" stop-color="#1b78cf"/>
        </linearGradient>
        <linearGradient id="${uid}-watDropSmall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#aeeaff"/><stop offset="1" stop-color="#2a9be6"/>
        </linearGradient>
        <filter id="${uid}-watSoft" ${reg}><feGaussianBlur stdDeviation="0.036"/></filter>
        ${hFilt(`${uid}-watHDrop`, 0.055, 0.05, '#0c2a56', 0.45)}
      </defs>`;
  }
}

/* =====================================================================================
 *  1. МОЛНИЯ (bolt)
 * ===================================================================================== */

function boltGlyphD(scale: number): string {
  const src: Pt[] = [
    [0.18, -0.5],
    [-0.34, 0.06],
    [0.02, 0.06],
    [-0.18, 0.5],
    [0.36, -0.1],
    [0.0, -0.1],
  ];
  return polyD(src.map(([x, y]) => [x * scale, y * scale] as Pt), true);
}

function boltZig(pts: Pt[], n: number): { z: Pt[]; forks: number[] } {
  const r = rng(0xb017);
  const z: Pt[] = [[pts[0][0], pts[0][1]]];
  const forks: number[] = [];
  let sign = 1;
  for (let si = 0; si < pts.length - 1; si++) {
    const a = pts[si];
    const b = pts[si + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (L < 1e-9) continue;
    const ux = dx / L;
    const uy = dy / L;
    const nx = uy;
    const ny = -ux;
    const m = Math.max(2, Math.round(L / 0.16));
    let lastInner = -1;
    for (let k = 1; k < m; k++) {
      const t = (k + (r() - 0.5) * 0.5) / m;
      const d = Math.max(0.045, Math.min(L - 0.045, t * L));
      sign = -sign;
      const edge = k <= 1 || k >= m - 1 ? 0.62 : 1;
      const amp = (0.052 + r() * 0.046) * edge;
      z.push([clamp(a[0] + ux * d + nx * sign * amp, 0.07, n - 0.07), clamp(a[1] + uy * d + ny * sign * amp, 0.07, n - 0.07)]);
      lastInner = z.length - 1;
    }
    z.push([b[0], b[1]]);
    const next = pts[si + 2];
    if (next && lastInner >= 0 && Math.abs(dx * (next[1] - b[1]) - dy * (next[0] - b[0])) > 1e-6) forks.push(lastInner);
  }
  return { z, forks };
}

function boltGeom(ctx: DrawCtx): string {
  const { uid, n, S, L } = ctx;
  const { z: zig, forks } = boltZig(ctx.pts, n);
  const zip = ptsStr(zig);

  // короткие веточки-разряды на изломах
  let forkOut = '';
  const fr = rng(0xf04c);
  for (const vi of forks.slice(0, 4)) {
    const z0 = zig[vi];
    const zPrev = zig[Math.max(0, vi - 1)];
    const dx = z0[0] - zPrev[0];
    const dy = z0[1] - zPrev[1];
    const dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl;
    const uy = dy / dl;
    const nx = uy;
    const ny = -ux;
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
    const bp: Pt[] = raw.map(([d, o]) => [clamp(z0[0] + bx * d + px * o, 0.05, n - 0.05), clamp(z0[1] + by * d + py * o, 0.05, n - 0.05)]);
    if (Math.hypot(bp[3][0] - bp[0][0], bp[3][1] - bp[0][1]) < 0.13) continue;
    forkOut += `<polyline points="${ptsStr(bp)}" fill="none" stroke="#2a1c78" stroke-width="0.072" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${ptsStr(bp)}" fill="none" stroke="${vi % 2 ? '#ffe56b' : '#69dcff'}" stroke-width="0.032" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  // искры и искорки-пыль вокруг разряда
  const r = rng(0x5ba2);
  let sparks = '';
  const starCount = L > 0.5 ? 8 : 4;
  for (let i = 0; i < starCount; i++) {
    const d = 0.1 + r() * Math.max(0.01, L - 0.2);
    const p = atPoint(S, d);
    const side = (i % 2 === 0 ? 1 : -1) * (0.2 + r() * 0.09);
    const x = clamp(p.x + p.nx * side, 0.07, n - 0.07);
    const y = clamp(p.y + p.ny * side, 0.07, n - 0.07);
    const rad = 0.032 + r() * 0.03;
    sparks += `<path d="${starD(x, y, rad, rad * 0.32, 4, r() * 60)}" fill="${i % 3 === 0 ? '#fff9d9' : '#ffe56b'}" stroke="#2a1c78" stroke-width="0.016" stroke-linejoin="round"/>`;
  }
  const dotCount = L > 0.5 ? 16 : 8;
  for (let i = 0; i < dotCount; i++) {
    const d = r() * L;
    const p = atPoint(S, d);
    const side = (r() < 0.5 ? -1 : 1) * (0.2 + r() * 0.12);
    const x = clamp(p.x + p.nx * side + (r() - 0.5) * 0.04, 0.05, n - 0.05);
    const y = clamp(p.y + p.ny * side + (r() - 0.5) * 0.04, 0.05, n - 0.05);
    sparks += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.008 + r() * 0.009)}" fill="${r() < 0.5 ? '#ffe56b' : '#9df1ff'}" opacity="${f(0.65 + r() * 0.3)}"/>`;
  }

  return `
    <g class="xln-bolt-aura">
      <polyline class="xln-bolt-aura-far" points="${zip}" fill="none" stroke="#6b4dff" stroke-width="0.36" stroke-linecap="round" stroke-linejoin="round" opacity="0.42" filter="url(#${uid}-boltGlowFar)"/>
      <polyline class="xln-bolt-aura-near" points="${zip}" fill="none" stroke="#4fd2ff" stroke-width="0.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.72" filter="url(#${uid}-boltGlowNear)"/>
    </g>
    <g class="xln-bolt-body">
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">${forkOut}</g>
      <polyline points="${zip}" fill="none" stroke="#2a1c78" stroke-width="0.15" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${zip}" fill="none" stroke="#3f86ff" stroke-width="0.1" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${zip}" fill="none" stroke="url(#${uid}-boltGrad)" stroke-width="0.086" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${zip}" fill="none" stroke="#ffffff" stroke-width="0.04" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <g class="xln-bolt-sparks">${sparks}</g>`;
}

function boltFx(uid: string): string {
  const glyph = boltGlyphD(0.21);
  const arcs: Array<{ d: string; c: string }> = [
    { d: 'M0.25 -0.16 L0.31 -0.12 L0.28 -0.07 L0.34 -0.03', c: '#ffe56b' },
    { d: 'M-0.25 0.15 L-0.315 0.11 L-0.28 0.065 L-0.34 0.02', c: '#ffe56b' },
    { d: 'M-0.12 -0.27 L-0.07 -0.32 L-0.025 -0.27 L0.03 -0.33', c: '#8ff0ff' },
  ];
  const arcsHtml = arcs
    .map((a) => `<path d="${a.d}" stroke="#2a1c78" stroke-width="0.062"/><path d="${a.d}" stroke="${a.c}" stroke-width="0.03"/>`)
    .join('');
  return `<g class="xln-fx">
    <g data-x="boltSpark0" class="xln-bolt-sparkpos"><g class="xln-bolt-twinkle" style="animation-delay:-.4s"><path d="${starD(0, 0, 0.062, 0.02, 4, 10)}" fill="#ffe56b" stroke="#2a1c78" stroke-width="0.016" stroke-linejoin="round"/></g></g>
    <g data-x="boltSpark1" class="xln-bolt-sparkpos"><g class="xln-bolt-twinkle" style="animation-delay:-1.05s"><path d="${starD(0, 0, 0.05, 0.016, 4, 35)}" fill="#fff9d9" stroke="#2a1c78" stroke-width="0.014" stroke-linejoin="round"/></g></g>
    <g data-x="boltSpark2" class="xln-bolt-sparkpos"><g class="xln-bolt-twinkle" style="animation-delay:-.72s"><path d="${starD(0, 0, 0.042, 0.014, 4, 20)}" fill="#ffe56b" stroke="#2a1c78" stroke-width="0.013" stroke-linejoin="round"/></g></g>
    <g data-x="boltPos" class="xln-bolt-pos">
      <circle class="xln-bolt-halo" r="0.44" fill="url(#${uid}-boltOrbGlow)"/>
      <g class="xln-bolt-pulse p1"><circle r="0.21" fill="none" stroke="#8fe9ff" stroke-width="0.03"/></g>
      <g class="xln-bolt-pulse p2"><circle r="0.21" fill="none" stroke="#b7a9ff" stroke-width="0.026"/></g>
      <g class="xln-bolt-arcs" fill="none" stroke-linecap="round" stroke-linejoin="round">${arcsHtml}</g>
      <g class="xln-bolt-orb">
        <circle r="0.205" fill="url(#${uid}-boltOrbFill)" stroke="#2a1c78" stroke-width="0.04"/>
        <circle r="0.16" fill="none" stroke="#ffffff" stroke-width="0.02" opacity="0.45"/>
        <path d="M-0.148 -0.082 A0.17 0.17 0 0 1 -0.02 -0.168" fill="none" stroke="#ffffff" stroke-width="0.036" stroke-linecap="round" opacity="0.92"/>
        <path d="${glyph}" fill="#fffbe0" stroke="#2a1c78" stroke-width="0.022" stroke-linejoin="round"/>
        <circle cx="-0.07" cy="0.095" r="0.022" fill="#ffffff" opacity="0.55"/>
      </g>
      <g class="xln-bolt-flash">
        <circle r="0.3" fill="none" stroke="#ffe56b" stroke-width="0.07"/>
        <circle r="0.34" fill="none" stroke="#8ef0ff" stroke-width="0.04"/>
        <circle r="0.2" fill="#ffffff" opacity="0.92"/>
      </g>
    </g>
  </g>`;
}

function updateBolt(c: LayerCache, ctx: DrawCtx): void {
  const u = (k: string) => c.nodes.get(k);
  u('gBoltGrad')?.setAttribute('x1', f(ctx.start[0]));
  u('gBoltGrad')?.setAttribute('y1', f(ctx.start[1]));
  u('gBoltGrad')?.setAttribute('x2', f(ctx.tip[0]));
  u('gBoltGrad')?.setAttribute('y2', f(ctx.tip[1]));
  u('boltPos')?.setAttribute('transform', tr(ctx.tip));
  const fracs = [0.3, 0.62, 0.86];
  const lats = [0.22, -0.24, 0.21];
  const shrink = ctx.L < 0.7 ? 0.5 : 1;
  for (let i = 0; i < 3; i++) {
    const node = u(`boltSpark${i}`);
    if (!node) continue;
    const d = clamp(ctx.L * fracs[i], 0.08, Math.max(0.08, ctx.L - 0.04));
    const p = atPoint(ctx.S, d);
    node.setAttribute('transform', tr([clamp(p.x + p.nx * lats[i] * shrink, 0.08, ctx.n - 0.08), clamp(p.y + p.ny * lats[i] * shrink, 0.08, ctx.n - 0.08)]));
  }
}

/* =====================================================================================
 *  2. ЦЕПЬ (chain)
 * ===================================================================================== */

function chainVars(px: number, py: number, angDeg: number, mid: Pt, r: () => number): string {
  let ox = px - mid[0];
  let oy = py - mid[1];
  const ol = Math.hypot(ox, oy) || 1;
  ox /= ol;
  oy /= ol;
  const dist = 0.5 + r() * 0.55;
  const [lx, ly] = rotateVec(ox * dist, oy * dist, -angDeg);
  return `--rx:${f(lx)};--ry:${f(ly)};--rr:${Math.round((r() - 0.5) * 260)}`;
}

function chainGeom(ctx: DrawCtx): string {
  const { uid, pts, S, L, corners } = ctx;
  const r = rng(0xc4a1);
  const midP = atPoint(S, L / 2);
  const mid: Pt = [midP.x, midP.y];
  const bounds: number[] = [0, ...corners, pts.length - 1];
  let faces = '';
  let rings = '';
  let edges = '';
  let idx = 0;

  for (let k = 0; k < bounds.length - 1; k++) {
    const a = pts[bounds[k]];
    const b = pts[bounds[k + 1]];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const ux = dx / len;
    const uy = dy / len;
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    const trim = Math.min(0.11, len * 0.3);
    const rl = len - trim * 2;
    if (rl < 0.1) continue;
    const count = Math.max(2, Math.round(rl / 0.15));
    for (let i = 0; i < count; i++) {
      const dist = trim + rl * ((i + 0.5) / count);
      const x = a[0] + ux * dist;
      const y = a[1] + uy * dist;
      const isFace = idx % 2 === 0;
      const open = `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"><g class="xln-chain-link ${isFace ? 'face' : 'edge'}" style="--i:${idx};${chainVars(x, y, ang, mid, r)}">`;
      if (isFace) {
        faces += `${open}<path d="${rrectD(-0.135, -0.094, 0.27, 0.188, 0.094)} ${rrectD(-0.08, -0.044, 0.16, 0.088, 0.044)}" fill="url(#${uid}-chainFace)" fill-rule="evenodd" stroke="#22313a" stroke-width="0.028" stroke-linejoin="round"/><path d="M-0.092 -0.064 H0.028" fill="none" stroke="#ffffff" stroke-width="0.02" stroke-linecap="round" opacity="0.9"/><path d="M0.088 0.066 H-0.02" fill="none" stroke="#5d7480" stroke-width="0.014" stroke-linecap="round" opacity="0.55"/></g></g>`;
      } else {
        const inlay =
          idx % 3 === 0
            ? `<rect x="-0.031" y="-0.037" width="0.062" height="0.074" rx="0.018" fill="url(#${uid}-chainEnamel)" stroke="#22313a" stroke-width="0.016"/><path d="M-0.019 -0.012 H0.007" fill="none" stroke="#ffffff" stroke-width="0.012" stroke-linecap="round" opacity="0.75"/>`
            : '';
        edges += `${open}<rect x="-0.112" y="-0.038" width="0.224" height="0.076" rx="0.038" fill="url(#${uid}-chainEdge)" stroke="#22313a" stroke-width="0.026"/>${inlay}<path d="M-0.078 -0.016 H-0.048" fill="none" stroke="#ffffff" stroke-width="0.018" stroke-linecap="round" opacity="0.88"/></g></g>`;
      }
      idx++;
    }
  }

  for (const ci of corners) {
    const [x, y] = pts[ci];
    rings += `<g transform="translate(${f(x)} ${f(y)})"><g class="xln-chain-ring" style="--i:${idx};${chainVars(x, y, 0, mid, r)}"><circle r="0.09" fill="none" stroke="#22313a" stroke-width="0.076"/><circle r="0.09" fill="none" stroke="url(#${uid}-chainRing)" stroke-width="0.042"/><path d="M-0.068 -0.05 A0.09 0.09 0 0 1 0.03 -0.085" fill="none" stroke="#ffffff" stroke-width="0.018" stroke-linecap="round" opacity="0.9"/></g></g>`;
    idx += 2;
  }

  return `<g class="xln-chain-body" filter="url(#${uid}-chainDrop)">${faces}${rings}${edges}</g>`;
}

function chainFx(uid: string): string {
  return `<g class="xln-fx">
    <g data-x="chainPos" class="xln-chain-pos">
      <g class="xln-chain-pulse"><circle r="0.265" fill="none" stroke="#e9f1f3" stroke-width="0.03"/></g>
      <g filter="url(#${uid}-chainHDrop)">
        <g class="xln-chain-swing">
          <circle r="0.2" fill="none" stroke="#22313a" stroke-width="0.126"/>
          <circle r="0.2" fill="none" stroke="url(#${uid}-chainRing)" stroke-width="0.08"/>
          <path d="M-0.04 -0.2 A0.2 0.2 0 0 1 0.11 -0.167" fill="none" stroke="#ffffff" stroke-width="0.032" stroke-linecap="round" opacity="0.92"/>
          <path d="M-0.128 0.153 A0.2 0.2 0 0 1 -0.19 0.062" fill="none" stroke="#ffffff" stroke-width="0.022" stroke-linecap="round" opacity="0.6"/>
          <g transform="rotate(22)">
            <rect x="0.158" y="-0.178" width="0.092" height="0.356" rx="0.046" fill="url(#${uid}-chainEnamel)" stroke="#22313a" stroke-width="0.034"/>
            <rect x="0.178" y="-0.13" width="0.026" height="0.17" rx="0.013" fill="#ffffff" opacity="0.6"/>
            <path d="M0.18 0.09 H0.226" stroke="#176a70" stroke-width="0.022" stroke-linecap="round"/>
            <circle cx="0.204" cy="-0.135" r="0.036" fill="#22313a"/><circle cx="0.204" cy="-0.135" r="0.019" fill="#eef3f5"/>
            <circle cx="0.204" cy="0.137" r="0.03" fill="#22313a"/><circle cx="0.204" cy="0.137" r="0.014" fill="#eef3f5"/>
          </g>
          <circle cx="-0.2" cy="0" r="0.05" fill="url(#${uid}-chainRivet)" stroke="#22313a" stroke-width="0.03"/>
          <circle cx="-0.2" cy="0" r="0.017" fill="#2fb3b0"/>
        </g>
      </g>
    </g>
  </g>`;
}

function updateChain(c: LayerCache, ctx: DrawCtx): void {
  c.nodes.get('chainPos')?.setAttribute('transform', tr(ctx.tip));
}

/* =====================================================================================
 *  3. МЕЛОК (chalk)
 * ===================================================================================== */

function chalkGeom(ctx: DrawCtx): string {
  const { uid, S, L, n, corners } = ctx;
  const r = rng(0xc4a1c);
  const lo = 0.03;
  const hi = n - 0.03;
  const j1 = roughPoly(S, 0.09, 0.016, r, lo, hi);
  const j2 = roughPoly(S, 0.11, 0.021, r, lo, hi);
  const j3 = roughPoly(S, 0.08, 0.018, r, lo, hi);
  const j4 = roughPoly(S, 0.065, 0.022, r, lo, hi);
  const j5 = roughPoly(S, 0.055, 0.026, r, lo, hi);
  const p1 = ptsStr(j1);
  const p2 = ptsStr(j2);
  const p3 = ptsStr(j3);
  const p4 = ptsStr(j4);
  const p5 = ptsStr(j5);

  // царапины-штрихи грифеля
  let scuff = '';
  for (let i = 0; i < 24; i++) {
    const d = 0.08 + r() * Math.max(0.01, L - 0.16);
    const p = atPoint(S, d);
    const off = (r() - 0.5) * 0.2;
    const len = 0.05 + r() * 0.12;
    const skew = (r() - 0.5) * 0.45;
    const x1 = p.x + p.nx * off - p.ux * (len / 2);
    const y1 = p.y + p.ny * off - p.uy * (len / 2);
    const x2 = p.x + p.nx * (off + len * skew) + p.ux * (len / 2);
    const y2 = p.y + p.ny * (off + len * skew) + p.uy * (len / 2);
    const light = r() < 0.6;
    scuff += `<path d="M${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)}" fill="none" style="stroke:var(--xln-chk-${light ? 'scuffL' : 'scuffD'},${light ? '#9adfd7' : '#17313a'})" stroke-width="${f(0.011 + r() * 0.012)}" stroke-linecap="round" opacity="${f(0.26 + r() * 0.3)}"/>`;
  }

  // крошка и пыль вокруг мела (внутри поля)
  let dust = '';
  for (let i = 0; i < 38; i++) {
    const d = r() * L;
    const p = atPoint(S, d);
    const side = r() < 0.5 ? -1 : 1;
    const dist = 0.2 + r() * r() * 0.22;
    const x = clamp(p.x + p.nx * side * dist + (r() - 0.5) * 0.05, 0.035, n - 0.035);
    const y = clamp(p.y + p.ny * side * dist + (r() - 0.5) * 0.05, 0.035, n - 0.035);
    const rad = 0.006 + r() * 0.011;
    const kind = r();
    if (kind < 0.55) dust += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" style="fill:var(--xln-chk-dustA,#fffdf4)" opacity="${f(0.72 + r() * 0.25)}"/>`;
    else if (kind < 0.82) dust += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" style="fill:var(--xln-chk-dustB,#a9e3dc)" opacity="${f(0.6 + r() * 0.25)}"/>`;
    else dust += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="#31505a" opacity="${f(0.4 + r() * 0.25)}"/>`;
  }
  // крошки покрупнее у поворотов
  for (const ci of corners.slice(0, 4)) {
    const [cx, cy] = ctx.pts[ci];
    for (let k = 0; k < 2; k++) {
      const a = r() * Math.PI * 2;
      const dist = 0.2 + r() * 0.08;
      const x = clamp(cx + Math.cos(a) * dist, 0.06, n - 0.06);
      const y = clamp(cy + Math.sin(a) * dist, 0.06, n - 0.06);
      const rad = 0.016 + r() * 0.01;
      dust += `<path d="${starD(x, y, rad * 1.6, rad * 0.8, 3, r() * 60)}" style="fill:var(--xln-chk-dustA,#fffdf4)" opacity="0.9"/>`;
    }
  }

  // крупинки внутри меловой полосы (текстура)
  let grain = '';
  for (let i = 0; i < 20; i++) {
    const d = r() * L;
    const p = atPoint(S, d);
    const off = (r() - 0.5) * 0.15;
    const x = clamp(p.x + p.nx * off, 0.035, n - 0.035);
    const y = clamp(p.y + p.ny * off, 0.035, n - 0.035);
    const rad = 0.007 + r() * 0.009;
    const dark = r() < 0.35;
    grain += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="${dark ? '#26434b' : '#ffffff'}" opacity="${f(dark ? 0.3 : 0.75)}"/>`;
  }

  const dash = 'stroke-linecap="round" stroke-linejoin="round" fill="none"';
  return `<g class="xln-chk-body">
    <polyline class="xln-chk-cast" points="${p1}" transform="translate(0 0.05)" ${dash} stroke="#1d3640" stroke-width="0.3" opacity="0.32" filter="url(#${uid}-chkSoft)"/>
    <polyline class="xln-chk-slate" points="${p1}" ${dash} style="stroke:var(--xln-chk-slate,#26434b)" stroke-width="0.3"/>
    <polyline class="xln-chk-slate xln-chk-slate2" points="${p2}" ${dash} style="stroke:var(--xln-chk-slate2,#2d4d55)" stroke-width="0.272"/>
    <g class="xln-chk-scuff">${scuff}</g>
    <polyline class="xln-chk-mint" points="${p3}" ${dash} style="stroke:var(--xln-chk-mint,#8fd9d2)" stroke-width="0.224" stroke-dasharray="1.1 0.03 0.5 0.025 0.8 0.04"/>
    <polyline class="xln-chk-white xln-chk-white1" points="${p4}" ${dash} style="stroke:var(--xln-chk-white,#fffdf4)" stroke-width="0.198" stroke-dasharray="1.35 0.035 0.55 0.03 0.85 0.045 0.4 0.03"/>
    <polyline class="xln-chk-white xln-chk-white2" points="${p5}" ${dash} style="stroke:var(--xln-chk-white,#fffdf4)" stroke-width="0.112" stroke-dasharray="0.5 0.06 0.9 0.045 0.3 0.05" opacity="0.95"/>
    <g class="xln-chk-grain">${grain}</g>
    <g class="xln-chk-crumbs">${dust}</g>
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
        <ellipse cx="0.03" cy="0.19" rx="0.26" ry="0.068" fill="#1d3640" opacity="0.26" filter="url(#${uid}-chkSoft)"/>
        <g class="xln-chk-stick" transform="rotate(-6)" filter="url(#${uid}-chkHDrop)">
          <rect x="-0.27" y="-0.1" width="0.54" height="0.2" rx="0.058" style="fill:var(--xln-chk-stick,#fffdf4);stroke:var(--xln-chk-stickS,#26434b)" stroke-width="0.034"/>
          <path d="M-0.27 -0.064 L-0.222 -0.1 H-0.27 Z" fill="#d9cfba"/>
          <rect x="-0.05" y="-0.1" width="0.2" height="0.2" rx="0.012" fill="url(#${uid}-chkBand)" stroke="#26434b" stroke-width="0.024"/>
          <path d="M-0.01 -0.1 V0.1 M0.06 -0.1 V0.1" fill="none" stroke="#fffdf4" stroke-width="0.016" opacity="0.75"/>
          <path d="M-0.01 0.05 H0.06" fill="none" stroke="#2b746f" stroke-width="0.018"/>
          <rect x="-0.235" y="-0.072" width="0.47" height="0.03" rx="0.015" fill="#ffffff" opacity="0.72"/>
          <circle cx="0.222" cy="-0.016" r="0.014" style="fill:var(--xln-chk-puff,#fffdf4)" stroke="#26434b" stroke-width="0.009"/>
          <circle cx="0.176" cy="0.05" r="0.011" style="fill:var(--xln-chk-puff,#fffdf4)" stroke="#26434b" stroke-width="0.008"/>
        </g>
      </g>
    </g>
    <g data-x="chkBurstPos" class="xln-chk-burstpos"><g class="xln-chk-burst">${burst}</g></g>
  </g>`;
}

function updateChalk(c: LayerCache, ctx: DrawCtx): void {
  const u = (k: string) => c.nodes.get(k);
  const ang = ctx.tipAng - 90 - 32;
  u('chkStickPos')?.setAttribute('transform', `translate(${f(ctx.tip[0])} ${f(ctx.tip[1])}) rotate(${f(ang)})`);
  const offs: Array<[number, number]> = [
    [-0.17, 0.16],
    [0.16, 0.18],
    [0.02, 0.27],
  ];
  for (let i = 0; i < 3; i++) {
    const p: Pt = [clamp(ctx.tip[0] + offs[i][0], 0.1, ctx.n - 0.1), clamp(ctx.tip[1] + offs[i][1], 0.1, ctx.n - 0.1)];
    u(`chkPuff${i}`)?.setAttribute('transform', tr(p));
  }
  u('chkBurstPos')?.setAttribute('transform', tr(ctx.tip));
}

/* =====================================================================================
 *  4. ЗМЕЙКА (snake)
 * ===================================================================================== */

function snakeGeom(ctx: DrawCtx): string {
  const { uid, pts, S, L, n } = ctx;
  const pStr = ptsStr(pts);
  const r = rng(0x5a4e);
  let spots = '';
  let i = 0;
  for (let d = 0.26; d < L - 0.34; d += 0.25, i++) {
    const p = atPoint(S, d);
    spots += `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang + 45)})"><rect x="-0.043" y="-0.043" width="0.086" height="0.086" rx="0.018" fill="#f8f2ae" stroke="#1d5636" stroke-width="0.014"/><rect x="-0.018" y="-0.018" width="0.036" height="0.036" rx="0.01" fill="#fffbd6" opacity="0.85"/></g>`;
    const d2 = d + 0.125;
    if (d2 < L - 0.2) {
      const p2 = atPoint(S, d2);
      const lat = 0.06 + r() * 0.008;
      const a: Pt = [p2.x + p2.nx * lat, p2.y + p2.ny * lat];
      const b: Pt = [p2.x - p2.nx * lat, p2.y - p2.ny * lat];
      spots += `<circle cx="${f(a[0])}" cy="${f(a[1])}" r="0.016" fill="#2e8a45" opacity="0.85"/><circle cx="${f(b[0])}" cy="${f(b[1])}" r="0.016" fill="#2e8a45" opacity="0.85"/>`;
    }
  }
  // лёгкая чешуя-полоски у начала (хвостик)
  let tail = '';
  for (let k = 0; k < 3; k++) {
    const d = 0.08 + k * 0.05;
    if (d > L - 0.2) break;
    const p = atPoint(S, d);
    tail += `<path d="M${f(p.x - p.nx * 0.06)} ${f(p.y - p.ny * 0.06)} L${f(p.x + p.nx * 0.06)} ${f(p.y + p.ny * 0.06)}" fill="none" stroke="#f8f2ae" stroke-width="0.022" stroke-linecap="round" opacity="0.65"/>`;
  }
  void n;
  return `
    <polyline class="xln-snk-cast" points="${pStr}" transform="translate(0 0.05)" fill="none" stroke="#143c28" stroke-width="0.25" stroke-linecap="round" stroke-linejoin="round" opacity="0.38" filter="url(#${uid}-snkSoft)"/>
    <g class="xln-snk-bodywrap">
      <polyline points="${pStr}" fill="none" stroke="#1d5636" stroke-width="0.25" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${pStr}" fill="none" stroke="url(#${uid}-snkBody)" stroke-width="0.2" stroke-linecap="round" stroke-linejoin="round"/>
      ${tail}${spots}
    </g>`;
}

function snakeFx(uid: string): string {
  const joy = (k: number, rad: number, rot: number, dly: number): string =>
    `<g data-x="snkJoy${k}" class="xln-snk-joypos j${k + 1}"><g class="xln-snk-joy" style="animation-delay:${dly}s"><path d="${starD(0, 0, rad, rad * 0.45, 5, rot)}" fill="${k === 1 ? '#fff3a8' : '#ffe06a'}" stroke="#1d5636" stroke-width="0.016" stroke-linejoin="round"/></g></g>`;
  return `<g class="xln-fx">
    <polyline data-x="snkSheen" class="xln-snk-sheen" points="" fill="none" stroke="#e9ffbf" stroke-width="0.046" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" stroke-dasharray="0.24 0.72 0.12 0.9"/>
    ${joy(0, 0.095, 12, 0)}
    ${joy(1, 0.08, 30, 0.08)}
    ${joy(2, 0.07, 0, 0.16)}
    <g data-x="snkPos" class="xln-snk-pos">
      <g class="xln-snk-head-anim">
        <g class="xln-snk-head">
          <ellipse cx="0" cy="0" rx="0.225" ry="0.21" fill="url(#${uid}-snkHead)" stroke="#1d5636" stroke-width="0.044"/>
          <ellipse cx="-0.072" cy="-0.12" rx="0.072" ry="0.031" transform="rotate(-24 -0.072 -0.12)" fill="#e9ffc4" opacity="0.6"/>
          <ellipse cx="-0.163" cy="0.074" rx="0.043" ry="0.028" fill="#ff8d8d" opacity="0.62"/>
          <ellipse cx="0.163" cy="0.074" rx="0.043" ry="0.028" fill="#ff8d8d" opacity="0.62"/>
          <g class="xln-snk-eyes">
            <circle cx="-0.086" cy="-0.037" r="0.064" fill="#fffef4" stroke="#1d5636" stroke-width="0.025"/>
            <circle cx="0.086" cy="-0.037" r="0.064" fill="#fffef4" stroke="#1d5636" stroke-width="0.025"/>
            <g class="xln-snk-pupils">
              <circle cx="-0.082" cy="-0.008" r="0.035" fill="#152f1d"/><circle cx="-0.094" cy="-0.022" r="0.013" fill="#ffffff"/>
              <circle cx="0.082" cy="-0.008" r="0.035" fill="#152f1d"/><circle cx="0.07" cy="-0.022" r="0.013" fill="#ffffff"/>
            </g>
          </g>
          <g class="xln-snk-xeyes" fill="none" stroke="#173a25" stroke-width="0.032" stroke-linecap="round">
            <path d="M-0.115 -0.068 L-0.057 -0.01 M-0.057 -0.068 L-0.115 -0.01"/>
            <path d="M0.057 -0.068 L0.115 -0.01 M0.115 -0.068 L0.057 -0.01"/>
          </g>
          <circle cx="-0.029" cy="0.09" r="0.012" fill="#1d5636"/>
          <circle cx="0.029" cy="0.09" r="0.012" fill="#1d5636"/>
          <path d="M-0.054 0.126 Q 0 0.168 0.054 0.126" fill="none" stroke="#1d5636" stroke-width="0.024" stroke-linecap="round"/>
          <g class="xln-snk-tongue">
            <path d="M0 0.165 V 0.282 M0 0.236 L-0.052 0.298 M0 0.236 L0.052 0.298" fill="none" stroke="#1d5636" stroke-width="0.064" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M0 0.165 V 0.282 M0 0.236 L-0.052 0.298 M0 0.236 L0.052 0.298" fill="none" stroke="#ff5a5a" stroke-width="0.034" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
        </g>
      </g>
    </g>
  </g>`;
}

function updateSnake(c: LayerCache, ctx: DrawCtx): void {
  const u = (k: string) => c.nodes.get(k);
  const g = u('gSnkBody');
  g?.setAttribute('x1', f(ctx.start[0]));
  g?.setAttribute('y1', f(ctx.start[1]));
  g?.setAttribute('x2', f(ctx.tip[0]));
  g?.setAttribute('y2', f(ctx.tip[1]));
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

/* =====================================================================================
 *  5. ПАРОВОЗИК (train)
 * ===================================================================================== */

function trainWheel(cx: number, cy: number, r: number, cls: string, k: number): string {
  return `<g transform="translate(${f(cx)} ${f(cy)})"><g class="xln-trn-wheel ${cls}" style="--k:${k}">
    <circle r="${f(r)}" fill="#fff4de" stroke="#3e2412" stroke-width="0.034"/>
    <circle r="${f(r * 0.76)}" fill="none" stroke="#f2a93e" stroke-width="${f(r * 0.17)}"/>
    <path d="M${f(-r * 0.62)} 0 H${f(r * 0.62)} M0 ${f(-r * 0.62)} V${f(r * 0.62)}" fill="none" stroke="#c98a3a" stroke-width="0.024" stroke-linecap="round"/>
    <circle r="${f(r * 0.36)}" fill="#f8b64a" stroke="#3e2412" stroke-width="0.026"/>
    <circle cx="${f(-r * 0.1)}" cy="${f(-r * 0.12)}" r="${f(r * 0.1)}" fill="#fff6da" opacity="0.9"/>
  </g></g>`;
}

function trainGeom(ctx: DrawCtx): string {
  const { uid, pts, S, L } = ctx;
  const railL = offsetPolyline(pts, 0.095);
  const railR = offsetPolyline(pts, -0.095);
  const pStr = ptsStr(pts);

  let sleepers = '';
  const step = 0.2;
  const count = Math.max(1, Math.floor((L - 0.1) / step) + 1);
  const usedCount = Math.max(1, Math.min(count, Math.floor((L - 0.04) / step) + 1));
  const off0 = Math.max(0.04, (L - (usedCount - 1) * step) / 2);
  for (let i = 0; i < usedCount; i++) {
    const d = off0 + i * step;
    if (d > L - 0.02) break;
    const p = atPoint(S, d);
    if (ctx.corners.some((ci) => Math.hypot(p.x - pts[ci][0], p.y - pts[ci][1]) < 0.12)) continue;
    sleepers += `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})"><g class="xln-trn-sleeper">
      <rect x="-0.052" y="-0.2" width="0.104" height="0.4" rx="0.03" fill="url(#${uid}-trnWood)" stroke="#4a2a16" stroke-width="0.024"/>
      <rect x="-0.036" y="-0.172" width="0.02" height="0.344" rx="0.01" fill="#f0c08f" opacity="0.6"/>
      <path d="M-0.006 -0.12 V-0.05 M0.008 0.03 V0.11" fill="none" stroke="#74401f" stroke-width="0.013" stroke-linecap="round" opacity="0.55"/>
    </g></g>`;
  }

  const rail = (rp: Pt[]): string =>
    `<polyline points="${ptsStr(rp)}" fill="none" stroke="#2b3a42" stroke-width="0.078" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${ptsStr(rp)}" fill="none" stroke="#dfe8eb" stroke-width="0.046" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${ptsStr(rp)}" fill="none" stroke="#ffffff" stroke-width="0.016" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>`;

  return `<polyline class="xln-trn-cast" points="${pStr}" transform="translate(0 0.05)" fill="none" stroke="#24160c" stroke-width="0.42" stroke-linecap="round" stroke-linejoin="round" opacity="0.3" filter="url(#${uid}-trnSoft)"/>
    <g class="xln-trn-ballast"><polyline points="${pStr}" fill="none" stroke="#3a2a1c" stroke-width="0.34" stroke-linecap="round" stroke-linejoin="round"/></g>
    <g class="xln-trn-sleepers">${sleepers}</g>
    <g class="xln-trn-rails">${rail(railL)}${rail(railR)}</g>`;
}

function trainFx(uid: string): string {
  const puff = (k: number, x: number, y: number, r: number): string =>
    `<g transform="translate(${f(x)} ${f(y)})"><g class="xln-trn-puff p${k + 1}"><circle r="${f(r)}" style="fill:var(--xln-trn-puff,#eef3f5);stroke:var(--xln-trn-puffS,#8fa1a8)" stroke-width="0.024"/></g></g>`;
  const cheer = (k: number, r: number, star: boolean): string =>
    `<g data-x="trnCheer${k}" class="xln-trn-cheer-pos c${k + 1}"><g class="xln-trn-burst"><circle r="${f(r)}" fill="url(#${uid}-trnPuff)" stroke="#8fa1a8" stroke-width="0.026"/></g>${star ? `<path class="xln-trn-star" d="${starD(0, 0, 0.088, 0.04, 5, 12)}" fill="#ffd95e" stroke="#3e2412" stroke-width="0.016" stroke-linejoin="round"/>` : ''}</g>`;

  const rig = `
    <ellipse cx="0.02" cy="0.21" rx="0.46" ry="0.19" fill="#20130a" opacity="0.26" filter="url(#${uid}-trnSoft)"/>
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
        <g transform="translate(-0.24 0) scale(1.12)" filter="url(#${uid}-trnHDrop)">${rig}</g>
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

function updateTrain(c: LayerCache, ctx: DrawCtx): void {
  const u = (k: string) => c.nodes.get(k);
  const [tx, ty] = ctx.tip;
  u('trnPos')?.setAttribute('transform', `translate(${f(tx)} ${f(ty)}) rotate(${f(ctx.tipAng)})`);
  // труба паровозика: локальные координаты (0.171, -0.33) * 1.12 + сдвиг (-0.24, 0)
  const [cx, cy] = rotateVec(-0.049, -0.37, ctx.tipAng);
  u('trnSmoke')?.setAttribute('transform', tr([tx + cx, ty + cy]));

  // сигнальный пузырь: сбоку от локомотива, внутри поля
  const inside = (p: Pt): boolean => p[0] > 0.14 && p[0] < ctx.n - 0.14 && p[1] > 0.14 && p[1] < ctx.n - 0.14;
  const a: Pt = [tx + ctx.tipUy * 0.42, ty - ctx.tipUx * 0.42];
  const b: Pt = [tx - ctx.tipUy * 0.42, ty + ctx.tipUx * 0.42];
  const chosen = inside(a) ? a : inside(b) ? b : ([clamp(a[0], 0.14, ctx.n - 0.14), clamp(a[1], 0.14, ctx.n - 0.14)] as Pt);
  u('trnAlertPos')?.setAttribute('transform', tr(chosen));

  // центр локомотива (для праздничных облачков)
  const ex = tx - ctx.tipUx * 0.24;
  const ey = ty - ctx.tipUy * 0.24;
  const offs: Array<[number, number]> = [
    [-0.05, -0.42],
    [0.34, -0.26],
    [-0.36, -0.22],
    [0.3, 0.22],
    [-0.26, 0.24],
  ];
  for (let k = 0; k < offs.length; k++) {
    u(`trnCheer${k}`)?.setAttribute('transform', tr([clamp(ex + offs[k][0], 0.12, ctx.n - 0.12), clamp(ey + offs[k][1], 0.12, ctx.n - 0.12)]));
  }
}

/* =====================================================================================
 *  6. РУЧЕЙ (water)
 * ===================================================================================== */

function waterGeom(ctx: DrawCtx): string {
  const { uid, pts } = ctx;
  const pStr = ptsStr(pts);
  const lower = offsetPolyline(pts, -0.06);
  const light = offsetPolyline(pts, 0.048);
  const dash = 'stroke-linecap="round" stroke-linejoin="round" fill="none"';
  return `<g class="xln-wat-body">
    <polyline class="xln-wat-cast" points="${pStr}" transform="translate(0 0.05)" ${dash} stroke="#0f3668" stroke-width="0.3" opacity="0.34" filter="url(#${uid}-watSoft)"/>
    <polyline class="xln-wat-outline" points="${pStr}" ${dash} stroke="#17407a" stroke-width="0.286" opacity="0.9"/>
    <polyline class="xln-wat-fill" points="${pStr}" ${dash} stroke="url(#${uid}-watAqua)" stroke-width="0.226" opacity="0.93"/>
    <polyline class="xln-wat-shade" points="${ptsStr(lower)}" ${dash} stroke="#1668c2" stroke-width="0.054" opacity="0.5"/>
    <polyline class="xln-wat-light" points="${ptsStr(light)}" ${dash} stroke="#a8ecff" stroke-width="0.06" opacity="0.5"/>
  </g>`;
}

function waterFx(uid: string): string {
  const bead = (k: number, rot: number, r: number, delay: number): string =>
    `<g data-x="watBead${k}" class="xln-wat-beadpos"><g class="xln-wat-bead" style="animation-delay:${delay}s"><g transform="rotate(${rot})"><path d="${dropD(r, -r * 1.95)}" fill="url(#${uid}-watDropSmall)" stroke="#17407a" stroke-width="0.022"/><circle cx="${f(-r * 0.3)}" cy="${f(-r * 0.05)}" r="${f(r * 0.22)}" fill="#ffffff" opacity="0.9"/></g></g></g>`;
  let spray = '';
  for (let i = 0; i < 10; i++) {
    spray += `<g transform="rotate(${i * 36 + 8})"><g class="xln-wat-spray-dot" style="--i:${i % 5}"><path d="${dropD(0.042, -0.108)}" fill="${i % 2 ? '#8fe1ff' : '#4fc3f5'}" stroke="#17407a" stroke-width="0.02" stroke-linejoin="round"/></g></g>`;
  }
  return `<g class="xln-fx">
    <g class="xln-wat-glints">
      <polyline data-x="watG1" class="xln-wat-glint g1" points="" fill="none" stroke="#e9fbff" stroke-width="0.036" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.46 0.32 0.14 0.46"/>
      <polyline data-x="watG2" class="xln-wat-glint g2" points="" fill="none" stroke="#ffffff" stroke-width="0.02" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.2 0.54 0.32 0.44" opacity="0.8"/>
    </g>
    <g data-x="watBubbles" class="xln-wat-bubbles"></g>
    ${bead(0, 24, 0.056, -0.3)}
    ${bead(1, -38, 0.05, -1.1)}
    ${bead(2, 52, 0.046, -1.7)}
    ${bead(3, -18, 0.04, -0.8)}
    <g data-x="watPos" class="xln-wat-pos">
      <g class="xln-wat-ripple r1"><ellipse cx="0" cy="0.07" rx="0.27" ry="0.23" fill="none" stroke="#8fdcff" stroke-width="0.03"/></g>
      <g class="xln-wat-ripple r2"><ellipse cx="0" cy="0.07" rx="0.27" ry="0.23" fill="none" stroke="#c8f1ff" stroke-width="0.024"/></g>
      <g filter="url(#${uid}-watHDrop)">
        <g class="xln-wat-drop">
          <g transform="translate(0 0.03)">
            <path d="${dropD(0.2, -0.275)}" fill="url(#${uid}-watDropBig)" stroke="#17407a" stroke-width="0.04"/>
            <ellipse cx="-0.078" cy="-0.038" rx="0.062" ry="0.034" transform="rotate(-38 -0.078 -0.038)" fill="#ffffff" opacity="0.92"/>
            <circle cx="-0.118" cy="0.04" r="0.022" fill="#ffffff" opacity="0.75"/>
            <path d="${arcD(0, 0, 0.15, 38, 112)}" fill="none" stroke="#c9f1ff" stroke-width="0.026" stroke-linecap="round" opacity="0.7"/>
            <path d="${arcD(0, 0, 0.165, 140, 172)}" fill="none" stroke="#0f5bb0" stroke-width="0.024" stroke-linecap="round" opacity="0.45"/>
          </g>
        </g>
      </g>
    </g>
    <g data-x="watSprayPos" class="xln-wat-spray-pos">
      <g class="xln-wat-spray-ring"><circle r="0.2" fill="none" stroke="#bff0ff" stroke-width="0.036"/></g>
      ${spray}
    </g>
  </g>`;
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
    wrap.innerHTML = `<g class="xln-wat-bubble" style="animation-delay:${delay.toFixed(2)}s"><circle r="${f(rad)}" fill="rgba(255,255,255,0.34)" stroke="#e8f9ff" stroke-width="${f(0.012 + rad * 0.1)}"/><circle cx="${f(-rad * 0.32)}" cy="${f(-rad * 0.32)}" r="${f(rad * 0.3)}" fill="#ffffff"/></g>`;
    host.appendChild(wrap);
    c.bubbles.push(wrap);
  }
  for (let i = 0; i < c.bubbles.length; i++) {
    const wrap = c.bubbles[i];
    if (i >= need) {
      wrap.style.display = 'none';
      continue;
    }
    wrap.style.display = '';
    const r = rng(0xba0b1e + i * 7919);
    r(); // radius
    const lat = (r() - 0.5) * 0.1;
    const p = atPoint(ctx.S, START + i * STEP);
    wrap.setAttribute('transform', tr([clamp(p.x + p.nx * lat, 0.06, ctx.n - 0.06), clamp(p.y + p.ny * lat, 0.06, ctx.n - 0.06)]));
  }
}

function updateWater(c: LayerCache, ctx: DrawCtx): void {
  const u = (k: string) => c.nodes.get(k);
  const g = u('gWatAqua');
  g?.setAttribute('x1', f(ctx.start[0]));
  g?.setAttribute('y1', f(ctx.start[1]));
  g?.setAttribute('x2', f(ctx.tip[0]));
  g?.setAttribute('y2', f(ctx.tip[1]));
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

/* =====================================================================================
 *  Слои, кэш и публичный API
 * ===================================================================================== */

interface LayerCache {
  style: ExtraLineStyleId;
  uid: string;
  layer: SVGGElement;
  geom: SVGGElement;
  nodes: Map<string, Element>;
  lastKey: string;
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
  }
}

function geomMarkup(style: ExtraLineStyleId, ctx: DrawCtx): string {
  switch (style) {
    case 'bolt':
      return boltGeom(ctx);
    case 'chain':
      return chainGeom(ctx);
    case 'chalk':
      return chalkGeom(ctx);
    case 'snake':
      return snakeGeom(ctx);
    case 'train':
      return trainGeom(ctx);
    case 'water':
      return waterGeom(ctx);
  }
}

function updateFx(style: ExtraLineStyleId, c: LayerCache, ctx: DrawCtx): void {
  switch (style) {
    case 'bolt':
      updateBolt(c, ctx);
      break;
    case 'chain':
      updateChain(c, ctx);
      break;
    case 'chalk':
      updateChalk(c, ctx);
      break;
    case 'snake':
      updateSnake(c, ctx);
      break;
    case 'train':
      updateTrain(c, ctx);
      break;
    case 'water':
      updateWater(c, ctx);
      break;
  }
}

function createLayer(svgEl: SVGSVGElement, style: ExtraLineStyleId): LayerCache {
  uidSeq += 1;
  const uid = `xln${uidSeq}`;
  const n0 = svgEl.viewBox?.baseVal?.width || 6;
  const layer = document.createElementNS(SVG_NS, 'g') as SVGGElement;
  layer.setAttribute('class', 'extra-line-layer');
  layer.setAttribute('data-extra-style', style);
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = `${buildDefs(style, uid, n0)}<g class="xln-geom"></g>${buildFx(style, uid)}`;
  svgEl.appendChild(layer);
  const geom = layer.querySelector('.xln-geom') as SVGGElement;
  const nodes = new Map<string, Element>();
  layer.querySelectorAll('[data-x]').forEach((node) => {
    nodes.set(node.getAttribute('data-x') as string, node);
  });
  return { style, uid, layer, geom, nodes, lastKey: '', bubbles: [] };
}

/**
 * Рисует / обновляет линию дополнительного стиля в уже существующем SVG разреза.
 * Вызывать вместо встроенной отрисовки линии для стилей из `ExtraLineStyleId`.
 * Встроенные `.line-group`, `#segmentsLayer`, `#tipHandle` скрываются, `.markers` не трогаются.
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
  svgEl.dataset.extra = style;

  const solved = Boolean(opts?.solved);
  const invalid = !solved && Boolean(opts?.invalid);
  svgEl.classList.toggle('success', solved);
  svgEl.classList.toggle('invalid', invalid);
  const state: LineState = solved ? 'success' : invalid ? 'invalid' : 'normal';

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

  const pts = cleanPath(path);
  if (pts.length < 2) {
    if (c.lastKey !== 'empty') {
      c.geom.replaceChildren();
      c.lastKey = 'empty';
    }
    c.layer.style.display = 'none';
    return;
  }

  const nView = svgEl.viewBox?.baseVal?.width || 0;
  const maxCoord = pts.reduce((m, p) => Math.max(m, p[0], p[1]), 0);
  const n = Math.max(nView > 0 ? nView : 1, maxCoord);

  c.layer.style.display = '';
  const key = `${state}|${f(n)}|${pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')}`;
  if (key === c.lastKey) return;
  c.lastKey = key;

  const ctx = makeCtx(c.uid, n, pts, state);
  c.geom.innerHTML = geomMarkup(style, ctx);
  updateFx(style, c, ctx);
}

/**
 * Полностью убирает дополнительный слой и возвращает встроенным элементам линии
 * исходное управление (вызывать при переключении на встроенный стиль classic/ribbon/thread/dashed).
 */
export function clearExtraLine(svgEl: SVGSVGElement): void {
  if (!svgEl) return;
  const c = cache.get(svgEl);
  if (c && c.layer.parentNode === svgEl) c.layer.remove();
  cache.delete(svgEl);
  delete svgEl.dataset.extra;
  svgEl.classList.remove('success', 'invalid');
  restoreBuiltins(svgEl);
}
