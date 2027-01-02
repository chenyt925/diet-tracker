import { roomSvg, restingPose, DECOR } from './pet.js';
import {
  getInitialWeather, fetchLocalWeather,
  getInitialIsNight, getCachedIsDay, isNightTime
} from './weather.js';
import { code39Svg } from './code39.js';
import { cfg } from './config.js';
import * as api from './api.js';
import { getPetCache, setPetCache } from './store.js';

const params = new URLSearchParams(location.search);

const CAT_ALIAS = {
  charcoal: 'cat_charcoal', black: 'cat_charcoal',
  tabby: 'cat_tabby', gray: 'cat_tabby',
  oat: 'cat_oat', cream: 'cat_oat', milk: 'cat_oat',
  blue: 'cat_blue',
  long_charcoal: 'cat_long_charcoal',
  long_cloud: 'cat_long_cloud', cloud: 'cat_long_cloud',
  long_blue_ragdoll: 'cat_long_blue_ragdoll', blue_ragdoll: 'cat_long_blue_ragdoll',
  long_seal_ragdoll: 'cat_long_seal_ragdoll', seal_ragdoll: 'cat_long_seal_ragdoll'
};
const WP_ALIAS = {
  stripes: 'wp_1', '1': 'wp_1', wp1: 'wp_1', wp_1: 'wp_1',
  dots: 'wp_2', '2': 'wp_2', wp2: 'wp_2', wp_2: 'wp_2',
  botanical: 'wp_3', leaf: 'wp_3', '3': 'wp_3', wp3: 'wp_3', wp_3: 'wp_3',
  cats: 'wp_4', cat: 'wp_4', cat_doodle: 'wp_4', '4': 'wp_4', wp4: 'wp_4', wp_4: 'wp_4',
  none: ''
};
const DECOR_ALIAS = {
  rug: 'rug', rug_rect: 'rug_rect',
  plant: 'plant_0', plant_0: 'plant_0', plant_1: 'plant_1', plant_2: 'plant_2', plant_3: 'plant_3', plant_4: 'plant_4',
  water: 'water_bowl', water_bowl: 'water_bowl',
  toy_0: 'toy_0', toy0: 'toy_0', tower: 'toy_0',
  toy_1: 'toy_1', toy1: 'toy_1',
  bed: 'bed', nest: 'bed',
  litter: 'litter_box', litter_box: 'litter_box',
  lamp: 'lamp', lamp1: 'lamp', lamp_1: 'lamp',
  lamp2: 'lamp_2', lamp_2: 'lamp_2',
  lamp3: 'lamp_3', lamp_3: 'lamp_3'
};
const WP_IDS = ['wp_1', 'wp_2', 'wp_3', 'wp_4'];

const normCat = (v) => (v ? (CAT_ALIAS[v.toLowerCase()] || v) : '');
const normWp = (v) => (v !== null && v !== undefined ? (WP_ALIAS[v.toLowerCase()] ?? '') : null);
const normDecor = (raw) => {
  if (!raw) return [];
  const out = [];
  raw.split(',').map((s) => s.trim()).filter(Boolean).forEach((k) => {
    const id = DECOR_ALIAS[k.toLowerCase()] || k;
    if (DECOR[id] && !out.includes(id)) out.push(id);
  });
  return out;
};

const roomTop = Number(params.get('top')) || 34.5;
const barcodeTop = Number(params.get('barcodeTop')) || 63;
const barcodeVal = params.get('barcode') || '/YO8Y9O2';
const labelVal = params.get('label') || `(925)手機條碼:${barcodeVal}`;

const pCat = normCat(params.get('cat'));
const pDecor = params.has('decor') ? normDecor(params.get('decor')) : null;
const pWp = params.has('wp') ? normWp(params.get('wp')) : null;
const pWeather = ['sunny', 'cloudy', 'rainy'].includes(params.get('weather')) ? params.get('weather') : null;
const pNight = params.has('night') ? (params.get('night') === '1' || params.get('night') === 'true') : null;
const pPose = ['idle', 'sleeping', 'sploot', 'away'].includes(params.get('pose')) ? params.get('pose') : null;

document.documentElement.style.setProperty('--room-top', `${roomTop}dvh`);
document.documentElement.style.setProperty('--barcode-top', `${barcodeTop}dvh`);

const wallExt = document.getElementById('wall-ext');
const floorExt = document.getElementById('floor-ext');
const roomHost = document.getElementById('room-host');
const barcodeSvgHost = document.getElementById('barcode-svg');
const barcodeLabelEl = document.getElementById('barcode-label');

// 條碼只畫一次，純離線 SVG
barcodeSvgHost.innerHTML = code39Svg(barcodeVal, { narrow: 1, wide: 2.6, height: 64, quiet: 10 });
barcodeLabelEl.textContent = labelVal;

let petState = getPetCache() || {
  active_cat: 'cat_oat',
  placed_decor: ['wp_1', 'rug_rect', 'plant_0', 'water_bowl', 'bed', 'lamp'],
  satiety: 80,
  last_fed_at: null,
  days_since_log: 0
};
let weather = pWeather || getInitialWeather();
let isNight = pNight !== null ? pNight : getInitialIsNight();
let lastCloudSync = 0;

function activeConfig() {
  const catId = pCat || petState.active_cat || 'cat_oat';
  let decor = pDecor ? [...pDecor] : [...(petState.placed_decor || [])];
  if (pWp !== null) {
    decor = decor.filter((id) => !WP_IDS.includes(id));
    if (pWp) decor.unshift(pWp);
  }
  const wpId = WP_IDS.find((id) => decor.includes(id)) || '';
  return { catId, decor, wpId };
}

function renderWallExtension(wpId, night) {
  const wallCol = night ? '#D8D9DE' : '#F2F2F0';
  wallExt.style.backgroundColor = wallCol;
  if (!wpId || !DECOR[wpId]) {
    wallExt.innerHTML = '';
    return;
  }
  const raw = DECOR[wpId].draw('ls-top');
  const patMatch = raw.match(/<defs>.*?<\/defs>/);
  const rectMatch = raw.match(/<rect[^>]*>/);
  if (!patMatch || !rectMatch) { wallExt.innerHTML = ''; return; }
  const fillAttr = rectMatch[0].match(/fill="[^"]+"/)[0];
  // 以貓房實際寬度 (min(100vw, 44dvh)) 計算縮放比例，讓壁紙在寬螢幕 Fold 也能上下左右 0px 無縫延伸
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 844;
  const roomW = Math.min(vw, vh * 0.44);
  const scale = roomW / 320;
  const wallH = vh * (roomTop / 100) + roomW * 0.46875 + 2;
  const vbW = vw / scale;
  const vbX = (320 - vbW) / 2;
  const vbTop = -(vh * (roomTop / 100)) / scale;
  const vbH = wallH / scale;
  wallExt.innerHTML = `<svg width="100%" height="100%" viewBox="${vbX.toFixed(2)} ${vbTop.toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}" preserveAspectRatio="xMidYMin slice" fill="none" style="display:block">${patMatch[0]}<rect x="${vbX.toFixed(2)}" y="${vbTop.toFixed(2)}" width="${vbW.toFixed(2)}" height="${vbH.toFixed(2)}" ${fillAttr}/></svg>`;
}

function render() {
  const { catId, decor, wpId } = activeConfig();
  const pose = pPose || restingPose(petState);
  const wallCol = isNight ? '#D8D9DE' : '#F2F2F0';
  const floorCol = isNight ? '#CACBD1' : '#E9E9E6';

  document.body.style.backgroundColor = floorCol;
  floorExt.style.backgroundColor = floorCol;
  renderWallExtension(wpId, isNight);

  roomHost.innerHTML = roomSvg({
    catId,
    decor,
    pose,
    weather,
    isNight,
    nightWindow: pWeather ? false : isNight,
    lampLit: isNight,
    uid: 'ls'
  });
}

async function syncCloud(force = false) {
  if (!cfg.ready()) return;
  if (!force && Date.now() - lastCloudSync < 60 * 1000) return;
  lastCloudSync = Date.now();
  try {
    const s = await api.call('getPetState');
    if (s) {
      petState = s;
      setPetCache(s);
      render();
    }
  } catch { /* 離線靜默沿用快取或網址參數 */ }
}

async function syncWeather() {
  if (pWeather && pNight !== null) return;
  try {
    const w = await fetchLocalWeather();
    let changed = false;
    if (!pWeather && w !== weather) { weather = w; changed = true; }
    if (pNight === null) {
      const n = isNightTime(getCachedIsDay());
      if (n !== isNight) { isNight = n; changed = true; }
    }
    if (changed) render();
  } catch { /* ignore */ }
}

// 觸摸貓咪互動：開心搖尾／抖耳 + 浮出三顆莫蘭迪愛心
const SVG_NS = 'http://www.w3.org/2000/svg';
let happyTimer = null;
let lastPetAt = 0;

function petCat() {
  const now = Date.now();
  if (now - lastPetAt < 280) return;
  lastPetAt = now;

  const catGroup = roomHost.querySelector('.cat');
  const catSvg = roomHost.querySelector('.cat-svg');
  if (!catGroup || !catSvg) return;

  catSvg.classList.remove('is-happy');
  void catSvg.getBoundingClientRect();
  catSvg.classList.add('is-happy');
  clearTimeout(happyTimer);
  happyTimer = setTimeout(() => { if (catSvg.isConnected) catSvg.classList.remove('is-happy'); }, 1200);

  const fx = document.createElementNS(SVG_NS, 'g');
  fx.setAttribute('class', 'fx ls-hearts');
  fx.style.pointerEvents = 'none';

  const isLowPose = catSvg.classList.contains('cat-sleeping') || catSvg.classList.contains('cat-sploot');
  const baseY = isLowPose ? -90 : -118;
  const pts = [[-28, baseY, 0], [-2, baseY - 14, 150], [24, baseY, 300]];

  pts.forEach(([x, y, delayMs]) => {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `translate(${x},${y}) scale(1.55)`);
    const p = document.createElementNS(SVG_NS, 'path');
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
  void fx.getBoundingClientRect();
  setTimeout(() => fx.remove(), 2600);
}

roomHost.addEventListener('pointerup', (e) => {
  if (e.target && e.target.closest('.cat')) petCat();
});
roomHost.addEventListener('click', (e) => {
  if (e.target && e.target.closest('.cat')) petCat();
});

// 初始立即繪製（無閃爍）
render();
syncWeather();
syncCloud(true);

window.addEventListener('resize', render);

// 每 60 秒檢查一次日夜與姿勢
setInterval(() => {
  if (pNight === null) {
    const n = isNightTime(getCachedIsDay());
    if (n !== isNight) isNight = n;
  }
  render();
}, 60 * 1000);

// 每 30 分鐘更新一次天氣
setInterval(syncWeather, 30 * 60 * 1000);

// 亮屏喚醒即時檢查（含 60 秒雲端同步節流）
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (pNight === null) isNight = isNightTime(getCachedIsDay());
  render();
  syncCloud(false);
  syncWeather();
});
