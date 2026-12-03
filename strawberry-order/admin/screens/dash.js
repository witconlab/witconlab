import { api } from '../api.js';
import { el } from '../ui.js';
import { KEYS, LABELS, won, barPct, wedText, stockView, fmtQty } from '../admin-util.js';

export async function renderDash(root, ctx) {
  const [d, s] = await Promise.all([api('dashboard'), api('settings')]);
  if (!d.ok) return root.replaceChildren(el('p', { className: 'error', textContent: d.message || '불러오지 못했어요' }));
  const w = d.week, need = s.ok ? s.minDirect : 5;
  const stat = (label, val, cls = '') => el('div', { className: 'stat ' + cls }, el('small', { textContent: label }), el('strong', { textContent: val }));
  const max = Math.max(1, ...KEYS.map((k) => Math.max(d.stock[k] || 0, d.harvestedTotal[k] || 0)));
  const bars = KEYS.map((k) => {
    const sv = stockView(d.stock[k]), h = d.harvestedTotal[k] || 0;
    return el('div', { className: 'bar-row' },
      el('div', { className: 'bar-head' }, el('span', { textContent: LABELS[k] }),
        el('b', { className: sv.neg ? 'neg' : '', textContent: '재고 ' + sv.text + (sv.neg ? '' : unitSuffix(k)) })),
      el('div', { className: 'track' }, el('div', { className: 'fill' + (sv.neg ? ' neg' : ''), style: `width:${barPct(d.stock[k], max)}%` })),
      el('small', { className: 'note', textContent: '이번 주 수확 ' + fmtQty(k, h) }));
  });
  const t = d.todo;
  const chip = (text, n, filter, note) => el('button', {
    type: 'button', className: 'chip' + (n ? ' hot' : ''), textContent: `${text} ${n}`,
    onclick: () => ctx.go('orders', filter, note),
  });
  root.replaceChildren(
    el('div', { className: 'card' }, el('h2', { textContent: '이번 주' }),
      el('div', { className: 'stats' },
        stat('매출(입금완료)', won(w.revenue)), stat('대기', won(w.pending)),
        stat('주문', w.count + '건'), stat('미입금', w.unpaid + '건', w.unpaid ? 'hot' : ''))),
    el('div', { className: 'card' }, el('h2', { textContent: '재고' }), bars),
    el('div', { className: 'card' }, el('h2', { textContent: '수요일 직거래' }),
      el('p', { className: 'wed' + (d.wed.confirmed ? ' ok' : ''), textContent: (d.wed.confirmed ? '✅ ' : '') + wedText(d.wed, need) })),
    el('div', { className: 'card' }, el('h2', { textContent: '할 일' }),
      el('div', { className: 'chips' },
        chip('입금 확인', t.unpaid, 'unpaid'), chip('송장 입력', t.toShip, 'toShip'),
        chip('알림 실패', t.notifyFailed, 'all', '알림 실패는 구글 시트의 "알림로그" 탭에서 확인해 주세요.'))));
}
const unitSuffix = (k) => (k === 'P15' || k === 'P29' ? '박스' : 'kg');
