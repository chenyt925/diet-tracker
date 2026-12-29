// 電子貓視覺：圓潤粗線條極簡手繪風 SVG，無 Emoji。顏色維持黑白灰 + 莫蘭迪色。

export const CATS = {
  cat_charcoal: {
    body: '#2B2B2B', stroke: '#141414', feature: '#F2F2EE',
    stripe: null, belly: null
  },
  cat_tabby: {
    body: '#9E9E9B', stroke: '#1C1816', feature: '#1C1816',
    stripe: '#6F6F6B', belly: null
  },
  cat_oat: {
    body: '#D4C6B4', stroke: '#1C1816', feature: '#1C1816',
    stripe: null, belly: '#F4EFE7'
  },
  cat_blue: {
    body: '#8BA0B3', grad: ['#B0BFCC', '#7B8FA1'], stroke: '#1C1816', feature: '#1C1816',
    stripe: null, belly: null
  }
};
const catOf = (id) => CATS[id] || CATS.cat_charcoal;
const fillOf = (uid, c) => (c.grad ? `url(#${uid}-g)` : c.body);
const defsOf = (uid, c) => (c.grad
  ? `<linearGradient id="${uid}-g" gradientUnits="userSpaceOnUse" x1="0" y1="-98" x2="0" y2="0"><stop offset="0" stop-color="${c.grad[0]}"/><stop offset="1" stop-color="${c.grad[1]}"/></linearGradient>`
  : '');

/* ------------------------------ 臉部表情（圓點眼 + w 嘴 + 短鬚） ------------------------------ */
function faceMarks(c, eyes, ox = 0, oy = 0) {
  const col = c.feature;
  const eyeEls = eyes === 'closed'
    ? `<path d="M${ox - 16},${oy - 1} q4,3.8 8,0 M${ox + 8},${oy - 1} q4,3.8 8,0" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>`
    : `<g class="eyes-open"><circle class="eye" cx="${ox - 12}" cy="${oy}" r="3.4" fill="${col}"/><circle class="eye" cx="${ox + 12}" cy="${oy}" r="3.4" fill="${col}"/></g>`;
  // w 形小嘴
  const mouth = `<path d="M${ox - 6.5},${oy + 6.5} c0,4 6.5,4.2 6.5,.3 c0,3.9 6.5,3.7 6.5,-.3" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  // 眼下兩道可愛短鬚
  const whiskers = `<path d="M${ox - 19},${oy + 7} l-3.2,-1.2 M${ox - 20},${oy + 10.5} l-3.2,.4 M${ox + 19},${oy + 7} l3.2,-1.2 M${ox + 20},${oy + 10.5} l3.2,.4" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
  return eyeEls + mouth + whiskers;
}

/* ------------------------------ 頭像（膠囊與商店用） ------------------------------ */
function headParts(uid, c, eyes = 'open') {
  const f = fillOf(uid, c);
  const st = c.stroke;
  const stripes = c.stripe
    ? `<path d="M-7,-80 v8 M0,-82 v9 M7,-80 v8" stroke="${c.stripe}" stroke-width="2.8" stroke-linecap="round" fill="none"/>` : '';
  return `<path d="M-24,-55 C-28,-66 -26,-78 -20,-84 L-17,-97 C-16,-100 -12,-99 -10,-96 L-4,-86 C1,-87 5,-87 10,-85 L18,-98 C20,-101 24,-100 25,-96 L26,-81 C31,-73 30,-60 24,-52 C14,-44 -14,-44 -24,-55 Z" fill="${f}" stroke="${st}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
    + stripes
    + faceMarks(c, eyes, 1, -66);
}

/* ------------------------------ 坐姿 3/4 側面胖貓（依參考圖） ------------------------------ */
function sitCat(uid, c, pose) {
  const f = fillOf(uid, c);
  const st = c.stroke;
  const eyes = pose === 'petting' ? 'closed' : 'open';

  // 尾巴在身體右後方，會輕輕擺動
  const tail = `<g class="tail"><path d="M29,-7 C45,-3 48,-30 39,-36 C33,-39 30,-30 32,-16" fill="${f}" stroke="${st}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></g>`;

  // 一體成型的圓潤胖貓輪廓：雙耳 -> 左頰鼓起 -> 兩隻小前腳 -> 圓屁股
  const outline = 'M-22,-78 '
    + 'L-20,-91 C-19,-96 -14,-95 -11,-90 L-4,-81 '
    + 'C2,-82 6,-82 10,-80 '
    + 'L19,-94 C22,-98 27,-96 28,-90 L29,-75 '
    + 'C34,-69 34,-60 30,-54 '
    + 'C43,-42 46,-20 42,-8 '
    + 'C39,1 26,3 14,1 '
    + 'C2,-1 -4,4 -13,2 '
    + 'C-19,1 -20,-4 -20,-9 '
    + 'C-24,-1 -35,2 -38,-7 '
    + 'C-41,-18 -40,-34 -37,-46 '
    + 'C-42,-54 -40,-69 -28,-76 '
    + 'C-26,-78 -24,-79 -22,-78 Z';

  // 兩隻前腳中間的分線 + 參考圖耳下小缺口線條
  const pawLine = `<path d="M-20,-10 C-21,-17 -21,-23 -20,-26" fill="none" stroke="${st}" stroke-width="4.2" stroke-linecap="round"/>`;
  const cheekTick = `<path d="M-27,-77 C-24,-79 -21,-79 -19,-77" fill="none" stroke="${f}" stroke-width="3.6" stroke-linecap="round"/>`
    + `<path d="M-26,-72 C-29,-69 -31,-65 -31,-62" fill="none" stroke="${st}" stroke-width="3.4" stroke-linecap="round" opacity=".2"/>`;
  const belly = c.belly ? `<ellipse cx="-8" cy="-28" rx="18" ry="20" fill="${c.belly}" opacity=".9"/>` : '';
  const stripes = c.stripe
    ? `<path d="M-5,-79 v7 M1,-80 v8 M7,-79 v7" stroke="${c.stripe}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`
      + `<path d="M35,-44 q-7,3 -12,0 M40,-32 q-8,3 -14,0 M41,-20 q-7,3 -12,0" stroke="${c.stripe}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`
    : '';

  return `<g class="cat-sit">`
    + tail
    + `<g class="body">`
    + `<path d="${outline}" fill="${f}" stroke="${st}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`
    + belly + stripes + pawLine + cheekTick
    + `<g class="head">${faceMarks(c, eyes, -11, -59)}</g>`
    + `</g></g>`;
}

/* ------------------------------ 蜷縮打瞌睡（同風格粗線條） ------------------------------ */
function curlCat(uid, c, back) {
  const f = fillOf(uid, c);
  const st = c.stroke;
  const stripes = c.stripe
    ? `<path d="M-2,-34 q3,7 0,14 M9,-34 q3,7 0,14 M20,-31 q3,6 0,12" stroke="${c.stripe}" stroke-width="2.8" fill="none" stroke-linecap="round"/>` : '';
  const tail = `<g class="tail-c"><path d="M31,-8 C47,-5 47,-26 30,-25" fill="${f}" stroke="${st}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const body = `<path d="M-32,-8 C-40,-20 -34,-36 -16,-38 C4,-40 30,-38 35,-20 C38,-8 32,-1 14,0 C-4,1 -25,1 -32,-8 Z" fill="${f}" stroke="${st}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ears = `<path d="M-34,-26 L-33,-41 C-32,-45 -27,-44 -25,-40 L-22,-34 L-16,-40 C-13,-43 -9,-41 -10,-36 L-11,-24" fill="${f}" stroke="${st}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const face = back ? '' : faceMarks(c, 'closed', -21, -18).replace(/r="3.4"/g, 'r="2.6"');
  return `<g class="cat-curl">`
    + tail
    + `<g class="curl-body">${body}${stripes}${ears}${face}</g>`
    + `<path class="zz" d="M-4,-52 h9 l-9,9 h9" stroke="#9A929E" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path class="zz z2" d="M10,-65 h7 l-7,7 h7" stroke="#9A929E" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/* ------------------------------ 進食與互動特效 ------------------------------ */
function fxParts(pose) {
  if (pose !== 'eating' && pose !== 'petting') return '';
  const hearts = [[-28, -110, 0], [-6, -122, 0.35], [18, -110, 0.7]].map(([x, y, d]) =>
    `<g transform="translate(${x},${y})"><path class="heart" style="animation-delay:${d}s" d="M0,5 C-9,-3 -5,-10 0,-5 C5,-10 9,-3 0,5Z" fill="#9A929E"/></g>`).join('');
  if (pose === 'petting') return hearts;
  const bowl = `<g class="bowl"><path d="M-76,-11 h30 l-4,11 h-22z" fill="#EEEEEC" stroke="#1C1816" stroke-width="2.2" stroke-linejoin="round"/><ellipse cx="-61" cy="-11" rx="15" ry="3.5" fill="#C2B29F" stroke="#1C1816" stroke-width="1.8"/></g>`;
  const ripple = `<circle class="ripple" cx="-61" cy="-11" r="9" fill="none" stroke="#9A929E" stroke-width="1.4"/><circle class="ripple r2" cx="-61" cy="-11" r="9" fill="none" stroke="#9A929E" stroke-width="1.4"/>`;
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
  if (pose === 'away') cat = `<g class="cat" transform="translate(72,152)">${curlCat(uid, c, true)}</g>`;
  else if (pose === 'sleeping') cat = `<g class="cat" transform="translate(150,152)">${curlCat(uid, c, false)}</g>`;
  else cat = `<g class="cat" transform="translate(156,154)">${sitCat(uid, c, pose)}<g class="fx">${fxParts(pose)}</g></g>`;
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
  return `<svg width="${size}" height="${size}" viewBox="-34 -105 68 62" aria-hidden="true"><defs>${defsOf(uid, c)}</defs>${headParts(uid, c, 'open')}</svg>`;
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
