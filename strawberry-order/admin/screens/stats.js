import { api } from '../api.js';
import { el } from '../ui.js';
import { KEYS, LABELS, won, periodLabel, barPct, fmtQty } from '../admin-util.js';

const UNITS = [['day', '일'], ['week', '주'], ['month', '월']];
const LAST = { day: 14, week: 12, month: 12 };

export async function renderStats(root, ctx) {
  const unit = ctx.unit || 'week';
  const tabs = el('div', { className: 'tabs3' }, UNITS.map(([u, t]) =>
    el('button', { type: 'button', className: 'tab', textContent: t, 'aria-selected': String(u === unit), onclick: () => { ctx.unit = u; ctx.go('stats'); } })));
  const [r, o] = await Promise.all([api('stats', { unit }), api('orders', { filter: 'all' })]);
  if (!r.ok) return root.replaceChildren(tabs, el('p', { className: 'error', textContent: r.message || '불러오지 못했어요' }));
  const rows = r.stats.slice(-LAST[unit]);
  if (!rows.length) return root.replaceChildren(tabs, el('p', { className: 'loading', textContent: '아직 기록이 없어요' }));
  const max = Math.max(1, ...rows.map((x) => x.revenue + x.pending));
  const chart = el('div', { className: 'chart' }, rows.map((x) => el('div', { className: 'col' },
    el('small', { className: 'val', textContent: x.revenue + x.pending ? Math.round((x.revenue + x.pending) / 1000) + '천' : '0' }),
    el('div', { className: 'stack', title: `입금 ${won(x.revenue)} / 대기 ${won(x.pending)}` },
      el('div', { className: 'seg pend', style: `height:${barPct(x.pending, max)}%` }),
      el('div', { className: 'seg paid', style: `height:${barPct(x.revenue, max)}%` })),
    el('small', { textContent: periodLabel(x.key, unit) }))));
  const sum = (f) => rows.reduce((a, x) => a + f(x), 0);
  const table = el('table', {}, el('tr', {}, ['상품', '수확', '판매'].map((t) => el('th', { textContent: t }))),
    KEYS.map((k) => el('tr', {}, el('td', { textContent: LABELS[k] }),
      el('td', { textContent: fmtQty(k, sum((x) => x.harvested[k] || 0)) }), el('td', { textContent: fmtQty(k, sum((x) => x.byKey[k] || 0)) }))));
  let ratio = null;
  if (o.ok) {
    const live = o.orders.filter((x) => x.status !== '취소');
    const par = live.filter((x) => x.type === '택배').length, dir = live.length - par;
    if (live.length) ratio = el('p', { textContent: `택배 ${par}건 (${Math.round((par / live.length) * 100)}%) · 직거래 ${dir}건 (${Math.round((dir / live.length) * 100)}%)` });
  }
  root.replaceChildren(tabs,
    el('div', { className: 'card' }, el('h2', { textContent: '매출' }), chart,
      el('p', { className: 'note', textContent: '진한 막대 = 입금완료, 연한 막대 = 대기 · 합계 ' + won(sum((x) => x.revenue)) + ' (대기 ' + won(sum((x) => x.pending)) + ')' })),
    el('div', { className: 'card' }, el('h2', { textContent: '수확 대비 판매' }), table),
    ratio ? el('div', { className: 'card' }, el('h2', { textContent: '택배 / 직거래 (전체 주문)' }), ratio) : '');
}
