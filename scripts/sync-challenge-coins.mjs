/**
 * Синхронизация наград за задания/испытания из каталога PopolamTasks в монетную систему «Пополам».
 *
 * Использование:
 *   node scripts/sync-challenge-coins.mjs [путь-к-challenges.json] [--dry-run]
 *
 * По умолчанию читает C:\Users\artem\PopolamTasks\challenges.json (соседняя папка репозитория)
 * и обновляет секцию challenges.rewards в src/game/coin-rules.json. Каталог не изменяется.
 * Если файла ещё нет — скрипт ничего не меняет и завершается с кодом 0.
 *
 * Правила (согласованы с PopolamEconomy/COORDINATION.md и economy.json):
 *  - разовые задания (recurrence: "once"): награда = coinValueSuggestion из каталога как есть;
 *    если поля нет — прежнее значение из rewards или tierDefaults по tier/difficulty;
 *  - повторяемые (daily/weekly/monthly/seasonal): repeatableIdOverrides[id] → repeatableOverrides[recurrence]
 *    (daily 15, weekly 40, monthly 80, seasonal 50) → coinValueSuggestion → tierDefaults.
 * Ключи периодов (rhythm_daily_three@2026-12-28) в реестре не хранятся: в рантайме награда
 * резолвится по базовому id до "@", а фиксируется в progress.challengeRewards[key].
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RULES_PATH = path.resolve(ROOT, 'src/game/coin-rules.json');
const UI_REWARDS_PATH = path.resolve(ROOT, 'src/data/challenge-rewards.json');
const DEFAULT_CATALOG = path.resolve(ROOT, 'src/data/challenges.json');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const catalogArg = args.find((a) => !a.startsWith('--'));
const catalogPath = catalogArg ? path.resolve(process.cwd(), catalogArg) : DEFAULT_CATALOG;

const FALLBACK_TIERS = { easy: 15, medium: 30, hard: 50, epic: 80, default: 20 };
const FALLBACK_REPEATABLE = { daily: 15, weekly: 40, monthly: 80, seasonal: 50 };
const UNSAFE_IDS = new Set(['__proto__', 'prototype', 'constructor']);

function positiveInt(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.floor(value);
  if (typeof value === 'string') {
    const match = value.replace(/\u00a0/g, ' ').match(/\d[\d\s]*/);
    if (match) {
      const parsed = Number.parseInt(match[0].replace(/\s+/g, ''), 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return undefined;
}

function normalizeTier(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 1) return 'easy';
    if (raw <= 2) return 'medium';
    if (raw <= 3) return 'hard';
    return 'epic';
  }
  if (typeof raw !== 'string') return 'default';
  const value = raw.trim().toLowerCase();
  if (!value) return 'default';
  if (/(^|\b)(easy|light|simple|beginner|novice|лёгк|легк|новичок|низк|1)/.test(value)) return 'easy';
  if (/(^|\b)(medium|normal|middle|confident|уверен|средн|2)/.test(value)) return 'medium';
  if (/(^|\b)(hard|complex|experienced|опытн|сложн|высок|3)/.test(value)) return 'hard';
  if (/(^|\b)(epic|expert|master|legend|легенд|мастер|эксперт|очень|4|5)/.test(value)) return 'epic';
  return 'default';
}

function normalizeRecurrence(raw) {
  if (typeof raw !== 'string') return 'once';
  const value = raw.trim().toLowerCase();
  if (!value || value === 'once' || value === 'single' || value === 'one-time') return 'once';
  if (value === 'daily' || value === 'weekly' || value === 'monthly' || value === 'seasonal') return value;
  return 'other';
}

/** Достаёт список заданий из каталога произвольной разумной формы (массив, {challenges:[...]}, карта id→запись). */
function extractEntries(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const key of ['challenges', 'tasks', 'items', 'list', 'catalog']) {
    const value = data[key];
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') {
      return Object.entries(value).map(([id, entry]) =>
        entry && typeof entry === 'object' ? { id, ...entry } : { id },
      );
    }
  }
  return [];
}

if (!fs.existsSync(catalogPath)) {
  console.log(`Каталог заданий ещё не готов: ${catalogPath}`);
  console.log('coin-rules.json не изменён. Запустите скрипт позже, когда появится challenges.json.');
  process.exit(0);
}

const rules = JSON.parse(fs.readFileSync(RULES_PATH, 'utf8'));
rules.challenges ??= {};
rules.challenges.tierDefaults ??= { ...FALLBACK_TIERS };
rules.challenges.repeatableOverrides ??= { ...FALLBACK_REPEATABLE };
rules.challenges.repeatableIdOverrides ??= {};
rules.challenges.rewards ??= {};

const tiers = rules.challenges.tierDefaults;
const repeatableOverrides = rules.challenges.repeatableOverrides;
const repeatableIdOverrides = rules.challenges.repeatableIdOverrides;
const prevRewards = rules.challenges.rewards;

let raw;
try {
  raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
} catch (error) {
  console.error(`Не удалось разобрать ${catalogPath}: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const entries = extractEntries(raw);
const rewards = {};
const seen = new Set();
const stats = { once: 0, repeatable: 0, byTier: 0, skipped: 0 };
const warnings = [];
let onceTotal = 0;
let repeatableTotal = 0;

for (const entry of entries) {
  if (!entry || typeof entry !== 'object') continue;
  const idRaw = entry.id ?? entry.key ?? entry.code;
  if (idRaw === undefined || idRaw === null || String(idRaw).trim() === '') continue;
  const id = String(idRaw).trim();
  if (UNSAFE_IDS.has(id) || id.length > 128) {
    warnings.push(`пропущен недопустимый id: ${id}`);
    stats.skipped++;
    continue;
  }
  if (seen.has(id)) {
    warnings.push(`дубликат id: ${id}`);
    stats.skipped++;
    continue;
  }
  seen.add(id);
  const rec = normalizeRecurrence(entry.recurrence ?? entry.schedule ?? entry.period);
  let coins;
  if (rec !== 'once') {
    coins =
      positiveInt(repeatableIdOverrides[id]) ??
      (rec !== 'other' ? positiveInt(repeatableOverrides[rec]) : undefined) ??
      positiveInt(entry.coinValueSuggestion ?? entry.coinValue ?? entry.coins) ??
      positiveInt(prevRewards[id]) ??
      positiveInt(tiers.default) ??
      20;
    stats.repeatable++;
    repeatableTotal += coins;
  } else {
    coins = positiveInt(entry.coinValueSuggestion ?? entry.coinValue ?? entry.coins ?? entry.reward);
    if (coins === undefined) {
      const tier = normalizeTier(entry.tier ?? entry.difficulty ?? entry.complexity);
      coins = positiveInt(prevRewards[id]) ?? positiveInt(tiers[tier]) ?? positiveInt(tiers.default) ?? 20;
      stats.byTier++;
      warnings.push(`${id}: нет coinValueSuggestion, взято ${coins} (tier:${tier})`);
    }
    stats.once++;
    onceTotal += coins;
  }
  rewards[id] = coins;
}

for (const [id, coins] of Object.entries(prevRewards)) {
  if (!seen.has(id)) {
    rewards[id] = coins;
    warnings.push(`${id}: сохранено прежнее значение ${coins} (нет в каталоге)`);
  }
}

const sortedRewards = Object.fromEntries(Object.entries(rewards).sort(([a], [b]) => a.localeCompare(b)));
rules.challenges.rewards = sortedRewards;
rules.challenges.syncedFrom = path.basename(catalogPath);
rules.challenges.syncedAt = new Date().toISOString();

console.log(`Заданий в каталоге: ${entries.length}; в реестре: ${Object.keys(sortedRewards).length}`);
console.log(`Разовых: ${stats.once} (сумма ${onceTotal}); повторяемых: ${stats.repeatable} (сумма за период ${repeatableTotal})`);
if (stats.byTier) console.log(`Без coinValueSuggestion (взято по tier): ${stats.byTier}`);
for (const warning of warnings) console.log('  ! ' + warning);

if (dryRun) {
  console.log('--dry-run: coin-rules.json не записан.');
} else {
  fs.writeFileSync(RULES_PATH, JSON.stringify(rules, null, 2) + '\n', 'utf8');
  fs.writeFileSync(UI_REWARDS_PATH, JSON.stringify(sortedRewards, null, 2) + '\n', 'utf8');
  console.log(`Обновлён ${RULES_PATH}`);
  console.log(`Обновлён ${UI_REWARDS_PATH}`);
}
