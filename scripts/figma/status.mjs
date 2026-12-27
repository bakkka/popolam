#!/usr/bin/env node
// status.mjs — краткий статус доски «Пополам — лаборатория»: страницы, секции, шаги, загруженные изображения.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const state = (f) => path.join(__dirname, '.state', f);
const readJson = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return fb; } };

const cfg = readJson(path.join(__dirname, 'config.json'), {});
const manifest = readJson(state('manifest.json'), { board: cfg.board, pages: [] });
const uploaded = readJson(state('uploaded.json'), { pages: {}, images: {} });
const plan = readJson(state('plan.json'), { steps: [] });

console.log(`Доска: ${cfg.board?.fileName || '—'} · ${cfg.board?.fileUrl || '—'} · fileKey ${cfg.board?.fileKey || '—'}`);
if (!manifest.pages?.length) {
  console.log('План ещё не готов. Запустите: node scripts/figma/prepare.mjs init');
  process.exit(0);
}
console.log('');
console.log('Страницы и секции:');
for (const pg of manifest.pages) {
  const st = uploaded.pages?.[pg.id] || {};
  const mark = st.done ? '✓' : (st.sectionId || st.frameId) ? '…' : '•';
  const label = pg.sectionName ? `§ ${pg.sectionName}` : pg.pageName;
  const where = st.pageId ? `pageId=${st.pageId}` : '—';
  console.log(`  ${mark} ${String(label).padEnd(44)} ${where.padEnd(12)} sectionId=${String(st.sectionId || '—').padEnd(7)} карточек=${String(st.cards ?? '—').padEnd(4)} изображений=${st.imagesCount ?? '—'}`);
}
const hashes = Object.keys(uploaded.images || {});
console.log('');
console.log(`Изображений загружено (уникальных хешей): ${hashes.length}`);
console.log(`Шагов в очереди: ${plan.steps?.length || 0}`);
for (const s of plan.steps || []) console.log(`  • [${s.pageId}] ${s.script} — ${s.description}`);
if (!plan.steps?.length) console.log('  (пусто — всё загружено)');
