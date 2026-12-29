import { registerTab, startRouter, navigate } from './router.js';
import { tab as todayTab } from './pages/today.js';
import { tab as addTab } from './pages/add.js';
import { tab as trendsTab } from './pages/trends.js';
import { tab as settingsTab } from './pages/settings.js';
import { tab as catTab } from './pages/cat.js';
import { pullSettings } from './store.js';
import { cfg } from './config.js';

// 底部導覽順序即註冊順序
registerTab(todayTab);
registerTab(addTab);
registerTab(trendsTab);
registerTab(settingsTab);
registerTab(catTab);

startRouter(document.getElementById('app'), document.getElementById('tabbar'));

(async function boot() {
  if (!cfg.ready()) { navigate('settings', { firstRun: true }); }
  else {
    await pullSettings();
    navigate('today');
  }
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
