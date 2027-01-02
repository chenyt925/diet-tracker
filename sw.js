/* Service Worker：靜態資源基礎快取。更新程式碼後請調高 CACHE_VERSION。 */
const CACHE_VERSION = 'diet-v67';
const PRECACHE = [
  './', './index.html', './lockscreen.html', './manifest.json',
  './css/tokens.css', './css/base.css', './css/components.css', './css/cat.css',
  './js/app.js', './js/config.js', './js/icons.js', './js/ui.js', './js/api.js', './js/store.js',
  './js/calc.js', './js/nutrients.js', './js/image.js', './js/charts.js', './js/router.js', './js/pet.js', './js/longhair.js', './js/points.js', './js/scale.js', './js/commonFoods.js', './js/weather.js', './js/code39.js', './js/lockscreen.js',
  './js/pages/today.js', './js/pages/add.js', './js/pages/trends.js', './js/pages/settings.js', './js/pages/cat.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 不快取 GAS 與 Open Food Facts 的 API 請求
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com') ||
      url.hostname.endsWith('openfoodfacts.org')) return;

  // stale-while-revalidate（同源與 html5-qrcode CDN）
  e.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(req).then((res) => {
        if (res && res.status === 200) cache.put(req, res.clone());
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
