import * as api from './api.js';
import { cfg } from './config.js';
import { defaultSettings, todayStr } from './calc.js';

const KEY = 'dc_settings_v1';
const DATA_KEY = 'dc_cache_v1';

/** 跨頁面暫存狀態（目前檢視日期） */
export const session = { date: todayStr() };

let settings = null;

export function getSettings() {
  if (settings) return settings;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    settings = raw ? merge(defaultSettings(), raw) : defaultSettings();
  } catch (e) { settings = defaultSettings(); }
  return settings;
}

function merge(def, raw) {
  return {
    ...def, ...raw,
    profile: { ...def.profile, ...(raw.profile || {}) },
    base: { ...def.base, ...(raw.base || {}) },
    train: { ...def.train, ...(raw.train || {}) },
    cheat: { ...def.cheat, ...(raw.cheat || {}) }
  };
}

/** 儲存並同步到 GAS。同步失敗時仍保留本機設定，並回傳 {synced:false, error} */
export async function saveSettings(next) {
  next.updated_at = new Date().toISOString();
  settings = merge(defaultSettings(), next);
  localStorage.setItem(KEY, JSON.stringify(settings));
  if (!cfg.ready()) return { synced: false, error: '尚未設定後端連線' };
  try {
    await api.call('settings_save', { settings });
    return { synced: true };
  } catch (e) {
    return { synced: false, error: api.friendly(e) };
  }
}

/** 啟動時從 GAS 拉取較新的設定（跨裝置同步） */
export async function pullSettings() {
  if (!cfg.ready()) return false;
  try {
    const remote = await api.call('settings_get');
    if (!remote) return false;
    const local = getSettings();
    if (!local.updated_at || (remote.updated_at && remote.updated_at > local.updated_at)) {
      settings = merge(defaultSettings(), remote);
      localStorage.setItem(KEY, JSON.stringify(settings));
      return true;
    }
  } catch (e) { /* 離線時忽略 */ }
  return false;
}

/* ============================== 本機資料快取（SWR） ============================== */
let cache = null;
function loadCache() {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(DATA_KEY)) || {}; } catch (e) { cache = {}; }
  cache.logs = cache.logs || {};
  cache.meta = cache.meta || {};
  cache.trends = cache.trends || {};
  return cache;
}
function persistCache() {
  try {
    const c = loadCache();
    const dates = Object.keys(c.logs).sort();
    if (dates.length > 30) {
      dates.slice(0, dates.length - 30).forEach((d) => { delete c.logs[d]; delete c.meta[d]; });
    }
    localStorage.setItem(DATA_KEY, JSON.stringify(c));
  } catch (e) { /* ignore quota errors */ }
}

export function getDayCache(date) {
  const c = loadCache();
  if (!Object.prototype.hasOwnProperty.call(c.logs, date)) return null;
  return { date, logs: c.logs[date] || [], meta: c.meta[date] || null };
}

export function setDayCache(date, logs, meta) {
  const c = loadCache();
  c.logs[date] = logs || [];
  c.meta[date] = meta || null;
  persistCache();
}

export function appendDayLogs(date, newItems) {
  if (!newItems || !newItems.length) return;
  const c = loadCache();
  if (Object.prototype.hasOwnProperty.call(c.logs, date)) {
    c.logs[date] = [...c.logs[date], ...newItems];
    persistCache();
  }
}

export function setDayMeta(date, meta) {
  const c = loadCache();
  c.meta[date] = meta || null;
  persistCache();
}

export function getTrendsCache(range) {
  const c = loadCache();
  return c.trends[range] || null;
}

export function setTrendsCache(range, data) {
  const c = loadCache();
  c.trends[range] = data;
  persistCache();
}

/* ============================== 電子貓狀態快取（第二階段） ============================== */
const PET_KEY = 'dc_pet_v1';

export function getPetCache() {
  try { return JSON.parse(localStorage.getItem(PET_KEY)); } catch (e) { return null; }
}
export function setPetCache(state) {
  try { localStorage.setItem(PET_KEY, JSON.stringify({ ...state, _fetched: Date.now() })); } catch (e) { /* ignore */ }
}
export function applyEarned(n) {
  const c = getPetCache();
  if (!c || !n) return;
  c.points = (c.points || 0) + n;
  c.total_earned_points = (c.total_earned_points || 0) + n;
  c._fetched = 0;
  try { localStorage.setItem(PET_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ }
}

/* ============================== 個人食物庫本機快取（0ms 秒搜） ============================== */
const FOOD_KEY = 'dc_food_v1';
const FOOD_TTL = 5 * 60 * 1000;

export function getFoodCache() {
  try { return JSON.parse(localStorage.getItem(FOOD_KEY)); } catch (e) { return null; }
}
export function setFoodCache(rows) {
  try { localStorage.setItem(FOOD_KEY, JSON.stringify({ rows: rows || [], ts: Date.now() })); } catch (e) { /* ignore */ }
}
export function isFoodCacheFresh() {
  const c = getFoodCache();
  return !!(c && c.ts && Date.now() - c.ts < FOOD_TTL);
}
export function upsertFoodCache(food) {
  const c = getFoodCache();
  if (!c || !Array.isArray(c.rows) || !food || !food.id) return;
  const idx = c.rows.findIndex((r) => r.id === food.id);
  if (idx >= 0) c.rows[idx] = food;
  else c.rows.unshift(food);
  setFoodCache(c.rows);
}
export function removeFoodCache(id) {
  const c = getFoodCache();
  if (!c || !Array.isArray(c.rows)) return;
  setFoodCache(c.rows.filter((r) => r.id !== id));
}

/* ============================== Open Food Facts 30 天快取 ============================== */
const OFF_KEY = 'dc_off_v1';
const OFF_TTL = 30 * 24 * 60 * 60 * 1000;

function readOffMap() {
  try { return JSON.parse(localStorage.getItem(OFF_KEY)) || {}; } catch (e) { return {}; }
}
export function getOffCache(key) {
  const map = readOffMap();
  const hit = map[key];
  if (!hit || !hit.ts || Date.now() - hit.ts > OFF_TTL) return null;
  return hit.data;
}
export function setOffCache(key, data) {
  const map = readOffMap();
  map[key] = { data, ts: Date.now() };
  const keys = Object.keys(map);
  if (keys.length > 100) {
    keys.sort((a, b) => (map[a].ts || 0) - (map[b].ts || 0))
      .slice(0, keys.length - 100)
      .forEach((k) => delete map[k]);
  }
  try { localStorage.setItem(OFF_KEY, JSON.stringify(map)); } catch (e) { /* ignore */ }
}
