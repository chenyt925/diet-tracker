import { h, ico, fmt, round1, field, numInput, textInput, toast, withBusy, openSheet, confirmDialog, backRow, pageTitle } from '../ui.js';
import * as api from '../api.js';
import { cfg, MEALS, NUT } from '../config.js';
import {
  session, appendDayLogs,
  getFoodCache, setFoodCache, isFoodCacheFresh, upsertFoodCache, removeFoodCache,
  getOffCache, setOffCache
} from '../store.js';
import { searchCommonFoods } from '../commonFoods.js';
import { notifyEarned } from '../points.js';
import { todayStr, nowHm, guessMeal } from '../calc.js';
import { navigate } from '../router.js';
import { pickImage, compress } from '../image.js';

let root = null;
let ctx = { meal: '午餐', date: todayStr() };
let cleanup = null;

export const tab = {
  id: 'add', label: '新增', icon: 'plus',
  mount(el, params = {}) {
    root = el;
    ctx = { meal: params.meal || guessMeal(), date: params.date || session.date || todayStr() };
    home();
  },
  unmount() { runCleanup(); root = null; }
};

function runCleanup() { if (cleanup) { const c = cleanup; cleanup = null; try { c(); } catch (e) { /* ignore */ } } }
function show(...nodes) { runCleanup(); root.replaceChildren(...nodes); window.scrollTo(0, 0); }
const needCfg = () => { if (!cfg.ready()) { toast('請先到「設定」完成後端連線', 'error'); return false; } return true; };
const zero = () => ({ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

/* ============================== 首頁 ============================== */
function home() {
  const dateI = h('input', { type: 'date', value: ctx.date, onChange: () => { if (dateI.value) ctx.date = dateI.value; } });
  const chips = h('div', { class: 'chips' }, MEALS.map((m) => h('button', {
    class: 'chip' + (m === ctx.meal ? ' active' : ''),
    onClick: (e) => { ctx.meal = m; chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.textContent === m)); }
  }, m)));
  const searchI = h('input', { type: 'search', placeholder: '搜尋個人庫、常見食材或線上庫' });
  const goSearch = () => {
    const val = searchI.value.trim();
    if (!needCfg()) return;
    viewLibrary({ q: val, source: 'local' });
  };
  searchI.addEventListener('keydown', (e) => { if (e.key === 'Enter') goSearch(); });
  const method = (icn, title, desc, fn) => h('button', { class: 'method', onClick: () => { if (needCfg()) fn(); } },
    ico(icn, 22), h('div', { class: 'm-t' }, title), h('div', { class: 'm-d' }, desc));
  show(
    pageTitle('新增紀錄'),
    h('div', { class: 'card stack' },
      field('餐別', chips),
      field('日期', dateI)),
    h('div', { class: 'row', style: 'margin-top:12px' },
      h('div', { class: 'grow' }, searchI),
      h('button', { class: 'btn', type: 'button', onClick: goSearch }, ico('search', 16), '搜尋')),
    h('div', { class: 'section-title' }, '選擇輸入方式'),
    h('div', { class: 'method-grid' },
      method('barcode', '掃條碼 / 拍標示', '包裝食品或超商鮮食', viewBarcode),
      method('utensils', '外食估算', '拍餐點或文字描述', viewEatOut),
      method('chef', '自煮食材', '拍食材，依克數換算', viewCook),
      method('pencil', '手動輸入', '自行填寫數值', () => foodForm({ source: '手動', per: zero(), servings: 1, saveDb: false }, home))));
}

/* ============================== 儲存紀錄 ============================== */
async function saveLogs(items, after) {
  const payload = items.map((i) => ({ date: ctx.date, time: nowHm(), meal_type: ctx.meal, ...i }));
  const r = await withBusy(api.call('logs_add', { items: payload }), '儲存中');
  if (r && r.items) appendDayLogs(ctx.date, r.items);
  toast(`已加入${ctx.meal}（${items.length} 筆）`);
  notifyEarned(r);
  session.date = ctx.date;
  navigate('today', { date: ctx.date });
  if (after) after();
}

/* ============================== 單品確認表單 ============================== */
/**
 * f: { food_name, brand, barcode, serving_size, per:{...}, servings, source, saveDb, bases?, note?, warnNote? }
 * 每份數值 x 份數 = 本次紀錄的總量
 */
function foodForm(f, back) {
  const per = { ...zero(), ...f.per };
  let servings = f.servings ?? 1;
  const st = { name: f.food_name || '', brand: f.brand || '', barcode: f.barcode || '', serving: f.serving_size || '1 份', saveDb: !!f.saveDb };
  const totals = h('div', { class: 'total-box' });
  const inputs = {};
  const redraw = () => {
    totals.replaceChildren(h('div', { class: 'muted small' }, `本次合計（每份 x ${servings}）`),
      h('div', null, h('b', null, fmt(per.calories * servings, 0)), ' kcal　蛋白質 ', fmt(per.protein * servings, 1),
        ' g　碳水 ', fmt(per.carbs * servings, 1), ' g　脂肪 ', fmt(per.fat * servings, 1), ' g　纖維 ', fmt(per.fiber * servings, 1), ' g'));
  };
  const mk = (k, label) => { const i = numInput(per[k], { onInput: () => { per[k] = Number(i.value) || 0; redraw(); } }); inputs[k] = i; return field(label, i); };
  const serv = numInput(servings, { step: '0.25', onInput: () => { servings = Number(serv.value) || 0; redraw(); } });
  const nameI = textInput(st.name, { placeholder: '食物名稱', onInput: () => { st.name = nameI.value; } });
  const servSize = textInput(st.serving, { onInput: () => { st.serving = servSize.value; } });
  const barI = textInput(st.barcode, { placeholder: '可空', onInput: () => { st.barcode = barI.value.trim(); } });
  const save = h('input', { type: 'checkbox', checked: st.saveDb, onChange: () => { st.saveDb = save.checked; } });

  let basesBar = null;
  if (f.bases && f.bases.length > 1) {
    basesBar = h('div', { class: 'seg' }, f.bases.map((b, idx) => h('button', {
      class: idx === 0 ? 'active' : '',
      onClick: () => {
        basesBar.querySelectorAll('button').forEach((x, j) => x.classList.toggle('active', j === idx));
        Object.assign(per, zero(), b.per);
        for (const k of NUT) inputs[k].value = per[k];
        st.serving = b.serving_size; servSize.value = b.serving_size;
        redraw();
      }
    }, `採用${b.label}`)));
  }

  const saveToDbOnly = async () => {
    const savedFood = await withBusy(
      api.call('food_save', { food: { item_type: '單品', barcode: st.barcode, food_name: st.name.trim(), brand: st.brand, serving_size: st.serving, ...Object.fromEntries(NUT.map((k) => [k, round1(per[k])])) } }),
      '儲存至個人食物庫'
    );
    if (savedFood) upsertFoodCache(savedFood);
    return savedFood;
  };

  let actions;
  if (f.splitSave) {
    actions = h('div', { class: 'stack', style: 'margin-top:12px;gap:8px' },
      h('button', {
        class: 'btn ghost block', onClick: async () => {
          if (!st.name.trim()) { toast('請輸入食物名稱', 'error'); return; }
          try {
            await saveToDbOnly();
            toast(`已加入個人食物庫：${st.name.trim()}`);
            home();
          } catch (e) { toast(api.friendly(e), 'error'); }
        }
      }, '加入個人食物庫'),
      h('button', {
        class: 'btn block', onClick: async () => {
          if (!st.name.trim()) { toast('請輸入食物名稱', 'error'); return; }
          if (!(servings > 0)) { toast('份數需大於 0', 'error'); return; }
          const tot = Object.fromEntries(NUT.map((k) => [k, round1(per[k] * servings)]));
          try {
            await saveToDbOnly();
            await saveLogs([{ food_name: st.name.trim(), barcode: st.barcode, servings, ...tot, source: f.source }]);
          } catch (e) { toast(api.friendly(e), 'error'); }
        }
      }, '加入個人食物庫及餐點'));
  } else {
    actions = h('button', {
      class: 'btn block', style: 'margin-top:12px', onClick: async () => {
        if (!st.name.trim()) { toast('請輸入食物名稱', 'error'); return; }
        if (!(servings > 0)) { toast('份數需大於 0', 'error'); return; }
        const tot = Object.fromEntries(NUT.map((k) => [k, round1(per[k] * servings)]));
        try {
          if (st.saveDb) {
            const savedFood = await api.call('food_save', { food: { item_type: '單品', barcode: st.barcode, food_name: st.name.trim(), brand: st.brand, serving_size: st.serving, ...Object.fromEntries(NUT.map((k) => [k, round1(per[k])])) } });
            if (savedFood) upsertFoodCache(savedFood);
          }
          await saveLogs([{ food_name: st.name.trim(), barcode: st.barcode, servings, ...tot, source: f.source }]);
        } catch (e) { toast(api.friendly(e), 'error'); }
      }
    }, '加入' + ctx.meal);
  }

  redraw();
  show(
    backRow('確認並調整', back),
    f.note ? h('div', { class: 'note-box' }, f.note) : null,
    f.warnNote ? h('div', { class: 'note-box warn' }, f.warnNote) : null,
    h('div', { class: 'card stack' },
      basesBar,
      field('名稱', nameI),
      h('div', { class: 'form-grid' },
        field('每份份量描述', servSize), field('條碼', barI),
        mk('calories', '每份熱量 (kcal)'), mk('protein', '每份蛋白質 (g)'),
        mk('carbs', '每份碳水 (g)'), mk('fat', '每份脂肪 (g)'),
        mk('fiber', '每份纖維 (g)'), field('食用份數', serv)),
      totals,
      f.splitSave ? null : h('label', { class: 'check' }, save, h('span', null, f.barcodeLabel ? '綁定條碼存入個人食物庫' : '同步存至個人食物庫'))),
    actions);
}

/* ============================== 掃條碼（三層瀑布） ============================== */
function viewBarcode() {
  const mount = h('div', { id: 'reader' });
  const manual = textInput('', { placeholder: '手動輸入條碼' });
  let scanner = null;
  let handled = false;

  const stop = async () => {
    if (scanner) { const s = scanner; scanner = null; try { await s.stop(); s.clear(); } catch (e) { /* ignore */ } }
  };
  cleanup = () => { stop(); };

  show(
    backRow('掃描條碼', home),
    mount,
    h('div', { class: 'hint', style: 'margin:6px 2px' }, '支援 EAN-13 / EAN-8 / UPC-A。查詢順序：個人食物庫 > Open Food Facts > AI 拍營養標示。'),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, manual),
      h('button', { class: 'btn', onClick: () => { const c = manual.value.trim(); if (c) onCode(c); } }, '查詢')),
    h('div', { style: 'margin-top:12px' }, h('button', { class: 'btn ghost block', onClick: () => viewLabel({}) }, '無條碼：改拍營養標示')));

  async function onCode(code) {
    if (handled) return;
    handled = true;
    await stop();
    try { await lookup(code); } catch (e) { toast(api.friendly(e), 'error'); handled = false; viewBarcode(); }
  }

  if (typeof Html5Qrcode === 'undefined') { toast('條碼元件載入失敗，請改用手動輸入條碼', 'error'); return; }
  scanner = new Html5Qrcode('reader', { formatsToSupport: [Html5QrcodeSupportedFormats.EAN_13, Html5QrcodeSupportedFormats.EAN_8, Html5QrcodeSupportedFormats.UPC_A], verbose: false });
  scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 140 } }, (txt) => onCode(txt), () => {})
    .catch(() => toast('無法開啟相機，請允許相機權限或手動輸入條碼', 'error'));
}

async function lookup(code) {
  // 第 1 層：個人食物庫
  const r = await withBusy(api.call('barcode_lookup', { barcode: code }), '查詢個人食物庫');
  if (r.layer === 1) {
    const d = r.food;
    foodForm({ food_name: d.food_name, brand: d.brand, barcode: code, serving_size: d.serving_size, per: pickNut(d), servings: 1, source: '個人庫', note: '資料來自個人食物庫。' }, viewBarcode);
    return;
  }
  // 第 2 層：Open Food Facts
  const off = await withBusy(fetchOff(code), '查詢 Open Food Facts');
  if (off && off.valid) {
    foodForm({ ...off.form, barcode: code, source: 'OpenFoodFacts', saveDb: true, splitSave: true, note: '資料來自 Open Food Facts（群眾建檔），請核對營養標示後再送出。' }, viewBarcode);
    return;
  }
  // 第 3 層：引導拍營養標示
  missing(code, off && off.found ? '資料庫有此商品，但營養數據不完整。' : '查無此條碼的營養資料。');
}

const pickNut = (d) => Object.fromEntries(NUT.map((k) => [k, Number(d[k]) || 0]));

async function fetchOff(code) {
  const cached = getOffCache('bc:' + code);
  if (cached) return cached;
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,serving_size,nutriments`);
    const j = await res.json();
    if (j.status !== 1 || !j.product) return { found: false };
    const p = j.product;
    const form = parseOffProduct({ ...p, code });
    if (!form) return { found: true, valid: false };
    const result = { found: true, valid: true, form };
    setOffCache('bc:' + code, result);
    return result;
  } catch (e) {
    return { found: false };
  }
}

function missing(code, msg) {
  show(
    backRow('查無完整資料', viewBarcode),
    h('div', { class: 'card stack' },
      h('div', { class: 'row' }, ico('alert', 18), h('b', null, msg)),
      h('div', { class: 'muted' }, `條碼 ${code}。可直接拍攝包裝背面的營養標示，由 AI 解析並綁定此條碼存入個人食物庫。`),
      h('button', { class: 'btn block', onClick: () => viewLabel({ barcode: code }) }, ico('camera'), '拍攝營養標示'),
      h('button', { class: 'btn ghost block', onClick: () => foodForm({ source: '手動', barcode: code, per: zero(), saveDb: true, barcodeLabel: true, splitSave: true }, () => missing(code, msg)) }, '改為手動輸入'),
      h('button', { class: 'btn ghost block', onClick: viewBarcode }, '重新掃描')));
}

/* ============================== 照片選取元件 ============================== */
function photoPicker() {
  let img = null;
  const box = h('div', { class: 'photo-box' }, '尚未選擇照片');
  const set = async (file) => {
    if (!file) return;
    try {
      img = await compress(file);
      box.replaceChildren(h('img', { src: img.dataUrl, alt: '預覽' }));
    } catch (e) { toast('圖片讀取失敗，請換一張', 'error'); }
  };
  const el = h('div', { class: 'stack' }, box,
    h('div', { class: 'grid2' },
      h('button', { class: 'btn ghost', onClick: async () => set(await pickImage(true)) }, ico('camera'), '拍照'),
      h('button', { class: 'btn ghost', onClick: async () => set(await pickImage(false)) }, ico('image'), '相簿')));
  return { el, get: () => img };
}

/* ============================== 拍營養標示（AI） ============================== */
function viewLabel({ barcode }) {
  const pp = photoPicker();
  show(
    backRow('拍攝營養標示', barcode ? () => missing(barcode, '請拍攝營養標示') : home),
    barcode ? h('div', { class: 'note-box' }, `將綁定條碼 ${barcode}`) : null,
    pp.el,
    h('button', {
      class: 'btn block', style: 'margin-top:12px', onClick: async () => {
        const img = pp.get();
        if (!img) { toast('請先選擇照片', 'error'); return; }
        try {
          const r = await withBusy(api.call('ai_label', { image_b64: img.b64, mime: img.mime }), 'AI 解析營養標示');
          const bases = [];
          const has = (o) => o && o.calories !== null && o.calories !== undefined;
          const norm = (o) => Object.fromEntries(NUT.map((k) => [k, round1(o[k] || 0)]));
          if (has(r.per_serving)) bases.push({ label: '每份', per: norm(r.per_serving), serving_size: r.serving_size_text || '1 份' });
          if (has(r.per_100)) bases.push({ label: '每100g/ml', per: norm(r.per_100), serving_size: '100g' });
          if (!bases.length) { toast('未能辨識出營養數值，請重拍或改用手動輸入', 'error'); return; }
          const notes = [];
          if (r.servings_per_package) notes.push(`本包裝含 ${r.servings_per_package} 份`);
          if (r.check_note) notes.push(r.check_note);
          const bad = r.check_note && !/合理/.test(r.check_note);
          foodForm({
            food_name: r.food_name, brand: r.brand || '', barcode: barcode || '', serving_size: bases[0].serving_size,
            per: bases[0].per, bases, servings: 1, source: 'AI標示', saveDb: true, barcodeLabel: true, splitSave: true,
            note: notes.length ? 'AI 解析：' + notes.join('；') : null, warnNote: bad ? '熱量驗算有落差，請對照包裝確認數值。' : null
          }, () => viewLabel({ barcode }));
        } catch (e) { toast(api.friendly(e), 'error'); }
      }
    }, '開始解析'));
}

/* ============================== 外食估算（拍餐點 / 文字描述） ============================== */
function viewEatOut() {
  const pp = photoPicker();
  const text = h('textarea', { placeholder: '例如：半碗白飯、去皮滷雞腿、兩樣燙青菜' });
  show(
    backRow('外食 / 超商鮮食估算', home),
    pp.el,
    field('文字描述（可搭配照片，或單獨使用）', text),
    h('button', {
      class: 'btn block', style: 'margin-top:12px', onClick: async () => {
        const img = pp.get(), t = text.value.trim();
        if (!img && !t) { toast('請提供照片或文字描述', 'error'); return; }
        try {
          const r = await withBusy(api.call('ai_meal', { image_b64: img && img.b64, mime: img && img.mime, text: t }), 'AI 估算中');
          if (!r.items || !r.items.length) { toast('AI 沒有辨識出餐點，請補充描述', 'error'); return; }
          eatOutEditor(r);
        } catch (e) { toast(api.friendly(e), 'error'); }
      }
    }, '開始估算'));
}

function eatOutEditor(r) {
  const rows = r.items.map((i) => ({
    name: i.name,
    baseGrams: Number(i.grams) || 0,
    servings: 1,
    ...Object.fromEntries(NUT.map((k) => [k, Number(i[k]) || 0])),
    on: true
  }));
  let mult = 1;
  let saveDb = false;
  let saveName = (r.dish_summary || (rows[0] && rows[0].name) || '').trim();
  const total = h('div', { class: 'total-box' });
  const rowUpdaters = [];
  const redraw = () => {
    const s = zero();
    rows.filter((x) => x.on).forEach((x) => NUT.forEach((k) => { s[k] += x[k] * x.servings * mult; }));
    rowUpdaters.forEach((fn) => fn());
    total.replaceChildren(h('div', { class: 'muted small' }, '合計（含個別份量與整體倍數）'),
      h('div', null, h('b', null, fmt(s.calories)), ' kcal　蛋白質 ', fmt(s.protein, 1), ' g　碳水 ', fmt(s.carbs, 1), ' g　脂肪 ', fmt(s.fat, 1), ' g　纖維 ', fmt(s.fiber, 1), ' g'));
  };
  const list = h('div', { class: 'list' }, rows.map((x) => {
    const row = h('div', { class: 'ing' });
    const mini = (k, lab) => { const i = numInput(x[k], { onInput: () => { x[k] = Number(i.value) || 0; redraw(); } }); return field(lab, i); };
    const chk = h('input', { type: 'checkbox', checked: true, onChange: () => { x.on = chk.checked; redraw(); } });
    const nm = textInput(x.name, { onInput: () => { x.name = nm.value; } });
    const sv = numInput(x.servings, { step: '0.25', onInput: () => { x.servings = Math.max(0, Number(sv.value) || 0); redraw(); } });
    const gramLbl = h('span', { class: 'muted small' });
    const subLbl = h('div', { class: 'small muted', style: 'margin-top:4px' });
    rowUpdaters.push(() => {
      const f = x.servings * mult;
      gramLbl.textContent = `約 ${fmt(x.baseGrams * f)} g`;
      subLbl.textContent = x.on
        ? `小計：${fmt(x.calories * f)} kcal　蛋白 ${fmt(x.protein * f, 1)}　碳水 ${fmt(x.carbs * f, 1)}　脂肪 ${fmt(x.fat * f, 1)}　纖維 ${fmt(x.fiber * f, 1)}`
        : '未勾選（不計入合計）';
    });
    row.append(
      h('div', { class: 'row' }, chk, h('div', { class: 'grow' }, nm), gramLbl),
      h('div', { class: 'row', style: 'margin-top:6px' },
        h('span', { class: 'small muted' }, '個別份量'),
        h('div', { style: 'width:90px' }, sv),
        h('span', { class: 'small muted' }, '倍（例如吃一半填 0.5）')),
      h('div', { class: 'mini-grid', style: 'grid-template-columns:repeat(5,1fr);margin-top:6px' },
        mini('calories', 'kcal'), mini('protein', '蛋白'), mini('carbs', '碳水'), mini('fat', '脂肪'), mini('fiber', '纖維')),
      subLbl);
    return row;
  }));
  const mI = numInput(1, { step: '0.25', onInput: () => { mult = Math.max(0, Number(mI.value) || 0); redraw(); } });
  const saveChk = h('input', { type: 'checkbox', checked: false, onChange: () => { saveDb = saveChk.checked; saveNameWrap.classList.toggle('hidden', !saveDb); } });
  const saveNameI = textInput(saveName, { placeholder: '存入食物庫的名稱（例如：滷雞腿便當）', onInput: () => { saveName = saveNameI.value; } });
  const saveNameWrap = h('div', { class: 'hidden' }, field('食物庫名稱', saveNameI));
  redraw();
  show(
    backRow('確認估算明細', viewEatOut),
    r.dish_summary ? h('div', { class: 'note-box' }, r.dish_summary) : null,
    r.oil_note ? h('div', { class: 'note-box warn', style: 'margin-top:8px' }, '油脂提醒：' + r.oil_note) : null,
    h('div', { class: 'section-title' }, '細項（可個別調整份量、取消勾選或改數值）'),
    list,
    h('div', { class: 'card stack', style: 'margin-top:12px' },
      field('整體份量倍數（套用所有已勾選項目）', mI),
      total,
      h('label', { class: 'check' }, saveChk, h('span', null, '同步存入個人食物庫（多項時存為套餐）')),
      saveNameWrap),
    h('button', {
      class: 'btn block', style: 'margin-top:12px', onClick: async () => {
        const sel = rows.filter((x) => x.on && x.servings > 0);
        if (!sel.length) { toast('至少選擇一項（且份量需大於 0）', 'error'); return; }
        const logItems = sel.map((x) => {
          const f = x.servings * mult;
          return {
            food_name: x.name || '外食',
            servings: Number(f.toFixed(2)),
            source: 'AI外食',
            notes: `約 ${fmt(x.baseGrams * f)} g`,
            ...Object.fromEntries(NUT.map((k) => [k, round1(x[k] * f)]))
          };
        });
        try {
          if (saveDb) {
            const dbName = saveName.trim() || (logItems.length === 1 ? logItems[0].food_name : '外食套餐');
            const totNut = Object.fromEntries(NUT.map((k) => [k, round1(logItems.reduce((a, b) => a + b[k], 0))]));
            const food = logItems.length === 1
              ? { item_type: '單品', food_name: dbName, serving_size: logItems[0].notes || '1 份', ...totNut }
              : {
                  item_type: '套餐',
                  food_name: dbName,
                  serving_size: `共 ${logItems.length} 項`,
                  ...totNut,
                  combo_items_json: JSON.stringify(logItems.map((i) => ({
                    food_name: i.food_name, barcode: '', servings: i.servings,
                    calories: i.calories, protein: i.protein, carbs: i.carbs, fat: i.fat, fiber: i.fiber
                  })))
                };
            const savedFood = await api.call('food_save', { food });
            if (savedFood) upsertFoodCache(savedFood);
          }
          await saveLogs(logItems);
        } catch (e) { toast(api.friendly(e), 'error'); }
      }
    }, '加入' + ctx.meal));
}

/* ============================== 居家自煮 ============================== */
const QUICK = [
  { name: '橄欖油', grams: 5, per100: { calories: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 }, label: '橄欖油 5g' },
  { name: '沙拉油', grams: 5, per100: { calories: 884, protein: 0, carbs: 0, fat: 100, fiber: 0 }, label: '沙拉油 5g' },
  { name: '奶油', grams: 5, per100: { calories: 717, protein: 0.9, carbs: 0.1, fat: 81, fiber: 0 }, label: '奶油 5g' },
  { name: '醬油', grams: 15, per100: { calories: 53, protein: 8, carbs: 5, fat: 0, fiber: 0 }, label: '醬油 1 匙' },
  { name: '蠔油', grams: 15, per100: { calories: 90, protein: 2, carbs: 20, fat: 0, fiber: 0 }, label: '蠔油 1 匙' },
  { name: '無糖芝麻醬', grams: 10, per100: { calories: 595, protein: 20, carbs: 16, fat: 52, fiber: 9 }, label: '無糖芝麻醬 10g' },
  { name: '花生醬', grams: 10, per100: { calories: 590, protein: 25, carbs: 20, fat: 50, fiber: 6 }, label: '花生醬 10g' },
  { name: '白砂糖', grams: 5, per100: { calories: 387, protein: 0, carbs: 100, fat: 0, fiber: 0 }, label: '糖 5g' }
];

function viewCook() {
  const pp = photoPicker();
  const text = textInput('', { placeholder: '補充說明（選填），例如：雞胸肉、花椰菜、糙米飯' });
  show(
    backRow('居家自煮：拍食材', home),
    pp.el,
    field('補充說明', text),
    h('button', {
      class: 'btn block', style: 'margin-top:12px', onClick: async () => {
        const img = pp.get();
        if (!img) { toast('請先選擇照片', 'error'); return; }
        try {
          const r = await withBusy(api.call('ai_ingredients', { image_b64: img.b64, mime: img.mime, text: text.value.trim() }), 'AI 辨識食材');
          if (!r.items || !r.items.length) { toast('未辨識出食材，請重拍或手動新增', 'error'); }
          cookEditor(r);
        } catch (e) { toast(api.friendly(e), 'error'); }
      }
    }, '開始辨識'),
    h('button', { class: 'btn ghost block', style: 'margin-top:8px', onClick: () => cookEditor({ items: [], notes: '' }) }, '不拍照，直接手動新增食材'));
}

function cookEditor(r) {
  const rows = (r.items || []).map((i) => ({ name: i.name, state: i.state, grams: Number(i.grams) || 0, per100: { ...zero(), ...i.per100 } }));
  const st = { dish: '', total: 1, eaten: 1, saveRecipe: false };
  const totalsBox = h('div', { class: 'total-box' });
  const listEl = h('div', { class: 'list' });

  const calcRow = (x) => Object.fromEntries(NUT.map((k) => [k, (x.per100[k] * x.grams) / 100]));
  const redrawTotals = () => {
    const s = zero();
    rows.forEach((x) => { const c = calcRow(x); NUT.forEach((k) => { s[k] += c[k]; }); });
    const ps = Object.fromEntries(NUT.map((k) => [k, s[k] / (st.total || 1)]));
    const eat = Object.fromEntries(NUT.map((k) => [k, ps[k] * (st.eaten || 0)]));
    const line = (lab, o) => h('div', null, h('span', { class: 'muted' }, lab + '　'), h('b', null, fmt(o.calories)), ' kcal　蛋白質 ', fmt(o.protein, 1), '　碳水 ', fmt(o.carbs, 1), '　脂肪 ', fmt(o.fat, 1), '　纖維 ', fmt(o.fiber, 1));
    totalsBox.replaceChildren(line('全部食材', s), line('每一份', ps), h('div', { style: 'margin-top:4px' }, line('本次食用', eat)));
    totalsBox._eat = eat; totalsBox._ps = ps;
  };

  const rowEl = (x) => {
    const calcLine = h('div', { class: 'small muted', style: 'margin-top:4px' });
    const upd = () => { const c = calcRow(x); calcLine.textContent = `${fmt(c.calories)} kcal　蛋白質 ${fmt(c.protein, 1)} g　碳水 ${fmt(c.carbs, 1)} g　脂肪 ${fmt(c.fat, 1)} g　纖維 ${fmt(c.fiber, 1)} g`; redrawTotals(); };
    const nm = textInput(x.name, { onInput: () => { x.name = nm.value; } });
    const g = numInput(x.grams, { onInput: () => { x.grams = Number(g.value) || 0; upd(); } });
    const p100 = (k, lab) => { const i = numInput(x.per100[k], { onInput: () => { x.per100[k] = Number(i.value) || 0; upd(); } }); return field(lab, i); };
    const el = h('div', { class: 'ing' },
      h('div', { class: 'row' },
        h('div', { class: 'grow' }, nm),
        h('span', { class: 'tag' }, x.state || '生重'),
        h('button', { class: 'icon-btn', 'aria-label': '移除', onClick: () => { rows.splice(rows.indexOf(x), 1); el.remove(); redrawTotals(); }, html: ico('trash').innerHTML })),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('div', { style: 'width:120px' }, field('克數 (g)', g)), h('div', { class: 'grow' })),
      calcLine,
      h('details', null, h('summary', null, '每 100g 基準（可修正）'),
        h('div', { class: 'mini-grid' }, p100('calories', 'kcal'), p100('protein', '蛋白'), p100('carbs', '碳水'), p100('fat', '脂肪'), p100('fiber', '纖維'))));
    upd();
    return el;
  };
  const addRow = (x) => { rows.push(x); listEl.append(rowEl(x)); };
  rows.slice().forEach((x) => listEl.append(rowEl(x)));

  const quick = h('div', { class: 'chips' }, QUICK.map((q) => h('button', {
    class: 'chip', onClick: () => addRow({ name: q.name, state: '調味', grams: q.grams, per100: { ...q.per100 } })
  }, q.label)));

  const dish = textInput('', { placeholder: '例如：香煎雞胸便當', onInput: () => { st.dish = dish.value; } });
  const tot = numInput(1, { step: '1', onInput: () => { st.total = Number(tot.value) || 1; redrawTotals(); } });
  const eat = numInput(1, { step: '0.5', onInput: () => { st.eaten = Number(eat.value) || 0; redrawTotals(); } });
  const rec = h('input', { type: 'checkbox', onChange: () => { st.saveRecipe = rec.checked; } });
  redrawTotals();

  show(
    backRow('確認食材與克數', viewCook),
    r.notes ? h('div', { class: 'note-box' }, r.notes) : null,
    h('div', { class: 'section-title' }, '食材（依電子秤實測修改克數，營養即時換算）'),
    listEl,
    h('button', {
      class: 'btn ghost block', style: 'margin-top:8px',
      onClick: () => addRow({ name: '', state: '生重', grams: 0, per100: zero() })
    }, ico('plus'), '手動新增食材'),
    h('div', { class: 'section-title' }, '烹調用油與醬料（點一下加入）'),
    quick,
    h('div', { class: 'card stack', style: 'margin-top:14px' },
      field('料理名稱', dish),
      h('div', { class: 'form-grid' }, field('總分裝份數', tot), field('本次食用份數', eat)),
      totalsBox,
      h('label', { class: 'check' }, rec, h('span', null, '將此料理存入個人食物庫（每份營養）'))),
    h('button', {
      class: 'btn block', style: 'margin-top:12px', onClick: async () => {
        if (!rows.length) { toast('請至少新增一項食材', 'error'); return; }
        const name = st.dish.trim() || '自煮料理';
        const ps = totalsBox._ps, e = totalsBox._eat;
        const desc = rows.map((x) => `${x.name}${fmt(x.grams)}g`).join('、');
        try {
          if (st.saveRecipe) {
            const savedFood = await api.call('food_save', { food: { item_type: '單品', food_name: name, serving_size: `1 份（共 ${st.total} 份）`, ...Object.fromEntries(NUT.map((k) => [k, round1(ps[k])])) } });
            if (savedFood) upsertFoodCache(savedFood);
          }
          await saveLogs([{ food_name: name, servings: st.eaten, source: 'AI自煮', notes: desc, ...Object.fromEntries(NUT.map((k) => [k, round1(e[k])])) }]);
        } catch (er) { toast(api.friendly(er), 'error'); }
      }
    }, '加入' + ctx.meal));
}

/* ============================== 個人食物庫 & 線上資料庫 ============================== */
function parseOffProduct(p) {
  const n = (p && p.nutriments) || {};
  const kcal = (suf) => (n[`energy-kcal_${suf}`] !== undefined ? Number(n[`energy-kcal_${suf}`]) : (n[`energy_${suf}`] !== undefined ? Number(n[`energy_${suf}`]) / 4.184 : undefined));
  const make = (suf) => {
    const cal = kcal(suf);
    const pr = n[`proteins_${suf}`], ca = n[`carbohydrates_${suf}`], fa = n[`fat_${suf}`], fi = n[`fiber_${suf}`];
    if (cal === undefined || isNaN(cal) || (pr === undefined && ca === undefined && fa === undefined)) return null;
    return { calories: round1(cal), protein: round1(pr || 0), carbs: round1(ca || 0), fat: round1(fa || 0), fiber: round1(fi || 0) };
  };
  const serv = make('serving'), per100 = make('100g');
  const bases = [];
  if (serv) bases.push({ label: '每份', per: serv, serving_size: p.serving_size || '1 份' });
  if (per100) bases.push({ label: '每100g', per: per100, serving_size: '100g' });
  if (!bases.length) return null;
  return {
    food_name: p.product_name || '未命名商品',
    brand: p.brands || '',
    barcode: p.code || '',
    serving_size: bases[0].serving_size,
    per: bases[0].per,
    bases,
    servings: 1
  };
}

async function searchOff(term) {
  const key = 'kw:' + term.toLowerCase();
  const cached = getOffCache(key);
  if (cached) return cached;
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=10&fields=code,product_name,brands,serving_size,nutriments`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const rows = (j.products || []).map(parseOffProduct).filter(Boolean);
  setOffCache(key, rows);
  return rows;
}

function viewLibrary({ q: initQ = '', source: initSource = 'local' } = {}) {
  let source = initSource;
  let type = '';
  let seq = 0;

  const q = h('input', { type: 'search', value: initQ, placeholder: '搜尋名稱、品牌或條碼' });
  const searchBtn = h('button', { class: 'btn', type: 'button', onClick: () => load({ manual: true }) }, ico('search', 16), '搜尋');
  const listEl = h('div', { class: 'list' });
  const srcSeg = h('div', { class: 'seg' }, [
    ['local', '個人庫'],
    ['common', '常見食材'],
    ['online', '線上庫']
  ].map(([v, l]) =>
    h('button', {
      class: v === source ? 'active' : '',
      onClick: () => switchSource(v)
    }, l)));
  const typeSeg = h('div', { class: 'chips' + (source !== 'local' ? ' hidden' : '') }, [['', '全部'], ['單品', '單品'], ['套餐', '套餐']].map(([v, l]) =>
    h('button', {
      class: 'chip' + (v === type ? ' active' : ''),
      onClick: () => {
        type = v;
        typeSeg.querySelectorAll('.chip').forEach((b) => b.classList.toggle('active', b.textContent === l));
        load();
      }
    }, l)));

  function switchSource(v) {
    source = v;
    const keys = ['local', 'common', 'online'];
    srcSeg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', keys[i] === source));
    typeSeg.classList.toggle('hidden', source !== 'local');
    searchBtn.classList.toggle('hidden', source !== 'online');
    load({ manual: false });
  }

  function filterLocal(rows, term) {
    let out = rows || [];
    if (type) out = out.filter((r) => r.item_type === type);
    const t = term.toLowerCase();
    if (t) {
      out = out.filter((r) =>
        String(r.food_name || '').toLowerCase().includes(t) ||
        String(r.brand || '').toLowerCase().includes(t) ||
        String(r.barcode || '').includes(t)
      );
    }
    return out;
  }

  function renderLocal(allRows, term) {
    const rows = filterLocal(allRows, term);
    if (rows.length) {
      listEl.replaceChildren(...rows.map(foodRow));
    } else {
      listEl.replaceChildren(h('div', { class: 'empty stack' },
        h('span', null, '個人食物庫沒有符合的項目'),
        term ? h('div', { class: 'row wrap', style: 'justify-content:center' },
          h('button', { class: 'btn ghost sm', onClick: () => switchSource('common') }, '查常見食材'),
          h('button', { class: 'btn sm', onClick: () => runAiSearch(term) }, 'AI 聯網查詢'),
          h('button', { class: 'btn ghost sm', onClick: () => { switchSource('online'); load({ manual: true }); } }, '搜 OFF')) : null));
    }
  }

  async function runAiSearch(term) {
    if (!term) { toast('請先輸入搜尋關鍵字', 'error'); return; }
    const key = 'ai:' + term.toLowerCase();
    const cached = getOffCache(key);
    if (cached && cached.items) {
      renderAiResults(term, cached, true);
      return;
    }
    try {
      const res = await withBusy(api.call('ai_search', { q: term }), 'AI 聯網搜尋營養標示');
      setOffCache(key, res);
      renderAiResults(term, res, false);
    } catch (e) {
      toast(api.friendly(e), 'error');
    }
  }

  function renderAiResults(term, res, fromCache) {
    const items = (res && res.items) || [];
    if (!items.length) {
      listEl.replaceChildren(h('div', { class: 'empty' }, `AI 聯網查無「${term}」的明確營養資料，建議改用拍照估算或手動輸入`));
      return;
    }
    const srcText = res.sources && res.sources.length ? `來源：${res.sources.join('、')}` : '來源：Google 搜尋';
    const header = h('div', { class: 'note-box', style: 'margin:8px 10px' },
      `AI 聯網查詢結果${fromCache ? '（已快取 30 天）' : ''}　${srcText}`);
    listEl.replaceChildren(header, ...items.map((it) => aiSearchRow(term, it)));
  }

  function aiSearchRow(term, it) {
    const per = {
      calories: round1(it.calories || 0),
      protein: round1(it.protein || 0),
      carbs: round1(it.carbs || 0),
      fat: round1(it.fat || 0),
      fiber: round1(it.fiber || 0)
    };
    return h('button', {
      class: 'item',
      onClick: () => foodForm({
        food_name: it.food_name || term,
        brand: it.brand || '',
        barcode: '',
        serving_size: it.serving_size || '1 份',
        per,
        servings: 1,
        source: 'AI標示',
        saveDb: true,
        note: `AI 聯網查詢${it.source_note ? '：' + it.source_note : ''}（預設勾選存入個人食物庫，下次 0ms 秒搜）`
      }, () => viewLibrary({ q: term, source: 'online' }))
    },
      h('div', { class: 'grow' },
        h('div', { class: 't' }, it.food_name || term, it.brand ? h('span', { class: 'tag', style: 'margin-left:6px' }, it.brand) : null),
        h('div', { class: 's' }, `${it.serving_size || '1 份'}　蛋白質 ${fmt(per.protein, 1)}　碳水 ${fmt(per.carbs, 1)}　脂肪 ${fmt(per.fat, 1)}`)),
      h('div', { class: 'k' }, fmt(per.calories), h('span', { class: 'muted small' }, ' kcal')));
  }

  async function load({ manual = false } = {}) {
    const mySeq = ++seq;
    const term = q.value.trim();

    if (source === 'common') {
      const rows = searchCommonFoods(term);
      listEl.replaceChildren(...(rows.length ? rows.map(commonRow) : [h('div', { class: 'empty' }, '常見食材中沒有符合的項目')]));
      return;
    }

    if (source === 'online') {
      if (!term) {
        listEl.replaceChildren(h('div', { class: 'empty' }, '輸入關鍵字後可按「AI 聯網」查官方營養，或按「搜尋」查 Open Food Facts'));
        return;
      }
      const aiAction = h('button', {
        class: 'btn sm',
        style: 'margin:0 auto',
        onClick: () => runAiSearch(term)
      }, '用 AI 聯網查官方營養');
      const cached = getOffCache('kw:' + term.toLowerCase());
      if (cached && !manual) {
        listEl.replaceChildren(
          h('div', { class: 'empty stack', style: 'padding:10px' }, aiAction),
          ...(cached.length ? cached.map(offRow) : [h('div', { class: 'empty' }, 'Open Food Facts 查無含營養數值的商品')])
        );
        return;
      }
      if (!manual) {
        listEl.replaceChildren(h('div', { class: 'empty stack' },
          h('span', null, '為避免觸發限流，線上搜尋不會自動發送'),
          h('div', { class: 'row wrap', style: 'justify-content:center' },
            aiAction,
            h('button', { class: 'btn ghost sm', onClick: () => load({ manual: true }) }, `搜 OFF「${term}」`))));
        return;
      }
      listEl.replaceChildren(h('div', { class: 'empty' }, '搜尋 Open Food Facts 中'));
      try {
        const rows = await searchOff(term);
        if (mySeq !== seq) return;
        listEl.replaceChildren(
          h('div', { class: 'empty stack', style: 'padding:10px' }, aiAction),
          ...(rows.length ? rows.map(offRow) : [h('div', { class: 'empty' }, 'Open Food Facts 查無含營養數值的商品')])
        );
      } catch (e) {
        if (mySeq !== seq) return;
        listEl.replaceChildren(h('div', { class: 'empty stack' },
          h('span', { class: 'warn-text' }, 'Open Food Facts 搜尋失敗（可能限流或逾時）'),
          aiAction));
      }
      return;
    }

    // 個人庫：先顯示本機快取（0ms 秒搜），過期或缺少時背景同步整份個人庫
    const cached = getFoodCache();
    if (cached && Array.isArray(cached.rows)) renderLocal(cached.rows, term);
    else listEl.replaceChildren(h('div', { class: 'empty' }, '載入個人食物庫中'));

    if (!cached || !isFoodCacheFresh()) {
      try {
        const all = await api.call('food_search', { q: '', limit: 500 });
        setFoodCache(all);
        if (mySeq !== seq || source !== 'local') return;
        renderLocal(all, q.value.trim());
      } catch (e) {
        if (mySeq !== seq || source !== 'local') return;
        if (!cached) listEl.replaceChildren(h('div', { class: 'empty warn-text' }, api.friendly(e)));
      }
    }
  }

  function foodRow(f) {
    return h('div', { class: 'item' },
      h('button', { class: 'grow', style: 'background:none;border:0;text-align:left;padding:0', onClick: () => pick(f) },
        h('div', { class: 't' }, f.food_name, ' ', h('span', { class: 'tag' }, f.item_type)),
        h('div', { class: 's' }, `${f.serving_size || ''}　蛋白質 ${fmt(f.protein, 1)}　碳水 ${fmt(f.carbs, 1)}　脂肪 ${fmt(f.fat, 1)}`)),
      h('div', { class: 'k' }, fmt(f.calories), h('span', { class: 'muted small' }, ' kcal')),
      h('button', {
        class: 'icon-btn', 'aria-label': '刪除', html: ico('trash').innerHTML, onClick: async () => {
          if (!(await confirmDialog(`從食物庫刪除「${f.food_name}」？`, '刪除'))) return;
          try {
            await api.call('food_delete', { id: f.id });
            removeFoodCache(f.id);
            const c = getFoodCache();
            if (c) renderLocal(c.rows, q.value.trim());
          } catch (e) { toast(api.friendly(e), 'error'); }
        }
      }));
  }

  function commonRow(item) {
    const p = item.per;
    return h('button', {
      class: 'item',
      onClick: () => foodForm({
        ...item,
        source: '常見食材',
        saveDb: false,
        note: '台灣常見食材參考平均值（食藥署資料庫），可切換常見份量或每 100g 並微調。'
      }, () => viewLibrary({ q: q.value.trim(), source: 'common' }))
    },
      h('div', { class: 'grow' },
        h('div', { class: 't' }, item.food_name, ' ', h('span', { class: 'tag' }, item.brand)),
        h('div', { class: 's' }, `${item.serving_size}　蛋白質 ${fmt(p.protein, 1)}　碳水 ${fmt(p.carbs, 1)}　脂肪 ${fmt(p.fat, 1)}`)),
      h('div', { class: 'k' }, fmt(p.calories), h('span', { class: 'muted small' }, ' kcal')));
  }

  function offRow(item) {
    const p = item.per;
    return h('button', {
      class: 'item',
      onClick: () => foodForm({
        ...item,
        source: 'OpenFoodFacts',
        saveDb: false,
        note: '資料來自 Open Food Facts（群眾建檔，已快取 30 天），請核對營養標示後再送出。'
      }, () => viewLibrary({ q: q.value.trim(), source: 'online' }))
    },
      h('div', { class: 'grow' },
        h('div', { class: 't' }, item.food_name, item.brand ? h('span', { class: 'muted small' }, `  ${item.brand}`) : null),
        h('div', { class: 's' }, `${item.serving_size}　蛋白質 ${fmt(p.protein, 1)}　碳水 ${fmt(p.carbs, 1)}　脂肪 ${fmt(p.fat, 1)}`)),
      h('div', { class: 'k' }, fmt(p.calories), h('span', { class: 'muted small' }, ' kcal')));
  }

  function pick(f) {
    if (f.item_type === '套餐') return comboSheet(f);
    foodForm({ food_name: f.food_name, brand: f.brand, barcode: f.barcode, serving_size: f.serving_size, per: pickNut(f), servings: 1, source: '個人庫' }, () => viewLibrary({ q: q.value.trim(), source: 'local' }));
  }

  // 個人庫與常見食材皆為本機資料 -> 即時 0ms 過濾；線上庫僅按 Enter 或搜尋鈕才發送
  q.addEventListener('input', () => { if (source !== 'online') load(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') load({ manual: true }); });
  searchBtn.classList.toggle('hidden', source !== 'online');
  show(
    backRow('搜尋食物', home),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, q), searchBtn),
    h('div', { style: 'height:8px' }),
    srcSeg,
    h('div', { style: 'height:8px' }),
    typeSeg,
    h('div', { style: 'height:8px' }),
    listEl
  );
  load();
}

function comboSheet(f) {
  let items = [];
  try { items = JSON.parse(f.combo_items_json || '[]'); } catch (e) { /* ignore */ }
  const s = openSheet(f.food_name, [
    h('div', { class: 'list' }, items.map((i) => h('div', { class: 'item' }, h('div', { class: 'grow t' }, i.food_name), h('div', { class: 'k' }, fmt(i.calories))))),
    h('div', { class: 'hint' }, `共 ${items.length} 項，合計 ${fmt(f.calories)} kcal，將批次加入「${ctx.meal}」。`),
    h('button', {
      class: 'btn block', onClick: async () => {
        s.close();
        try {
          await saveLogs(items.map((i) => ({ food_name: i.food_name, barcode: i.barcode, servings: i.servings, calories: i.calories, protein: i.protein, carbs: i.carbs, fat: i.fat, fiber: i.fiber, source: '套餐' })));
        } catch (e) { toast(api.friendly(e), 'error'); }
      }
    }, '加入整組套餐')
  ]);
}
