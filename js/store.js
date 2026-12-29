import * as api from './api.js';
import { cfg } from './config.js';
import { defaultSettings, todayStr } from './calc.js';

const KEY = 'dc_settings_v1';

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
