import { icon } from './icons.js';

/** 建立 DOM 元素。子節點字串一律以文字節點加入（避免 XSS）；html 屬性僅限可信的內建圖示。 */
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'value') value = v;
    else if (k === 'checked') e.checked = !!v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) {
    if (k === undefined || k === null || k === false) continue;
    e.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
  if (value !== undefined) e.value = value;
  return e;
}

export const ico = (name, size = 18) => h('span', { class: 'ico', html: icon(name, size), style: 'display:inline-flex' });

export function fmt(n, d = 0) {
  const x = Number(n);
  if (!isFinite(x)) return '0';
  return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'field-l' }, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
}
export function numInput(v, { step = 'any', onInput } = {}) {
  return h('input', { type: 'number', inputmode: 'decimal', step, value: v === undefined || v === null || v === '' ? '' : v, onInput });
}
export function textInput(v, { placeholder, onInput } = {}) {
  return h('input', { type: 'text', value: v ?? '', placeholder, onInput });
}

/* Toast */
let toastWrap;
export function toast(msg, type = 'info', ms = 2600) {
  if (!toastWrap) {
    toastWrap = h('div', { class: 'toast-wrap' });
    document.body.append(toastWrap);
  }
  const t = h('div', { class: 'toast' + (type === 'error' ? ' error' : '') }, msg);
  toastWrap.append(t);
  setTimeout(() => t.remove(), type === 'error' ? Math.max(ms, 4500) : ms);
}

/* 全畫面 Loading */
let busyEl = null;
let busyCount = 0;
export async function withBusy(promise, text = '處理中') {
  busyCount++;
  if (!busyEl) {
    busyEl = h('div', { class: 'busy' }, h('div', { class: 'spinner' }), h('div', { class: 'busy-t' }, text));
    document.body.append(busyEl);
  }
  busyEl.querySelector('.busy-t').textContent = text;
  try {
    return await promise;
  } finally {
    busyCount--;
    if (busyCount <= 0 && busyEl) { busyEl.remove(); busyEl = null; busyCount = 0; }
  }
}

/* Bottom sheet */
export function openSheet(title, content, { onClose } = {}) {
  const body = h('div', { class: 'stack' }, content);
  const backdrop = h('div', { class: 'backdrop' });
  const close = () => { backdrop.remove(); onClose && onClose(); };
  const sheet = h('div', { class: 'sheet', role: 'dialog' },
    h('div', { class: 'sheet-head' }, h('h3', null, title),
      h('button', { class: 'icon-btn', 'aria-label': '關閉', onClick: close, html: icon('x') })),
    body);
  backdrop.append(sheet);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.body.append(backdrop);
  return { close, body, sheet };
}

export function confirmDialog(message, okText = '確定') {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const s = openSheet('請確認', [
      h('p', null, message),
      h('div', { class: 'grid2' },
        h('button', { class: 'btn ghost', onClick: () => { finish(false); s.close(); } }, '取消'),
        h('button', { class: 'btn', onClick: () => { finish(true); s.close(); } }, okText))
    ], { onClose: () => finish(false) });
  });
}

export function pageTitle(text) { return h('h1', { class: 'page-title' }, text); }
export function backRow(title, onBack) {
  return h('div', { class: 'back-row' },
    h('button', { class: 'icon-btn bordered', 'aria-label': '返回', onClick: onBack, html: icon('left') }),
    h('h2', null, title));
}
