// 即時在地天氣模組（Open-Meteo API，免費免 API Key）
const WEATHER_CACHE_KEY = 'cat_room_weather_v1';
const WEATHER_OVERRIDE_KEY = 'cat_room_weather_override_v1';
const LAMP_OVERRIDE_KEY = 'cat_room_lamp_override_v1';
const WEATHER_TTL_MS = 30 * 60 * 1000; // 快取 30 分鐘
const DEFAULT_COORDS = { lat: 25.0330, lon: 121.5654 };

export const WEATHER_MODES = ['auto', 'sunny', 'cloudy', 'rainy'];
export const WEATHER_LABELS = { auto: '自動', sunny: '晴天', cloudy: '陰天', rainy: '雨天' };
export const LAMP_MODES = ['auto', 'on', 'off'];
export const LAMP_LABELS = { auto: '自動', on: '開燈', off: '關燈' };

export function mapWmoCodeToWeather(code) {
  if (code === 0 || code === 1) return 'sunny';
  if (code === 2 || code === 3 || code === 45 || code === 48 || code === 51) return 'cloudy';
  if (code >= 53) return 'rainy';
  return 'cloudy';
}

function getCoordsWithFallback() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ ...DEFAULT_COORDS, source: 'default' });
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        lat: Number(pos.coords.latitude.toFixed(3)),
        lon: Number(pos.coords.longitude.toFixed(3)),
        source: 'gps'
      }),
      () => resolve({ ...DEFAULT_COORDS, source: 'default' }),
      { enableHighAccuracy: false, timeout: 5000, maximumAge: WEATHER_TTL_MS }
    );
  });
}

export function getWeatherOverride() {
  try {
    const v = localStorage.getItem(WEATHER_OVERRIDE_KEY);
    return WEATHER_MODES.includes(v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function setWeatherOverride(mode) {
  const next = WEATHER_MODES.includes(mode) ? mode : 'auto';
  try { localStorage.setItem(WEATHER_OVERRIDE_KEY, next); } catch { /* ignore */ }
  return next;
}

export function getCachedWeather() {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.weather ? parsed.weather : null;
  } catch {
    return null;
  }
}

export function getLampOverride() {
  try {
    const v = localStorage.getItem(LAMP_OVERRIDE_KEY);
    return LAMP_MODES.includes(v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function setLampOverride(mode) {
  const next = LAMP_MODES.includes(mode) ? mode : 'auto';
  try { localStorage.setItem(LAMP_OVERRIDE_KEY, next); } catch { /* ignore */ }
  return next;
}

export function getCachedIsDay() {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return (parsed && (parsed.isDay === 0 || parsed.isDay === 1)) ? parsed.isDay : null;
  } catch {
    return null;
  }
}

export function isNightTime(cachedIsDay) {
  if (cachedIsDay === 0) return true;
  if (cachedIsDay === 1) return false;
  // 離線或快取無 is_day 時，退回本機時間判斷（18:00–05:59 亮燈）
  const hr = new Date().getHours();
  return hr >= 18 || hr < 6;
}

export function getInitialIsNight() {
  return isNightTime(getCachedIsDay());
}

export function getInitialWeather() {
  const override = getWeatherOverride();
  if (override !== 'auto') return override;
  return getCachedWeather() || 'sunny';
}

export function getWeatherMeta() {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.weather ? parsed : null;
  } catch {
    return null;
  }
}

export function formatWeatherMeta(meta = getWeatherMeta()) {
  if (!meta) return '窗外天氣：自動偵測（尚無快取）';
  const wName = WEATHER_LABELS[meta.weather] || meta.weather;
  const codeTxt = (meta.code !== null && meta.code !== undefined) ? `（代碼 ${meta.code}）` : '';
  const hasCoords = typeof meta.lat === 'number' && typeof meta.lon === 'number';
  const isDefault = meta.source === 'default' || (meta.lat === DEFAULT_COORDS.lat && meta.lon === DEFAULT_COORDS.lon);
  const coordTxt = hasCoords
    ? `座標：${meta.lat}, ${meta.lon}${isDefault ? '（預設台北）' : '（定位）'}`
    : '座標：未知';
  const d = meta.updatedAt ? new Date(meta.updatedAt) : null;
  const timeTxt = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  return `窗外天氣：自動 / ${wName}${codeTxt}\n${coordTxt}${timeTxt ? ` / ${timeTxt}` : ''}`;
}

export async function fetchLocalWeather(force = false) {
  if (!force) {
    try {
      const raw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (Date.now() - cached.updatedAt < WEATHER_TTL_MS && cached.weather && (cached.isDay === 0 || cached.isDay === 1)) {
          return cached.weather;
        }
      }
    } catch { /* ignore */ }
  }

  try {
    const { lat, lon, source } = await getCoordsWithFallback();
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,is_day&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const code = data && data.current ? data.current.weather_code : null;
    const isDay = data && data.current && (data.current.is_day === 0 || data.current.is_day === 1)
      ? data.current.is_day : null;
    const weather = mapWmoCodeToWeather(code);

    try {
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({
        weather,
        code,
        isDay,
        lat,
        lon,
        source,
        updatedAt: Date.now()
      }));
    } catch { /* ignore */ }
    return weather;
  } catch (err) {
    console.warn('天氣更新失敗，沿用快取或預設值：', err);
    return getCachedWeather() || 'sunny';
  }
}
