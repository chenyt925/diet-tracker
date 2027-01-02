import { h, ico, fmt, round1, field, numInput, textInput, toast, withBusy, openSheet, confirmDialog } from '../ui.js';
import * as api from '../api.js';
import { cfg, MEALS, DAY_TYPES, NUT } from '../config.js';
import { getSettings, session, getDayCache, setDayCache, setDayMeta, getPetCache, setPetCache } from '../store.js';
import { catHeadSvg } from '../pet.js';
import { notifyEarned, stripEarned } from '../points.js';
import { connectMiScale } from '../scale.js';
import {
  todayStr, addDays, labelDate, sumLogs, targetsForDay, hasRecordedExercise, toMetaFields, targetsFromMeta, hasTargets
} from '../calc.js';
import { navigate } from '../router.js';
import { EXTRA, ALLNUT, sumAll, scaleAll, pickAll, extraLine } from '../nutrients.js';

let root = null;
let S = null; // { date, logs, meta, activity }

/** 長按多選狀態 */
const SEL = { on: false, ids: new Set() };
function exitSel() { SEL.on = false; SEL.ids.clear(); }

function getActCache(date) {
  try { return JSON.parse(localStorage.getItem('dc_act_' + date)); } catch { return null; }
}
function setActCache(date, data) {
  try {
    if (data) localStorage.setItem('dc_act_' + date, JSON.stringify(data));
    else localStorage.removeItem('dc_act_' + date);
  } catch { /* ignore */ }
}

export const tab = { id: 'today', label: '今日', icon: 'home', mount, unmount() { root = null; } };

async function mount(el, params) {
  root = el;
  exitSel();
  if (params && params.date) session.date = params.date;
  if (!session.date) session.date = todayStr();
  await refresh();
}

async function refresh() {
  if (!root) return;
  if (!cfg.ready()) { root.replaceChildren(setupNotice()); return; }
  const date = session.date;
  const cached = getDayCache(date);
  if (cached) {
    S = { date, logs: cached.logs, meta: cached.meta, activity: getActCache(date) };
    render();
  } else {
    root.replaceChildren(h('div', { class: 'skeleton' }), h('div', { class: 'skeleton' }), h('div', { class: 'skeleton' }));
  }
  try {
    const prevSig = S && S.date === date ? JSON.stringify({ logs: S.logs, meta: S.meta, activity: S.activity }) : '';
    const loaded = await loadData(date);
    if (!root || session.date !== date) return;
    S = loaded;
    if (!cached || JSON.stringify({ logs: S.logs, meta: S.meta, activity: S.activity }) !== prevSig) {
      // 若使用者正在輸入體重，避免背景更新搶走焦點
      const active = document.activeElement;
      const typing = active && active.tagName === 'INPUT' && root.contains(active);
      if (!typing) render();
    }
  } catch (e) {
    if (!root || session.date !== date) return;
    if (cached) toast('背景更新失敗：' + api.friendly(e), 'error');
    else root.replaceChildren(errorView(e));
  }
}

function setupNotice() {
  return h('div', { class: 'card stack' },
    h('div', { class: 'card-title' }, '尚未連線'),
    h('p', { class: 'muted' }, '請先到「設定」填寫 GAS 網址與 Token。'),
    h('button', { class: 'btn', onClick: () => navigate('settings') }, '前往設定'));
}
function errorView(e) {
  return h('div', { class: 'card stack' },
    h('div', { class: 'card-title' }, '載入失敗'),
    h('p', { class: 'warn-text' }, api.friendly(e)),
    h('button', { class: 'btn ghost', onClick: refresh }, '重新載入'));
}

async function loadData(date) {
  const [logs, meta, activity] = await Promise.all([
    api.call('logs_list', { from: date, to: date }),
    api.call('meta_get', { date }),
    api.call('activity_get', { date }).catch(() => null)
  ]);
  let finalMeta = meta;
  // 今日首次開啟：寫入當日模式與目標快照
  if (!meta && date === todayStr()) {
    const t = targetsForDay(getSettings(), '休息日');
    const savedMeta = await api.call('meta_save', { date, day_type: '休息日', ...toMetaFields(t) });
    finalMeta = stripEarned(savedMeta);
    notifyEarned(savedMeta);
  }
  setDayCache(date, logs, finalMeta);
  setActCache(date, activity);
  return { date, logs, meta: finalMeta, activity };
}

const dayType = () => (S.meta && S.meta.day_type) || '休息日';
function targets() {
  if (dayType() === '重訓日' && hasRecordedExercise(S && S.activity)) {
    return targetsForDay(getSettings(), '重訓日', S.activity);
  }
  if (hasTargets(S.meta)) return targetsFromMeta(S.meta);
  return targetsForDay(getSettings(), dayType(), S && S.activity);
}
const hideWarn = () => dayType() === 'Cheat Day' && getSettings().cheat.hideWarn;

/** 寫入每日狀態；若該日尚無資料，同步帶入目前模式與目標快照 */
async function metaSave(extra) {
  const date = S.date;
  const snap = S.meta && hasTargets(S.meta) ? {} : { day_type: dayType(), ...toMetaFields(targets()) };
  const savedRaw = await api.call('meta_save', { date, ...snap, ...extra });
  const saved = stripEarned(savedRaw);
  setDayMeta(date, saved);
  if (S && S.date === date) S.meta = saved;
  notifyEarned(savedRaw);
  return saved;
}

/* ------------------------------ 畫面 ------------------------------ */
function render() {
  root.replaceChildren(
    dateBar(),
    modeSwitch(),
    petCapsule(),
    summaryCard(),
    activityCard(),
    h('div', { class: 'grid2', style: 'margin-top:12px' }, waterCard(), weightCard()),
    ...MEALS.map(mealSection),
    ...(SEL.on ? [h('div', { style: 'height:76px' }), selBar()] : [])
  );
}

function dateBar() {
  const isToday = S.date === todayStr();
  const go = (d) => { exitSel(); session.date = d; refresh(); };
  const dateInput = h('input', { type: 'date', value: S.date, onChange: (e) => { if (e.target.value) go(e.target.value); } });
  return h('div', { class: 'date-bar' },
    h('button', { class: 'icon-btn bordered', 'aria-label': '前一天', onClick: () => go(addDays(S.date, -1)), html: ico('left').innerHTML }),
    h('div', { class: 'date-label' }, labelDate(S.date), isToday ? h('span', { class: 'muted small', style: 'margin-left:6px;font-weight:400' }, '今天') : null, dateInput),
    isToday ? null : h('button', { class: 'btn ghost sm', onClick: () => go(todayStr()) }, '回今天'),
    h('button', { class: 'icon-btn bordered', 'aria-label': '後一天', onClick: () => go(addDays(S.date, 1)), html: ico('right').innerHTML })
  );
}

function modeSwitch() {
  const cur = dayType();
  return h('div', { class: 'seg', style: 'margin-bottom:12px' }, DAY_TYPES.map((t) =>
    h('button', { class: t === cur ? 'active' : '', onClick: () => switchMode(t) }, t)));
}

async function switchMode(t) {
  if (t === dayType()) return;
  const prev = S.meta;
  const tg = targetsForDay(getSettings(), t, S && S.activity);
  const nextMeta = { ...(S.meta || { date: S.date }), day_type: t, ...toMetaFields(tg) };
  S.meta = nextMeta;
  setDayMeta(S.date, nextMeta);
  render();
  try {
    await metaSave({ day_type: t, ...toMetaFields(tg) });
  } catch (e) {
    S.meta = prev;
    setDayMeta(S.date, prev);
    render();
    toast(api.friendly(e), 'error');
  }
}

let petFetching = false;
function petCapsule() {
  const cached = getPetCache();
  const btn = h('button', { class: 'pet-capsule', type: 'button', onClick: () => navigate('cat'), 'aria-label': '前往貓房' });
  const fill = (p) => {
    const sat = p ? Math.round(p.satiety) : 0;
    const catId = p ? p.active_cat : 'cat_charcoal';
    btn.replaceChildren(
      h('span', { class: 'avatar', html: catHeadSvg(catId, 24) }),
      h('span', { class: 'cap-txt' }, p ? `${fmt(p.points)} 積分` : '貓房'),
      p ? h('span', { class: 'cap-txt muted' }, `連續 ${p.streak_days} 天`) : null,
      p ? h('span', { class: 'cap-bar' },
        h('span', { class: 'bar' }, h('i', { style: `width:${sat}%;background:var(--fat)` })),
        h('span', null, `${sat}%`)) : h('span', { class: 'cap-txt muted', style: 'margin-left:auto' }, '進入'));
  };
  fill(cached);
  const stale = !cached || !cached._fetched || (Date.now() - cached._fetched > 120000);
  if (stale && cfg.ready() && !petFetching) {
    petFetching = true;
    api.call('getPetState').then((s) => {
      setPetCache(s);
      if (btn.isConnected) fill(s);
    }).catch(() => { /* 背景同步失敗時維持安靜 */ }).finally(() => { petFetching = false; });
  }
  return btn;
}

function summaryCard() {
  const tg = targets();
  const sum = sumLogs(S.logs);
  const hw = hideWarn();
  const remain = tg.calories - sum.calories;
  const over = remain < 0;
  const useWarn = over && !hw;
  const pct = Math.min(100, (sum.calories / (tg.calories || 1)) * 100);

  const macro = (label, key, color, warnable) => {
    const e = sum[key], t = tg[key];
    const o = warnable && !hw && e > t;
    return h('div', { class: 'macro-row' },
      h('div', { class: 'head' },
        h('span', { class: 'l' }, h('i', { class: 'dot', style: `background:${color}` }), label),
        h('span', { class: o ? 'warn-text' : '' }, `${fmt(e, 0)} / ${fmt(t, 0)} g`)),
      h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, (e / (t || 1)) * 100)}%;background:${o ? 'var(--warn)' : color}` })));
  };

  const dynTrain = dayType() === '重訓日' && hasRecordedExercise(S && S.activity);
  const dynActive = dynTrain ? Math.round(Number(S.activity.active_kcal) || 0) : 0;
  const dynAdd = dynTrain ? Math.max(0, dynActive - 150) : 0;

  return h('div', { class: 'card' },
    h('div', { class: 'row between' },
      h('div', null,
        h('div', { class: 'card-title', style: 'margin:0 0 4px' }, hw && over ? '與目標差距' : (over ? '已超標' : '剩餘熱量')),
        h('div', { class: 'big-num' + (useWarn ? ' warn-text' : '') },
          fmt(Math.abs(remain)), h('span', { class: 'big-unit' }, 'kcal'))),
      h('div', { style: 'text-align:right' },
        h('div', { class: 'muted small' }, '已攝取 / 目標'),
        h('div', { style: 'font-weight:600' }, `${fmt(sum.calories)} / ${fmt(tg.calories)}`),
        dayTag())),
    dynTrain ? h('div', { class: 'hint', style: 'margin-top:6px' }, `重訓加成：活動熱量 ${fmt(dynActive)} - 150 = +${fmt(dynAdd)} kcal（增至碳水）`) : null,
    h('div', { class: 'bar', style: 'margin-top:12px' }, h('i', { style: `width:${pct}%;background:${useWarn ? 'var(--warn)' : 'var(--primary)'}` })),
    macro('蛋白質', 'protein', 'var(--protein)', false),
    macro('碳水化合物', 'carbs', 'var(--carbs)', true),
    macro('脂肪', 'fat', 'var(--fat)', true),
    macro('膳食纖維', 'fiber', 'var(--fiber)', false),
    extraSummary());
}

function extraSummary() {
  const ex = sumAll(S.logs);
  const rows = EXTRA.filter((e) => ex[e.k] > 0);
  if (!rows.length) return null;
  return h('details', { class: 'extra-sum' },
    h('summary', null, '更多營養（今日合計）'),
    h('div', { class: 'kv' }, rows.map((e) =>
      h('div', null, h('span', { class: 'muted' }, e.short || e.l), h('span', null, `${fmt(ex[e.k], e.u === 'mg' ? 0 : 1)} ${e.u}`)))));
}

function activityCard() {
  const a = S && S.activity;
  const steps = a ? (Number(a.steps) || 0) : 0;
  const kcal = a ? (Number(a.active_kcal) || 0) : 0;
  const mins = a ? (Number(a.exercise_minutes) || 0) : 0;
  let exList = [];
  if (a && a.exercises_json) {
    try { exList = JSON.parse(a.exercises_json) || []; } catch { exList = []; }
  }
  const metric = (val, unit, label) => h('div', null,
    h('div', { style: 'font-size:18px;font-weight:650;font-variant-numeric:tabular-nums' },
      val, h('span', { class: 'big-unit' }, unit)),
    h('div', { class: 'muted small' }, label));

  return h('div', { class: 'card', style: 'margin-top:12px' },
    h('div', { class: 'row between', style: 'margin-bottom:8px' },
      h('div', { class: 'card-title', style: 'margin:0' }, '今日活動'),
      a ? null : h('span', { class: 'muted small' }, '尚未同步')),
    h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px' },
      metric(fmt(steps), ' 步', '步數'),
      metric(fmt(kcal), ' kcal', '活動熱量'),
      metric(fmt(mins), ' 分', '運動時間')),
    exList.length ? h('div', { class: 'row wrap', style: 'margin-top:10px;gap:6px' },
      exList.map((e) => h('span', { class: 'tag' }, `${e.name || '運動'} ${fmt(e.minutes)} 分`))) : null);
}

function dayTag() {
  const t = dayType();
  return h('span', { class: 'tag ' + (t === '重訓日' ? 'train' : t === 'Cheat Day' ? 'cheat' : '') }, t);
}

function waterCard() {
  const target = getSettings().base.water || 2000;
  const cur = Number(S.meta && S.meta.water_ml) || 0;
  let step = Number(localStorage.getItem('dc_water_step')) || 200;
  const stepInput = numInput(step, { step: '50', onInput: () => { step = Number(stepInput.value) || 0; localStorage.setItem('dc_water_step', step); } });
  stepInput.style.cssText = 'height:30px;text-align:center;padding:0 4px;font-size:13px';
  const add = (d) => changeWater(Math.max(0, cur + d * (Number(stepInput.value) || 200)));
  return h('div', { class: 'card' },
    h('div', { class: 'card-title row' }, ico('droplet', 16), '飲水'),
    h('div', { style: 'font-size:20px;font-weight:650' }, fmt(cur), h('span', { class: 'big-unit' }, `/ ${fmt(target)} ml`)),
    h('div', { class: 'bar', style: 'margin:8px 0' }, h('i', { style: `width:${Math.min(100, (cur / target) * 100)}%;background:var(--protein)` })),
    h('div', { class: 'row' },
      h('button', { class: 'icon-btn bordered', 'aria-label': '減少飲水', onClick: () => add(-1), html: ico('minus').innerHTML }),
      h('div', { class: 'grow' }, stepInput),
      h('button', { class: 'icon-btn bordered', 'aria-label': '增加飲水', onClick: () => add(1), html: ico('plus').innerHTML })),
    h('div', { class: 'hint', style: 'margin-top:auto;padding-top:6px;text-align:center' }, '每次 ml（可自訂）'));
}

async function changeWater(v) {
  const prev = S.meta;
  const next = { ...(S.meta || { date: S.date }), water_ml: v };
  S.meta = next;
  setDayMeta(S.date, next);
  render();
  try { await metaSave({ water_ml: v }); } catch (e) { S.meta = prev; setDayMeta(S.date, prev); render(); toast(api.friendly(e), 'error'); }
}

function weightCard() {
  const w = S.meta && S.meta.weight_kg !== '' && S.meta.weight_kg !== undefined ? S.meta.weight_kg : '';
  const input = numInput(w, { step: '0.1' });
  const save = async (val, fromScale = false) => {
    const v = val !== undefined ? val : (input.value === '' ? '' : Number(input.value));
    try {
      await metaSave({ weight_kg: v });
      if (fromScale) {
        try { sessionStorage.setItem('dc_cat_happy', '1'); } catch (e) { /* ignore */ }
        toast(`已從體重計記錄：${v} kg`);
      } else {
        toast('體重已儲存');
      }
    } catch (e) { toast(api.friendly(e), 'error'); }
  };
  input.addEventListener('change', () => save());

  const btBtn = h('button', {
    class: 'icon-btn bordered',
    type: 'button',
    style: 'width:40px;height:40px;flex:none',
    title: '藍牙讀取小米體重計',
    'aria-label': '藍牙讀取小米體重計',
    onClick: () => openScaleSheet((kg) => {
      input.value = kg;
      save(kg, true);
    }),
    html: ico('bluetooth', 18).innerHTML
  });

  return h('div', { class: 'card' },
    h('div', { class: 'card-title row' }, ico('scale', 16), '晨起體重'),
    h('div', { class: 'row', style: 'margin-top:auto' },
      h('div', { class: 'grow' }, input),
      h('span', { class: 'muted small' }, 'kg'),
      btBtn),
    h('div', { class: 'hint', style: 'margin-top:auto;padding-top:6px' }, '輸入自動儲存或點藍牙讀取'));
}

function openScaleSheet(onApply) {
  if (!navigator.bluetooth) {
    toast('此瀏覽器不支援網頁藍牙，請改用 Android Chrome 或手動輸入', 'error', 3600);
    return;
  }
  let latest = null;
  let applied = false;
  let handle = null;

  const statusEl = h('div', { class: 'note-box' }, '準備搜尋小米體重計（一代）');
  const valEl = h('div', { class: 'big-num', style: 'text-align:center;margin:14px 0 4px' }, '--.--', h('span', { class: 'big-unit' }, 'kg'));
  const applyBtn = h('button', { class: 'btn', disabled: true }, '套用目前數字');
  const cancelBtn = h('button', { class: 'btn ghost' }, '取消');

  const s = openSheet('藍牙讀取小米體重計', [
    statusEl,
    valEl,
    h('div', { class: 'hint', style: 'text-align:center;margin-bottom:6px' }, '請先輕踩體重計讓螢幕亮起，穩定後將自動鎖定'),
    h('div', { class: 'grid2' }, cancelBtn, applyBtn)
  ], {
    onClose: () => { if (handle) handle.cancel(); }
  });

  const finalize = (kg) => {
    if (applied) return;
    applied = true;
    onApply(kg);
    setTimeout(() => s.close(), 650);
  };

  applyBtn.addEventListener('click', () => {
    if (latest === null) return;
    if (handle) handle.cancel();
    finalize(latest);
  });
  cancelBtn.addEventListener('click', () => s.close());

  handle = connectMiScale({
    onStatus: (msg) => { statusEl.textContent = msg; },
    onReading: (kg) => {
      latest = kg;
      valEl.replaceChildren(kg.toFixed(2), h('span', { class: 'big-unit' }, 'kg'));
      applyBtn.disabled = false;
    },
    onFinal: (kg) => finalize(kg)
  });
}

function mealSection(meal) {
  const items = S.logs.filter((l) => l.meal_type === meal);
  const sum = sumLogs(items);
  return h('section', { class: 'meal' },
    h('div', { class: 'meal-head' },
      h('div', null, h('span', { class: 'name' }, meal), h('span', { class: 'sub' }, `${fmt(sum.calories)} kcal`)),
      h('div', { class: 'acts' },
        h('button', { class: 'icon-btn', title: '複製昨日', 'aria-label': `複製昨日${meal}`, onClick: () => copyYesterday(meal), html: ico('copy').innerHTML }),
        h('button', { class: 'icon-btn', title: '存為套餐', 'aria-label': `將${meal}存為套餐`, onClick: () => saveCombo(meal, items), html: ico('layers').innerHTML }),
        h('button', { class: 'icon-btn', title: '新增', 'aria-label': `新增${meal}`, onClick: () => navigate('add', { meal, date: S.date }), html: ico('plus').innerHTML }))),
    h('div', { class: 'list' }, items.length ? items.map(logRow) : h('div', { class: 'empty' }, '尚無紀錄')));
}

function logRow(l) {
  const selected = SEL.ids.has(l.id);
  const extra = extraLine(l, '  ');
  const el = h('div', { class: 'item selectable' + (selected ? ' selected' : ''), role: 'button', tabindex: '0' },
    SEL.on ? h('span', { class: 'sel-dot', html: ico('check', 14).innerHTML }) : null,
    h('div', { class: 'grow' },
      h('div', { class: 't' }, l.food_name),
      h('div', { class: 's' }, `蛋白質 ${fmt(l.protein, 1)}  碳水 ${fmt(l.carbs, 1)}  脂肪 ${fmt(l.fat, 1)}  纖維 ${fmt(l.fiber, 1)}`),
      extra ? h('div', { class: 's' }, extra) : null),
    h('div', { class: 'k' }, fmt(l.calories), h('span', { class: 'muted small' }, ' kcal')));
  bindPress(el, l);
  return el;
}

/** 長按進入多選；多選模式下點擊為切換勾選，否則開啟編輯 */
function bindPress(el, l) {
  let timer = null, sx = 0, sy = 0, fired = false;
  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
  el.addEventListener('pointerdown', (e) => {
    fired = false; sx = e.clientX; sy = e.clientY;
    clear();
    if (SEL.on) return;
    timer = setTimeout(() => {
      timer = null; fired = true;
      try { if (navigator.vibrate) navigator.vibrate(14); } catch (er) { /* ignore */ }
      SEL.on = true; SEL.ids.add(l.id);
      render();
    }, 450);
  });
  el.addEventListener('pointermove', (e) => {
    if (timer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) clear();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => el.addEventListener(t, clear));
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('click', (e) => {
    if (fired) { fired = false; e.preventDefault(); return; }
    if (SEL.on) {
      if (SEL.ids.has(l.id)) SEL.ids.delete(l.id); else SEL.ids.add(l.id);
      if (!SEL.ids.size) exitSel();
      render();
    } else {
      editLog(l);
    }
  });
}

function selBar() {
  const n = SEL.ids.size;
  const allOn = S.logs.length > 0 && S.logs.every((x) => SEL.ids.has(x.id));
  return h('div', { class: 'sel-bar' },
    h('span', { class: 'cnt' }, `已選 ${n} 項`),
    h('button', {
      class: 'btn ghost', onClick: () => {
        if (allOn) SEL.ids.clear(); else S.logs.forEach((x) => SEL.ids.add(x.id));
        if (!SEL.ids.size) exitSel();
        render();
      }
    }, allOn ? '取消全選' : '全選'),
    h('button', { class: 'btn ghost', onClick: saveSelectedCombo }, '存成套餐'),
    h('button', { class: 'btn', onClick: deleteSelected }, '刪除'),
    h('button', { class: 'icon-btn bordered', 'aria-label': '結束多選', onClick: () => { exitSel(); render(); }, html: ico('x').innerHTML }));
}

function selectedLogs() { return S.logs.filter((x) => SEL.ids.has(x.id)); }

async function deleteSelected() {
  const items = selectedLogs();
  if (!items.length) return;
  if (!(await confirmDialog(`確定刪除已選的 ${items.length} 筆紀錄？`, '刪除'))) return;
  const ids = items.map((x) => x.id);
  try {
    await withBusy(api.call('logs_delete_many', { ids }), '刪除中');
    S.logs = S.logs.filter((x) => !ids.includes(x.id));
    setDayCache(S.date, S.logs, S.meta);
    exitSel();
    render();
    toast(`已刪除 ${ids.length} 筆`);
  } catch (e) { toast(api.friendly(e), 'error'); }
}

function saveSelectedCombo() {
  const items = selectedLogs();
  if (!items.length) return;
  const meals = [...new Set(items.map((x) => x.meal_type))];
  saveCombo(meals.length === 1 ? meals[0] : '自選', items, () => { exitSel(); render(); });
}

async function copyYesterday(meal) {
  try {
    const r = await withBusy(api.call('logs_copy_meal', { fromDate: addDays(S.date, -1), toDate: S.date, meal_type: meal }), '複製中');
    if (!r.count) { toast(`前一天沒有${meal}紀錄`); return; }
    notifyEarned(r);
    if (r.items && r.items.length) {
      S.logs = [...S.logs, ...r.items];
      setDayCache(S.date, S.logs, S.meta);
      render();
    } else {
      await refresh();
    }
    toast(`已複製 ${r.count} 筆`);
  } catch (e) { toast(api.friendly(e), 'error'); }
}

function saveCombo(meal, items, done) {
  if (!items.length) { toast('這一餐尚無紀錄'); return; }
  const name = textInput(meal === '自選' ? '自選組合' : `${meal}常吃組合`);
  const tot = sumAll(items);
  const s = openSheet('存為套餐組合', [
    field('套餐名稱', name),
    h('div', { class: 'list' }, items.map((l) => h('div', { class: 'item' },
      h('div', { class: 'grow t' }, l.food_name),
      h('div', { class: 'k' }, fmt(l.calories))))),
    h('div', { class: 'hint' }, `包含 ${items.length} 項，合計 ${fmt(tot.calories)} kcal。存入個人食物庫後，可在「新增」搜尋並加入，也能再編輯內容。`),
    h('button', {
      class: 'btn block', onClick: async () => {
        if (!name.value.trim()) { toast('請輸入名稱', 'error'); return; }
        const combo = items.map((l) => ({
          food_name: l.food_name, barcode: l.barcode, servings: Number(l.servings) || 1,
          ...pickAll(l)
        }));
        try {
          await withBusy(api.call('food_save', {
            food: { item_type: '套餐', food_name: name.value.trim(), serving_size: `共 ${items.length} 項`, ...round(tot), combo_items_json: JSON.stringify(combo) }
          }), '儲存中');
          s.close(); toast('已存入個人食物庫');
          if (done) done();
        } catch (e) { toast(api.friendly(e), 'error'); }
      }
    }, '儲存')
  ]);
}
const round = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, round1(v)]));

function editLog(l) {
  const cur = { ...l };
  let sv = Number(l.servings) || 1;
  const inputs = {};
  const mk = (k, label) => {
    const i = numInput(cur[k], { onInput: () => { cur[k] = Number(i.value) || 0; } });
    inputs[k] = i;
    return field(label, i);
  };
  const name = textInput(cur.food_name, { onInput: () => { cur.food_name = name.value; } });
  const meal = h('select', { onChange: () => { cur.meal_type = meal.value; } }, MEALS.map((m) => h('option', { value: m }, m)));
  meal.value = cur.meal_type;
  const servI = numInput(sv, {
    step: '0.25', onInput: () => {
      const n = Number(servI.value);
      if (n > 0 && sv > 0) {
        const r = n / sv;
        for (const k of ALLNUT) { cur[k] = round1((Number(cur[k]) || 0) * r); inputs[k].value = cur[k] || (k in extraInputs ? '' : cur[k]); }
        sv = n; cur.servings = n;
      }
    }
  });
  const extraInputs = {};
  const mkx = (e) => {
    const i = numInput(cur[e.k], { onInput: () => { cur[e.k] = i.value === '' ? '' : Number(i.value) || 0; } });
    inputs[e.k] = i; extraInputs[e.k] = i;
    return field(`${e.l} (${e.u})`, i);
  };
  const s = openSheet('編輯紀錄', [
    field('名稱', name),
    h('div', { class: 'form-grid' },
      field('餐別', meal),
      field('份量倍數（自動等比換算）', servI),
      mk('calories', '熱量 (kcal)'), mk('protein', '蛋白質 (g)'),
      mk('carbs', '碳水 (g)'), mk('fat', '脂肪 (g)'), mk('fiber', '纖維 (g)')),
    h('details', { class: 'more-nut' }, h('summary', null, '更多營養成分'),
      h('div', { class: 'form-grid' }, EXTRA.map(mkx))),
    h('div', { class: 'grid2' },
      h('button', {
        class: 'btn ghost', onClick: async () => {
          if (!(await confirmDialog('確定刪除這筆紀錄？', '刪除'))) return;
          try {
            await withBusy(api.call('logs_delete', { id: l.id }), '刪除中');
            S.logs = S.logs.filter((x) => x.id !== l.id);
            setDayCache(S.date, S.logs, S.meta);
            s.close();
            render();
          } catch (e) { toast(api.friendly(e), 'error'); }
        }
      }, '刪除'),
      h('button', {
        class: 'btn', onClick: async () => {
          try {
            const savedRaw = await withBusy(api.call('logs_update', { ...cur, servings: sv }), '儲存中');
            const updated = stripEarned(savedRaw);
            notifyEarned(savedRaw);
            S.logs = S.logs.map((x) => (x.id === l.id ? updated : x));
            setDayCache(S.date, S.logs, S.meta);
            s.close();
            render();
          } catch (e) { toast(api.friendly(e), 'error'); }
        }
      }, '儲存'))
  ]);
}
