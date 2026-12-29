// 電子貓視覺：純 SVG 幾何線條，無 Emoji。顏色皆為黑白灰 + 莫蘭迪色。

export const CATS = {
  cat_charcoal: { body: '#2B2B2B', inner: '#BDBDBA', eye: '#F7F7F5', nose: '#BDBDBA', stripe: null, belly: null },
  cat_tabby: { body: '#8A8A88', inner: '#D9D9D6', eye: '#1C1C1C', nose: '#C9AFA8', stripe: '#6A6A67', belly: null },
  cat_oat: { body: '#C2B29F', inner: '#EFE6DA', eye: '#1C1C1C', nose: '#B99A90', stripe: null, belly: '#F4EFE7' },
  cat_blue: { body: '#7B8FA1', grad: ['#A6B5C2', '#7B8FA1'], inner: '#D9E0E6', eye: '#1C1C1C', nose: '#B8A5A5', stripe: null, belly: null }
};
const catOf = (id) => CATS[id] || CATS.cat_charcoal;
const fillOf = (uid, c) => (c.grad ? `url(#${uid}-g)` : c.body);
const defsOf = (uid, c) => (c.grad
  ? `<linearGradient id="${uid}-g" gradientUnits="userSpaceOnUse" x1="0" y1="-95" x2="0" y2="0"><stop offset="0" stop-color="${c.grad[0]}"/><stop offset="1" stop-color="${c.grad[1]}"/></linearGradient>`
  : '');

/* ------------------------------ 貓咪部件 ------------------------------ */
function headParts(uid, c, eyes) {
  const f = fillOf(uid, c);
  const stripes = c.stripe
    ? `<path d="M-6,-84 v8 M0,-85 v9 M6,-84 v8" stroke="${c.stripe}" stroke-width="2" stroke-linecap="round" fill="none"/>` : '';
  const eyeEls = eyes === 'closed'
    ? `<g class="eyes-closed"><path d="M-13,-62 q4,4 8,0 M5,-62 q4,4 8,0" stroke="${c.eye}" stroke-width="1.7" fill="none" stroke-linecap="round"/></g>`
    : `<g class="eyes-open"><ellipse class="eye" cx="-9" cy="-62" rx="2.5" ry="3.4" fill="${c.eye}"/><ellipse class="eye" cx="9" cy="-62" rx="2.5" ry="3.4" fill="${c.eye}"/></g>`;
  return `<polygon points="-22,-66 -20,-95 -3,-82" fill="${f}"/><polygon points="22,-66 20,-95 3,-82" fill="${f}"/>`
    + `<polygon points="-18,-70 -17,-88 -8,-79" fill="${c.inner}"/><polygon points="18,-70 17,-88 8,-79" fill="${c.inner}"/>`
    + `<circle cx="0" cy="-62" r="23" fill="${f}"/>${stripes}${eyeEls}`
    + `<path d="M-2.4,-56 h4.8 l-2.4,2.8z" fill="${c.nose}"/>`
    + `<path d="M0,-53.2 v1.8 M0,-51.4 q-3.2,3 -6,.8 M0,-51.4 q3.2,3 6,.8" stroke="${c.eye}" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".7"/>`
    + `<path d="M-14,-56 l-13,-2 M-14,-53 l-13,2 M14,-56 l13,-2 M14,-53 l13,2" stroke="${c.eye}" stroke-width=".7" opacity=".35"/>`;
}

function sitCat(uid, c, pose) {
  const f = fillOf(uid, c);
  const belly = c.belly ? `<ellipse cx="0" cy="-20" rx="15" ry="19" fill="${c.belly}"/>` : '';
  const bodyStripes = c.stripe
    ? `<path d="M-26,-34 q6,2 9,-2 M-27,-24 q7,2 11,-2 M26,-34 q-6,2 -9,-2 M27,-24 q-7,2 -11,-2" stroke="${c.stripe}" stroke-width="2" fill="none" stroke-linecap="round"/>` : '';
  return `<g class="cat-sit">`
    + `<g class="tail"><path d="M22,-8 C54,-6 58,-40 42,-52" fill="none" stroke="${f}" stroke-width="9" stroke-linecap="round"/></g>`
    + `<g class="body"><ellipse cx="0" cy="-26" rx="29" ry="27" fill="${f}"/>${belly}${bodyStripes}`
    + `<ellipse cx="-12" cy="-4" rx="10" ry="5.5" fill="${f}"/><ellipse cx="12" cy="-4" rx="10" ry="5.5" fill="${f}"/></g>`
    + `<g class="head">${headParts(uid, c, pose === 'petting' ? 'closed' : 'open')}</g></g>`;
}

function curlCat(uid, c, back) {
  const f = fillOf(uid, c);
  const stripes = c.stripe
    ? `<path d="M-6,-28 q3,6 0,12 M4,-29 q3,6 0,13 M14,-27 q3,6 0,12" stroke="${c.stripe}" stroke-width="2" fill="none" stroke-linecap="round"/>` : '';
  const earInner = back ? '' : `<polygon points="-32,-21 -32,-33 -25,-27" fill="${c.inner}"/><polygon points="-23,-27 -16,-32 -15,-22" fill="${c.inner}"/>`;
  const face = back ? '' : `<path d="M-31,-14 q3,3.5 6,0 M-21,-14 q3,3.5 6,0" stroke="${c.eye}" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M-26.5,-9 h3 l-1.5,1.8z" fill="${c.nose}"/>`;
  return `<g class="cat-curl">`
    + `<g class="tail-c"><path d="M30,-4 C50,-2 50,-27 28,-26" fill="none" stroke="${f}" stroke-width="8" stroke-linecap="round"/></g>`
    + `<g class="curl-body"><ellipse cx="2" cy="-15" rx="34" ry="15" fill="${f}"/>${stripes}</g>`
    + `<g class="curl-head"><polygon points="-35,-20 -34,-37 -24,-27" fill="${f}"/><polygon points="-24,-27 -14,-35 -13,-20" fill="${f}"/>${earInner}`
    + `<circle cx="-24" cy="-14" r="14" fill="${f}"/>${face}</g>`
    + `<path class="zz" d="M-8,-46 h8 l-8,8 h8" stroke="#9A929E" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path class="zz z2" d="M6,-58 h6 l-6,6 h6" stroke="#9A929E" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/** 進食與互動的幾何特效：小愛心與波紋 */
function fxParts(pose) {
  if (pose !== 'eating' && pose !== 'petting') return '';
  const hearts = [[-24, -112, 0], [0, -122, 0.35], [24, -110, 0.7]].map(([x, y, d]) =>
    `<g transform="translate(${x},${y})"><path class="heart" style="animation-delay:${d}s" d="M0,5 C-9,-3 -5,-10 0,-5 C5,-10 9,-3 0,5Z" fill="#9A929E"/></g>`).join('');
  if (pose === 'petting') return hearts;
  const bowl = `<g class="bowl"><path d="M-52,-10 h28 l-4,10 h-20z" fill="#EEEEEC" stroke="#CFCFCB" stroke-width="1.5"/><ellipse cx="-38" cy="-10" rx="14" ry="3" fill="#C2B29F"/></g>`;
  const ripple = `<circle class="ripple" cx="-38" cy="-10" r="9" fill="none" stroke="#9A929E" stroke-width="1.2"/><circle class="ripple r2" cx="-38" cy="-10" r="9" fill="none" stroke="#9A929E" stroke-width="1.2"/>`;
  return bowl + ripple + hearts;
}

/* ------------------------------ 擺飾 ------------------------------ */
const LEAF = '<path d="M0,0 C-16,-6 -20,-30 0,-42 C20,-30 16,-6 0,0Z" fill="#DCE3DA" stroke="#8E9F8B" stroke-width="1.5"/><path d="M0,0 V-34 M-10,-18 l8,2 M10,-18 l-8,2" stroke="#8E9F8B" stroke-width="1" fill="none"/>';

export const DECOR = {
  rug: {
    bbox: [54, 142, 192, 32],
    draw: () => '<ellipse cx="150" cy="158" rx="92" ry="13" fill="#EFEBE4" stroke="#C2B29F" stroke-width="1.5"/>'
      + '<ellipse cx="150" cy="158" rx="72" ry="9" fill="none" stroke="#C2B29F" stroke-width="1" stroke-dasharray="3 3"/>'
      + '<ellipse cx="150" cy="158" rx="50" ry="6" fill="none" stroke="#C2B29F" stroke-width="1"/>'
  },
  nest: {
    bbox: [14, 136, 68, 36],
    draw: () => '<path d="M18,150 C18,172 78,172 78,150 Z" fill="#DDE3DB" stroke="#8E9F8B" stroke-width="1.5"/>'
      + '<ellipse cx="48" cy="150" rx="30" ry="9" fill="#EDF0EC" stroke="#8E9F8B" stroke-width="1.5"/>'
      + '<path d="M28,160 q20,6 40,0" stroke="#8E9F8B" stroke-width="1" fill="none" stroke-dasharray="2 3"/>'
  },
  plant: {
    bbox: [250, 84, 54, 70],
    draw: () => '<path d="M265,130 h22 l-3,22 h-16z" fill="#EEEEEC" stroke="#CFCFCB" stroke-width="1.5"/>'
      + `<g transform="translate(276,130)"><g transform="rotate(-42) scale(.9)">${LEAF}</g><g transform="rotate(40) scale(.95)">${LEAF}</g><g transform="scale(1.15)">${LEAF}</g></g>`
  },
  tower: {
    bbox: [198, 72, 58, 84],
    draw: () => '<rect x="222" y="84" width="8" height="62" fill="#ECEBE8" stroke="#CFCFCB" stroke-width="1.5"/>'
      + '<rect x="204" y="144" width="44" height="8" rx="2" fill="#ECEBE8" stroke="#CFCFCB" stroke-width="1.5"/>'
      + '<rect x="210" y="110" width="32" height="6" rx="2" fill="#ECEBE8" stroke="#CFCFCB" stroke-width="1.5"/>'
      + '<rect x="200" y="76" width="52" height="8" rx="2" fill="#ECEBE8" stroke="#CFCFCB" stroke-width="1.5"/>'
      + '<path d="M208,148 h30 M206,80 h40 M214,113 h24" stroke="#D6D2CB" stroke-width="1"/>'
  },
  lamp: {
    bbox: [236, 36, 76, 124],
    draw: (uid) => `<defs><radialGradient id="${uid}-glow"><stop offset="0" stop-color="#E6DFD3" stop-opacity=".85"/><stop offset="1" stop-color="#E6DFD3" stop-opacity="0"/></radialGradient></defs>`
      + `<circle cx="280" cy="84" r="50" fill="url(#${uid}-glow)"/>`
      + '<ellipse cx="304" cy="152" rx="9" ry="3" fill="#E6E4E0" stroke="#CFCFCB" stroke-width="1.5"/>'
      + '<path d="M304,150 V70 C304,46 282,44 280,62" fill="none" stroke="#9A9A96" stroke-width="2" stroke-linecap="round"/>'
      + '<path d="M272,62 h16 l-3,12 h-10z" fill="#EFEAE2" stroke="#B5B1AA" stroke-width="1.5"/>'
  }
};
const DECOR_ORDER = ['rug', 'nest', 'plant', 'tower', 'lamp'];

/* ------------------------------ 場景 ------------------------------ */
export function roomSvg({ catId, decor = [], pose = 'idle', uid = 'r' }) {
  const c = catOf(catId);
  const placed = DECOR_ORDER.filter((id) => decor.includes(id)).map((id) => DECOR[id].draw(uid)).join('');
  let cat;
  if (pose === 'away') cat = `<g class="cat" transform="translate(70,152)">${curlCat(uid, c, true)}</g>`;
  else if (pose === 'sleeping') cat = `<g class="cat" transform="translate(150,152)">${curlCat(uid, c, false)}</g>`;
  else cat = `<g class="cat" transform="translate(150,152)">${sitCat(uid, c, pose)}<g class="fx">${fxParts(pose)}</g></g>`;
  return `<svg class="room pose-${pose}" viewBox="0 0 320 200" role="img" aria-label="貓房">`
    + `<defs>${defsOf(uid, c)}</defs>`
    + '<rect width="320" height="200" fill="#F2F2F0"/><rect y="150" width="320" height="50" fill="#E9E9E6"/>'
    + '<path d="M0,150 H320" stroke="#DADAD6" stroke-width="1.5"/>'
    + '<rect x="24" y="22" width="60" height="62" rx="2" fill="#FAFAF9" stroke="#CFCFCB" stroke-width="1.5"/>'
    + '<path d="M54,22 V84 M24,53 H84 M20,87 H88" stroke="#CFCFCB" stroke-width="1.5"/>'
    + placed + cat + '</svg>';
}

/** 頭像（膠囊與商店使用） */
export function catHeadSvg(catId, size = 28) {
  const c = catOf(catId);
  const uid = 'h' + Math.random().toString(36).slice(2, 7);
  return `<svg width="${size}" height="${size}" viewBox="-28 -98 56 56" aria-hidden="true"><defs>${defsOf(uid, c)}</defs>${headParts(uid, c, 'open')}</svg>`;
}

export function decorIcon(id, size = 44) {
  const d = DECOR[id];
  if (!d) return '';
  const uid = 'i' + Math.random().toString(36).slice(2, 7);
  const [x, y, w, h] = d.bbox;
  return `<svg width="${size}" height="${size}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${d.draw(uid)}</svg>`;
}

const FOOD_PATHS = {
  kibble: '<path d="M7,22 h26 l-4,12 h-18z"/><circle cx="14" cy="17" r="2.2"/><circle cx="21" cy="13" r="2.2"/><circle cx="27" cy="17" r="2.2"/><circle cx="20" cy="19" r="2"/>',
  canned: '<rect x="9" y="13" width="22" height="20" rx="3"/><ellipse cx="20" cy="13" rx="11" ry="3"/><path d="M9,23 h22"/>',
  fish: '<path d="M5,20 C11,9 23,9 29,20 C23,31 11,31 5,20Z"/><path d="M29,20 l7,-6 v12z"/><circle cx="12" cy="19" r="1.3"/>'
};
export function foodIcon(id, size = 36) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FOOD_PATHS[id] || ''}</svg>`;
}

/* ------------------------------ 姿態與文字（純正向） ------------------------------ */
export function restingPose(s) {
  const hr = new Date().getHours();
  const fedRecently = s.last_fed_at && (Date.now() - new Date(s.last_fed_at).getTime()) < 2 * 3600 * 1000;
  if (s.days_since_log !== null && s.days_since_log !== undefined && s.days_since_log > 2 && !fedRecently) return 'away';
  if (hr >= 23 || hr < 6) return 'sleeping';
  return 'idle';
}

export function statusText(s, pose) {
  const fedRecently = s.last_fed_at && (Date.now() - new Date(s.last_fed_at).getTime()) < 2 * 3600 * 1000;
  if (pose === 'away') return '在窗邊等你回來';
  if (pose === 'sleeping') return '正在打瞌睡';
  if (s.days_since_log > 2 && fedRecently) return '你回來了，真開心';
  if (s.satiety <= 40) return '有點想吃點心了';
  if (s.days_since_log === 0) return '今天的紀錄完成了，心情很好';
  return '悠閒地待著';
}

export const PHRASES = ['呼嚕呼嚕', '再摸一下也可以', '今天也一起慢慢來', '尾巴輕輕搖', '在你身邊很安心'];
