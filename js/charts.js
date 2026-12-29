// 極簡自繪 SVG 圖表（字串輸出，內容僅含數值與固定標籤）
const W = 340;

function niceMax(m) {
  if (m <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(m)));
  return (Math.ceil((m / mag) * 2) / 2) * mag;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * 柱狀圖 + 每日目標線
 * days: [{ lab, sub, val, tgt, color }]
 */
export function barChart(days, { height = 180 } = {}) {
  const padL = 36, padR = 6, padT = 10, padB = 34;
  const iw = W - padL - padR, ih = height - padT - padB;
  const max = niceMax(Math.max(...days.map((d) => Math.max(d.val || 0, d.tgt || 0)), 1));
  const bw = iw / days.length;
  const barW = Math.min(22, bw * 0.6);
  const y = (v) => padT + ih - (v / max) * ih;
  let s = `<svg viewBox="0 0 ${W} ${height}" role="img">`;
  [0, 0.5, 1].forEach((f) => {
    const gy = y(max * f);
    s += `<line x1="${padL}" x2="${W - padR}" y1="${gy}" y2="${gy}" stroke="#E4E4E2" stroke-width="1"/>`;
    s += `<text x="${padL - 4}" y="${gy + 3}" text-anchor="end">${Math.round(max * f)}</text>`;
  });
  days.forEach((d, i) => {
    const x0 = padL + i * bw;
    const x = x0 + (bw - barW) / 2;
    if (d.val > 0) s += `<rect x="${x}" y="${y(d.val)}" width="${barW}" height="${padT + ih - y(d.val)}" rx="2" fill="${d.color}"/>`;
    if (d.tgt) s += `<line x1="${x0 + 1}" x2="${x0 + bw - 1}" y1="${y(d.tgt)}" y2="${y(d.tgt)}" stroke="#1C1C1C" stroke-width="1.5"/>`;
    s += `<text x="${x0 + bw / 2}" y="${height - padB + 13}" text-anchor="middle">${esc(d.lab)}</text>`;
    s += `<text x="${x0 + bw / 2}" y="${height - padB + 25}" text-anchor="middle" style="fill:#1C1C1C">${esc(d.sub)}</text>`;
  });
  return s + '</svg>';
}

/**
 * 體重：每日散點 + 7 天移動平均線
 * pts: [{ lab, raw: number|null, ma: number|null }]
 */
export function weightChart(pts, { height = 180 } = {}) {
  const padL = 36, padR = 8, padT = 12, padB = 22;
  const iw = W - padL - padR, ih = height - padT - padB;
  const vals = pts.flatMap((p) => [p.raw, p.ma]).filter((v) => v !== null && v !== undefined);
  if (!vals.length) return '<div class="empty">尚無體重資料</div>';
  let lo = Math.min(...vals) - 0.5, hi = Math.max(...vals) + 0.5;
  if (hi - lo < 2) { const m = (hi + lo) / 2; lo = m - 1; hi = m + 1; }
  const step = pts.length > 1 ? iw / (pts.length - 1) : 0;
  const x = (i) => padL + (pts.length > 1 ? i * step : iw / 2);
  const y = (v) => padT + ih - ((v - lo) / (hi - lo)) * ih;
  let s = `<svg viewBox="0 0 ${W} ${height}" role="img">`;
  [0, 0.5, 1].forEach((f) => {
    const v = lo + (hi - lo) * f;
    s += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" stroke="#E4E4E2"/>`;
    s += `<text x="${padL - 4}" y="${y(v) + 3}" text-anchor="end">${v.toFixed(1)}</text>`;
  });
  const line = pts.map((p, i) => (p.ma !== null && p.ma !== undefined ? `${x(i)},${y(p.ma)}` : null)).filter(Boolean).join(' ');
  if (line) s += `<polyline points="${line}" fill="none" stroke="#222222" stroke-width="2" stroke-linejoin="round"/>`;
  pts.forEach((p, i) => {
    if (p.raw !== null && p.raw !== undefined) s += `<circle cx="${x(i)}" cy="${y(p.raw)}" r="3" fill="#9A929E"/>`;
    if (pts.length <= 8 || i % 2 === 0) s += `<text x="${x(i)}" y="${height - 6}" text-anchor="middle">${esc(p.lab)}</text>`;
  });
  return s + '</svg>';
}
