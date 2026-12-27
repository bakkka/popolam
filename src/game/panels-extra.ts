/**
 * Дополнительные варианты панели цветов (изолированный модуль без импортов):
 *   pair    — «Две плитки»: две одинаковые мини-мозаики из настоящих клеток;
 *   scales  — «Весы»: две чаши с одинаковыми стопками и ровным коромыслом;
 *   glasses — «Два стаканчика»: два стакана со слоями, высота слоя ∝ количеству;
 *   pie     — «Пирог пополам»: один овал, разрезанный на две половины;
 *   mosaic  — «Мозаика 2×2»: две одинаковые мозаики с крупными числами.
 *
 * extraPanelMarkup() возвращает готовую HTML-строку секции
 * `<section class="color-panel panel-<style>">…</section>` либо null
 * для неизвестного стиля (или пустого списка цветов).
 * Стили лежат в `src/panels-extra.css` и скоуплены под классы .panel-pair,
 * .panel-scales, .panel-glasses, .panel-pie, .panel-mosaic.
 */

export type ExtraPanelStyleId = 'pair' | 'scales' | 'glasses' | 'pie' | 'mosaic';

export interface ExtraPanelItem {
  ch: string; // 'R' | 'Y' | 'T' | 'B'
  info: { name: string; hex: string; soft: string };
  half: number; // сколько клеток этого цвета должно быть в каждой половине
}

// ---------- Общие помощники ----------

type RGB = [number, number, number];

let uidSeq = 0;

const SCISSORS_SVG =
  '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">' +
  '<circle cx="6.2" cy="6.6" r="2.5" stroke="currentColor" stroke-width="2.1"/>' +
  '<circle cx="6.2" cy="17.4" r="2.5" stroke="currentColor" stroke-width="2.1"/>' +
  '<path d="M8.3 8.2l11.2 9.2M8.3 15.8L19.5 6.6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
  '<circle cx="11.6" cy="12" r="1.15" fill="currentColor"/></svg>';

const KNOWN_KEYS = ['r', 'y', 't', 'b'];
const COLOR_PLURAL: Record<string, string> = {
  R: 'красных',
  Y: 'жёлтых',
  T: 'бирюзовых',
  B: 'синих',
};

function fmt(value: number): string {
  return (Math.round(value * 100) / 100).toString();
}

function esc(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseHex(input: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(input ?? '').trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function toHex(rgb: RGB): string {
  const part = (v: number): string =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(rgb[0])}${part(rgb[1])}${part(rgb[2])}`;
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function luminance([r, g, b]: RGB): number {
  const lin = (v: number): number => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function keyOf(item: ExtraPanelItem): string {
  const key = String(item.ch ?? '').toLowerCase();
  return KNOWN_KEYS.includes(key) ? key : 'r';
}

interface Palette {
  hex: string;
  hi: string;
  lo: string;
  deep: string;
  gradTop: string;
  gradBottom: string;
  num: string;
  darkText: boolean;
}

/** Оттенки для градиентов/теней/цифр выводятся из info.hex, чтобы цвета брались из items. */
function paletteOf(item: ExtraPanelItem): Palette {
  const rgb = parseHex(item.info?.hex ?? '') ?? [136, 136, 136];
  const deep = mix(rgb, [20, 20, 20], 0.45);
  const darkText = luminance(rgb) > 0.45;
  return {
    hex: toHex(rgb),
    hi: toHex(mix(rgb, [255, 255, 255], 0.3)),
    lo: toHex(mix(rgb, [0, 0, 0], 0.14)),
    deep: `rgba(${Math.round(deep[0])},${Math.round(deep[1])},${Math.round(deep[2])},.34)`,
    gradTop: toHex(mix(rgb, [255, 255, 255], 0.32)),
    gradBottom: toHex(mix(rgb, [0, 0, 0], 0.08)),
    num: darkText ? toHex(mix(rgb, [58, 34, 4], 0.76)) : '#fffaf2',
    darkText,
  };
}

function describeItems(items: ExtraPanelItem[]): string {
  const parts = items.map((it) => {
    const name = COLOR_PLURAL[String(it.ch ?? '').toUpperCase()] ?? esc(it.info?.name ?? 'клеток');
    return `${it.half} ${name}`;
  });
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} и ${parts[parts.length - 1]}`;
}

// ---------- 1. «Две плитки» ----------

/**
 * Шаблоны раскладки мини-мозаики: буквы A, B, C, D — цвета, отсортированные
 * по убыванию количества клеток в половине (стабильно, при равенстве — порядок items).
 * Для 6×6 (18 клеток) — сетка 6×3, для 4×4 (8 клеток) — 4×2.
 */
const PAIR_TEMPLATES: Record<string, string[]> = {
  '6x3:5,5,4,4': ['ABBBBB', 'AACCDD', 'AACCDD'],
  '6x3:6,6,3,3': ['AAAAAA', 'BBBBBB', 'CCCDDD'],
  '6x3:6,5,4,3': ['AAAAAA', 'BBBCDD', 'BBCCCD'],
  '6x3:6,4,4,4': ['AAAAAA', 'BBBBCC', 'DDDDCC'],
  '6x3:5,5,5,3': ['AAAAAB', 'CCCBBB', 'CCDDDB'],
  '4x2:3,3,2': ['AABB', 'ACCB'],
  '4x2:2,2,2,2': ['AABB', 'CCDD'],
  '4x2:4,2,2': ['AAAA', 'BBCC'],
  '4x2:4,4': ['AABB', 'AABB'],
  '4x2:8': ['AAAA', 'AAAA'],
};

function pairLayout(items: ExtraPanelItem[]): { cols: number; rows: number; keys: string[] } {
  const total = items.reduce((sum, it) => sum + it.half, 0);
  if (total <= 0) return { cols: 2, rows: 1, keys: [] };

  const rows = total > 12 ? 3 : 2;
  const cols = Math.ceil(total / rows);
  const sorted = items
    .map((it, idx) => ({ idx, half: it.half }))
    .sort((a, b) => b.half - a.half || a.idx - b.idx);

  const template = PAIR_TEMPLATES[`${cols}x${rows}:${sorted.map((s) => s.half).join(',')}`];
  if (template) {
    const byLetter: Record<string, number> = {};
    sorted.forEach((s, rank) => {
      byLetter[String.fromCharCode(65 + rank)] = s.idx;
    });
    const keys: string[] = [];
    for (const row of template) {
      for (const letter of row) {
        const idx = byLetter[letter];
        keys.push(idx === undefined ? '' : keyOf(items[idx]));
      }
    }
    return { cols, rows, keys };
  }

  // Запасной вариант для нестандартных наборов: заполняем по столбцам, крупные цвета первыми.
  const need = cols * rows;
  const grid: string[] = new Array(need).fill('');
  let pos = 0;
  for (const s of sorted) {
    for (let k = 0; k < s.half && pos < need; k += 1, pos += 1) {
      const col = Math.floor(pos / rows);
      const row = pos % rows;
      grid[row * cols + col] = keyOf(items[s.idx]);
    }
  }
  return { cols, rows, keys: grid };
}

function pairBoard(items: ExtraPanelItem[], cols: number, keys: string[]): string {
  const vars: string[] = [];
  items.forEach((it) => {
    const key = keyOf(it);
    vars.push(`--k-${key}-c:${paletteOf(it).hex}`);
  });
  const cells = keys
    .map((key) =>
      key
        ? `<span class="pe-cell pe-cell--${key}"></span>`
        : '<span class="pe-cell pe-cell--empty"></span>',
    )
    .join('');
  return `<div class="pe-pair-board" style="--cols:${cols};${vars.join(';')}" aria-hidden="true">${cells}</div>`;
}

function pairMarkup(items: ExtraPanelItem[]): string {
  const layout = pairLayout(items);
  const board = pairBoard(items, layout.cols, layout.keys);
  const label = `Две плитки: в каждой половине по ${describeItems(items)} клетки`;
  return (
    `<section class="color-panel panel-pair" aria-label="${esc(label)}">` +
    board +
    `<div class="pe-seam pe-seam--pair" aria-hidden="true"><span class="pe-seam-badge">${SCISSORS_SVG}</span></div>` +
    board +
    `</section>`
  );
}

// ---------- 2. «Весы» ----------

function scalesMarkup(items: ExtraPanelItem[], uid: string): string {
  const pals = items.map(paletteOf);
  const n = items.length;

  const defs: string[] = [
    `<linearGradient id="${uid}beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8c467"/><stop offset="1" stop-color="#e39a34"/></linearGradient>`,
    `<linearGradient id="${uid}stand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b9aa3"/><stop offset="1" stop-color="#2f6a74"/></linearGradient>`,
    `<linearGradient id="${uid}pan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="#f8f0e3"/></linearGradient>`,
  ];
  pals.forEach((pal, i) => {
    defs.push(
      `<linearGradient id="${uid}c${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.gradTop}"/><stop offset="1" stop-color="${pal.gradBottom}"/></linearGradient>`,
    );
  });

  const PAN_W = 138;
  const PAN_H = 59;
  const PAN_Y = 28;
  const STACK_BOTTOM = 72;
  const STACK_TOP_LIMIT = 31;
  const available = STACK_BOTTOM - STACK_TOP_LIMIT - 0.5; // 40.5 — максимум под стопку

  const colGap = 4;
  const colW = n <= 2 ? 30 : n === 3 ? 26 : n === 4 ? 22 : Math.max(12, (PAN_W - 12 - (n - 1) * colGap) / n);
  const blockW = Math.max(6, colW - 2);
  const totalW = n * colW + Math.max(0, n - 1) * colGap;

  const maxHalf = Math.max(1, ...items.map((it) => it.half));
  const blockGap = maxHalf >= 6 ? 1.6 : 2;
  const blockH = Math.min(8.5, (available - (maxHalf - 1) * blockGap) / maxHalf);
  const blockR = Math.min(blockH / 2, 3.2);

  const pan = (panX: number): string => {
    const startX = panX + (PAN_W - totalW) / 2;
    let columns = '';
    items.forEach((it, i) => {
      const cx = startX + i * (colW + colGap) + colW / 2;
      const stackH = it.half > 0 ? it.half * blockH + (it.half - 1) * blockGap : 0;
      let blocks = '';
      for (let k = 0; k < it.half; k += 1) {
        const y = STACK_BOTTOM - stackH + k * (blockH + blockGap);
        blocks += `<rect x="${fmt(cx - blockW / 2)}" y="${fmt(y)}" width="${fmt(blockW)}" height="${fmt(blockH)}" rx="${fmt(blockR)}" fill="url(#${uid}c${i})"/>`;
      }
      columns +=
        `<g>${blocks}` +
        `<text x="${fmt(cx)}" y="81.5" text-anchor="middle" font-size="10.5" font-weight="800" fill="#536c6e">${it.half}</text></g>`;
    });
    return (
      `<g>` +
      `<rect x="${panX}" y="${PAN_Y + 2.6}" width="${PAN_W}" height="${PAN_H}" rx="15" fill="rgba(150,130,100,.2)"/>` +
      `<rect x="${panX}" y="${PAN_Y}" width="${PAN_W}" height="${PAN_H}" rx="15" fill="url(#${uid}pan)" stroke="#fff" stroke-width="1.4"/>` +
      columns +
      `</g>`
    );
  };

  const label = `Весы: на каждой чаше по ${describeItems(items)} клетки`;

  return (
    `<section class="color-panel panel-scales" aria-label="${esc(label)}">` +
    `<svg class="pe-scales-svg" viewBox="0 0 340 98" aria-hidden="true" focusable="false">` +
    `<defs>${defs.join('')}</defs>` +
    // подвесы
    `<line x1="81" y1="18" x2="81" y2="32" stroke="#7b9897" stroke-width="1.8" stroke-linecap="round"/>` +
    `<line x1="259" y1="18" x2="259" y2="32" stroke="#7b9897" stroke-width="1.8" stroke-linecap="round"/>` +
    // стойка
    `<path d="M167.4 20 H172.6 L176 88.5 H164 Z" fill="url(#${uid}stand)"/>` +
    // ровное коромысло
    `<rect x="44" y="16.5" width="252" height="6.5" rx="3.25" fill="rgba(124,76,20,.2)"/>` +
    `<rect x="44" y="13" width="252" height="6.5" rx="3.25" fill="url(#${uid}beam)"/>` +
    `<rect x="50" y="14.1" width="240" height="1.8" rx=".9" fill="rgba(255,255,255,.38)"/>` +
    // чаши
    pan(12) +
    pan(190) +
    // основание
    `<rect x="128" y="87" width="84" height="9" rx="4.5" fill="url(#${uid}stand)"/>` +
    `<rect x="134" y="88.7" width="72" height="2.2" rx="1.1" fill="rgba(255,255,255,.24)"/>` +
    // ось
    `<circle cx="170" cy="16.5" r="8.4" fill="#fffaf2" stroke="rgba(179,106,33,.3)" stroke-width="1.2"/>` +
    `<circle cx="170" cy="16.5" r="3.6" fill="#3f7b84"/>` +
    `<circle cx="168.9" cy="15.4" r="1" fill="rgba(255,255,255,.55)"/>` +
    `</svg></section>`
  );
}

// ---------- 3. «Два стаканчика» ----------

function glassesMarkup(items: ExtraPanelItem[], uid: string): string {
  const pals = items.map(paletteOf);
  const total = items.reduce((sum, it) => sum + it.half, 0);
  const sum = total > 0 ? total : 1;
  const AREA_TOP = 16;
  const AREA_H = 120;
  const CLIP_D = 'M12 12 H104 L95 121 C94 130 86 136 77 136 H39 C30 136 22 130 21 121 Z';
  const layersCount = items.filter((it) => it.half > 0).length;

  const glass = (k: number): string => {
    const id = `${uid}g${k}`;
    const defs = items
      .map(
        (_, i) =>
          `<linearGradient id="${id}c${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pals[i].gradTop}"/><stop offset="1" stop-color="${pals[i].gradBottom}"/></linearGradient>`,
      )
      .join('');

    let y = AREA_TOP;
    let rects = '';
    let lines = '';
    let texts = '';
    let drawn = 0;
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (it.half <= 0) continue;
      const h = (AREA_H * it.half) / sum;
      rects += `<rect x="4" y="${fmt(y - 0.4)}" width="108" height="${fmt(h + 0.8)}" fill="url(#${id}c${i})"/>`;
      const fs = Math.max(13, Math.min(19.5, h * 0.64));
      texts += `<text x="58" y="${fmt(y + h / 2 + fs * 0.35)}" text-anchor="middle" font-size="${fmt(fs)}" font-weight="900" fill="${pals[i].num}">${it.half}</text>`;
      drawn += 1;
      if (drawn < layersCount) {
        lines += `<line x1="4" y1="${fmt(y + h)}" x2="112" y2="${fmt(y + h)}" stroke="rgba(255,250,242,.55)" stroke-width="1.8"/>`;
      }
      y += h;
    }

    return (
      `<svg class="pe-glass" viewBox="0 0 116 142" aria-hidden="true" focusable="false">` +
      `<defs><clipPath id="${id}clip"><path d="${CLIP_D}"/></clipPath>${defs}</defs>` +
      `<ellipse cx="58" cy="136" rx="42" ry="5" fill="rgba(42,76,80,.13)"/>` +
      `<path d="${CLIP_D}" fill="rgba(255,255,255,.62)"/>` +
      `<g clip-path="url(#${id}clip)">` +
      rects +
      lines +
      `<rect x="27" y="21" width="8.5" height="108" rx="4.25" fill="rgba(255,255,255,.34)"/>` +
      `<rect x="39" y="28" width="3.2" height="22" rx="1.6" fill="rgba(255,255,255,.35)"/>` +
      `</g>` +
      texts +
      `<path d="${CLIP_D}" fill="none" stroke="rgba(47,104,114,.36)" stroke-width="2.6" stroke-linejoin="round"/>` +
      `<rect x="8" y="7" width="100" height="11" rx="5.5" fill="#fffaf3" stroke="rgba(47,104,114,.38)" stroke-width="2.2"/>` +
      `<line x1="20" y1="10" x2="52" y2="10" stroke="rgba(255,255,255,.9)" stroke-width="2" stroke-linecap="round"/>` +
      `</svg>`
    );
  };

  const label = `Два стакана со слоями: в каждом по ${describeItems(items)} клетки`;

  return (
    `<section class="color-panel panel-glasses" aria-label="${esc(label)}">` +
    `<div class="pe-glasses-row" aria-hidden="true">` +
    glass(0) +
    `<div class="pe-seam pe-seam--glasses"><span class="pe-seam-badge">${SCISSORS_SVG}</span></div>` +
    glass(1) +
    `</div></section>`
  );
}

// ---------- 4. «Пирог пополам» ----------

function pieMarkup(items: ExtraPanelItem[], uid: string): string {
  const pals = items.map(paletteOf);
  const total = items.reduce((sum, it) => sum + it.half, 0);
  const sum = total > 0 ? total : 1;

  const CX = 170;
  const CY = 51;
  const LEFT_CX = 168.1;
  const RIGHT_CX = 171.9;
  const FILL_RX = 138;
  const FILL_RY = 33;
  const CRUST_RX = 146;
  const CRUST_RY = 37;
  const NUM_FONT = 13;

  /** Точка на полуэллипсе: t = 0 — верх, t = 1 — низ; левая половина идёт через левый край, правая — через правый. */
  const point = (centerX: number, rx: number, ry: number, t: number, left: boolean): [number, number] => {
    const rad = ((-90 + (left ? -180 : 180) * t) * Math.PI) / 180;
    return [centerX + rx * Math.cos(rad), CY + ry * Math.sin(rad)];
  };

  const defs: string[] = [
    `<linearGradient id="${uid}crust" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e2b6"/><stop offset="1" stop-color="#d7a15a"/></linearGradient>`,
    `<filter id="${uid}plateSh" x="-10%" y="-25%" width="120%" height="160%"><feDropShadow dx="0" dy="2.2" stdDeviation="2.2" flood-color="#31555a" flood-opacity="0.16"/></filter>`,
    `<filter id="${uid}pieSh" x="-10%" y="-25%" width="120%" height="160%"><feDropShadow dx="0" dy="1.8" stdDeviation="1.5" flood-color="#5a3a14" flood-opacity="0.24"/></filter>`,
  ];
  pals.forEach((pal, i) => {
    defs.push(
      `<linearGradient id="${uid}c${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.gradTop}"/><stop offset="1" stop-color="${pal.gradBottom}"/></linearGradient>`,
    );
  });

  const wedgePaths: string[] = [];
  const numberTexts: string[] = [];
  (['left', 'right'] as const).forEach((side) => {
    const left = side === 'left';
    const centerX = left ? LEFT_CX : RIGHT_CX;
    const sweep = left ? 0 : 1;
    let t0 = 0;
    items.forEach((it, i) => {
      if (it.half <= 0) return;
      const t1 = t0 + it.half / sum;
      const [x0, y0] = point(centerX, FILL_RX, FILL_RY, t0, left);
      const [x1, y1] = point(centerX, FILL_RX, FILL_RY, t1, left);
      wedgePaths.push(
        `<path d="M ${fmt(centerX)} ${CY} L ${fmt(x0)} ${fmt(y0)} A ${FILL_RX} ${FILL_RY} 0 0 ${sweep} ${fmt(x1)} ${fmt(y1)} Z" fill="url(#${uid}c${i})" stroke="#fffaf2" stroke-width="1.4" stroke-linejoin="round"/>`,
      );
      const [nx, ny] = point(centerX, FILL_RX * 0.66, FILL_RY * 0.66, (t0 + t1) / 2, left);
      numberTexts.push(
        `<text x="${fmt(nx)}" y="${fmt(ny + NUM_FONT * 0.34)}" class="pe-pie-num" fill="${pals[i].num}">${it.half}</text>`,
      );
      t0 = t1;
    });
  });

  const label = `Пирог пополам: в каждой половине по ${describeItems(items)} клетки`;

  return (
    `<section class="color-panel panel-pie" aria-label="${esc(label)}">` +
    `<svg class="pe-pie-svg" viewBox="0 0 340 100" aria-hidden="true" focusable="false">` +
    `<defs>${defs.join('')}</defs>` +
    // тарелка
    `<ellipse cx="${CX}" cy="52" rx="164" ry="46" fill="#fffdf8" stroke="rgba(255,255,255,.95)" stroke-width="1.6" filter="url(#${uid}plateSh)"/>` +
    `<ellipse cx="${CX}" cy="52" rx="154" ry="40" fill="none" stroke="rgba(63,124,133,.11)" stroke-width="1.2"/>` +
    `<path d="M33.8 72 A156 41 0 0 0 306.2 72" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="1.6" stroke-linecap="round"/>` +
    // бортики и клинья
    `<g filter="url(#${uid}pieSh)">` +
    `<path d="M${LEFT_CX} ${CY - CRUST_RY} A ${CRUST_RX} ${CRUST_RY} 0 0 0 ${LEFT_CX} ${CY + CRUST_RY} Z" fill="url(#${uid}crust)"/>` +
    `<path d="M${RIGHT_CX} ${CY - CRUST_RY} A ${CRUST_RX} ${CRUST_RY} 0 0 1 ${RIGHT_CX} ${CY + CRUST_RY} Z" fill="url(#${uid}crust)"/>` +
    wedgePaths.join('') +
    `</g>` +
    numberTexts.join('') +
    `</svg></section>`
  );
}

// ---------- 5. «Мозаика 2×2» ----------

function mosaicMarkup(items: ExtraPanelItem[]): string {
  const n = items.length;
  const tiles = items
    .map((it) => {
      const pal = paletteOf(it);
      return `<div class="pe-tile${pal.darkText ? ' pe-tile--light' : ''}" style="--c:${pal.hex};--c-hi:${pal.hi};--c-lo:${pal.lo};--c-deep:${pal.deep};--c-num:${pal.num}"><b>${it.half}</b></div>`;
    })
    .join('');
  const mosaic = `<div class="pe-mosaic pe-mosaic--n${Math.min(n, 5)}" aria-hidden="true">${tiles}</div>`;
  const label = `Две мозаики: в каждой по ${describeItems(items)} клетки`;
  return (
    `<section class="color-panel panel-mosaic" aria-label="${esc(label)}">` +
    mosaic +
    `<div class="pe-seam pe-seam--mosaic" aria-hidden="true"><span class="pe-seam-badge">${SCISSORS_SVG}</span></div>` +
    mosaic +
    `</section>`
  );
}

// ---------- Точка входа ----------

export function extraPanelMarkup(style: ExtraPanelStyleId, items: ExtraPanelItem[]): string | null {
  const isKnown =
    style === 'pair' || style === 'scales' || style === 'glasses' || style === 'pie' || style === 'mosaic';
  if (!isKnown) return null;
  if (!Array.isArray(items) || items.length === 0) return null;

  const list: ExtraPanelItem[] = items.map((it) => ({
    ch: it.ch,
    info: {
      name: String(it.info?.name ?? ''),
      hex: String(it.info?.hex ?? ''),
      soft: String(it.info?.soft ?? ''),
    },
    half: Math.max(0, Math.floor(Number(it.half) || 0)),
  }));

  const uid = `pe${(uidSeq += 1)}-`;
  switch (style) {
    case 'pair':
      return pairMarkup(list);
    case 'scales':
      return scalesMarkup(list, uid);
    case 'glasses':
      return glassesMarkup(list, uid);
    case 'pie':
      return pieMarkup(list, uid);
    case 'mosaic':
      return mosaicMarkup(list);
    default:
      return null;
  }
}
