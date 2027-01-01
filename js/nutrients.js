// 營養欄位定義：核心 5 項（NUT）+ 擴充項目（參考 Samsung Health）
import { NUT } from './config.js';

export const EXTRA = [
  { k: 'sat_fat', l: '飽和脂肪', u: 'g' },
  { k: 'trans_fat', l: '反式脂肪', u: 'g' },
  { k: 'cholesterol', l: '膽固醇', u: 'mg' },
  { k: 'sodium', l: '鈉', u: 'mg' },
  { k: 'potassium', l: '鉀', u: 'mg' },
  { k: 'sugar', l: '糖', u: 'g' },
  { k: 'vit_a', l: '維他命 A (每日建議量 5000 IU)', u: '%', short: '維他命 A' },
  { k: 'vit_c', l: '維他命 C (每日建議量 60 mg)', u: '%', short: '維他命 C' },
  { k: 'calcium', l: '鈣 (每日建議量 1,000 mg)', u: '%', short: '鈣' },
  { k: 'iron', l: '鐵 (每日建議量 18 mg)', u: '%', short: '鐵' }
];
export const EXTRA_KEYS = EXTRA.map((e) => e.k);
export const ALLNUT = [...NUT, ...EXTRA_KEYS];

const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

/** 全部為 0 的營養物件（含擴充欄位） */
export const zeroAll = () => Object.fromEntries(ALLNUT.map((k) => [k, 0]));

/** 由任意物件取出全部營養欄位（空值視為 0） */
export const pickAll = (o) => Object.fromEntries(ALLNUT.map((k) => [k, Number(o && o[k]) || 0]));

/** 等比例縮放（四捨五入到小數 1 位） */
export const scaleAll = (o, f) => Object.fromEntries(ALLNUT.map((k) => [k, r1((Number(o && o[k]) || 0) * f)]));

/** 多筆加總 */
export function sumAll(list) {
  const s = zeroAll();
  for (const x of list) for (const k of ALLNUT) s[k] += Number(x && x[k]) || 0;
  return s;
}

/** 僅回傳擴充欄位中非 0 的項目文字，例如「鈉 320 mg　糖 12 g」 */
export function extraLine(o, sep = '　') {
  return EXTRA.filter((e) => Number(o && o[e.k]) > 0)
    .map((e) => `${e.short || e.l} ${r1(o[e.k])} ${e.u}`)
    .join(sep);
}

/** 由份量描述解析克數（例如「1 碗 180g」「30公克」「250ml」），失敗回傳 null */
export function parseGrams(text) {
  const m = String(text || '').match(/(\d+(?:\.\d+)?)\s*(?:g|公克|克|ml|毫升|mL|ML)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}
