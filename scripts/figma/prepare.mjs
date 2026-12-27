#!/usr/bin/env node
// prepare.mjs — сканирует исходные папки, собирает section-spec и готовые use_figma-скрипты в .state/.
// Figma здесь не вызывается: скрипт работает офлайн и идемпотентно.
//
// Раскладка файла «Пополам — лаборатория» (лимит Figma Starter — 3 страницы на файл):
//   • 00 · Обзор                    — страница-хаб (config.pages.hub)
//   • Лаборатория · материалы       — страница с секциями 01–05 + новые секции (config.pages.lab)
//   • 06 · Как пополнять            — страница-инструкция (config.pages.howto)
//
// Команды:
//   node prepare.mjs init                     — план для стартовых страниц и секций; загруженное пропускается
//   node prepare.mjs add <папка> [<папка>…]   — новые папки → новые секции «07 · …», «08 · …» на странице «Лаборатория · материалы»
//   node prepare.mjs status                   — что загружено, что в очереди
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeImageRegistry, toPosix } from './lib/util.mjs';
import { splitPageOps } from './lib/builder.mjs';
import { designsAdapter, panelsAdapter, linesAdapter, killerAdapter, gameIdeasAdapter, genericAdapter } from './lib/sources.mjs';
import { buildHubSpec, buildHowtoSpec } from './lib/special.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const STATE_DIR = path.join(__dirname, '.state');
const SCRIPTS_DIR = path.join(STATE_DIR, 'scripts');
const PAGES_DIR = path.join(STATE_DIR, 'pages');
export const CONFIG_PATH = path.join(__dirname, 'config.json');
export const UPLOADED_PATH = path.join(STATE_DIR, 'uploaded.json');
export const MANIFEST_PATH = path.join(STATE_DIR, 'manifest.json');
export const PLAN_PATH = path.join(STATE_DIR, 'plan.json');
export const IMAGES_PATH = path.join(STATE_DIR, 'images.json');

const ADAPTERS = { designs: designsAdapter, panels: panelsAdapter, lines: linesAdapter, killer: killerAdapter, ideas: gameIdeasAdapter };

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}
export function loadConfig() { return readJson(CONFIG_PATH, {}); }
export function loadUploaded() { return readJson(UPLOADED_PATH, { fileKey: loadConfig().board?.fileKey, pages: {}, images: {} }); }

function detectAdapter(folder) {
  const base = path.basename(path.resolve(folder));
  if (/^PopolamDesigns\d*$/i.test(base)) return { key: 'designs', fn: designsAdapter };
  if (/^PopolamPanelVariants\d*$/i.test(base)) return { key: 'panels', fn: panelsAdapter };
  if (/^PopolamLineVariants\d*$/i.test(base)) return { key: 'lines', fn: linesAdapter };
  if (/^PopolamKillerIdeas\d*$/i.test(base)) return { key: 'killer', fn: killerAdapter };
  if (/^PopolamGameIdeas\d*$/i.test(base)) return { key: 'ideas', fn: gameIdeasAdapter };
  return { key: 'generic', fn: genericAdapter };
}

function initDirs() {
  for (const d of [STATE_DIR, SCRIPTS_DIR, PAGES_DIR]) fs.mkdirSync(d, { recursive: true });
}

function mergeImages(registry) {
  const all = { ...readJson(IMAGES_PATH, {}), ...registry.images };
  writeJson(IMAGES_PATH, all);
  return all;
}

function nextNumber(lists) {
  let max = -1;
  for (const list of lists) {
    for (const s of list || []) {
      const m = String(s || '').match(/^(\d+)\s*·/);
      if (m) max = Math.max(max, Number(m[1]));
    }
  }
  return max + 1;
}

function normalizeTitle(s) {
  return String(s || '').replace(/^\d+\s*·\s*/, '').replace(/^«|»$/g, '').trim() || 'Новый раздел';
}

/** Пишет скрипты страницы/секции в .state/scripts и возвращает запись для manifest.pages[]. */
function materializePage(idx, spec, meta) {
  const scripts = [];
  const { steps } = splitPageOps(spec);
  const opCounts = {};
  steps.forEach((st) => {
    opCounts[st.op] = (opCounts[st.op] || 0) + 1;
    const total = steps.filter((s) => s.op === st.op).length;
    const opName = st.op + (total > 1 ? '-' + opCounts[st.op] : '');
    const file = `${String(idx).padStart(2, '0')}-${spec.id}-${opName}.js`;
    fs.writeFileSync(path.join(SCRIPTS_DIR, file), st.code, 'utf8');
    scripts.push({ file, op: st.op, bytes: st.bytes, description: st.description });
  });
  writeJson(path.join(PAGES_DIR, `${spec.id}.json`), spec);
  return {
    id: spec.id,
    pageKey: meta.pageKey || 'lab',
    pageId: spec.pageId || meta.pageId || null,
    pageName: spec.pageName || meta.pageName || null,
    sectionName: spec.mode === 'section' ? (spec.sectionName || null) : null,
    sourceFolder: meta.folder || null,
    adapter: meta.adapter || null,
    done: false,
    scripts,
  };
}

function rebuildPlan(manifest, uploaded) {
  const steps = [];
  for (const pg of manifest.pages) {
    if (uploaded.pages?.[pg.id]?.done) continue;
    for (const sc of pg.scripts) steps.push({ pageId: pg.id, pageName: pg.pageName, sectionName: pg.sectionName || null, script: sc.file, op: sc.op, bytes: sc.bytes, description: sc.description });
  }
  const plan = { generatedAt: new Date().toISOString(), board: manifest.board, steps };
  writeJson(PLAN_PATH, plan);
  return plan;
}

function printPlan(manifest, uploaded) {
  const plan = readJson(PLAN_PATH, { steps: [] });
  console.log(`Доска: ${manifest.board.fileName} · ${manifest.board.fileUrl}`);
  console.log('Страницы и секции:');
  for (const pg of manifest.pages) {
    const st = uploaded.pages?.[pg.id];
    const mark = st?.done ? '✓ загружено' : st?.sectionId || st?.frameId ? '… начато' : '• в очереди';
    const label = pg.sectionName ? `  § ${pg.sectionName} (стр. «${pg.pageName}»)` : `  ${pg.pageName}`;
    console.log(`${label.padEnd(58)} ${mark.padEnd(14)} шагов: ${pg.scripts.length}${st?.sectionId ? ' · sectionId ' + st.sectionId : ''}${pg.pageKey !== 'lab' && st?.pageId ? ' · pageId ' + st.pageId : ''}`);
  }
  console.log(`Шагов в plan.json: ${plan.steps.length}`);
  for (const s of plan.steps) console.log(`  - [${s.pageId}] ${s.script} — ${s.description} (${s.bytes} Б)`);
}

async function cmdInit() {
  initDirs();
  const cfg = loadConfig();
  const uploaded = loadUploaded();
  const manifestOld = readJson(MANIFEST_PATH, { pages: [] });
  const reg = makeImageRegistry(cfg.sourcesRoot || 'C:/Users/artem');
  const ctx = { addImage: reg.add };
  const pagesCfg = cfg.pages || {};
  const lab = {
    pageId: uploaded.pages?.designs?.pageId || pagesCfg.lab?.pageId || '6:2',
    pageName: pagesCfg.lab?.pageName || 'Лаборатория · материалы',
  };

  const entries = [];

  // 00 · Обзор
  const hub = buildHubSpec(cfg, ctx);
  hub.pageId = uploaded.pages?.hub?.pageId || pagesCfg.hub?.pageId || cfg.initialPageId;
  hub.pageName = uploaded.pages?.hub?.pageName || pagesCfg.hub?.pageName || '00 · Обзор';
  hub.clearPage = true;
  entries.push({ id: 'hub', spec: hub, adapter: 'hub', folder: null, pageKey: 'hub', pageId: hub.pageId, pageName: hub.pageName });

  // Секции 01–05 на странице «Лаборатория · материалы»
  for (const key of ['designs', 'panels', 'lines', 'killer', 'ideas']) {
    const folder = cfg.folders?.[key];
    if (!folder) continue;
    const spec = await ADAPTERS[key](folder, ctx);
    const sec = cfg.labSections?.[key] || {};
    const prev = manifestOld.pages?.find((p) => p.id === key);
    const st = uploaded.pages?.[key];
    const sectionName = st?.sectionName || prev?.sectionName || sec.sectionName || spec.defaultPageName;
    Object.assign(spec, {
      id: key, pageId: lab.pageId, pageName: lab.pageName, mode: 'section', sectionName,
      frameName: 'BOARD::' + key,
      position: { x: sec.x ?? 0, y: sec.y ?? 0 },
    });
    if (sec.clearPage) spec.clearPage = true;
    entries.push({ id: key, spec, adapter: key, folder, pageKey: 'lab', pageId: lab.pageId, pageName: lab.pageName });
  }

  // 06 · Как пополнять
  const howto = buildHowtoSpec(cfg);
  howto.pageId = uploaded.pages?.howto?.pageId || pagesCfg.howto?.pageId;
  howto.pageName = uploaded.pages?.howto?.pageName || pagesCfg.howto?.pageName || howto.defaultPageName;
  howto.clearPage = true;
  entries.push({ id: 'howto', spec: howto, adapter: 'howto', folder: null, pageKey: 'howto', pageId: howto.pageId, pageName: howto.pageName });

  const pages = [];
  for (const e of entries) {
    const st = uploaded.pages?.[e.id];
    if (st?.done) {
      const prev = manifestOld.pages?.find((p) => p.id === e.id);
      pages.push({
        id: e.id, pageKey: e.pageKey, pageId: st.pageId || prev?.pageId || e.pageId,
        pageName: prev?.pageName || e.pageName, sectionName: e.spec.mode === 'section' ? (st.sectionName || prev?.sectionName || e.spec.sectionName) : null,
        sourceFolder: prev?.sourceFolder || e.folder || null, adapter: e.adapter, done: true, scripts: [],
      });
      continue;
    }
    const rec = materializePage(pages.length, e.spec, e);
    pages.push(rec);
  }
  // Ранее добавленные секции (через add): сохраняем; незавершённые — перегенерируем скрипты
  const others = (manifestOld.pages || []).filter((p) => !entries.some((e) => e.id === p.id));
  let n = pages.length;
  for (const p of others) {
    const st = uploaded.pages?.[p.id];
    if (st?.done) { pages.push({ ...p, done: true, scripts: [] }); n += 1; continue; }
    const spec = readJson(path.join(PAGES_DIR, `${p.id}.json`), null);
    if (!spec) { pages.push(p); n += 1; continue; }
    const rec = materializePage(n, spec, { pageKey: 'lab', adapter: p.adapter, folder: p.sourceFolder, pageId: spec.pageId || lab.pageId, pageName: spec.pageName || lab.pageName });
    pages.push(rec); n += 1;
  }

  const manifest = { generatedAt: new Date().toISOString(), board: cfg.board, pages };
  writeJson(MANIFEST_PATH, manifest);
  mergeImages(reg);
  const uploadedNow = loadUploaded();
  rebuildPlan(manifest, uploadedNow);
  printPlan(manifest, uploadedNow);
}

async function cmdAdd(folders, opts = {}) {
  initDirs();
  const cfg = loadConfig();
  let uploaded = loadUploaded();
  let manifest = readJson(MANIFEST_PATH, null);
  if (!manifest || !manifest.pages?.length) { await cmdInit(); manifest = readJson(MANIFEST_PATH, { board: cfg.board, pages: [] }); uploaded = loadUploaded(); }
  const reg = makeImageRegistry(cfg.sourcesRoot || 'C:/Users/artem');
  const ctx = { addImage: reg.add };
  const pagesCfg = cfg.pages || {};
  const lab = {
    pageId: uploaded.pages?.designs?.pageId || pagesCfg.lab?.pageId || '6:2',
    pageName: pagesCfg.lab?.pageName || 'Лаборатория · материалы',
  };
  // новая секция встаёт под всеми уже загруженными секциями
  let bottom = 0;
  for (const sec of Object.values(cfg.labSections || {})) bottom = Math.max(bottom, sec.y || 0);
  for (const st of Object.values(uploaded.pages || {})) {
    if (typeof st.sectionY === 'number' && typeof st.sectionHeight === 'number') bottom = Math.max(bottom, st.sectionY + st.sectionHeight);
  }
  const baseGap = bottom > 0 ? 600 : 0;
  let nextY = bottom > 0 ? bottom + baseGap : 0;

  for (const folderArg of folders) {
    const folder = path.resolve(folderArg);
    if (!fs.existsSync(folder)) { console.error('Папка не найдена: ' + folder); process.exitCode = 1; continue; }
    const { key, fn } = detectAdapter(folder);
    const spec = await fn(folder, ctx);
    let id = spec.id;
    let dup = 2;
    while (manifest.pages.some((p) => p.id === id) || uploaded.pages?.[id]) { id = `${spec.id}-${dup}`; dup += 1; }
    const allNames = [
      ...manifest.pages.flatMap((p) => [p.sectionName, p.pageName]),
      ...Object.values(uploaded.pages || {}).flatMap((p) => [p.sectionName, p.pageName]),
    ];
    const num = nextNumber([allNames]);
    const title = normalizeTitle(opts.title || spec.defaultPageName || spec.header?.title || path.basename(folder));
    const sectionName = `${String(num).padStart(2, '0')} · ${title}`;
    const finalSpec = {
      ...spec, id, pageId: lab.pageId, pageName: lab.pageName, mode: 'section', sectionName, frameName: 'BOARD::' + id,
      position: { x: 0, y: nextY },
    };
    finalSpec.header = { ...(finalSpec.header || {}), kicker: `Пополам · лаборатория · ${String(num).padStart(2, '0')} · новое` };
    const rec = materializePage(manifest.pages.length, finalSpec, { adapter: key, folder: toPosix(folder), pageKey: 'lab', pageId: lab.pageId, pageName: lab.pageName });
    manifest.pages.push(rec);
    nextY += 16000; // резерв под следующую секцию, если в одной команде несколько папок
    console.log(`+ секция «${sectionName}» (id: ${id}, адаптер: ${key}) на странице «${lab.pageName}» — шагов: ${rec.scripts.length}`);
  }
  manifest.generatedAt = new Date().toISOString();
  manifest.board = cfg.board;
  writeJson(MANIFEST_PATH, manifest);
  mergeImages(reg);
  rebuildPlan(manifest, uploaded);
  printPlan(manifest, uploaded);
}

const args = process.argv.slice(2);
const cmd = args[0];
if (cmd === 'init') {
  await cmdInit();
} else if (cmd === 'add') {
  const folders = args.slice(1).filter((a) => !a.startsWith('--'));
  const ti = args.indexOf('--title');
  const title = ti >= 0 ? args[ti + 1] : null;
  if (!folders.length) { console.error('Укажите папку: node prepare.mjs add <папка> [--title "Название раздела"]'); process.exit(1); }
  await cmdAdd(folders, { title });
} else if (cmd === 'reset-plan') {
  const manifest = readJson(MANIFEST_PATH, null);
  if (!manifest) { console.error('manifest.json не найден — сначала выполните init'); process.exit(1); }
  rebuildPlan(manifest, loadUploaded());
  printPlan(manifest, loadUploaded());
} else {
  console.log('Использование:\n  node prepare.mjs init\n  node prepare.mjs add <папка> [<папка>…] [--title "…"]\n  node prepare.mjs reset-plan\n  node status.mjs — статус');
}
