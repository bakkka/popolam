import economyData from '../data/economy.json';
import { addCoins, getCoins, spendCoins } from './coins';
import { LINE_UNLOCKS, STYLE_UNLOCKS, getUnlockStats, isRuleMet } from './unlocks';
import type { DesignStyleId, LineStyleId } from './settings';
import type { Progress } from './types';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ItemKind = 'style' | 'line';

export interface EconomyItem {
  id: string;
  kind: ItemKind;
  name: string;
  rarity: Rarity | null;
  inChestPool: boolean;
  starter: boolean;
  unlock: { type: string; level?: number; count?: number };
}

export interface ChestRoll {
  id: string;
  weights: Record<Rarity, number>;
}

export interface ChestDef {
  id: string;
  name: string;
  shortName: string;
  tier: string;
  phase: 'mvp' | 'later';
  tagline: string;
  description: string;
  priceCoins: number;
  icon: string;
  accent: string;
  pool: { kinds: ItemKind[] };
  rolls: ChestRoll[];
  pity: { type: string; afterDuplicateChests: number; appliesToRoll: string };
  duplicateReward: string;
  disabledWhenPoolComplete: boolean;
}

export interface RarityDef {
  id: Rarity;
  name: string;
  namePlural: string;
  order: number;
  color: string;
  duplicateDust: number;
  craftDust: number;
}

export interface BundleDef {
  id: string;
  productId: string;
  name: string;
  tagline: string;
  priceUsd: number;
  priceRubApprox: number;
  type: string;
  phase: 'mvp' | 'later';
  minCompletedLevels: number;
  contents: {
    coins: number;
    stylePicks: number;
    linePicks: number;
    badges: string[];
    chests: string[];
  };
  description: string;
}

interface AdsRules {
  rewardCoins: number;
  dailyCap: number;
  cooldownSeconds: number;
  notWatchedCooldownSeconds: number;
  web: { enabled: boolean; behavior: string };
}

interface EconomyData {
  chests: ChestDef[];
  rarities: Record<Rarity, RarityDef>;
  collection: { items: EconomyItem[] };
  crafting: { costByRarity: Record<Rarity, number> };
  ads: AdsRules;
  bundles: BundleDef[];
}

export const ECONOMY_DATA = economyData as unknown as EconomyData;
export const CHESTS: ChestDef[] = ECONOMY_DATA.chests;
export const MVP_CHESTS: ChestDef[] = ECONOMY_DATA.chests.filter((chest) => chest.phase === 'mvp');
export const RARITIES = ECONOMY_DATA.rarities;
export const ITEMS: EconomyItem[] = ECONOMY_DATA.collection.items;
export const ADS_RULES: AdsRules = ECONOMY_DATA.ads;
export const MVP_BUNDLES: BundleDef[] = ECONOMY_DATA.bundles.filter((bundle) => bundle.phase === 'mvp');

const ECONOMY_KEY = 'popolam.economy.v1';
const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const ITEM_BY_KEY: Record<string, EconomyItem> = Object.fromEntries(
  ITEMS.map((item) => [`${item.kind}:${item.id}`, item]),
);

export interface AdsState {
  dayKey: string;
  viewsToday: number;
  lastRewardAt: number;
  lastAttemptAt: number;
}

export interface PurchaseRecord {
  token: string;
  acknowledged: boolean;
  restoredAt?: number;
}

export interface EconomyState {
  version: 1;
  dust: number;
  /** Предметы, открытые НЕ по прогрессу: 'style:<id>' / 'line:<id>' → источник. */
  collection: Record<string, 'chest' | 'craft' | 'bundle'>;
  pity: Record<string, number>;
  chestsOpened: Record<string, number>;
  ads: AdsState;
  vouchers: { stylePicks: number; linePicks: number };
  badges: string[];
  purchases: Record<string, PurchaseRecord>;
  crafted: Record<string, number>;
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

export function emptyEconomyState(): EconomyState {
  return {
    version: 1,
    dust: 0,
    collection: {},
    pity: {},
    chestsOpened: {},
    ads: { dayKey: '', viewsToday: 0, lastRewardAt: 0, lastAttemptAt: 0 },
    vouchers: { stylePicks: 0, linePicks: 0 },
    badges: [],
    purchases: {},
    crafted: {},
  };
}

function sanitizeEconomy(raw: unknown): EconomyState {
  const state = emptyEconomyState();
  if (!isRecord(raw)) return state;
  state.dust = nonNegInt(raw.dust, 0);
  if (isRecord(raw.collection)) {
    for (const [key, source] of Object.entries(raw.collection)) {
      if (!ITEM_BY_KEY[key] || !ITEM_BY_KEY[key].inChestPool) continue;
      if (source === 'chest' || source === 'craft' || source === 'bundle') state.collection[key] = source;
    }
  }
  if (isRecord(raw.pity)) {
    for (const [key, value] of Object.entries(raw.pity)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) state.pity[key] = Math.floor(value);
    }
  }
  if (isRecord(raw.chestsOpened)) {
    for (const [key, value] of Object.entries(raw.chestsOpened)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) state.chestsOpened[key] = Math.floor(value);
    }
  }
  if (isRecord(raw.ads)) {
    const ads = raw.ads;
    state.ads = {
      dayKey: typeof ads.dayKey === 'string' ? ads.dayKey : '',
      viewsToday: nonNegInt(ads.viewsToday, 0),
      lastRewardAt: nonNegInt(ads.lastRewardAt, 0),
      lastAttemptAt: nonNegInt(ads.lastAttemptAt, 0),
    };
  }
  if (isRecord(raw.vouchers)) {
    state.vouchers = {
      stylePicks: nonNegInt(raw.vouchers.stylePicks, 0),
      linePicks: nonNegInt(raw.vouchers.linePicks, 0),
    };
  }
  if (Array.isArray(raw.badges)) {
    state.badges = [...new Set(raw.badges.filter((b): b is string => typeof b === 'string'))];
  }
  if (isRecord(raw.purchases)) {
    for (const [productId, value] of Object.entries(raw.purchases)) {
      if (!isRecord(value)) continue;
      state.purchases[productId] = {
        token: typeof value.token === 'string' ? value.token : '',
        acknowledged: Boolean(value.acknowledged),
        ...(typeof value.restoredAt === 'number' ? { restoredAt: value.restoredAt } : {}),
      };
    }
  }
  if (isRecord(raw.crafted)) {
    for (const [key, value] of Object.entries(raw.crafted)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) state.crafted[key] = Math.floor(value);
    }
  }
  return state;
}

export function loadEconomy(): EconomyState {
  try {
    const raw = localStorage.getItem(ECONOMY_KEY);
    if (!raw) return emptyEconomyState();
    return sanitizeEconomy(JSON.parse(raw));
  } catch {
    return emptyEconomyState();
  }
}

export function saveEconomy(state: EconomyState): void {
  try {
    localStorage.setItem(ECONOMY_KEY, JSON.stringify(state));
  } catch {
    // localStorage may be unavailable — ignore
  }
}

// ---------- Предметы и владение ----------

export function itemKey(kind: ItemKind, id: string): string {
  return `${kind}:${id}`;
}

export function findItem(kind: ItemKind, id: string): EconomyItem | undefined {
  return ITEM_BY_KEY[itemKey(kind, id)];
}

export function hasEconomyItem(state: EconomyState, kind: ItemKind, id: string): boolean {
  return Boolean(state.collection[itemKey(kind, id)]);
}

export function itemRarity(item: EconomyItem): Rarity {
  return item.rarity ?? 'common';
}

function progressUnlocked(item: EconomyItem, stats: ReturnType<typeof getUnlockStats>): boolean {
  if (item.kind === 'style') {
    const rule = STYLE_UNLOCKS[item.id as DesignStyleId] ?? { type: 'default' as const };
    return isRuleMet(rule, stats);
  }
  const rule = LINE_UNLOCKS[item.id as LineStyleId] ?? { type: 'default' as const };
  return isRuleMet(rule, stats);
}

/** Предмет доступен: открыт по прогрессу/правилам ИЛИ получен из сундука/Мастерской/набора. */
export function isItemAvailable(
  kind: ItemKind,
  id: string,
  progress: Progress,
  economy: EconomyState,
): boolean {
  const item = findItem(kind, id);
  if (!item) return true;
  if (hasEconomyItem(economy, kind, id)) return true;
  return progressUnlocked(item, getUnlockStats(progress));
}

function isItemOwned(item: EconomyItem, stats: ReturnType<typeof getUnlockStats>, economy: EconomyState): boolean {
  return hasEconomyItem(economy, item.kind, item.id) || progressUnlocked(item, stats);
}

export function isCollectionComplete(progress: Progress, economy: EconomyState): boolean {
  const stats = getUnlockStats(progress);
  return ITEMS.every((item) => isItemOwned(item, stats, economy));
}

export function collectionOpenCounts(progress: Progress, economy: EconomyState): { styles: number; lines: number } {
  const stats = getUnlockStats(progress);
  let styles = 0;
  let lines = 0;
  for (const item of ITEMS) {
    if (!isItemOwned(item, stats, economy)) continue;
    if (item.kind === 'style') styles++;
    else lines++;
  }
  return { styles, lines };
}

export function chestPoolItems(chest: ChestDef): EconomyItem[] {
  return ITEMS.filter((item) => item.inChestPool && chest.pool.kinds.includes(item.kind));
}

export function chestRollWeights(chest: ChestDef): Record<Rarity, number> {
  const weights = chest.rolls[0]?.weights ?? { common: 1, rare: 0, epic: 0, legendary: 0 };
  return {
    common: Math.max(0, weights.common ?? 0),
    rare: Math.max(0, weights.rare ?? 0),
    epic: Math.max(0, weights.epic ?? 0),
    legendary: Math.max(0, weights.legendary ?? 0),
  };
}

export function chestClosedItems(chest: ChestDef, progress: Progress, economy: EconomyState): EconomyItem[] {
  const stats = getUnlockStats(progress);
  return chestPoolItems(chest).filter((item) => !isItemOwned(item, stats, economy));
}

export function getPityLeft(chest: ChestDef, economy: EconomyState): number {
  return Math.max(0, chest.pity.afterDuplicateChests - (economy.pity[chest.id] ?? 0));
}

export function isChestAvailable(chest: ChestDef, progress: Progress, economy: EconomyState): boolean {
  return chest.phase === 'mvp' && chestClosedItems(chest, progress, economy).length > 0;
}

// ---------- Сундуки ----------

function pickUniform<T>(list: T[], rng: () => number): T {
  const idx = Math.min(list.length - 1, Math.floor(rng() * list.length));
  return list[idx];
}

function chooseRarity(weights: Record<Rarity, number>, rng: () => number): Rarity {
  const total = RARITY_ORDER.reduce((sum, rarity) => sum + Math.max(0, weights[rarity] ?? 0), 0);
  if (total <= 0) return 'common';
  let roll = rng() * total;
  for (const rarity of RARITY_ORDER) {
    roll -= Math.max(0, weights[rarity] ?? 0);
    if (roll < 0) return rarity;
  }
  return 'legendary';
}

function pickClosedWeighted(closed: EconomyItem[], chest: ChestDef, rng: () => number): EconomyItem {
  const weights = chestRollWeights(chest);
  const availableWeights = { ...weights };
  for (const rarity of RARITY_ORDER) {
    if (!closed.some((item) => itemRarity(item) === rarity)) availableWeights[rarity] = 0;
  }
  const rarity = chooseRarity(availableWeights, rng);
  const ofRarity = closed.filter((item) => itemRarity(item) === rarity);
  return ofRarity.length ? pickUniform(ofRarity, rng) : pickUniform(closed, rng);
}

export type OpenChestError = 'test-mode' | 'unknown-chest' | 'pool-complete' | 'insufficient-funds';

export interface OpenChestSuccess {
  ok: true;
  chest: ChestDef;
  item: EconomyItem;
  rarity: Rarity;
  isNew: boolean;
  dustGained: number;
  dustBalance: number;
  coinsBalance: number;
  pityLeft: number;
  guaranteed: boolean;
}

export interface OpenChestFailure {
  ok: false;
  error: OpenChestError;
  shortfall?: number;
  chest?: ChestDef;
}

export function openChest(
  progress: Progress,
  economy: EconomyState,
  chestId: string,
  rng: () => number = Math.random,
): OpenChestSuccess | OpenChestFailure {
  const chest = MVP_CHESTS.find((entry) => entry.id === chestId);
  if (!chest) return { ok: false, error: 'unknown-chest' };
  if (progress.demoUnlockAll) return { ok: false, error: 'test-mode', chest };
  const stats = getUnlockStats(progress);
  const pool = chestPoolItems(chest);
  const closed = pool.filter((item) => !isItemOwned(item, stats, economy));
  if (!closed.length) return { ok: false, error: 'pool-complete', chest };

  const spent = spendCoins(progress, chest.priceCoins, 'chest', { chestId });
  if (!spent.ok) {
    return {
      ok: false,
      error: spent.error === 'insufficient-funds' ? 'insufficient-funds' : 'unknown-chest',
      shortfall: spent.shortfall,
      chest,
    };
  }

  const counter = economy.pity[chestId] ?? 0;
  const guaranteed = counter >= chest.pity.afterDuplicateChests;
  let chosen: EconomyItem;
  if (guaranteed) {
    chosen = pickClosedWeighted(closed, chest, rng);
  } else {
    const weights = chestRollWeights(chest);
    const rarity = chooseRarity(weights, rng);
    const ofRarity = pool.filter((item) => itemRarity(item) === rarity);
    const closedOfRarity = ofRarity.filter((item) => !isItemOwned(item, stats, economy));
    chosen = closedOfRarity.length ? pickUniform(closedOfRarity, rng) : pickUniform(ofRarity, rng);
  }
  const rarity = itemRarity(chosen);
  const wasOwned = isItemOwned(chosen, stats, economy);
  let dustGained = 0;
  if (wasOwned) {
    dustGained = RARITIES[rarity].duplicateDust;
    economy.dust += dustGained;
    economy.pity[chestId] = counter + 1;
  } else {
    economy.collection[itemKey(chosen.kind, chosen.id)] = 'chest';
    economy.pity[chestId] = 0;
  }
  economy.chestsOpened[chestId] = (economy.chestsOpened[chestId] ?? 0) + 1;
  saveEconomy(economy);
  return {
    ok: true,
    chest,
    item: chosen,
    rarity,
    isNew: !wasOwned,
    dustGained,
    dustBalance: economy.dust,
    coinsBalance: getCoins(progress),
    pityLeft: getPityLeft(chest, economy),
    guaranteed,
  };
}

// ---------- Мастерская (пыль) ----------

export function craftCost(kind: ItemKind, id: string): number {
  const item = findItem(kind, id);
  if (!item || !item.inChestPool) return 0;
  const rarity = itemRarity(item);
  return ECONOMY_DATA.crafting.costByRarity[rarity] ?? RARITIES[rarity].craftDust;
}

export type CraftError = 'test-mode' | 'not-craftable' | 'already-owned' | 'insufficient-dust';

export function craftItem(
  progress: Progress,
  economy: EconomyState,
  kind: ItemKind,
  id: string,
): { ok: true; item: EconomyItem; cost: number; dustBalance: number } | { ok: false; error: CraftError; cost?: number; shortfall?: number } {
  const item = findItem(kind, id);
  if (!item || !item.inChestPool) return { ok: false, error: 'not-craftable' };
  const cost = craftCost(kind, id);
  if (progress.demoUnlockAll) return { ok: false, error: 'test-mode', cost };
  if (isItemAvailable(kind, id, progress, economy)) return { ok: false, error: 'already-owned', cost };
  if (economy.dust < cost) return { ok: false, error: 'insufficient-dust', cost, shortfall: cost - economy.dust };
  economy.dust -= cost;
  economy.collection[itemKey(kind, id)] = 'craft';
  economy.crafted[itemKey(kind, id)] = (economy.crafted[itemKey(kind, id)] ?? 0) + 1;
  saveEconomy(economy);
  return { ok: true, item, cost, dustBalance: economy.dust };
}

// ---------- Выборы из наборов ----------

export function useVoucher(
  progress: Progress,
  economy: EconomyState,
  kind: ItemKind,
  id: string,
): { ok: true; item: EconomyItem; left: number } | { ok: false; error: 'test-mode' | 'no-voucher' | 'not-craftable' | 'already-owned' } {
  const item = findItem(kind, id);
  if (!item || !item.inChestPool) return { ok: false, error: 'not-craftable' };
  if (progress.demoUnlockAll) return { ok: false, error: 'test-mode' };
  if (isItemAvailable(kind, id, progress, economy)) return { ok: false, error: 'already-owned' };
  if (kind === 'style') {
    if (economy.vouchers.stylePicks <= 0) return { ok: false, error: 'no-voucher' };
    economy.vouchers.stylePicks -= 1;
  } else {
    if (economy.vouchers.linePicks <= 0) return { ok: false, error: 'no-voucher' };
    economy.vouchers.linePicks -= 1;
  }
  economy.collection[itemKey(kind, id)] = 'bundle';
  saveEconomy(economy);
  return { ok: true, item, left: kind === 'style' ? economy.vouchers.stylePicks : economy.vouchers.linePicks };
}

// ---------- Наборы (API для будущего биллинга) ----------

export function bundleById(productId: string): BundleDef | undefined {
  return MVP_BUNDLES.find((bundle) => bundle.productId === productId);
}

export function isBundlePurchased(economy: EconomyState, productId: string): boolean {
  return Boolean(economy.purchases[productId]);
}

export function isBundleUnlocked(progress: Progress, bundle: BundleDef): boolean {
  return Object.keys(progress.completed).length >= bundle.minCompletedLevels;
}

export type BundlePurchaseError = 'test-mode' | 'unknown-product' | 'already-owned' | 'locked';

export function applyBundlePurchase(
  progress: Progress,
  economy: EconomyState,
  productId: string,
  token = `local:${productId}`,
): { ok: true; bundle: BundleDef; coinsAdded: number; voucherBonus: number } | { ok: false; error: BundlePurchaseError } {
  const bundle = bundleById(productId);
  if (!bundle) return { ok: false, error: 'unknown-product' };
  if (progress.demoUnlockAll) return { ok: false, error: 'test-mode' };
  if (isBundlePurchased(economy, productId)) return { ok: false, error: 'already-owned' };
  if (!isBundleUnlocked(progress, bundle)) return { ok: false, error: 'locked' };

  let coinsAdded = bundle.contents.coins;
  if (coinsAdded > 0) addCoins(progress, coinsAdded, 'bundle', { productId, bundleId: bundle.id }, productId);
  for (const badge of bundle.contents.badges) {
    if (!economy.badges.includes(badge)) economy.badges.push(badge);
  }
  const stats = getUnlockStats(progress);
  let unownedStyles = ITEMS.filter(
    (item) => item.kind === 'style' && item.inChestPool && !isItemOwned(item, stats, economy),
  ).length;
  let unownedLines = ITEMS.filter(
    (item) => item.kind === 'line' && item.inChestPool && !isItemOwned(item, stats, economy),
  ).length;
  let voucherBonus = 0;
  for (let i = 0; i < bundle.contents.stylePicks; i++) {
    if (unownedStyles > 0) {
      economy.vouchers.stylePicks += 1;
      unownedStyles -= 1;
    } else {
      voucherBonus += 300;
    }
  }
  for (let i = 0; i < bundle.contents.linePicks; i++) {
    if (unownedLines > 0) {
      economy.vouchers.linePicks += 1;
      unownedLines -= 1;
    } else {
      voucherBonus += 300;
    }
  }
  if (voucherBonus > 0) {
    addCoins(progress, voucherBonus, 'bundle', { productId, conversion: 'voucher' }, productId);
    coinsAdded += voucherBonus;
  }
  economy.purchases[productId] = { token, acknowledged: true };
  saveEconomy(economy);
  return { ok: true, bundle, coinsAdded, voucherBonus };
}

// ---------- Реклама (rewarded) — учёт и API ----------

export type AdError = 'test-mode' | 'collection-complete' | 'daily-cap' | 'cooldown';

export interface AdStatus {
  dayKey: string;
  viewsToday: number;
  left: number;
  cooldownLeftSec: number;
  rewardCoins: number;
  dailyCap: number;
  collectionComplete: boolean;
  testMode: boolean;
}

export function localDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getAdStatus(progress: Progress, economy: EconomyState, now: number = Date.now()): AdStatus {
  const today = localDayKey(now);
  const ads = economy.ads;
  let views = ads.viewsToday;
  if (!ads.dayKey) views = 0;
  else if (today > ads.dayKey) views = 0;
  // today < ads.dayKey (перевод часов назад) — лимит не сбрасываем
  const cooldownLeftSec = Math.max(0, Math.ceil((ads.lastRewardAt + ADS_RULES.cooldownSeconds * 1000 - now) / 1000));
  const collectionComplete = isCollectionComplete(progress, economy);
  return {
    dayKey: today,
    viewsToday: views,
    left: Math.max(0, ADS_RULES.dailyCap - views),
    cooldownLeftSec,
    rewardCoins: ADS_RULES.rewardCoins,
    dailyCap: ADS_RULES.dailyCap,
    collectionComplete,
    testMode: Boolean(progress.demoUnlockAll),
  };
}

export function grantAdReward(
  progress: Progress,
  economy: EconomyState,
  now: number = Date.now(),
): { ok: true; awarded: number; balance: number; left: number; cooldownLeftSec: number } | { ok: false; error: AdError; shortfall?: number } {
  if (progress.demoUnlockAll) return { ok: false, error: 'test-mode' };
  if (isCollectionComplete(progress, economy)) return { ok: false, error: 'collection-complete' };
  const today = localDayKey(now);
  const ads = economy.ads;
  if (!ads.dayKey) {
    ads.dayKey = today;
    ads.viewsToday = 0;
  } else if (today > ads.dayKey) {
    ads.dayKey = today;
    ads.viewsToday = 0;
  }
  // today < ads.dayKey: часы перевели назад — лимит и день не сбрасываем
  if (ads.viewsToday >= ADS_RULES.dailyCap) return { ok: false, error: 'daily-cap' };
  if (ads.lastRewardAt > 0 && now - ads.lastRewardAt < ADS_RULES.cooldownSeconds * 1000) {
    return { ok: false, error: 'cooldown' };
  }
  const reward = ADS_RULES.rewardCoins;
  const added = addCoins(progress, reward, 'ads', { dayKey: ads.dayKey, view: ads.viewsToday + 1 }, 'rewarded_coins');
  ads.viewsToday += 1;
  ads.lastAttemptAt = now;
  ads.lastRewardAt = now;
  saveEconomy(economy);
  return {
    ok: true,
    awarded: reward,
    balance: added.balance,
    left: Math.max(0, ADS_RULES.dailyCap - ads.viewsToday),
    cooldownLeftSec: ADS_RULES.cooldownSeconds,
  };
}

/** Отметить неудачную/недосмотренную попытку (кулдаун 15 с, лимит не тратится). */
export function noteAdAttempt(economy: EconomyState, now: number = Date.now()): void {
  economy.ads.lastAttemptAt = now;
  saveEconomy(economy);
}
