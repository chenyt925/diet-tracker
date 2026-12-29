// 全域常數與本機連線設定
const KEY = 'dc_cfg_v1';

// 可在此直接寫死你的 GAS Web App URL（選填；也可在「設定」頁填寫）
export const DEFAULT_GAS_URL = '';

export const cfg = {
  get() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  },
  set(obj) {
    localStorage.setItem(KEY, JSON.stringify({ ...cfg.get(), ...obj }));
  },
  url() { return cfg.get().url || DEFAULT_GAS_URL; },
  token() { return cfg.get().token || ''; },
  ready() { return !!(cfg.url() && cfg.token()); }
};

export const MEALS = ['早餐', '午餐', '晚餐', '點心'];
export const DAY_TYPES = ['休息日', '重訓日', 'Cheat Day'];
export const DAY_SHORT = { '休息日': '休', '重訓日': '訓', 'Cheat Day': '放' };
export const NUT = ['calories', 'protein', 'carbs', 'fat', 'fiber'];
export const NUT_LABEL = { calories: '熱量 (kcal)', protein: '蛋白質 (g)', carbs: '碳水 (g)', fat: '脂肪 (g)', fiber: '纖維 (g)' };
