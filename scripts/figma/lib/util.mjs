// Общие утилиты для скриптов Figma-доски: хеши, размеры PNG, разбор Markdown.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function sha1(data) {
  return crypto.createHash('sha1').update(data).digest('hex');
}

export function pngDims(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), kb: Math.round(b.length / 1024) };
}

export function toPosix(p) {
  return String(p).replace(/\\/g, '/');
}

/** Создаёт реестр изображений: hash → { hash, path, rel, w, h, kb }. */
export function makeImageRegistry(rootDir) {
  const images = {};
  function add(file) {
    const abs = path.resolve(file);
    if (!fs.existsSync(abs)) throw new Error('image not found: ' + abs);
    const buf = fs.readFileSync(abs);
    const hash = sha1(buf);
    const dims = pngDims(abs);
    if (!dims) throw new Error('not a PNG: ' + abs);
    const rel = toPosix(path.relative(rootDir, abs));
    images[hash] = { hash, path: abs, rel, w: dims.w, h: dims.h, kb: dims.kb };
    return { hash, w: dims.w, h: dims.h };
  }
  return { images, add };
}

// ---------- Markdown ----------

export function cleanMd(s) {
  return String(s)
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Превращает абзац(ы) Markdown в текст: списки → строки «• …», остальное — абзацами. */
export function formatBody(src) {
  const lines = String(src || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = [];
  let buf = [];
  const flush = () => {
    if (buf.length) { out.push(cleanMd(buf.join(' '))); buf = []; }
  };
  for (const l of lines) {
    if (/^[-*]\s+/.test(l)) { flush(); out.push('• ' + cleanMd(l.replace(/^[-*]\s+/, ''))); }
    else if (/^\d+[.)]\s+/.test(l)) { flush(); out.push(cleanMd(l)); }
    else if (l === '---') { /* пропускаем разделители */ }
    else buf.push(l);
  }
  flush();
  return out.filter(Boolean).join('\n');
}

/** Делит Markdown на секции по заголовкам указанных уровней. */
export function splitByHeading(text, levels = [2]) {
  const set = new Set(levels);
  const out = [];
  let cur = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    if (m && set.has(m[1].length)) {
      cur = { level: m[1].length, title: m[2], lines: [] };
      out.push(cur);
      continue;
    }
    if (cur) cur.lines.push(line);
  }
  return out.map((s) => ({ level: s.level, title: s.title, body: s.lines.join('\n') }));
}

/** Разбирает абзацы вида «**Label.** текст» (с возможными списками внутри). */
export function parseLabeled(body) {
  const out = [];
  let cur = null;
  for (const raw of String(body || '').split(/\n{2,}/)) {
    const p = raw.trim();
    if (!p || p === '---') continue;
    const m = p.match(/^\*\*([^*]{1,79}?)(?:\.|:)\*\*\s*([\s\S]*)$/);
    if (m) {
      const label = m[1].trim();
      cur = { label, parts: m[2] ? [m[2]] : [] };
      out.push(cur);
    } else if (cur) {
      cur.parts.push(p);
    }
  }
  return out.map((x) => ({ label: x.label, text: formatBody(x.parts.join('\n\n')) }));
}

export function getLabel(labeled, prefix) {
  const hit = labeled.find((x) => x.label.toLowerCase().startsWith(prefix.toLowerCase()));
  return hit ? hit.text : '';
}

export function stripQuotes(s) {
  return String(s || '').replace(/[«»"]/g, '').trim();
}

export function parseTableRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => cleanMd(c.trim()));
}

export function readUtf8(file) {
  return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

/** Естественная сортировка по имени. */
export function naturalSort(a, b) {
  return String(a).localeCompare(String(b), 'ru', { numeric: true, sensitivity: 'base' });
}

export function listPngs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)).sort(naturalSort);
}

export function todayRu() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}
