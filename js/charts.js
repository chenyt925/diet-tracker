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
  const padL = 36, padR = 6, padT = 12, padB = 22;
  const iw = W - padL - padR, ih = height - padT - padB;
  const vals = pts.flatMap((p) => [p.raw, p.ma]).filter((v) => v !== null && v !== undefined);
  if (!vals.length) return '<div class="empty">尚無體重資料</div>';
  let lo = Math.min(...vals) - 0.5, hi = Math.max(...vals) + 0.5;
  if (hi - lo < 2) { const m = (hi + lo) / 2; lo = m - 1; hi = m + 1; }
  const bw = iw / pts.length;
  const x = (i) => padL + (i + 0.5) * bw;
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

/**
 * 步數（柱狀，左軸）+ 運動分鐘數（折線，右軸）
 * days: [{ lab, sub, steps, minutes }]
 */
export function activityChart(days, { height = 185 } = {}) {
  const padL = 40, padR = 32, padT = 12, padB = 34;
  const iw = W - padL - padR, ih = height - padT - padB;
  const maxSteps = niceMax(Math.max(...days.map((d) => d.steps || 0), 1000));
  const maxMin = niceMax(Math.max(...days.map((d) => d.minutes || 0), 30));
  const hasAny = days.some((d) => (d.steps || 0) > 0 || (d.minutes || 0) > 0);
  if (!hasAny) return '<div class="empty">尚無活動資料（請在「貓房桌布」同步 Health Connect）</div>';

  const bw = iw / days.length;
  const barW = Math.min(22, bw * 0.56);
  const yS = (v) => padT + ih - (v / maxSteps) * ih;
  const yM = (v) => padT + ih - (v / maxMin) * ih;
  const xC = (i) => padL + (i + 0.5) * bw;

  let s = `<svg viewBox="0 0 ${W} ${height}" role="img">`;
  [0, 0.5, 1].forEach((f) => {
    const gy = yS(maxSteps * f);
    s += `<line x1="${padL}" x2="${W - padR}" y1="${gy}" y2="${gy}" stroke="#E4E4E2" stroke-width="1"/>`;
    const sLab = maxSteps * f >= 1000 ? `${(maxSteps * f / 1000).toFixed(maxSteps * f % 1000 === 0 ? 0 : 1)}k` : String(Math.round(maxSteps * f));
    s += `<text x="${padL - 4}" y="${gy + 3}" text-anchor="end">${sLab}</text>`;
    s += `<text x="${W - padR + 4}" y="${gy + 3}" text-anchor="start" style="fill:#6E7D6B">${Math.round(maxMin * f)}m</text>`;
  });

  days.forEach((d, i) => {
    const x0 = padL + i * bw;
    const x = x0 + (bw - barW) / 2;
    if ((d.steps || 0) > 0) {
      s += `<rect x="${x}" y="${yS(d.steps)}" width="${barW}" height="${padT + ih - yS(d.steps)}" rx="2" fill="#B8C2CC"/>`;
    }
    s += `<text x="${xC(i)}" y="${height - padB + 13}" text-anchor="middle">${esc(d.lab)}</text>`;
    if (d.sub) s += `<text x="${xC(i)}" y="${height - padB + 25}" text-anchor="middle" style="fill:#1C1C1C">${esc(d.sub)}</text>`;
  });

  const line = days.map((d, i) => `${xC(i)},${yM(d.minutes || 0)}`).join(' ');
  s += `<polyline points="${line}" fill="none" stroke="#6E7D6B" stroke-width="2" stroke-linejoin="round"/>`;
  days.forEach((d, i) => {
    const v = d.minutes || 0;
    s += `<circle cx="${xC(i)}" cy="${yM(v)}" r="${v > 0 ? 3 : 2}" fill="${v > 0 ? '#6E7D6B' : '#C8CEC7'}"/>`;
  });
  return s + '</svg>';
}
