import { h, fmt, toast, pageTitle } from '../ui.js';
import * as api from '../api.js';
import { cfg } from '../config.js';
import { getPetCache, setPetCache } from '../store.js';
import { roomSvg, restingPose, statusText, PHRASES, catHeadSvg, decorIcon, foodIcon } from '../pet.js';
import {
  getInitialWeather, fetchLocalWeather, getWeatherOverride, setWeatherOverride, WEATHER_MODES, WEATHER_LABELS,
  getInitialIsNight, getCachedIsDay, isNightTime, getLampOverride, setLampOverride, LAMP_MODES, LAMP_LABELS,
  formatWeatherMeta
} from '../weather.js';

let root = null;
let st = null;
let pose = 'idle';
let weather = 'sunny';
let isNight = false;
let phrase = '';
let shopTab = 'food';
let timer = null;
let nightTimer = null;
let busy = false;
let sceneHost = null;
let statusEl = null;

export const tab = {
  id: 'cat', label: '貓房', icon: 'cat', mount,
  unmount() { root = null; clearTimeout(timer); clearInterval(nightTimer); nightTimer = null; busy = false; }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));

async function mount(el) {
  root = el;
  if (!cfg.ready()) {
    root.replaceChildren(pageTitle('貓房'), h('div', { class: 'card muted' }, '請先到「設定」完成後端連線。'));
    return;
  }
  weather = getInitialWeather();
  isNight = getInitialIsNight();
  const cached = getPetCache();
  if (cached) { st = cached; pose = restingPose(st); render(); }
  else root.replaceChildren(pageTitle('貓房'), h('div', { class: 'skeleton' }), h('div', { class: 'skeleton' }));
  // 背景更新即時天氣與日夜狀態
  fetchLocalWeather().then((w) => {
    if (!root) return;
    let changed = false;
    if (getWeatherOverride() === 'auto' && w !== weather) { weather = w; changed = true; }
    const nextNight = isNightTime(getCachedIsDay());
    if (nextNight !== isNight) { isNight = nextNight; changed = true; }
    if (changed) updateScene();
  });
  // 每 60 秒檢查一次日夜切換點
  clearInterval(nightTimer);
  nightTimer = setInterval(() => {
    if (!root) return;
    const nextNight = isNightTime(getCachedIsDay());
    if (nextNight !== isNight) { isNight = nextNight; updateScene(); }
  }, 60 * 1000);
  // 完成飲食紀錄／喝水打卡後進入貓房，播放一次開心搖尾
  if (sessionStorage.getItem('dc_cat_happy') === '1') {
    sessionStorage.removeItem('dc_cat_happy');
    setTimeout(() => triggerHappy(1200), 80);
  }
  try {
    const s = await api.call('getPetState');
    setPetCache(s);
    if (!root) return;
    st = s;
    if (!busy) { pose = restingPose(st); render(); }
  } catch (e) {
    if (!root) return;
    if (st) { toast(api.friendly(e), 'error'); return; }
    root.replaceChildren(pageTitle('貓房'), h('div', { class: 'card stack' },
      h('p', { class: 'warn-text' }, api.friendly(e)),
      h('p', { class: 'hint' }, '若剛升級到第二階段，請確認已在 GAS 執行一次 initSheets()，並在部署管理中建立新版本。'),
      h('button', { class: 'btn ghost', onClick: () => mount(root) }, '重新載入')));
  }
}

function render() {
  if (!root || !st) return;
  root.replaceChildren(pageTitle('貓房'), sceneCard(), feedCard(), shopCard());
}

/* ------------------------------ 場景 ------------------------------ */
function currentLampLit() {
  const mode = getLampOverride();
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return isNight;
}

function sceneSvg() {
  const showNightWin = isNight && getWeatherOverride() === 'auto';
  return roomSvg({ catId: st.active_cat, decor: st.placed_decor, pose, weather, isNight, nightWindow: showNightWin, lampLit: currentLampLit(), uid: 'room' });
}
function updateScene() {
  if (!sceneHost) return;
  sceneHost.innerHTML = sceneSvg();
  if (statusEl) statusEl.textContent = phrase || statusText(st, pose);
}

function cycleLamp() {
  const cur = getLampOverride();
  const next = LAMP_MODES[(LAMP_MODES.indexOf(cur) + 1) % LAMP_MODES.length];
  setLampOverride(next);
  updateScene();
  toast(next === 'auto' ? '立燈：自動切換（依日夜）' : `立燈：${LAMP_LABELS[next]}（預覽）`);
}

function cycleWeather() {
  const cur = getWeatherOverride();
  const idx = WEATHER_MODES.indexOf(cur);
  const next = WEATHER_MODES[(idx + 1) % WEATHER_MODES.length];
  setWeatherOverride(next);
  if (next === 'auto') {
    weather = getInitialWeather();
    updateScene();
    toast('正在重新定位並更新天氣...');
    fetchLocalWeather(true).then((w) => {
      if (!root || getWeatherOverride() !== 'auto') return;
      if (w !== weather) {
        weather = w;
        updateScene();
      }
      toast(formatWeatherMeta());
    });
  } else {
    weather = next;
    updateScene();
    toast(`窗外天氣：${WEATHER_LABELS[next]}（預覽）`);
  }
}

function sceneCard() {
  sceneHost = h('div', { class: 'room-host', html: sceneSvg() });
  sceneHost.addEventListener('click', (e) => {
    if (e.target.closest('.room-window')) { cycleWeather(); return; }
    if (e.target.closest('.room-lamp')) { cycleLamp(); return; }
    if (e.target.closest('.cat')) petCat();
  });
  statusEl = h('div', { class: 'pet-status' }, phrase || statusText(st, pose));

  const next = st.affection_next;
  const affPct = next ? Math.min(100, ((st.affection - st.affection_floor) / (next - st.affection_floor)) * 100) : 100;
  const stat = (v, l) => h('div', null, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));
  const bar = (label, val, pct, color) => h('div', { class: 'pet-bar' },
    h('div', { class: 'head' }, h('span', null, label), h('span', null, val)),
    h('div', { class: 'bar' }, h('i', { style: `width:${pct}%;background:${color}` })));

  return h('div', { class: 'card room-card' }, sceneHost, statusEl,
    h('div', { class: 'pet-info' },
      h('div', { class: 'pet-stats' },
        stat(fmt(st.points), '目前積分'), stat(`${st.streak_days} 天`, '連續紀錄'), stat(`Lv.${st.affection_level}`, '好感等級')),
      bar('飽食度', `${Math.round(st.satiety)}%`, Math.round(st.satiety), 'var(--fat)'),
      bar('好感度', next ? `${st.affection} / ${next}` : `${st.affection}（已達最高等級）`, affPct, 'var(--fiber)')));
}

function triggerHappy(ms = 1200) {
  const el = sceneHost && sceneHost.querySelector('.cat-svg');
  if (!el) return;
  el.classList.remove('is-happy');
  void el.getBoundingClientRect(); // 重新觸發動畫
  el.classList.add('is-happy');
  setTimeout(() => { if (el.isConnected) el.classList.remove('is-happy'); }, ms);
}

function spawnHearts() {
  const catGroup = sceneHost && sceneHost.querySelector('.cat');
  const catSvg = sceneHost && sceneHost.querySelector('.cat-svg');
  if (!catGroup || !catSvg) return;
  const ns = 'http://www.w3.org/2000/svg';
  const fx = document.createElementNS(ns, 'g');
  fx.setAttribute('class', 'fx ls-hearts');
  fx.style.pointerEvents = 'none';
  const isLowPose = catSvg.classList.contains('cat-sleeping') || catSvg.classList.contains('cat-sploot');
  const baseY = isLowPose ? -90 : -118;
  [[-28, baseY, 0], [-2, baseY - 14, 150], [24, baseY, 300]].forEach(([x, y, delayMs]) => {
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('transform', `translate(${x},${y}) scale(1.55)`);
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', 'M0,5 C-9,-3 -5,-10 0,-5 C5,-10 9,-3 0,5Z');
    p.setAttribute('fill', '#8A7F8F');
    p.setAttribute('class', 'ls-heart');
    p.style.setProperty('--hd', `${delayMs}ms`);
    g.appendChild(p);
    fx.appendChild(g);
    if (typeof p.animate === 'function') {
      p.animate([
        { transform: 'translateY(8px) scale(0.65)', opacity: 0 },
        { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 0.15 },
        { transform: 'translateY(-36px) scale(1.1)', opacity: 0 }
      ], { duration: 1900, delay: delayMs, easing: 'ease-out', fill: 'both' });
    }
  });
  catGroup.appendChild(fx);
  setTimeout(() => fx.remove(), 2600);
}

function petCat() {
  if (busy || pose === 'petting') return;
  clearTimeout(timer);
  const base = st ? restingPose(st) : 'idle';
  // 睡覺／背影／大字趴姿點擊時原地開心抖耳＋搖尾並浮出愛心，不切換造型
  if (base !== 'idle') {
    phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)];
    if (statusEl) statusEl.textContent = phrase;
    triggerHappy(1200);
    spawnHearts();
    timer = setTimeout(() => { phrase = ''; if (statusEl && st) statusEl.textContent = statusText(st, pose); }, 1900);
    return;
  }
  pose = 'petting';
  phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)];
  updateScene();
  triggerHappy(1200);
  timer = setTimeout(() => {
    pose = st ? restingPose(st) : 'idle';
    phrase = '';
    updateScene();
  }, 1900);
}

/* ------------------------------ 餵食 ------------------------------ */
function feedCard() {
  const foods = st.shop.filter((i) => i.type === 'food');
  return h('div', null,
    h('div', { class: 'section-title' }, '快速餵食'),
    h('div', { class: 'feed-row' }, foods.map((f) => {
      const n = Number(st.inventory[f.id]) || 0;
      return h('button', { class: 'feed-btn', disabled: n <= 0 || busy, onClick: () => feed(f), 'aria-label': `餵食${f.name}` },
        h('span', { html: foodIcon(f.id, 34) }), h('span', { class: 'n' }, f.name), h('span', { class: 'c' }, `剩餘 ${n}`));
    })),
    foods.every((f) => !(Number(st.inventory[f.id]) > 0))
      ? h('div', { class: 'hint', style: 'margin-top:6px' }, '背包是空的，可到下方商店購買飼料。') : null);
}

async function feed(item) {
  if (busy || !((Number(st.inventory[item.id]) || 0) > 0)) return;
  busy = true;
  clearTimeout(timer);
  const prev = clone(st);
  st.inventory[item.id] -= 1;
  st.satiety = Math.min(100, st.satiety + item.satiety);
  st.affection += item.affection;
  st.last_fed_at = new Date().toISOString();
  pose = 'eating';
  phrase = '吃得很滿足';
  render();
  const req = api.call('feedPet', { item_id: item.id });
  try {
    const [r] = await Promise.all([req, sleep(2500)]);
    st = r;
    setPetCache(r);
  } catch (e) {
    st = prev;
    toast(api.friendly(e), 'error');
  }
  busy = false;
  phrase = '';
  if (!root) return;
  pose = restingPose(st);
  render();
}

/* ------------------------------ 商店與佈置 ------------------------------ */
function shopCard() {
  const tabs = [['food', '飼料'], ['cat', '貓咪'], ['decor', '擺飾']];
  const seg = h('div', { class: 'seg' }, tabs.map(([k, l]) =>
    h('button', { class: shopTab === k ? 'active' : '', onClick: () => { shopTab = k; render(); } }, l)));
  const items = st.shop.filter((i) => i.type === shopTab);
  return h('div', null, h('div', { class: 'section-title' }, '商店與佈置'), seg,
    h('div', { class: 'list', style: 'margin-top:10px' }, items.map(shopRow)));
}

function shopRow(item) {
  let thumb, desc = item.desc, action;
  const owned = item.type === 'food' ? false
    : item.type === 'cat' ? st.unlocked_cats.includes(item.id) : st.unlocked_decor.includes(item.id);
  const buyBtn = () => {
    const can = st.points >= item.price;
    const b = h('button', { class: 'btn sm', disabled: !can, title: can ? '' : '積分不足' }, `${fmt(item.price)} 積分`);
    b.addEventListener('click', () => buy(item, b));
    return b;
  };

  if (item.type === 'food') {
    thumb = h('span', { html: foodIcon(item.id, 34) });
    desc = `飽食 +${item.satiety}  好感 +${item.affection}　持有 ${Number(st.inventory[item.id]) || 0}`;
    action = buyBtn();
  } else if (item.type === 'cat') {
    thumb = h('span', { html: catHeadSvg(item.id, 46) });
    if (!owned) action = buyBtn();
    else if (st.active_cat === item.id) action = h('span', { class: 'tag' }, '陪伴中');
    else action = h('button', { class: 'btn ghost sm', onClick: () => setup({ active_cat: item.id }) }, '切換');
  } else {
    thumb = h('span', { html: decorIcon(item.id, 46) });
    if (!owned) action = buyBtn();
    else {
      const on = st.placed_decor.includes(item.id);
      action = h('button', {
        class: 'btn ghost sm',
        onClick: () => {
          let next;
          if (on) {
            next = st.placed_decor.filter((x) => x !== item.id);
          } else {
            next = st.placed_decor.filter((x) => {
              if (!item.slot) return true;
              const other = st.shop.find((s) => s.id === x);
              return !other || other.slot !== item.slot;
            });
            next.push(item.id);
          }
          setup({ placed_decor: next });
        }
      }, on ? '收起' : '擺放');
    }
  }
  return h('div', { class: 'shop-item' },
    h('div', { class: 'thumb' }, thumb),
    h('div', { class: 'info' },
      h('div', { class: 'nm' }, item.name, owned && item.type !== 'food' ? h('span', { class: 'tag', style: 'margin-left:6px' }, '已擁有') : null),
      h('div', { class: 'ds' }, desc)),
    action);
}

async function buy(item, btn) {
  btn.disabled = true;
  btn.textContent = '處理中';
  try {
    const ns = await api.call('buyShopItem', { item_id: item.id });
    st = ns;
    setPetCache(ns);
    toast(`已購買${item.name}  -${fmt(item.price)} 積分`);
    render();
  } catch (e) {
    toast(api.friendly(e), 'error');
    render();
  }
}

async function setup(partial) {
  const prev = clone(st);
  Object.assign(st, partial);
  render();
  try {
    const ns = await api.call('updateRoomSetup', partial);
    st = ns;
    setPetCache(ns);
  } catch (e) {
    st = prev;
    toast(api.friendly(e), 'error');
    render();
  }
}
