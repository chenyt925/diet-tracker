import { h, fmt, withBusy, toast } from '../ui.js';
import * as api from '../api.js';
import { cfg, DAY_SHORT } from '../config.js';
import { getSettings, getTrendsCache, setTrendsCache } from '../store.js';
import { todayStr, addDays, parseDate, sumLogs, targetsForDay, hasRecordedExercise, targetsFromMeta, hasTargets } from '../calc.js';
import { barChart, weightChart, activityChart } from '../charts.js';

let range = 7;
let root = null;
export const tab = { id: 'trends', label: '趨勢', icon: 'trend', mount, unmount() { root = null; } };

async function mount(el) {
  root = el;
  await load();
}

async function load() {
  if (!root) return;
  if (!cfg.ready()) { root.replaceChildren(h('div', { class: 'card muted' }, '請先到「設定」完成連線。')); return; }
  const curRange = range;
  const end = todayStr();
  const start = addDays(end, -(curRange - 1));
  const cached = getTrendsCache(curRange);
  if (cached && cached.start === start && cached.end === end) {
    render(start, end, cached.logs, cached.metas, cached.activities || []);
  } else {
    root.replaceChildren(h('h1', { class: 'page-title' }, '趨勢'), h('div', { class: 'skeleton' }), h('div', { class: 'skeleton' }));
  }
  try {
    const [logs, metas, activities] = await Promise.all([
      api.call('logs_list', { from: start, to: end }),
      api.call('meta_range', { from: addDays(start, -6), to: end }),
      api.call('activity_range', { from: start, to: end }).catch(() => [])
    ]);
    setTrendsCache(curRange, { start, end, logs, metas, activities });
    if (!root || range !== curRange) return;
    render(start, end, logs, metas, activities);
  } catch (e) {
    if (!root || range !== curRange) return;
    if (cached) toast('背景更新失敗：' + api.friendly(e), 'error');
    else root.replaceChildren(h('div', { class: 'card stack' }, h('p', { class: 'warn-text' }, api.friendly(e)),
      h('button', { class: 'btn ghost', onClick: load }, '重新載入')));
  }
}

function render(start, end, logs, metas, activities = []) {
  const st = getSettings();
  const metaBy = Object.fromEntries(metas.map((m) => [m.date, m]));
  const actBy = Object.fromEntries((activities || []).map((a) => [a.date, a]));
  const days = [];
  for (let i = 0; i < range; i++) {
    const date = addDays(start, i);
    const m = metaBy[date];
    const a = actBy[date];
    const dt = (m && m.day_type) || '休息日';
    const tg = (dt === '重訓日' && hasRecordedExercise(a))
      ? targetsForDay(st, dt, a)
      : (hasTargets(m) ? targetsFromMeta(m) : targetsForDay(st, dt, a));
    const dayLogs = logs.filter((l) => l.date === date);
    days.push({
      date, dt, tg, has: dayLogs.length > 0, sum: sumLogs(dayLogs),
      water: Number(m && m.water_ml) || 0,
      steps: Number(a && a.steps) || 0,
      minutes: Number(a && a.exercise_minutes) || 0,
      hide: dt === 'Cheat Day' && st.cheat.hideWarn
    });
  }

  // 本週總結：近 7 天
  const wk = days.slice(-7);
  const logged = wk.filter((d) => d.has);
  const avgCal = logged.length ? logged.reduce((a, d) => a + d.sum.calories, 0) / logged.length : 0;
  const proteinDays = logged.filter((d) => d.sum.protein >= d.tg.protein).length;
  const balance = logged.reduce((a, d) => a + (d.sum.calories - d.tg.calories), 0);
  const waterDays = wk.filter((d) => d.water > 0);
  const avgWater = waterDays.length ? waterDays.reduce((a, d) => a + d.water, 0) / waterDays.length : 0;

  const label = (d) => (range > 7 ? String(parseDate(d.date).getDate()) : `${parseDate(d.date).getMonth() + 1}/${parseDate(d.date).getDate()}`);
  const calData = days.map((d) => ({
    lab: label(d), sub: DAY_SHORT[d.dt], val: d.sum.calories, tgt: d.tg.calories,
    color: d.sum.calories > d.tg.calories && !d.hide ? '#B87D70' : '#CFCFCB'
  }));
  const proData = days.map((d) => ({ lab: label(d), sub: DAY_SHORT[d.dt], val: d.sum.protein, tgt: d.tg.protein, color: '#7B8FA1' }));
  const actData = days.map((d) => ({ lab: label(d), sub: DAY_SHORT[d.dt], steps: d.steps, minutes: d.minutes }));

  // 體重與 7 天移動平均（以日曆 7 天窗口內有資料的平均）
  const wmap = {};
  metas.forEach((m) => { if (m.weight_kg !== '' && m.weight_kg !== undefined) wmap[m.date] = Number(m.weight_kg); });
  const pts = days.map((d) => {
    const win = [];
    for (let k = 0; k < 7; k++) { const v = wmap[addDays(d.date, -k)]; if (v !== undefined) win.push(v); }
    return {
      lab: label(d), raw: wmap[d.date] !== undefined ? wmap[d.date] : null,
      ma: win.length && wmap[d.date] !== undefined || win.length ? win.reduce((a, b) => a + b, 0) / win.length : null
    };
  });

  const stat = (v, l) => h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));
  const chartCard = (title, svg, legend) => h('div', { class: 'card' },
    h('div', { class: 'card-title' }, title),
    h('div', { class: 'chart', html: svg }),
    h('div', { class: 'legend' }, legend));

  root.replaceChildren(
    h('div', { class: 'row between' }, h('h1', { class: 'page-title', style: 'margin-bottom:0' }, '趨勢'),
      h('div', { class: 'seg', style: 'width:140px' }, [7, 14].map((r) =>
        h('button', { class: r === range ? 'active' : '', onClick: () => { range = r; load(); } }, `${r} 天`)))),
    h('div', { class: 'card', style: 'margin-top:14px' },
      h('div', { class: 'card-title' }, '近 7 天總結'),
      h('div', { class: 'stat-grid' },
        stat(`${fmt(avgCal)} kcal`, '日均熱量'),
        stat(`${proteinDays} / ${logged.length} 天`, '蛋白質達標天數'),
        stat(`${balance > 0 ? '+' : ''}${fmt(balance)} kcal`, balance > 0 ? '累計熱量盈餘（對照各日目標）' : '累計熱量赤字（對照各日目標）'),
        stat(`${fmt(avgWater)} ml`, '平均飲水量'))),
    chartCard('每日熱量', barChart(calData), [
      h('span', null, h('i', { style: 'background:#CFCFCB' }), '攝取'),
      h('span', null, h('i', { style: 'background:#B87D70' }), '超標'),
      h('span', null, h('i', { style: 'background:#1C1C1C' }), '當日目標'),
      h('span', null, '休 / 訓 / 放 = 休息日 / 重訓日 / Cheat Day')]),
    chartCard('每日蛋白質 (g)', barChart(proData), [
      h('span', null, h('i', { style: 'background:#7B8FA1' }), '攝取'),
      h('span', null, h('i', { style: 'background:#1C1C1C' }), '當日目標')]),
    chartCard('體重與 7 天移動平均', weightChart(pts), [
      h('span', null, h('i', { style: 'background:#9A929E;height:8px;border-radius:50%;width:8px' }), '每日體重'),
      h('span', null, h('i', { style: 'background:#222222' }), '7 天移動平均')]),
    chartCard('步數與運動紀錄', activityChart(actData), [
      h('span', null, h('i', { style: 'background:#B8C2CC' }), '每日步數（左軸）'),
      h('span', null, h('i', { style: 'background:#6E7D6B' }), '運動分鐘（右軸）')])
  );
}
