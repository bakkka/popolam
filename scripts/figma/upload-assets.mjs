#!/usr/bin/env node
// upload-assets.mjs — заливает PNG по одноразовым submitUrl, которые возвращает Figma MCP upload_assets.
//
// Как пользоваться (агент или человек):
//   1) Вызовите MCP-инструмент upload_assets({ fileKey, currentPageId, count, nodeIds }) — он вернёт uploads[].submitUrl.
//   2) Сопоставьте каждый submitUrl с файлом/хешем и сохраните mapping.json:
//        { "items": [ { "hash": "<sha1 из manifest>", "submitUrl": "https://mcp.figma.com/mcp/upload/…/submit?…" },
//                     { "file": "C:/Users/artem/PopolamX/foo.png", "submitUrl": "…" } ] }
//      (порядок items должен совпадать с порядком nodeIds в вызове upload_assets)
//   3) node upload-assets.mjs mapping.json
//
// Импортируемая функция: uploadItems(items, images) → [{ file, ok, status, body }].
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const IMAGES_PATH = path.join(__dirname, '.state', 'images.json');

function loadImages() {
  try { return JSON.parse(fs.readFileSync(IMAGES_PATH, 'utf8').replace(/^\uFEFF/, '')); } catch { return {}; }
}

function mimeFor(file) {
  if (/\.jpe?g$/i.test(file)) return 'image/jpeg';
  if (/\.webp$/i.test(file)) return 'image/webp';
  if (/\.svg$/i.test(file)) return 'image/svg+xml';
  if (/\.gif$/i.test(file)) return 'image/gif';
  return 'image/png';
}

export async function uploadItems(items, images) {
  const reg = images || loadImages();
  const results = [];
  for (const item of items || []) {
    try {
      let file = item.file;
      if (!file && item.hash) {
        const info = reg[item.hash];
        if (!info) throw new Error('хеш не найден в .state/images.json: ' + item.hash);
        file = info.path;
      }
      if (!file || !fs.existsSync(file)) throw new Error('файл не найден: ' + file);
      if (!item.submitUrl) throw new Error('submitUrl не указан');
      const bytes = fs.readFileSync(file);
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: item.mime || mimeFor(file) }), path.basename(file));
      const r = await fetch(item.submitUrl, { method: 'POST', body: form });
      const text = (await r.text()).slice(0, 600);
      let parsed = null;
      try { parsed = JSON.parse(text); } catch { /* not json */ }
      results.push({ file: path.basename(file), hash: item.hash || null, ok: r.ok, status: r.status, imageHash: parsed?.imageHash || null, placedOnNodeId: parsed?.placedOnNodeId || null, body: r.ok ? undefined : text });
    } catch (e) {
      results.push({ file: item.file ? path.basename(item.file) : null, hash: item.hash || null, ok: false, error: String((e && e.message) || e) });
    }
  }
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.error('Использование: node upload-assets.mjs <mapping.json>'); process.exit(1); }
  const data = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8').replace(/^\uFEFF/, ''));
  const items = Array.isArray(data) ? data : data.items;
  if (!Array.isArray(items) || !items.length) { console.error('В mapping.json нет items[]'); process.exit(1); }
  const results = await uploadItems(items);
  const ok = results.filter((r) => r.ok).length;
  for (const r of results) {
    console.log(`${r.ok ? '✓' : '✗'} ${r.file || r.hash || '?'}${r.ok ? ` → imageHash ${r.imageHash || '?'} · node ${r.placedOnNodeId || '?'}` : ` — ${r.error || r.body || r.status}`}`);
  }
  console.log(`Итого: ${ok} из ${results.length} загружено.`);
  if (ok !== results.length) process.exitCode = 1;
}
