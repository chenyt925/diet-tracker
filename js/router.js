import { h } from './ui.js';
import { icon } from './icons.js';

/**
 * 分頁註冊表。第二階段新增「貓房」：建立 pages/cat.js 匯出 tab 物件並於 app.js registerTab 即可。
 * tab = { id, label, icon, mount(container, params), unmount?() }
 */
const tabs = [];
let current = null;
let container = null;
let nav = null;

export function registerTab(tab) { tabs.push(tab); }

export function startRouter(main, navEl) {
  container = main;
  nav = navEl;
  nav.replaceChildren(...tabs.map((t) => h('button', {
    class: 'tab-btn', 'data-tab': t.id, onClick: () => navigate(t.id)
  }, h('span', { html: icon(t.icon, 22), style: 'display:inline-flex' }), h('span', null, t.label))));
}

export function navigate(id, params = {}) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  if (current && current.unmount) { try { current.unmount(); } catch (e) { /* ignore */ } }
  current = tab;
  nav.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  container.replaceChildren();
  window.scrollTo(0, 0);
  tab.mount(container, params);
}

export const currentTab = () => current && current.id;
