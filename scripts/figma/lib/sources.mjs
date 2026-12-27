// Адаптеры исходных папок → спецификации страниц доски «Пополам — лаборатория».
// Каждый адаптер получает папку и контекст { addImage(absPath) → {hash,w,h}, folder } и возвращает page-spec
// (без pageId — его добавляет prepare.mjs из состояния).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  readUtf8, splitByHeading, parseLabeled, getLabel, cleanMd, formatBody,
  parseTableRow, stripQuotes, listPngs, naturalSort, toPosix
} from './util.mjs';

const ACC = ['#F2B94C', '#EE6B5C', '#3F98A4', '#4F75C4'];
const ACC_DARK = ['#B07A12', '#C4453A', '#2C7883', '#3A5AA0'];

function bulletFields(body) {
  return String(body || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[-*]\s+/.test(l)).map((l) => {
    const t = l.replace(/^[-*]\s+/, '');
    const m = t.match(/^\*\*([^*]+?)(?:\.|:)\*\*\s*([\s\S]*)$/);
    return m ? { label: m[1].trim(), text: cleanMd(m[2]) } : { label: null, text: cleanMd(t) };
  });
}

function firstParagraphs(body, n = 1) {
  const out = [];
  for (const raw of String(body || '').split(/\n{2,}/)) {
    const p = raw.trim();
    if (!p || p === '---' || p.startsWith('|') || p.startsWith('#') || /^[-*]\s/.test(p) || p.startsWith('```')) continue;
    out.push(cleanMd(p.replace(/\s*\n\s*/g, ' ')));
    if (out.length >= n) break;
  }
  return out;
}

// ───────────────────────── 01 · Дизайны (PopolamDesigns10) ─────────────────────────

export async function designsAdapter(folder, ctx) {
  const readme = readUtf8(path.join(folder, 'README.md'));
  const sections = splitByHeading(readme, [2]);
  const styles = [];
  for (const sec of sections) {
    const m = sec.title.match(/^(\d+)\.\s*(.+)$/);
    if (!m) continue;
    const num = Number(m[1]);
    const title = m[2].trim();
    const fields = {};
    for (const line of sec.body.split(/\r?\n/)) {
      const fm = line.match(/^-\s+\*\*(.+?):\*\*\s*(.+)$/);
      if (fm) fields[fm[1].trim()] = cleanMd(fm[2]);
    }
    const files = fields['Файлы'] || '';
    const slugM = files.match(/(style-\d+-[a-z0-9-]+)\.html/i);
    const slug = slugM ? slugM[1] : `style-${String(num).padStart(2, '0')}`;
    const png = path.join(folder, `${slug}.png`);
    const image = ctx.addImage(png);
    styles.push({ num, title, slug, image, fields });
  }
  styles.sort((a, b) => a.num - b.num);
  const innerW = 2224;
  const overview = ctx.addImage(path.join(folder, 'overview.png'));
  const general = sections.find((s) => /^Что общего/i.test(s.title));
  const noteBlocks = general ? bulletFields(general.body).map((f) => ({ label: f.label, text: f.text })) : [];

  return {
    id: 'designs',
    defaultPageName: '01 · Дизайны · 10',
    pageW: 2464,
    header: {
      kicker: 'Пополам · лаборатория · 01',
      title: '10 визуальных направлений',
      lede: 'Десять самостоятельных арт-направлений для одного и того же игрового экрана «Пополам»: уровень 11, таймер 00:43, поле 6×6 из четырёх цветов, один и тот же разрез и баланс 5 / 5 / 4 / 4 в каждой половине.',
      meta: [
        { value: '10', label: 'направлений' },
        { value: '1080×1920', label: 'PNG каждого экрана' },
        { value: '6×6 · 4 цвета', label: 'один момент игры' },
        { value: 'PopolamDesigns10', label: 'источник' },
      ],
    },
    heroes: [
      { ...overview, displayW: 2016, caption: 'Обзорный лист · overview.png · 2756×2280 · сетка 5×2' },
    ],
    groups: [
      {
        id: 'styles',
        kicker: 'Экраны по отдельности',
        title: 'Десять стилей — один экран',
        subtitle: 'В каждой карточке: суть направления, палитра, линия разреза, панель цветов и аудитория — из README.md.',
        columns: 4, cardW: 520, gap: 48, rowGap: 56,
        cards: styles.map((s, i) => ({
          id: s.slug,
          accent: ACC[i % 4],
          kicker: `${String(s.num).padStart(2, '0')} / ${String(styles.length).padStart(2, '0')} · ${s.slug}`,
          title: s.title,
          image: s.image,
          blocks: [
            { label: 'Суть', text: s.fields['Суть'] || '' },
            { label: 'Палитра', text: s.fields['Палитра'] || '' },
            { label: 'Линия разреза', text: s.fields['Линия разреза'] || '' },
            { label: 'Панель цветов', text: s.fields['Панель цветов'] || '' },
            { label: 'Аудитория', text: s.fields['Целевая аудитория'] || '', style: 'muted' },
          ].filter((b) => b.text),
          chips: [`${s.slug}.html`, 'PNG 1080×1920'],
        })),
      },
      ...(noteBlocks.length ? [{
        id: 'common',
        kicker: 'Общее для всех',
        title: 'Что общего у всех экранов',
        columns: 1, cardW: innerW, gap: 0, rowGap: 0,
        cards: [{
          id: 'designs-common',
          accent: '#1A2030',
          kicker: 'Инвариант',
          title: 'Один момент игры — десять визуальных языков',
          blocks: noteBlocks.map((b, i) => ({ label: b.label || undefined, text: b.text, labelColor: ACC_DARK[i % 4] })),
        }],
      }] : []),
    ],
    footer: { left: 'Пополам — лаборатория · 01 · Дизайны · источник: PopolamDesigns10/README.md + style-*.png' },
  };
}

// ───────────────────────── 02 · Панели цветов (PopolamPanelVariants) ─────────────────────────

const PANEL_FILES = ['v1-dve-plitki', 'v2-vesy', 'v3-stakany', 'v4-pirog', 'v5-mozaika', 'v6-nabor-x2'];

export async function panelsAdapter(folder, ctx) {
  const readme = readUtf8(path.join(folder, 'README.md'));
  const sections = splitByHeading(readme, [2]);
  const tableSec = sections.find((s) => /^Сравнение/i.test(s.title));
  const table = {};
  if (tableSec) {
    for (const line of tableSec.body.split(/\r?\n/)) {
      if (/^\|\s*\d+\s*\|/.test(line)) {
        const c = parseTableRow(line);
        table[Number(c[0])] = { name: c[1], height: c[2], carrier: c[3], words: c[4], metaphor: c[5], risk: c[6] };
      }
    }
  }
  const items = [];
  for (const sec of sections) {
    const m = sec.title.match(/^(\d+)\.\s*(.+)$/);
    if (!m) continue;
    const num = Number(m[1]);
    const title = m[2].trim();
    const labeled = parseLabeled(sec.body);
    const slug = PANEL_FILES[num - 1] || `v${num}`;
    const idea = getLabel(labeled, 'Идея');
    const plus = getLabel(labeled, 'Плюсы');
    const minus = getLabel(labeled, 'Минусы');
    const when = getLabel(labeled, 'Когда выбирать');
    const t = table[num] || {};
    items.push({ num, title, slug, idea, plus, minus, when, meta: t });
  }
  items.sort((a, b) => a.num - b.num);
  const innerW = 2016;
  const overview = ctx.addImage(path.join(folder, 'overview.png'));
  const summary = sections.find((s) => /^Короткий вывод/i.test(s.title));
  const summaryBlocks = summary ? bulletFields(summary.body).map((f) => ({ label: f.label || undefined, text: f.text })) : [];
  const summaryText = summary ? firstParagraphs(summary.body, 1)[0] : '';
  if (summaryText) summaryBlocks.push({ label: undefined, text: summaryText, style: 'muted' });

  const cards = items.map((it, i) => {
    const image = ctx.addImage(path.join(folder, `${it.slug}.png`));
    const cropPath = path.join(folder, 'panels', `${it.slug}.png`);
    const inlineImages = fs.existsSync(cropPath)
      ? [{ ...ctx.addImage(cropPath), caption: 'Крупный план панели · panels/' + it.slug + '.png' }]
      : [];
    const blocks = [];
    if (it.idea) blocks.push({ label: 'Идея', text: it.idea });
    if (it.plus) blocks.push({ label: 'Плюсы', text: it.plus });
    if (it.minus) blocks.push({ label: 'Минусы', text: it.minus });
    if (it.when) blocks.push({ label: 'Когда выбирать', text: it.when });
    const chips = [];
    if (it.meta.height) chips.push('высота ' + it.meta.height + ' px');
    if (it.meta.words) chips.push(it.meta.words);
    chips.push(it.slug + '.html');
    return {
      id: it.slug,
      accent: ACC[i % 4],
      kicker: `Вариант ${it.num} · ${it.slug}`,
      title: it.title,
      image,
      inlineImages,
      blocks,
      chips,
    };
  });

  return {
    id: 'panels',
    defaultPageName: '02 · Панели цветов · 6',
    pageW: 2256,
    header: {
      kicker: 'Пополам · лаборатория · 02',
      title: '6 вариантов нижней панели',
      lede: 'Шесть концепций панели, которая за секунду объясняет цель уровня без длинных фраз: в каждой половине нужно по 5 жёлтых, 5 красных, 4 бирюзовых и 4 синих клетки. Сейчас в игре по умолчанию стоит панель «Набор» — вариант 6 «Набор ×2» без значка ×2.',
      meta: [
        { value: '6', label: 'вариантов панели' },
        { value: '1080×1920', label: 'PNG каждого экрана' },
        { value: '5 / 5 / 4 / 4', label: 'клеток в каждой половине' },
        { value: 'PopolamPanelVariants', label: 'источник' },
      ],
    },
    heroes: [
      { ...overview, displayW: 1300, caption: 'Обзорный лист · overview.png · 1800×1947 · все 6 панелей крупно' },
    ],
    groups: [
      {
        id: 'panels',
        kicker: 'Варианты',
        title: 'Шесть способов показать «поровну»',
        subtitle: 'Полный экран 1080×1920, крупный план панели и разбор: идея, плюсы, минусы, когда выбирать.',
        columns: 3, cardW: 640, gap: 48, rowGap: 56,
        cards,
      },
      ...(summaryBlocks.length ? [{
        id: 'summary',
        kicker: 'Итог',
        title: 'Короткий вывод',
        columns: 1, cardW: innerW, gap: 0, rowGap: 0,
        cards: [{
          id: 'panels-summary',
          accent: '#1A2030',
          kicker: 'Сравнение',
          title: 'Что выбрать под задачу',
          blocks: summaryBlocks,
          chips: ['Сравнение — на странице 02 в README.md', 'Все 6 вариантов используют одну оболочку экрана'],
        }],
      }] : []),
    ],
    footer: { left: 'Пополам — лаборатория · 02 · Панели цветов · источник: PopolamPanelVariants/README.md + v1…v6.png + panels/*.png' },
  };
}

// ───────────────────────── 03 · Линии разреза (PopolamLineVariants) ─────────────────────────

export async function linesAdapter(folder, ctx) {
  const stylesDir = path.join(folder, 'styles');
  const mods = [];
  for (const f of fs.readdirSync(stylesDir).filter((x) => x.endsWith('.mjs')).sort()) {
    const mod = await import(pathToFileURL(path.join(stylesDir, f)).href);
    mods.push(mod.default);
  }
  mods.sort((a, b) => a.order - b.order);
  const overview = ctx.addImage(path.join(folder, 'overview.png'));
  const cards = mods.map((s, i) => ({
    id: 'line-' + s.id,
    accent: ACC[i % 4],
    kicker: `Стиль ${s.order} · game.${s.id}.png`,
    title: `«${s.name}»`,
    image: ctx.addImage(path.join(folder, `game.${s.id}.png`)),
    blocks: [
      { label: 'Суть', text: s.essence },
      { label: 'Анимация', text: s.motion },
      { label: 'Материал', text: s.material },
    ].filter((b) => b.text),
    palette: (s.palette || []).map(([hex, name]) => ({ hex, name })),
    chips: [`game.${s.id}.html`, `game.${s.id}.png`, '1080×1920'],
  }));
  return {
    id: 'lines',
    defaultPageName: '03 · Линии разреза · 6',
    pageW: 2256,
    header: {
      kicker: 'Пополам · лаборатория · 03',
      title: '6 характеров линии разреза',
      lede: 'Один и тот же разрез уровня 11 — шесть разных материалов, анимаций и ручек-персонажей: школьный мел, стальная цепь, электрическая молния, струя воды, добрая змейка и игрушечный паровозик.',
      meta: [
        { value: '6', label: 'стилей линии' },
        { value: '1080×1920', label: 'PNG каждого экрана' },
        { value: 'мел → паровозик', label: 'порядок в обзоре' },
        { value: 'PopolamLineVariants', label: 'источник' },
      ],
    },
    heroes: [
      { ...overview, displayW: 2016, caption: 'Обзорный лист · overview.png · 1800×1642 · 6 стилей крупным планом' },
    ],
    groups: [
      {
        id: 'lines',
        kicker: 'Стили',
        title: 'От мелка до паровозика',
        subtitle: 'В каждой карточке: суть, анимация и материал линии, палитра из styles/*.mjs и игровой экран 1080×1920.',
        columns: 3, cardW: 640, gap: 48, rowGap: 56,
        cards,
      },
    ],
    footer: { left: 'Пополам — лаборатория · 03 · Линии разреза · источник: PopolamLineVariants (game.*.png, overview.png, styles/*.mjs)' },
  };
}

// ───────────────────────── 04 · Киллер-фичи (PopolamKillerIdeas) ─────────────────────────

const KILLER_POSTERS = {
  1: 'posters/top1-jelly.png',
  2: 'posters/top2-inside.png',
  3: 'posters/top3-two-thumbs.png',
};

export async function killerAdapter(folder, ctx) {
  const readme = readUtf8(path.join(folder, 'README.md'));
  const h2 = splitByHeading(readme, [2]);
  const topSec = h2.find((s) => /^Топ-3/i.test(s.title));
  const top3 = [];
  if (topSec) {
    for (const line of topSec.body.split(/\r?\n/)) {
      if (/^\|\s*\*\*\d+\*\*\s*\|/.test(line)) {
        const c = parseTableRow(line);
        top3.push({ place: Number(c[0]), name: stripQuotes(c[1]), why: c[2], first: c[3] });
      }
    }
    top3.sort((a, b) => a.place - b.place);
  }
  const ideasSec = h2.find((s) => /^10 идей/i.test(s.title));
  const ideas = [];
  if (ideasSec) {
    for (const sec of splitByHeading(ideasSec.body, [3])) {
      const m = sec.title.match(/^(\d+)\s*·\s*(.+)$/);
      if (!m) continue;
      const nn = String(m[1]).padStart(2, '0');
      const name = m[2].trim();
      const body = sec.body;
      const pitchM = body.match(/^>\s*\*\*Питч\.?\*\*\s*([\s\S]*?)(?=\n\s*\n|$)/m);
      const pitch = pitchM ? cleanMd(pitchM[1].replace(/\s*\n\s*/g, ' ')) : '';
      const metaM = body.match(/\*\*Категория:\*\*\s*([\s\S]*?)\s*\*\*Роль:\*\*\s*([\s\S]*?)\s*\*\*Сложность:\*\*\s*([\s\S]*?)\s*\*\*Оценки:\*\*\s*([^\n]*)/);
      const meta = metaM ? { category: cleanMd(metaM[1]).replace(/\.$/, ''), role: cleanMd(metaM[2]).replace(/\.$/, ''), complexity: cleanMd(metaM[3]).replace(/\.$/, ''), scores: cleanMd(metaM[4]).replace(/\.$/, '') } : null;
      const labeled = parseLabeled(body);
      let hook = getLabel(labeled, 'Крючок');
      const builtRaw = getLabel(labeled, 'Как встроено');
      const builtLines = builtRaw.split('\n').filter((l) => l.startsWith('• '));
      const built = builtLines.slice(0, 2).join('\n') || builtRaw.split('\n').slice(0, 2).join('\n');
      ideas.push({ nn, name, pitch, meta, hook, built });
    }
  }
  ideas.sort((a, b) => Number(a.nn) - Number(b.nn));
  const innerW = 2016;
  const top3Poster = ctx.addImage(path.join(folder, 'top3-poster.png'));
  const bonus = ctx.addImage(path.join(folder, 'bonus-10-ideas.png'));

  const topCards = top3.map((t, i) => {
    const idea = ideas.find((x) => x.name === t.name) || ideas[i];
    const posterRel = KILLER_POSTERS[t.place];
    const poster = ctx.addImage(path.join(folder, posterRel));
    return {
      id: `top${t.place}`,
      accent: ACC[i % 4],
      kicker: `№${t.place} · Топ-3 · ${posterRel}`,
      title: `«${t.name}»`,
      image: poster,
      blocks: [
        ...(idea && idea.pitch ? [{ label: 'Питч', text: idea.pitch, style: 'quote' }] : []),
        ...(idea && idea.meta ? [{ label: 'Категория · роль · сложность · оценки', text: `Категория: ${idea.meta.category}\nРоль: ${idea.meta.role}\nСложность: ${idea.meta.complexity}\nОценки: ${idea.meta.scores}`, style: 'muted' }] : []),
        { label: 'Почему в топе', text: t.why },
        { label: 'Что делать первым', text: t.first },
      ],
      chips: [posterRel, '1200×2400'],
    };
  });

  const ideaCards = ideas.map((x, i) => ({
    id: 'idea-' + x.nn,
    accent: ACC[i % 4],
    kicker: `Идея ${x.nn} · ${x.meta ? x.meta.role : ''}`,
    title: `«${x.name}»`,
    blocks: [
      ...(x.pitch ? [{ label: 'Питч', text: x.pitch, style: 'quote' }] : []),
      ...(x.meta ? [{ label: 'Категория · роль · сложность · оценки', text: `Категория: ${x.meta.category}\nРоль: ${x.meta.role}\nСложность: ${x.meta.complexity}\nОценки: ${x.meta.scores}`, style: 'muted' }] : []),
      ...(x.hook ? [{ label: 'Крючок 0–1,5 с', text: x.hook }] : []),
      ...(x.built ? [{ label: 'Как встроено в игру', text: x.built }] : []),
    ],
    chips: ['README.md → «10 идей» → ' + x.nn, 'идея ' + x.nn + ' из 10'],
  }));

  return {
    id: 'killer',
    defaultPageName: '04 · Киллер-фичи · 10',
    pageW: 2256,
    header: {
      kicker: 'Пополам · лаборатория · 04',
      title: '10 киллер-фич для рекламы и коротких видео',
      lede: 'Киллер-фича — то, что человек запоминает за 1,5 секунды, ради чего скачивает и о чём рассказывает друзьям. Топ-3 — в продукт и первые креативы, остальные семь — в очередь на тесты и сезонные обновления.',
      meta: [
        { value: '10', label: 'идей' },
        { value: 'топ-3', label: 'в продукт и рекламу' },
        { value: '2400×1600', label: 'мастер-постер и карта' },
        { value: '1200×2400', label: 'три вертикальных шита' },
        { value: 'PopolamKillerIdeas', label: 'источник' },
      ],
    },
    heroes: [
      { ...top3Poster, displayW: 2016, caption: 'Мастер-постер топ-3 · top3-poster.png · 2400×1600 · 3 идеи × 4 кадра 9:16' },
      { ...bonus, displayW: 2016, caption: 'Бонус-карта: все 10 идей на одном листе · bonus-10-ideas.png · 2400×1600' },
    ],
    groups: [
      {
        id: 'top3',
        kicker: 'Топ-3',
        title: 'Три идеи, с которых стоит начать',
        subtitle: 'Отдельные шиты 1200×2400: по 4 кадра 9:16 на идею, питч и первые шаги.',
        columns: 3, cardW: 640, gap: 48, rowGap: 56,
        cards: topCards,
      },
      {
        id: 'ideas',
        kicker: 'Полный список',
        title: 'Все 10 идей',
        subtitle: 'Питч, категория, роль, сложность, оценки, крючок и как идея встраивается в игру — из README.md.',
        columns: 2, cardW: 984, gap: 48, rowGap: 48,
        cards: ideaCards,
      },
    ],
    footer: { left: 'Пополам — лаборатория · 04 · Киллер-фичи · источник: PopolamKillerIdeas/README.md + top3-poster.png, bonus-10-ideas.png, posters/*.png' },
  };
}

// ───────────────────────── 05 · Идеи игр (PopolamGameIdeas) ─────────────────────────

const ROMAN = { 1: ['I', 'Новые правила разреза'], 2: ['II', 'Миры и тактильность'], 3: ['III', 'Аркада, социалка и мета'], 4: ['IV', 'Эксперимент'] };

export async function gameIdeasAdapter(folder, ctx) {
  const readme = readUtf8(path.join(folder, 'README.md'));
  const topMd = fs.existsSync(path.join(folder, 'top.md')) ? readUtf8(path.join(folder, 'top.md')) : '';
  const h1 = splitByHeading(readme, [1]);
  const parts = [];
  const ideas = [];
  for (const sec of h1) {
    const pm = sec.title.match(/^Часть\s+(I|II|III|IV)\.\s*(.+)$/);
    if (!pm) continue;
    const partNo = { I: 1, II: 2, III: 3, IV: 4 }[pm[1]];
    const part = { no: partNo, roman: pm[1], title: pm[2].trim(), ideas: [] };
    for (const s of splitByHeading(sec.body, [2])) {
      const m = s.title.match(/^(\d+)\.\s*(.+)$/);
      if (!m) continue;
      const num = Number(m[1]);
      const title = m[2].trim();
      const labeled = parseLabeled(s.body);
      const pitch = getLabel(labeled, 'Питч');
      const chanceText = getLabel(labeled, 'Шанс стрельнуть');
      const chance = (chanceText.match(/(\d+(?:[.,]\d+)?\s*\/\s*10)/) || [null, chanceText.replace(/\.$/, '')])[1] || '';
      const risks = getLabel(labeled, 'Сложность и риски');
      const soloM = risks.match(/^([A-Z](?:\s*\/\s*[A-Z])?)(?=[\s.,(]|$)/);
      const solo = soloM ? soloM[1].replace(/\s+/g, '') : '';
      const idea = {
        num, partNo, title, chance, solo, pitch,
        blocks: [
          { label: 'Питч', text: pitch, style: 'quote' },
          { label: 'Механика и цикл', text: getLabel(labeled, 'Механика') },
          { label: 'Каркас', text: getLabel(labeled, 'Каркас') },
          { label: 'Аудитория и настроение', text: getLabel(labeled, 'Аудитория') },
          { label: 'Крючок 0–1,5 с', text: getLabel(labeled, 'Крючок') },
          { label: 'Монетизация', text: getLabel(labeled, 'Монетизация') },
          { label: 'Сложность и риски', text: risks },
        ].filter((b) => b.text),
      };
      ideas.push(idea);
      part.ideas.push(idea);
    }
    parts.push(part);
  }

  // Топ-5 из top.md
  const top5 = [];
  for (const line of topMd.split(/\r?\n/)) {
    if (/^\|\s*\d+\s*\|/.test(line)) {
      const c = parseTableRow(line);
      if (/^\d+$/.test(c[0])) top5.push({ priority: Number(c[0]), idea: stripQuotes(c[1]), chance: c[2], solo: c[3], why: c[4] });
    }
  }
  top5.sort((a, b) => a.priority - b.priority);

  // Стратегия портфеля
  const strategySec = h1.find((s) => /^Стратегия портфеля/i.test(s.title));
  const strategyCards = [];
  if (strategySec) {
    const sub = splitByHeading(strategySec.body, [2]);
    const sec1 = sub.find((s) => /^1\./.test(s.title));
    const sec2 = sub.find((s) => /^2\./.test(s.title));
    const sec5 = sub.find((s) => /^5\./.test(s.title));
    const sec6 = sub.find((s) => /^6\./.test(s.title));
    if (sec1) {
      const blocks = bulletFields(sec1.body).map((f, i) => ({ label: f.label || undefined, text: f.text, labelColor: ACC_DARK[i % 4] }));
      const paras = sec1.body.split(/\n{2,}/).map((p) => p.trim()).filter((p) => p && p !== '---' && !/^[-*]\s/.test(p) && !p.startsWith('|') && !p.startsWith('#'));
      const concl = paras.length ? cleanMd(paras[paras.length - 1].replace(/\s*\n\s*/g, ' ')) : '';
      if (concl) blocks.push({ label: 'Практический вывод', text: concl, style: 'muted' });
      strategyCards.push({ id: 'strategy-engine', accent: ACC[0], kicker: 'Стратегия · 1', title: 'Один движок, три слоя', blocks });
    }
    if (sec2) {
      const waves = [];
      let note = '';
      for (const line of sec2.body.split(/\r?\n/)) {
        if (/^\|\s*\*\*\d/.test(line) || /^\|\s*\d/.test(line)) {
          const c = parseTableRow(line);
          waves.push({ wave: c[0], when: c[1], what: c[2], why: c[3] });
        } else if (line.trim() && !line.trim().startsWith('|') && !line.trim().startsWith('**Волна') && line.trim() !== '---' && !/^\*\*/.test(line.trim())) {
          note = cleanMd(line.trim());
        }
      }
      const blocks = [{ label: 'Волны релизов', text: waves.map((w) => `Волна ${w.wave} · ${w.when}\n${w.what}\n→ ${w.why}`).join('\n\n') }];
      if (note) blocks.push({ label: 'Ориентир', text: note, style: 'muted' });
      strategyCards.push({ id: 'strategy-waves', accent: ACC[1], kicker: 'Стратегия · 2', title: 'Волны релизов', blocks });
    }
    if (sec5) strategyCards.push({ id: 'strategy-gates', accent: ACC[2], kicker: 'Стратегия · 5', title: 'Ворота: когда масштабировать', blocks: [{ label: 'Ориентиры soft launch', text: formatBody(sec5.body) }] });
    if (sec6) strategyCards.push({ id: 'strategy-dont', accent: ACC[3], kicker: 'Стратегия · 6', title: 'Чего не делать', blocks: [{ label: 'Правила', text: formatBody(sec6.body) }] });
  }

  // Смелые идеи на вырост
  const boldSec = h1.find((s) => /^Смелые идеи/i.test(s.title));
  const boldCards = [];
  if (boldSec) {
    const subs = splitByHeading(boldSec.body, [2]).filter((s) => /^[A-C]\./.test(s.title));
    subs.forEach((s, i) => {
      const t = s.title;
      const dash = t.indexOf(' — ');
      const shortTitle = dash > 0 ? t.slice(0, dash).trim() : t.trim();
      const sub = dash > 0 ? t.slice(dash + 3).trim() : '';
      const labeled = parseLabeled(s.body);
      boldCards.push({
        id: 'bold-' + shortTitle[0].toLowerCase(),
        accent: ACC[i % 4],
        kicker: 'Смелая идея ' + shortTitle[0],
        title: shortTitle,
        blocks: [
          ...(sub ? [{ label: 'Направление', text: sub, style: 'muted' }] : []),
          { label: 'Суть', text: getLabel(labeled, 'Суть') || formatBody(s.body) },
          { label: 'Что переиспользуем', text: getLabel(labeled, 'Что переиспользуем') },
          { label: 'Почему смело', text: getLabel(labeled, 'Почему смело') },
          { label: 'Шанс', text: getLabel(labeled, 'Шанс') },
        ].filter((b) => b.text),
      });
    });
  }

  const intro = h1[0];
  const groups = [
    ...(top5.length ? [{
      id: 'top5',
      kicker: 'Фокус',
      title: 'Топ-5, с которых стоит начать',
      subtitle: 'Рекомендуемая очерёдность запуска из top.md: почему именно эти идеи и что делать первым.',
      columns: 5, cardW: 384, gap: 24, rowGap: 24,
      cards: top5.map((t, i) => ({
        id: 'top-' + t.priority,
        accent: ACC[i % 4],
        kicker: `#${t.priority} · соло ${t.solo}`,
        title: `«${t.idea}»`,
        stat: { value: t.chance, label: `шанс стрельнуть · соло ${t.solo}` },
        blocks: [{ label: 'Почему', text: t.why }],
        chips: ['top.md', `приоритет ${t.priority}`],
      })),
    }] : []),
    ...parts.map((p) => ({
      id: 'part-' + p.no,
      kicker: `Часть ${p.roman}`,
      title: p.title,
      subtitle: `${p.ideas.length} ${p.ideas.length === 1 ? 'идея' : p.ideas.length < 5 ? 'идеи' : 'идей'} · ${p.ideas.map((x) => `«${x.title.replace(/^«|»$/g, '')}»`).join(', ')}`,
      columns: 2, cardW: 984, gap: 48, rowGap: 48,
      cards: p.ideas.map((x, i) => ({
        id: 'idea-' + String(x.num).padStart(2, '0'),
        accent: ACC[i % 4],
        kicker: `Идея ${String(x.num).padStart(2, '0')} · часть ${p.roman}`,
        title: x.title.startsWith('«') ? x.title : `«${x.title}»`,
        stat: { value: x.chance, label: `шанс стрельнуть${x.solo ? ' · соло ' + x.solo : ''}` },
        blocks: x.blocks.filter((b) => b.text),
        palette: undefined,
        chips: [`README.md → идея ${x.num}`, `шанс ${x.chance}`, x.solo ? `сложность ${x.solo}` : null].filter(Boolean),
      })),
    })),
    ...(strategyCards.length ? [{
      id: 'strategy',
      kicker: 'Стратегия портфеля',
      title: 'Как не распылиться на 19 игр',
      subtitle: 'Один движок и три слоя, волны релизов, ворота для масштабирования и список того, чего не делать.',
      columns: 2, cardW: 984, gap: 48, rowGap: 48,
      cards: strategyCards,
    }] : []),
    ...(boldCards.length ? [{
      id: 'bold',
      kicker: 'На вырост',
      title: 'Смелые идеи',
      subtitle: 'Не часть топ-5 и не рекомендация к немедленной разработке — направления на случай, если портфель уже приносит аудиторию и деньги.',
      columns: 3, cardW: 640, gap: 48, rowGap: 56,
      cards: boldCards,
    }] : []),
  ];

  return {
    id: 'ideas',
    defaultPageName: '05 · Идеи игр · 19',
    pageW: 2256,
    header: {
      kicker: 'Пополам · лаборатория · 05',
      title: '19 идей на каркасе «Пополам»',
      lede: 'Девятнадцать самостоятельных концептов в четырёх частях: новые правила разреза, миры и тактильность, аркада и мета, эксперимент. У каждой идеи — питч, механика, каркас, аудитория, крючок, монетизация, риски и шанс стрельнуть.',
      meta: [
        { value: '19', label: 'идей' },
        { value: '4 части', label: 'новые правила · миры · аркада · эксперимент' },
        { value: 'топ-5', label: 'рекомендуемая очерёдность' },
        { value: 'PopolamGameIdeas', label: 'источник: README.md + top.md' },
      ],
    },
    heroes: [],
    groups,
    footer: { left: 'Пополам — лаборатория · 05 · Идеи игр · источник: PopolamGameIdeas/README.md + top.md' },
  };
}

// ───────────────────────── Универсальный адаптер для новых папок ─────────────────────────

export async function genericAdapter(folder, ctx) {
  const base = path.basename(path.resolve(folder));
  const readmePath = path.join(folder, 'README.md');
  const readme = fs.existsSync(readmePath) ? readUtf8(readmePath) : '';
  const h1 = readme ? splitByHeading(readme, [1])[0] : null;
  const titleRaw = h1 ? cleanMd(h1.title) : base;
  const photos = listPngs(folder);
  const overviewName = photos.find((f) => /^overview/i.test(f)) || null;
  const heroes = [];
  if (overviewName) {
    const im = ctx.addImage(path.join(folder, overviewName));
    heroes.push({ ...im, displayW: Math.min(2016, Math.max(1200, Math.round(im.w * 0.75))), caption: `Обзорный лист · ${overviewName} · ${im.w}×${im.h}` });
  }
  const postersDir = path.join(folder, 'posters');
  const posterFiles = listPngs(postersDir);

  // Секции README для сопоставления с файлами PNG: «**Файлы:** `name.png`» или заголовок с названием файла.
  const h2 = readme ? splitByHeading(readme, [2, 3]) : [];
  const sectionsByFile = {};
  for (const sec of h2) {
    const mentioned = [...sec.body.matchAll(/([A-Za-z0-9_.-]+\.png)/g)].map((m) => m[1]);
    const headingFiles = [...sec.title.matchAll(/([A-Za-z0-9_.-]+\.png)/g)].map((m) => m[1]);
    for (const f of [...new Set([...mentioned, ...headingFiles])]) {
      if (!sectionsByFile[f]) sectionsByFile[f] = sec;
    }
  }

  function cardFromPng(file, dir, i) {
    const rel = toPosix(path.relative(folder, path.join(dir, file)));
    const stem = file.replace(/\.png$/i, '');
    const sec = sectionsByFile[file] || (h2.find((s) => { const st = stripQuotes(cleanMd(s.title)).toLowerCase(); return st && (stem.toLowerCase().includes(st) || st.includes(stem.toLowerCase())); })) || null;
    let title = stem;
    if (sec) {
      const tm = cleanMd(sec.title).match(/^\d+\.\s*(.+)$/);
      title = tm ? tm[1] : cleanMd(sec.title);
    }
    let text = '';
    if (sec) {
      const labeled = parseLabeled(sec.body);
      const first = labeled.find((x) => /^(Суть|Идея|Питч)/i.test(x.label));
      text = first ? first.text : (formatBody(sec.body.split(/\n{2,}/).filter((p) => !p.trim().startsWith('|') && !p.trim().startsWith('```')).slice(0, 2).join('\n\n')));
    }
    if (text.length > 900) text = text.slice(0, 890).replace(/\s+\S*$/, '') + '…';
    const blocks = text ? [{ label: 'Описание', text }] : [{ text: 'Описание не найдено в README — откройте исходную папку.', style: 'muted' }];
    return {
      id: `new-${stem.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '-').replace(/^-+|-+$/g, '')}`,
      accent: ACC[i % 4],
      kicker: `Новый материал · ${rel}`,
      title,
      image: ctx.addImage(path.join(dir, file)),
      blocks,
      chips: [rel],
    };
  }

  const cardFiles = photos.filter((f) => f !== overviewName);
  const groups = [];
  if (cardFiles.length) {
    const many = cardFiles.length > 5;
    groups.push({
      id: 'new-cards',
      kicker: 'Новые материалы',
      title: titleRaw,
      subtitle: readme ? firstParagraphs((h1 ? h1.body : readme), 1)[0] || '' : '',
      columns: many ? 3 : Math.min(2, cardFiles.length), cardW: many ? 640 : 984, gap: many ? 48 : 24, rowGap: 48,
      cards: cardFiles.map((f, i) => cardFromPng(f, folder, i)),
    });
  }
  if (posterFiles.length) {
    groups.push({
      id: 'new-posters',
      kicker: 'Постеры',
      title: 'Постеры из папки posters/',
      columns: Math.min(3, posterFiles.length), cardW: 640, gap: 48, rowGap: 48,
      cards: posterFiles.map((f, i) => cardFromPng(f, postersDir, i + 10)),
    });
  }
  if (!groups.length) {
    groups.push({
      id: 'new-empty',
      kicker: 'Пусто',
      title: titleRaw,
      columns: 1, cardW: 2016, gap: 0, rowGap: 0,
      cards: [{ id: 'empty', accent: '#1A2030', title: 'В папке не найдено PNG', blocks: [{ label: 'Что делать', text: 'Положите в папку PNG-экраны или обзорный лист overview.png и при необходимости README.md — затем повторите /figma-sync.' }] }],
    });
  }
  return {
    id: 'new-' + base.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    defaultPageName: titleRaw.replace(/^«|»$/g, ''),
    pageW: 2256,
    header: {
      kicker: 'Пополам · лаборатория · новое',
      title: titleRaw.length > 46 ? titleRaw.slice(0, 44) + '…' : titleRaw,
      lede: (readme && firstParagraphs((h1 ? h1.body : readme), 1)[0]) || 'Новые материалы, добавленные в лабораторию.',
      meta: [
        { value: String(cardFiles.length + posterFiles.length), label: 'изображений' },
        { value: base, label: 'исходная папка' },
      ],
    },
    heroes,
    groups,
    footer: { left: `Пополам — лаборатория · новый раздел · источник: ${base}` },
  };
}
