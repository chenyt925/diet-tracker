import { cfg } from './config.js';

export class ApiError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const FRIENDLY = {
  RATE_LIMIT: '免費 AI 額度已達上限或請求過於頻繁（429），請稍候約一分鐘再試，或改用手動輸入。',
  UNAUTHORIZED: 'Token 驗證失敗，請至「設定」確認 APP_TOKEN。',
  NOT_CONFIGURED: '尚未設定後端連線，請至「設定」填寫 GAS 網址與 Token。'
};

export function friendly(e) {
  if (e instanceof ApiError) {
    if (e.code === 'RATE_LIMIT' && e.message) return e.message;
    return FRIENDLY[e.code] || e.message;
  }
  return '連線失敗，請檢查網路與 GAS 網址：' + (e && e.message ? e.message : e);
}

/**
 * 呼叫 GAS。重點：Content-Type 使用 text/plain 以避開 CORS preflight。
 */
export async function call(action, payload = {}) {
  if (!cfg.ready()) throw new ApiError('NOT_CONFIGURED', FRIENDLY.NOT_CONFIGURED);
  let res;
  try {
    res = await fetch(cfg.url(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: cfg.token(), action, payload }),
      redirect: 'follow'
    });
  } catch (e) {
    throw new ApiError('NETWORK', '無法連線到後端，請檢查網路與 GAS 網址（部署權限須為「所有人」）。');
  }
  let json;
  try { json = await res.json(); } catch (e) { throw new ApiError('BAD_RESPONSE', '後端回應格式錯誤，請確認網址為 Web App 的 /exec 網址。'); }
  if (!json.ok) throw new ApiError(json.code || 'SERVER_ERROR', json.error || '未知錯誤');
  return json.data;
}
