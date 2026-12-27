// RUNTIME — код, который выполняется внутри Figma через MCP-инструмент use_figma (Plugin API).
// Он не имеет доступа к файловой системе и сети: всё содержимое страницы передаётся в SPEC (JSON).
// ops:
//   create   — создать страницу (или взять pageId) и собрать на ней шапку, hero-изображения и группы карточек;
//   group    — добавить новую группу карточек на существующую страницу (перед футером);
//   cards    — добавить карточки в существующую группу (в последний ряд или в новый ряд);
//   finalize — добавить футер и вернуть итоговую сводку.
// Каждое изображение создаётся как прямоугольник-заглушка с именем IMG::<sha1>; байты PNG потом
// заливаются через upload_assets(nodeIds) + POST на submitUrl (см. upload-assets.mjs).

export const RUNTIME = String.raw`
const C = {
  pageBg: '#F3EDE1',
  pageCanvas: '#E6DDCE',
  card: '#FFFDF8',
  cardStroke: '#E5DAC8',
  ink: '#1C2230',
  inkSoft: '#39404E',
  muted: '#7B7466',
  label: '#8A6A1F',
  headerBg: '#1A2030',
  headerText: '#FFF8EC',
  headerLede: '#D9D3C6',
  headerKicker: '#F2B94C',
  headerChipBg: '#2A3245',
  headerChipText: '#FFF8EC',
  headerChipLabel: '#9BA5B8',
  chipBg: '#F1EADD',
  chipText: '#5F584A',
  placeholder: '#E7DFD0',
  accent: '#F2B94C',
  accent2: '#EE6B5C',
  accent3: '#3F98A4',
  accent4: '#4F75C4'
};
const ACCENTS = [C.accent, C.accent2, C.accent3, C.accent4];
const FONT_STYLES = { 'Unbounded': ['Medium', 'SemiBold', 'Bold', 'ExtraBold'], 'Manrope': ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold'] };
for (const fam of Object.keys(FONT_STYLES)) {
  for (const st of FONT_STYLES[fam]) {
    await figma.loadFontAsync({ family: fam, style: st });
  }
}
const created = [];
function track(node) { created.push(node.id); return node; }
function rgb(hex) {
  let h = String(hex || '#000000').replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 };
}
function paint(hex) { return { type: 'SOLID', color: rgb(hex) }; }

function mkText(o) {
  const t = figma.createText();
  t.fontName = { family: o.family || 'Manrope', style: o.style || 'Regular' };
  t.fontSize = o.size || 20;
  t.fills = [paint(o.color || C.ink)];
  t.lineHeight = { unit: 'PERCENT', value: o.lh || 140 };
  t.letterSpacing = { unit: 'PIXELS', value: o.ls || 0 };
  if (o.align) t.textAlignHorizontal = o.align;
  t.characters = String(o.chars == null ? '' : o.chars);
  if (o.width) {
    t.resize(o.width, 12);
    t.textAutoResize = 'HEIGHT';
  }
  if (o.name) t.name = o.name;
  return track(t);
}

function mkFrame(o) {
  const f = figma.createFrame();
  f.name = o.name || 'Frame';
  f.fills = o.fill ? [paint(o.fill)] : [];
  f.strokes = o.stroke ? [paint(o.stroke)] : [];
  if (o.stroke) { f.strokeWeight = o.strokeW || 1.5; f.strokeAlign = 'INSIDE'; }
  f.cornerRadius = o.radius || 0;
  f.clipsContent = !!o.clip;
  f.resize(o.w || 100, o.h || 100);
  f.layoutMode = o.dir || 'VERTICAL';
  f.itemSpacing = o.gap || 0;
  const p = o.pad || [0, 0, 0, 0];
  f.paddingTop = p[0]; f.paddingRight = p[1]; f.paddingBottom = p[2]; f.paddingLeft = p[3];
  if (o.align) f.primaryAxisAlignItems = o.align;
  if (o.counterAlign) f.counterAxisAlignItems = o.counterAlign;
  if (o.dir === 'HORIZONTAL') {
    f.primaryAxisSizingMode = o.hugW ? 'AUTO' : 'FIXED';
    f.counterAxisSizingMode = o.hugH === false ? 'FIXED' : 'AUTO';
  } else {
    f.primaryAxisSizingMode = o.hugH === false ? 'FIXED' : 'AUTO';
    f.counterAxisSizingMode = 'FIXED';
  }
  if (o.wrap) {
    f.layoutWrap = 'WRAP';
    f.counterAxisSpacing = o.rowGap || o.gap || 10;
  }
  return track(f);
}

function mkRect(o) {
  const r = figma.createRectangle();
  r.name = o.name || 'Rect';
  r.resize(o.w, o.h);
  r.fills = [paint(o.fill || C.placeholder)];
  r.strokes = [];
  r.cornerRadius = o.radius || 0;
  return track(r);
}

function mkChip(label, o) {
  o = o || {};
  const f = mkFrame({ name: 'Chip', dir: 'HORIZONTAL', w: 10, h: 10, gap: 0, pad: o.pad || [9, 16, 10, 16], fill: o.bg || C.chipBg, radius: o.radius || 999, hugW: true, hugH: true, align: 'CENTER', counterAlign: 'CENTER' });
  f.appendChild(mkText({ chars: label, family: 'Manrope', style: o.weight || 'SemiBold', size: o.size || 14.5, color: o.color || C.chipText, lh: 130, ls: 0.1 }));
  return f;
}

function mkChipRow(labels, width, small) {
  const row = mkFrame({ name: 'Chips', dir: 'HORIZONTAL', w: width, gap: 10, rowGap: 10, wrap: true, hugH: true, counterAlign: 'CENTER' });
  for (const l of labels) row.appendChild(mkChip(l, small ? { size: 13.5, pad: [7, 13, 8, 13] } : null));
  return row;
}

function mkBlock(width, b, scale) {
  scale = scale || 1;
  if (b.style === 'quote') {
    return mkText({ chars: b.text, family: 'Manrope', style: 'SemiBold', size: Math.round(23 * scale * 10) / 10, color: C.ink, lh: 146, width: width });
  }
  const wrap = mkFrame({ name: 'Block' + (b.label ? ': ' + b.label : ''), dir: 'VERTICAL', w: width, gap: 7 });
  if (b.label) {
    wrap.appendChild(mkText({ chars: String(b.label).toUpperCase(), family: 'Manrope', style: 'Bold', size: 13.5, color: b.labelColor || C.label, ls: 1.5, lh: 130, width: width }));
  }
  const muted = b.style === 'muted';
  wrap.appendChild(mkText({ chars: b.text, family: 'Manrope', style: 'Regular', size: Math.round((muted ? 18.5 : 20.5) * scale * 10) / 10, color: muted ? C.muted : C.inkSoft, lh: 152, width: width }));
  return wrap;
}

function mkPalette(width, items) {
  const row = mkFrame({ name: 'Palette', dir: 'HORIZONTAL', w: width, gap: 14, rowGap: 10, wrap: true, hugH: true, counterAlign: 'CENTER' });
  for (const it of items) {
    const item = mkFrame({ name: 'Swatch ' + it.hex, dir: 'HORIZONTAL', w: 10, h: 10, gap: 8, hugW: true, hugH: true, counterAlign: 'CENTER' });
    item.appendChild(mkRect({ name: 'swatch', w: 28, h: 28, fill: it.hex, radius: 9 }));
    item.appendChild(mkText({ chars: (it.name ? it.name + '  ' : '') + it.hex, family: 'Manrope', style: 'Medium', size: 15, color: C.chipText, lh: 130 }));
    row.appendChild(item);
  }
  return row;
}

function buildCard(card, cardW, idx) {
  const accent = card.accent || ACCENTS[idx % ACCENTS.length];
  const images = [];
  const c = mkFrame({ name: 'CARD::' + card.id, dir: 'VERTICAL', w: cardW, gap: 0, fill: C.card, stroke: C.cardStroke, strokeW: 1.5, radius: 28, clip: true });
  if (card.image) {
    const h = Math.round(cardW * card.image.h / card.image.w);
    const r = mkRect({ name: 'IMG::' + card.image.hash, w: cardW, h: h, fill: C.placeholder });
    c.appendChild(r);
    images.push({ hash: card.image.hash, nodeId: r.id, ref: 'card:' + card.id + ':main' });
  }
  if (!card.image && card.accent) {
    c.appendChild(mkRect({ name: 'accent', w: cardW, h: 12, fill: accent }));
  }
  const padX = cardW >= 900 ? 40 : 28;
  const bodyW = cardW - padX * 2;
  const scale = cardW >= 900 ? 1.06 : cardW >= 480 ? 1 : 0.9;
  const body = mkFrame({ name: 'body', dir: 'VERTICAL', w: cardW, gap: Math.round(16 * scale), pad: [padX, padX, padX + 6, padX], fill: C.card, hugH: true });
  const titleSize = cardW >= 900 ? 38 : cardW >= 600 ? 34 : cardW >= 450 ? 29 : 25;
  if (card.kicker) {
    body.appendChild(mkText({ chars: String(card.kicker).toUpperCase(), family: 'Manrope', style: 'Bold', size: 13.5, color: C.label, ls: 1.5, lh: 138, width: bodyW }));
  }
  if (card.title) {
    body.appendChild(mkText({ chars: card.title, family: 'Unbounded', style: 'SemiBold', size: titleSize, color: C.ink, lh: 120, width: bodyW, name: 'Title' }));
  }
  if (card.stat) {
    const st = mkFrame({ name: 'Stat', dir: 'VERTICAL', w: bodyW, gap: 4 });
    st.appendChild(mkText({ chars: String(card.stat.value), family: 'Unbounded', style: 'ExtraBold', size: cardW >= 600 ? 76 : 56, color: card.statColor || C.ink, lh: 106, width: bodyW }));
    if (card.stat.label) st.appendChild(mkText({ chars: card.stat.label, family: 'Manrope', style: 'Medium', size: 17.5, color: C.muted, lh: 138, width: bodyW }));
    body.appendChild(st);
  }
  for (const b of (card.blocks || [])) body.appendChild(mkBlock(bodyW, b, scale));
  const inline = card.inlineImages || [];
  for (const im of inline) {
    const h = Math.round(bodyW * im.h / im.w);
    const r = mkRect({ name: 'IMG::' + im.hash, w: bodyW, h: h, radius: 16, fill: C.placeholder });
    body.appendChild(r);
    images.push({ hash: im.hash, nodeId: r.id, ref: 'card:' + card.id + ':inline' });
    if (im.caption) body.appendChild(mkText({ chars: im.caption, family: 'Manrope', style: 'Medium', size: 15.5, color: C.muted, lh: 138, width: bodyW }));
  }
  if (card.palette && card.palette.length) body.appendChild(mkPalette(bodyW, card.palette));
  if (card.chips && card.chips.length) body.appendChild(mkChipRow(card.chips, bodyW, cardW < 480));
  c.appendChild(body);
  return { frame: c, images: images };
}

function buildGroupHead(g, gridW) {
  if (!g.title) return null;
  const head = mkFrame({ name: 'GROUP_HEAD::' + g.id, dir: 'VERTICAL', w: gridW, gap: 10 });
  if (g.kicker) head.appendChild(mkText({ chars: String(g.kicker).toUpperCase(), family: 'Manrope', style: 'Bold', size: 16, color: C.label, ls: 2, lh: 130, width: gridW }));
  head.appendChild(mkText({ chars: g.title, family: 'Unbounded', style: 'SemiBold', size: 44, color: C.ink, lh: 118, width: gridW, name: 'Group title' }));
  if (g.subtitle) head.appendChild(mkText({ chars: g.subtitle, family: 'Manrope', style: 'Medium', size: 23, color: C.muted, lh: 146, width: Math.min(gridW, 1700) }));
  return head;
}

function buildGroupFrame(g) {
  const gridW = g.columns * g.cardW + (g.columns - 1) * g.gap;
  const frame = mkFrame({ name: 'GROUP::' + g.id, dir: 'VERTICAL', w: gridW, gap: 36, hugH: true });
  const head = buildGroupHead(g, gridW);
  if (head) frame.appendChild(head);
  return frame;
}

function appendCardsToGroup(groupFrame, g, cards, startIdx) {
  const gridW = g.columns * g.cardW + (g.columns - 1) * g.gap;
  let row = null;
  for (const ch of groupFrame.children) {
    if (ch.type === 'FRAME' && ch.name.indexOf('ROW::' + g.id + '::') === 0) row = ch;
  }
  let inRow = row ? row.children.length : 0;
  let rowNo = row ? Number(row.name.split('::').pop()) : 0;
  const images = [];
  const cardIds = [];
  let idx = startIdx || 0;
  for (const card of cards) {
    if (!row || inRow >= g.columns) {
      rowNo += 1;
      row = mkFrame({ name: 'ROW::' + g.id + '::' + rowNo, dir: 'HORIZONTAL', w: gridW, gap: g.gap, hugH: true, counterAlign: 'MIN' });
      groupFrame.appendChild(row);
      inRow = 0;
    }
    const built = buildCard(card, g.cardW, idx);
    row.appendChild(built.frame);
    for (const im of built.images) images.push(im);
    cardIds.push(built.frame.id);
    inRow += 1;
    idx += 1;
  }
  return { images: images, cardIds: cardIds };
}

function buildHeader(h, innerW) {
  const f = mkFrame({ name: 'HEADER', dir: 'VERTICAL', w: innerW, gap: 26, pad: [58, 68, 62, 68], fill: C.headerBg, radius: 40, hugH: true });
  const rowW = innerW - 136;
  const top = mkFrame({ name: 'top', dir: 'HORIZONTAL', w: rowW, gap: 16, hugH: true, counterAlign: 'CENTER' });
  top.appendChild(mkText({ chars: String(h.kicker || '').toUpperCase(), family: 'Manrope', style: 'Bold', size: 17, color: C.headerKicker, ls: 2.2, lh: 130, width: rowW - 150 }));
  const dots = mkFrame({ name: 'brand dots', dir: 'HORIZONTAL', w: 10, h: 10, gap: 9, hugW: true, hugH: true });
  for (const col of ACCENTS) dots.appendChild(mkRect({ name: 'dot', w: 22, h: 22, fill: col, radius: 7 }));
  top.appendChild(dots);
  f.appendChild(top);
  f.appendChild(mkText({ chars: h.title, family: 'Unbounded', style: 'Bold', size: h.titleSize || 86, color: C.headerText, lh: 112, width: rowW, name: 'Page title' }));
  if (h.lede) f.appendChild(mkText({ chars: h.lede, family: 'Manrope', style: 'Medium', size: 29, color: C.headerLede, lh: 146, width: Math.min(rowW, 1680) }));
  if (h.meta && h.meta.length) {
    const metaRow = mkFrame({ name: 'meta', dir: 'HORIZONTAL', w: rowW, gap: 12, rowGap: 12, wrap: true, hugH: true, counterAlign: 'CENTER' });
    for (const m of h.meta) {
      const chip = mkFrame({ name: 'Meta', dir: 'HORIZONTAL', w: 10, h: 10, gap: 10, pad: [14, 20, 15, 20], fill: C.headerChipBg, radius: 18, hugW: true, hugH: true, counterAlign: 'CENTER' });
      chip.appendChild(mkText({ chars: String(m.value), family: 'Manrope', style: 'Bold', size: 23, color: C.headerChipText, lh: 130 }));
      if (m.label) chip.appendChild(mkText({ chars: String(m.label), family: 'Manrope', style: 'Medium', size: 15.5, color: C.headerChipLabel, lh: 130 }));
      metaRow.appendChild(chip);
    }
    f.appendChild(metaRow);
  }
  return f;
}

function buildHero(hero, innerW) {
  const block = mkFrame({ name: 'HERO::' + hero.hash, dir: 'VERTICAL', w: hero.displayW, gap: 14, hugH: true });
  const rect = mkRect({ name: 'IMG::' + hero.hash, w: hero.displayW, h: Math.round(hero.displayW * hero.h / hero.w), radius: 28, fill: C.placeholder });
  block.appendChild(rect);
  if (hero.caption) block.appendChild(mkText({ chars: hero.caption, family: 'Manrope', style: 'Medium', size: 17, color: C.muted, lh: 140, width: hero.displayW, align: 'CENTER' }));
  const row = mkFrame({ name: 'HERO_ROW', dir: 'HORIZONTAL', w: innerW, gap: 0, hugH: true, align: 'CENTER' });
  row.appendChild(block);
  return { frame: row, image: { hash: hero.hash, nodeId: rect.id, ref: 'hero:' + hero.hash } };
}

function buildFooter(spec, innerW) {
  const f = mkFrame({ name: 'FOOTER', dir: 'HORIZONTAL', w: innerW, gap: 24, hugH: true, counterAlign: 'CENTER' });
  f.appendChild(mkText({ chars: spec.left || 'Пополам — лаборатория', family: 'Manrope', style: 'SemiBold', size: 17, color: C.muted, lh: 140, width: innerW - 520 }));
  f.appendChild(mkText({ chars: spec.right || '', family: 'Manrope', style: 'Medium', size: 16, color: C.muted, lh: 140, width: 480, align: 'RIGHT' }));
  return f;
}

async function resolvePage(spec) {
  let page = null;
  if (spec.pageId) page = await figma.getNodeByIdAsync(spec.pageId);
  if (!page) page = figma.root.children.find(function (p) { return p.name === spec.pageName; });
  if (!page || page.type !== 'PAGE') throw new Error('page not found: ' + (spec.pageId || spec.pageName));
  await figma.setCurrentPageAsync(page);
  return page;
}
function rootOf(page, spec) {
  const name = spec.frameName || ('BOARD::' + spec.pageName);
  const root = page.findOne(function (n) { return n.type === 'FRAME' && n.name === name; });
  if (!root) throw new Error('board frame not found: ' + name + ' on page ' + page.name);
  return root;
}
function fitSection(sec, root) {
  if (!sec || sec.type !== 'SECTION') return;
  sec.resizeWithoutConstraints(Math.max(400, Math.round(root.x + root.width + 48)), Math.max(400, Math.round(root.y + root.height + 56)));
}

async function opCreate(spec) {
  const isSection = spec.mode === 'section';
  const page = await resolvePage(spec);
  if (spec.clearPage) { for (const ch of page.children.slice()) ch.remove(); }
  if (!isSection) page.name = spec.pageName;
  page.backgrounds = [paint(C.pageCanvas)];
  const innerW = spec.pageW - 240;
  const root = mkFrame({ name: spec.frameName || ('BOARD::' + spec.pageName), dir: 'VERTICAL', w: spec.pageW, gap: 64, pad: isSection ? [84, 120, 84, 120] : [96, 120, 96, 120], hugH: true, fill: C.pageBg });
  let section = null;
  if (isSection) {
    // Идемпотентность: при повторном запуске шага заменяем только одноимённую секцию, остальные не трогаем.
    if (spec.replaceSection !== false) {
      const secName = spec.sectionName || spec.pageName;
      const olds = page.children.filter(function (n) { return n.type === 'SECTION' && n.name === secName; });
      for (const o of olds) o.remove();
    }
    section = track(figma.createSection());
    section.name = spec.sectionName || spec.pageName;
    section.fills = [paint(C.sectionBg || '#E4DACA')];
    section.strokes = [];
    section.cornerRadius = 44;
    page.appendChild(section);
    root.x = 48; root.y = 88;
    section.appendChild(root);
  } else {
    root.x = 0; root.y = 0;
    page.appendChild(root);
  }
  const images = [];
  const groupInfo = [];
  if (spec.header) root.appendChild(buildHeader(spec.header, innerW));
  for (const hero of (spec.heroes || [])) {
    if (hero.row) {
      // Несколько hero-изображений в одном ряду.
      const row = mkFrame({ name: 'HERO_MULTI', dir: 'HORIZONTAL', w: innerW, gap: hero.gap || 32, hugH: true, counterAlign: 'MIN' });
      for (const h of hero.row) {
        const b = mkFrame({ name: 'HERO::' + h.hash, dir: 'VERTICAL', w: h.displayW, gap: 14, hugH: true });
        const rect = mkRect({ name: 'IMG::' + h.hash, w: h.displayW, h: Math.round(h.displayW * h.h / h.w), radius: 28, fill: C.placeholder });
        b.appendChild(rect);
        if (h.caption) b.appendChild(mkText({ chars: h.caption, family: 'Manrope', style: 'Medium', size: 17, color: C.muted, lh: 140, width: h.displayW, align: 'CENTER' }));
        row.appendChild(b);
        images.push({ hash: h.hash, nodeId: rect.id, ref: 'hero:' + h.hash });
      }
      root.appendChild(row);
    } else {
      const built = buildHero(hero, innerW);
      root.appendChild(built.frame);
      images.push(built.image);
    }
  }
  for (const g of (spec.groups || [])) {
    const gf = buildGroupFrame(g);
    root.appendChild(gf);
    let built = { images: [], cardIds: [] };
    if (g.cards && g.cards.length) built = appendCardsToGroup(gf, g, g.cards, 0);
    for (const im of built.images) images.push(im);
    groupInfo.push({ id: g.id, frameId: gf.id, cardIds: built.cardIds, cards: (g.cards || []).length });
  }
  if (spec.footer) root.appendChild(buildFooter(spec.footer, innerW));
  if (isSection) {
    fitSection(section, root);
    section.x = spec.position && typeof spec.position.x === 'number' ? spec.position.x : 0;
    section.y = spec.position && typeof spec.position.y === 'number' ? spec.position.y : 0;
  }
  return { ok: true, pageId: page.id, frameId: root.id, sectionId: section ? section.id : null, innerW: innerW, groups: groupInfo, images: images, createdNodeIds: created, nodeCount: created.length };
}

async function opGroup(spec) {
  const page = await resolvePage(spec);
  const root = rootOf(page, spec);
  const innerW = Math.round(root.width) - 240;
  const images = [];
  const g = spec.group;
  const gf = buildGroupFrame(g);
  const footerIdx = root.children.findIndex(function (n) { return n.name === 'FOOTER'; });
  if (footerIdx >= 0) root.insertChild(footerIdx, gf); else root.appendChild(gf);
  let built = { images: [], cardIds: [] };
  if (g.cards && g.cards.length) built = appendCardsToGroup(gf, g, g.cards, 0);
  for (const im of built.images) images.push(im);
  if (root.parent && root.parent.type === 'SECTION') fitSection(root.parent, root);
  return { ok: true, pageId: page.id, group: { id: g.id, frameId: gf.id, cardIds: built.cardIds, cards: (g.cards || []).length }, images: images, createdNodeIds: created, nodeCount: created.length };
}

async function opCards(spec) {
  const page = await resolvePage(spec);
  const root = rootOf(page, spec);
  const gf = root.findOne(function (n) { return n.name === 'GROUP::' + spec.groupId; });
  if (!gf) throw new Error('group not found: GROUP::' + spec.groupId);
  const existing = gf.findAll(function (n) { return n.type === 'FRAME' && n.name.indexOf('CARD::') === 0; }).length;
  const built = appendCardsToGroup(gf, spec.group, spec.cards, existing);
  if (root.parent && root.parent.type === 'SECTION') fitSection(root.parent, root);
  return { ok: true, pageId: page.id, groupId: spec.groupId, cardIds: built.cardIds, added: spec.cards.length, images: built.images, createdNodeIds: created, nodeCount: created.length };
}

async function opFinalize(spec) {
  const page = await resolvePage(spec);
  const root = rootOf(page, spec);
  const innerW = Math.round(root.width) - 240;
  const oldFooter = root.children.find(function (n) { return n.name === 'FOOTER'; });
  if (oldFooter) oldFooter.remove();
  root.appendChild(buildFooter(spec.footer || {}, innerW));
  if (root.parent && root.parent.type === 'SECTION') fitSection(root.parent, root);
  const groups = root.children.filter(function (n) { return n.name.indexOf('GROUP::') === 0; }).map(function (gf) {
    return { id: gf.name.slice(7), frameId: gf.id, cards: gf.findAll(function (n) { return n.type === 'FRAME' && n.name.indexOf('CARD::') === 0; }).length };
  });
  const sec = root.parent && root.parent.type === 'SECTION' ? root.parent : null;
  return { ok: true, pageId: page.id, frameId: root.id, sectionId: sec ? sec.id : null, width: Math.round(root.width), height: Math.round(root.height), sectionWidth: sec ? Math.round(sec.width) : null, sectionHeight: sec ? Math.round(sec.height) : null, groups: groups, createdNodeIds: created, nodeCount: created.length };
}

const spec = SPEC;
let result;
if (spec.op === 'create') result = await opCreate(spec);
else if (spec.op === 'group') result = await opGroup(spec);
else if (spec.op === 'cards') result = await opCards(spec);
else if (spec.op === 'finalize') result = await opFinalize(spec);
else throw new Error('unknown op: ' + spec.op);
return result;
`;
