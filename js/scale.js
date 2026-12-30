// 小米體重計一代（XMTZC01HM）網頁藍牙讀取模組
// 同時嘗試 BLE 廣播監聽（watchAdvertisements）與標準 GATT 通知（0x181d / 0x2a9d）

const WEIGHT_SERVICE_UUID = 0x181d;
const WEIGHT_SERVICE_FULL = '0000181d-0000-1000-8000-00805f9b34fb';
const WEIGHT_CHAR_UUID = 0x2a9d;

/** 解析小米體重計一代 10-byte 封包 */
export function parseMiScaleV1(dataView) {
  if (!dataView || dataView.byteLength < 3) return null;
  const ctrl = dataView.getUint8(0);
  const rawWeight = dataView.getUint16(1, true); // little-endian

  const isLbs = (ctrl & 0x01) !== 0;
  const isJin = (ctrl & 0x10) !== 0;
  const isStabilized = (ctrl & 0x20) !== 0;
  const isRemoved = (ctrl & 0x80) !== 0;

  let weightKg;
  if (isLbs) weightKg = (rawWeight / 100) * 0.45359237;
  else if (isJin) weightKg = (rawWeight / 100) * 0.5;
  else weightKg = rawWeight / 200;

  // 過濾異常雜訊（有效範圍 3~160 kg）
  if (weightKg < 3 || weightKg > 160) return null;

  return {
    weight: Number(weightKg.toFixed(2)),
    isStabilized,
    isRemoved
  };
}

/**
 * 啟動連線與讀取。回傳 { cancel() } 供外部隨時中斷並釋放藍牙連線。
 */
export function connectMiScale({ onStatus, onReading, onFinal, onDone }) {
  const abortCtrl = new AbortController();
  let locked = false;
  let closed = false;
  let device = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    abortCtrl.abort();
    if (device && device.gatt && device.gatt.connected) {
      try { device.gatt.disconnect(); } catch (e) { /* ignore */ }
    }
  };

  if (!navigator.bluetooth) {
    onStatus('此瀏覽器不支援網頁藍牙，請改用 Android Chrome 或手動輸入');
    onDone && onDone();
    return { cancel: cleanup };
  }

  const handleData = (dataView) => {
    if (locked || closed) return;
    const parsed = parseMiScaleV1(dataView);
    if (!parsed) return;

    onReading(parsed.weight);
    if (parsed.isStabilized && !parsed.isRemoved) {
      locked = true;
      onStatus(`已鎖定體重：${parsed.weight.toFixed(2)} kg`);
      onFinal(parsed.weight);
      cleanup();
    } else {
      onStatus('量測中，請保持站立等待數字穩定');
    }
  };

  (async () => {
    try {
      onStatus('搜尋中，請先輕踩讓體重計螢幕亮起');
      device = await navigator.bluetooth.requestDevice({
        filters: [
          { namePrefix: 'MI_SCALE' },
          { namePrefix: 'MI SCALE' },
          { services: [WEIGHT_SERVICE_UUID] }
        ],
        optionalServices: [WEIGHT_SERVICE_UUID]
      });
      if (closed) return;

      onStatus('已找到體重計，連線讀取中');

      // 通道 A：BLE 廣播監聽（若瀏覽器支援且已開啟實驗功能）
      let adWatching = false;
      if (typeof device.watchAdvertisements === 'function') {
        try {
          device.addEventListener('advertisementreceived', (event) => {
            const sd = event.serviceData && event.serviceData.get(WEIGHT_SERVICE_FULL);
            if (sd) handleData(sd);
          }, { signal: abortCtrl.signal });
          await device.watchAdvertisements({ signal: abortCtrl.signal });
          adWatching = true;
        } catch (e) {
          /* 廣播監聽未啟用，改由 GATT 通道讀取 */
        }
      }

      if (closed) return;

      // 通道 B：標準 GATT 通知連線（免開 Chrome 實驗設定）
      try {
        const server = await device.gatt.connect();
        const service = await server.getPrimaryService(WEIGHT_SERVICE_UUID);
        const char = await service.getCharacteristic(WEIGHT_CHAR_UUID);
        await char.startNotifications();
        char.addEventListener('characteristicvaluechanged', (e) => {
          handleData(e.target.value);
        }, { signal: abortCtrl.signal });
        if (!locked && !closed) onStatus('已連線，請站上體重計等待數字穩定');
      } catch (gattErr) {
        if (!adWatching) throw gattErr;
        if (!locked && !closed) onStatus('已啟用廣播監聽，請站上體重計等待數字穩定');
      }
    } catch (err) {
      cleanup();
      if (err && err.name === 'NotFoundError') onStatus('已取消配對');
      else onStatus(`連線失敗：${err && err.message ? err.message : err}`);
      onDone && onDone();
    }
  })();

  return { cancel: cleanup };
}
