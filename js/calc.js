// 純函式：目標計算、日期工具、營養加總
import { NUT } from './config.js';

export const ACTIVITY = [
  { v: 1.2, l: '久坐 (1.2)' },
  { v: 1.375, l: '輕度活動 (1.375)' },
  { v: 1.55, l: '中度，每週重訓 3-5 天 (1.55)' },
  { v: 1.725, l: '高度活動 (1.725)' }
];

export const GOALS = [
  { key: 'cut', label: '減脂（重訓保肌）', kcal: 0.85, p: 2.0, f: 0.25 },
  { key: 'lose', label: '減重（一般赤字）', kcal: 0.82, p: 1.5, f: 0.25 },
  { key: 'maintain', label: '維持體態', kcal: 1.0, p: 1.6, f: 0.25 },
  { key: 'lean', label: '增肌（乾淨增肌）', kcal: 1.10, p: 1.9, f: 0.25 },
  { key: 'bulk', label: '增重', kcal: 1.18, p: 1.7, f: 0.28 }
];

/** Mifflin-St Jeor */
export function bmr(p) {
  return 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.gender === 'male' ? 5 : -161);
}
export function tdeeOf(p) { return bmr(p) * p.activity; }

export function suggest(goalKey, profile) {
  const g = GOALS.find((x) => x.key === goalKey) || GOALS[2];
  const b = bmr(profile);
  const t = b * profile.activity;
  const calories = Math.round(t * g.kcal);
  const protein = Math.round(profile.weight * g.p);
  const fat = Math.round((calories * g.f) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  return {
    bmr: Math.round(b), tdee: Math.round(t), calories, protein, fat, carbs,
    fiber: 25, water: 2000, delta: calories - Math.round(t), ppk: g.p, fatPct: g.f
  };
}

export function defaultSettings() {
  const profile = { gender: 'male', age: 30, height: 170, weight: 65, activity: 1.55 };
  const s = suggest('maintain', profile);
  return {
    profile,
    goal: 'maintain',
    base: { calories: s.calories, protein: s.protein, carbs: s.carbs, fat: s.fat, fiber: s.fiber, water: s.water },
    train: { addKcal: 200, addCarbs: 50 },
    cheat: { mult: 1.15, calories: null, hideWarn: false },
    updated_at: ''
  };
}

export function hasRecordedExercise(activity) {
  if (!activity) return false;
  if ((Number(activity.exercise_minutes) || 0) > 0) return true;
  if (activity.exercises_json) {
    try {
      const list = JSON.parse(activity.exercises_json);
      return Array.isArray(list) && list.length > 0;
    } catch { return false; }
  }
  return false;
}

/** 依模式計算當日目標（重訓日且當日有紀錄運動時，改以活動熱量 - 150 計算增加量） */
export function targetsForDay(settings, dayType, activity = null) {
  const b = settings.base;
  const base = { calories: b.calories, protein: b.protein, carbs: b.carbs, fat: b.fat, fiber: b.fiber };
  if (dayType === '重訓日') {
    if (hasRecordedExercise(activity)) {
      const addKcal = Math.max(0, Math.round((Number(activity.active_kcal) || 0) - 150));
      return { ...base, calories: b.calories + addKcal, carbs: b.carbs + Math.round(addKcal / 4) };
    }
    return { ...base, calories: b.calories + Number(settings.train.addKcal || 0), carbs: b.carbs + Number(settings.train.addCarbs || 0) };
  }
  if (dayType === 'Cheat Day') {
    const cal = cheatCalories(settings);
    const carbs = Math.max(0, Math.round((cal - b.protein * 4 - b.fat * 9) / 4));
    return { ...base, calories: cal, carbs };
  }
  return base;
}
export function cheatCalories(settings) {
  if (settings.cheat.calories) return Math.round(settings.cheat.calories);
  return Math.round(tdeeOf(settings.profile) * (settings.cheat.mult || 1.15));
}
export function toMetaFields(t) {
  return { target_calories: t.calories, target_protein: t.protein, target_carbs: t.carbs, target_fat: t.fat, target_fiber: t.fiber };
}
export function targetsFromMeta(m) {
  return { calories: Number(m.target_calories), protein: Number(m.target_protein), carbs: Number(m.target_carbs), fat: Number(m.target_fat), fiber: Number(m.target_fiber) };
}
export const hasTargets = (m) => m && m.target_calories !== '' && m.target_calories !== undefined && m.target_calories !== null;

export function sumLogs(list) {
  const s = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const l of list) for (const k of NUT) s[k] += Number(l[k]) || 0;
  return s;
}

/* 日期工具（本地時區） */
const pad = (n) => String(n).padStart(2, '0');
export function fmtDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export const todayStr = () => fmtDate(new Date());
export function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return fmtDate(d); }
export function nowHm() { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
const WD = ['日', '一', '二', '三', '四', '五', '六'];
export function labelDate(s) {
  const d = parseDate(s);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 週${WD[d.getDay()]}`;
}
export function guessMeal() {
  const h = new Date().getHours();
  if (h < 10) return '早餐';
  if (h < 15) return '午餐';
  if (h < 21) return '晚餐';
  return '點心';
}
