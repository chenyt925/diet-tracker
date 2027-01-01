import { h, fmt, field, numInput, textInput, toast, withBusy, pageTitle } from '../ui.js';
import * as api from '../api.js';
import { cfg } from '../config.js';
import { getSettings, saveSettings, getPetCache } from '../store.js';
import { ACTIVITY, GOALS, suggest, tdeeOf, bmr, cheatCalories } from '../calc.js';
import { navigate } from '../router.js';

export const tab = { id: 'settings', label: '設定', icon: 'settings', mount };

function mount(root, params = {}) {
  const W = JSON.parse(JSON.stringify(getSettings())); // 工作副本
  const refs = {};

  /* ---------- 連線 ---------- */
  const urlI = h('input', { type: 'url', value: cfg.url(), placeholder: 'https://script.google.com/macros/s/.../exec' });
  const tokI = h('input', { type: 'password', value: cfg.token(), placeholder: 'APP_TOKEN' });
  const saveConn = () => { cfg.set({ url: urlI.value.trim(), token: tokI.value.trim() }); };
  const conn = h('div', { class: 'card stack' },
    h('div', { class: 'card-title', style: 'margin:0' }, '後端連線'),
    params.firstRun ? h('div', { class: 'note-box' }, '第一次使用：請填入 GAS Web App 網址與 APP_TOKEN。') : null,
    field('GAS Web App 網址', urlI),
    field('APP_TOKEN', tokI),
    h('div', { class: 'grid3' },
      h('button', { class: 'btn ghost sm', onClick: () => { saveConn(); toast('連線資料已儲存'); } }, '儲存'),
      h('button', {
        class: 'btn ghost sm', onClick: async () => {
          saveConn();
          try {
            const r = await withBusy(api.call('ping'), '測試連線');
            toast(`連線成功，模型：${r.model}，${r.hasGeminiKey ? '已設定' : '尚未設定'} Gemini 金鑰`);
          } catch (e) { toast(api.friendly(e), 'error'); }
        }
      }, '測試連線'),
      h('button', {
        class: 'btn ghost sm', onClick: async () => {
          saveConn();
          try {
            const r = await withBusy(api.call('init'), '初始化中');
            toast(r.created.length ? `已建立：${r.created.join('、')}` : '工作表皆已存在，無需變更');
          } catch (e) { toast(api.friendly(e), 'error'); }
        }
      }, '初始化')));

  /* ---------- 精靈 ---------- */
  const P = W.profile;
  const gender = h('div', { class: 'seg' }, [['male', '男'], ['female', '女']].map(([v, l]) =>
    h('button', { class: P.gender === v ? 'active' : '', onClick: () => { P.gender = v; gender.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', ['male', 'female'][i] === v)); update(); } }, l)));
  const bind = (key, step) => { const i = numInput(P[key], { step, onInput: () => { P[key] = Number(i.value) || 0; update(); } }); return i; };
  const act = h('select', { onChange: () => { P.activity = Number(act.value); update(); } }, ACTIVITY.map((a) => h('option', { value: a.v }, a.l)));
  act.value = P.activity;

  refs.bmr = h('b', null); refs.tdee = h('b', null);
  refs.goalBtns = GOALS.map((g) => {
    const kc = h('span', { class: 'muted' });
    const b = h('button', { class: 'goal-btn', onClick: () => applyGoal(g.key) }, h('span', null, g.label), kc);
    return { g, b, kc };
  });
  refs.basis = h('div', { class: 'total-box' });

  const wizard = h('div', { class: 'card stack' },
    h('div', { class: 'card-title', style: 'margin:0' }, '個人化目標建議精靈'),
    field('性別', gender),
    h('div', { class: 'form-grid' }, field('年齡', bind('age', '1')), field('身高 (cm)', bind('height', '0.1')), field('體重 (kg)', bind('weight', '0.1')), field('活動量', act)),
    h('div', { class: 'row between' }, h('span', { class: 'muted' }, 'BMR 基礎代謝'), h('span', null, refs.bmr, ' kcal')),
    h('div', { class: 'row between' }, h('span', { class: 'muted' }, 'TDEE 每日總消耗'), h('span', null, refs.tdee, ' kcal')),
    h('div', { class: 'section-title', style: 'margin:4px 0' }, '選擇目標模式（一鍵帶入，可再微調）'),
    h('div', { class: 'goal-btns' }, refs.goalBtns.map((x) => x.b)),
    refs.basis);

  /* ---------- 基準目標 ---------- */
  const B = W.base;
  const baseInputs = {};
  const baseField = (k, label) => {
    const i = numInput(B[k], { onInput: () => { B[k] = Number(i.value) || 0; update(); } });
    baseInputs[k] = i;
    return field(label, i);
  };
  refs.macroCheck = h('div', { class: 'hint' });
  const base = h('div', { class: 'card stack' },
    h('div', { class: 'card-title', style: 'margin:0' }, '休息日基準目標'),
    h('div', { class: 'form-grid' },
      baseField('calories', '熱量 (kcal)'), baseField('protein', '蛋白質 (g)'),
      baseField('carbs', '碳水 (g)'), baseField('fat', '脂肪 (g)'),
      baseField('fiber', '膳食纖維 (g)'), baseField('water', '每日飲水 (ml)')),
    refs.macroCheck);

  /* ---------- 模式規則 ---------- */
  const addK = numInput(W.train.addKcal, { onInput: () => { W.train.addKcal = Number(addK.value) || 0; update(); } });
  const addC = numInput(W.train.addCarbs, { onInput: () => { W.train.addCarbs = Number(addC.value) || 0; update(); } });
  const mult = numInput(W.cheat.mult, { step: '0.01', onInput: () => { W.cheat.mult = Number(mult.value) || 1.15; update(); } });
  const cheatCal = numInput(W.cheat.calories || '', { onInput: () => { W.cheat.calories = Number(cheatCal.value) || null; update(); } });
  const hide = h('input', { type: 'checkbox', checked: W.cheat.hideWarn, onChange: () => { W.cheat.hideWarn = hide.checked; } });
  refs.modeInfo = h('div', { class: 'hint' });
  const modes = h('div', { class: 'card stack' },
    h('div', { class: 'card-title', style: 'margin:0' }, '每日模式規則'),
    h('div', { class: 'section-title', style: 'margin:0' }, '重訓日'),
    h('div', { class: 'form-grid' }, field('增加熱量 (kcal)', addK), field('增加碳水 (g)', addC)),
    h('div', { class: 'hint' }, '增量優先加在碳水化合物，蛋白質與脂肪不變。'),
    h('div', { class: 'section-title', style: 'margin:6px 0 0' }, 'Cheat Day'),
    h('div', { class: 'form-grid' }, field('TDEE 倍率', mult), field('固定熱量上限（空白＝依倍率）', cheatCal)),
    h('label', { class: 'check' }, hide, h('span', null, 'Cheat Day 隱藏超標警示色')),
    h('div', { class: 'hint' }, '開啟時僅客觀呈現數字與蛋白質進度，不顯示陶土警示色。'),
    refs.modeInfo);

  const saveBtn = h('button', {
    class: 'btn block sticky-save', onClick: async () => {
      saveConn();
      const r = await withBusy(saveSettings(W), '儲存並同步');
      toast(r.synced ? '設定已儲存並同步到雲端' : `已儲存於本機；同步未完成：${r.error}`, r.synced ? 'info' : 'error');
    }
  }, '儲存並同步');

  function applyGoal(key) {
    W.goal = key;
    const s = suggest(key, P);
    Object.assign(B, { calories: s.calories, protein: s.protein, carbs: s.carbs, fat: s.fat, fiber: s.fiber, water: s.water });
    for (const k of Object.keys(baseInputs)) baseInputs[k].value = B[k];
    update();
  }

  function update() {
    const b = bmr(P), t = tdeeOf(P);
    refs.bmr.textContent = fmt(b);
    refs.tdee.textContent = fmt(t);
    refs.goalBtns.forEach(({ g, b: btn, kc }) => {
      kc.textContent = `${fmt(suggest(g.key, P).calories)} kcal`;
      btn.classList.toggle('active', W.goal === g.key);
    });
    const s = suggest(W.goal, P);
    const g = GOALS.find((x) => x.key === W.goal);
    refs.basis.replaceChildren(
      kv('計算依據', g.label),
      kv('BMR（Mifflin-St Jeor）', `${fmt(s.bmr)} kcal`),
      kv('TDEE（BMR x ${P.activity}）'.replace('${P.activity}', P.activity), `${fmt(s.tdee)} kcal`),
      kv(s.delta < 0 ? '每日熱量赤字' : s.delta > 0 ? '每日熱量盈餘' : '熱量差額', `${s.delta > 0 ? '+' : ''}${fmt(s.delta)} kcal`),
      kv('每公斤體重蛋白質', `${g.p} g / kg`),
      kv('脂肪佔總熱量', `${Math.round(g.f * 100)}%`));
    const kcalFromMacro = B.protein * 4 + B.carbs * 4 + B.fat * 9;
    refs.macroCheck.textContent = `三大營養素換算約 ${fmt(kcalFromMacro)} kcal（目標 ${fmt(B.calories)} kcal）`;
    const cc = cheatCalories(W);
    refs.modeInfo.textContent = `重訓日目標：${fmt(B.calories + W.train.addKcal)} kcal，碳水 ${fmt(B.carbs + W.train.addCarbs)} g。Cheat Day 熱量上限：${fmt(cc)} kcal。`;
  }
  const kv = (k, v) => h('div', { class: 'kv' }, h('span', { class: 'muted' }, k), h('b', null, v));

  const copyLockscreen = async () => {
    const pet = getPetCache() || {};
    const cat = pet.active_cat || 'cat_oat';
    const decor = Array.isArray(pet.placed_decor) ? pet.placed_decor : [];
    const wp = decor.find((id) => /^wp_[1-4]$/.test(id)) || '';
    const qs = new URLSearchParams();
    qs.set('cat', cat);
    if (decor.length) qs.set('decor', decor.join(','));
    if (wp) qs.set('wp', wp);
    qs.set('barcode', '/YO8Y9O2');
    qs.set('label', '(925)手機條碼:/YO8Y9O2');
    qs.set('top', '31.5');
    qs.set('barcodeTop', '60');
    const url = new URL('./lockscreen.html?' + qs.toString(), location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      toast('已複製鎖屏桌布網址');
    } catch {
      window.prompt('請手動複製以下網址：', url);
    }
  };
  const lockCard = h('div', { class: 'card stack' },
    h('div', { class: 'card-title', style: 'margin:0' }, '動態鎖屏桌布'),
    h('div', { class: 'hint' }, '將目前選用的貓咪、擺飾、壁紙與手機載具條碼組成獨立滿版頁面，可直接貼入動態桌布 App 使用。'),
    h('div', { class: 'grid2' },
      h('button', { class: 'btn ghost sm', onClick: copyLockscreen }, '複製鎖屏桌布網址'),
      h('a', { class: 'btn ghost sm', href: './lockscreen.html', target: '_blank', rel: 'noopener', style: 'text-decoration:none;text-align:center' }, '開啟預覽')));

  update();
  root.replaceChildren(pageTitle('設定'), conn, h('div', { style: 'height:12px' }), lockCard, h('div', { style: 'height:12px' }), wizard, h('div', { style: 'height:12px' }), base,
    h('div', { style: 'height:12px' }), modes, saveBtn,
    h('p', { class: 'hint', style: 'text-align:center;margin-top:12px' }, '設定會同步儲存於雲端，換裝置時自動帶入。'));
  if (params.firstRun) window.scrollTo(0, 0);
}
