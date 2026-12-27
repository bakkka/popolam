#!/usr/bin/env node
// record.mjs — записывает результаты выполнения шагов (pageId, frameId, nodeId изображений, done) в .state/uploaded.json.
// Использование: node record.mjs <result.json>, где result.json — объект или массив объектов:
//   { "page": "designs", "pageId": "0:5", "pageName": "01 · Дизайны · 10", "frameId": "1:2",
//     "images": [{ "hash": "<sha1>", "nodeId": "2:2", "ref": "card:style-01-clay:main" }], "done": true, "cards": 11 }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const STATE_DIR = path.join(__dirname, '.state');
export const UPLOADED_PATH = path.join(STATE_DIR, 'uploaded.json');
export const MANIFEST_PATH = path.join(STATE_DIR, 'manifest.json');
export const CONFIG_PATH = path.join(__dirname, 'config.json');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return fallback; }
}
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

/** Записывает один или несколько результатов. Возвращает обновлённое состояние. */
export function recordResult(input) {
  const list = Array.isArray(input) ? input : [input];
  const cfg = readJson(CONFIG_PATH, {});
  const uploaded = readJson(UPLOADED_PATH, { fileKey: cfg.board?.fileKey, pages: {}, images: {} });
  uploaded.pages = uploaded.pages || {};
  uploaded.images = uploaded.images || {};
  uploaded.fileKey = uploaded.fileKey || cfg.board?.fileKey;
  const now = new Date().toISOString();

  for (const res of list) {
    if (!res || !res.page) continue;
    const prev = uploaded.pages[res.page] || {};
    const pg = { ...prev, id: res.page };
    if (res.pageId) pg.pageId = res.pageId;
    if (res.pageName) pg.pageName = res.pageName;
    if (res.frameId) pg.frameId = res.frameId;
    if (res.sectionId) pg.sectionId = res.sectionId;
    if (res.sectionName) pg.sectionName = res.sectionName;
    if (res.sectionX !== undefined) pg.sectionX = res.sectionX;
    if (res.sectionY !== undefined) pg.sectionY = res.sectionY;
    if (res.sectionWidth !== undefined) pg.sectionWidth = res.sectionWidth;
    if (res.sectionHeight !== undefined) pg.sectionHeight = res.sectionHeight;
    if (res.cards !== undefined) pg.cards = res.cards;
    if (res.height) pg.height = res.height;
    if (res.width) pg.width = res.width;
    if (Array.isArray(res.groups)) pg.groups = res.groups;
    if (res.images && Array.isArray(res.images)) { /* refs сохраняются ниже */ }
    pg.lastUpdate = now;
    if (Array.isArray(res.images)) {
      for (const im of res.images) {
        if (!im || !im.hash || !im.nodeId) continue;
        uploaded.images[im.hash] = { page: res.page, ref: im.ref || null, nodeId: im.nodeId, uploadedAt: now };
      }
    }
    pg.imagesCount = Object.values(uploaded.images).filter((x) => x.page === res.page).length;
    if (res.done) { pg.done = true; pg.doneAt = now; }
    uploaded.pages[res.page] = pg;
  }
  uploaded.updatedAt = now;
  writeJson(UPLOADED_PATH, uploaded);

  // Синхронизируем manifest (pageId/done), чтобы status и plan были согласованы.
  const manifest = readJson(MANIFEST_PATH, null);
  if (manifest && Array.isArray(manifest.pages)) {
    for (const p of manifest.pages) {
      const st = uploaded.pages[p.id];
      if (st) { p.pageId = st.pageId || p.pageId; if (st.pageName) p.pageName = st.pageName; if (st.done) p.done = true; }
    }
    writeJson(MANIFEST_PATH, manifest);
  }
  return uploaded;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.error('Использование: node record.mjs <result.json>'); process.exit(1); }
  const data = readJson(path.resolve(file), null);
  if (!data) { console.error('Не удалось прочитать JSON: ' + file); process.exit(1); }
  const st = recordResult(data);
  console.log('Записано. Страницы:', Object.entries(st.pages).map(([k, v]) => `${k}${v.done ? '✓' : '…'}(${v.pageId || '—'})`).join(', '));
  console.log('Изображений в состоянии:', Object.keys(st.images).length);
}
