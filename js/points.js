import { toast } from './ui.js';
import { applyEarned } from './store.js';

/** 取得積分時顯示輕量 Toast，並同步本機貓咪快取 */
export function notifyEarned(res) {
  if (res && res.earned_points > 0) {
    applyEarned(res.earned_points);
    try { sessionStorage.setItem('dc_cat_happy', '1'); } catch (e) { /* ignore */ }
    toast(`${res.point_reason}  +${res.earned_points} 積分`, 'info', 2500);
  }
}

/** 移除積分欄位，避免寫進每日／紀錄快取 */
export function stripEarned(res) {
  if (!res || typeof res !== 'object') return res;
  const { earned_points, point_reason, ...rest } = res; // eslint-disable-line no-unused-vars
  return rest;
}
