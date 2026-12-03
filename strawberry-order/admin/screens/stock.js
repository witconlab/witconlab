import { api } from '../api.js';
import { el, toast, num } from '../ui.js';
import { KEYS, LABELS, stockView, unitOf } from '../admin-util.js';

export async function renderStock(root) {
  const [d, s] = await Promise.all([api('dashboard'), api('settings')]);
  if (!d.ok || !s.ok) return root.replaceChildren(el('p', { className: 'error', textContent: (d.message || s.message) || '불러오지 못했어요' }));

  const stockRows = KEYS.map((k) => {
    const sv = stockView(d.stock[k]);
    const inp = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 9999, value: Math.max(0, d.stock[k] || 0), className: 'numin' });
    const bump = (n) => { inp.value = num(inp.value) + n < 0 ? 0 : num(inp.value) + n; };
    const cur = el('small', { className: sv.neg ? 'neg' : 'note', textContent: '현재 ' + sv.text + unitOf(k) });
    return el('div', { className: 'hv-row' },
      el('div', { className: 'hv-name' }, LABELS[k], cur),
      el('div', { className: 'stepper' },
        el('button', { type: 'button', className: 'step', textContent: '−', 'aria-label': '줄이기', onclick: () => bump(-1) }), inp,
        el('button', { type: 'button', className: 'step', textContent: '+', 'aria-label': '늘리기', onclick: () => bump(1) }),
        el('button', { type: 'button', className: 'btn sm', textContent: '저장', onclick: async () => {
          const r = await api('adjustStock', { key: k, qty: num(inp.value) });
          if (!r.ok) return toast(r.message || '저장하지 못했어요', true);
          cur.textContent = '현재 ' + num(inp.value) + unitOf(k); cur.className = 'note'; toast(LABELS[k] + ' 재고를 저장했어요');
        } })));
  });

  // settings form
  const field = (label, props) => { const i = el('input', props); return [el('label', { className: 'field' }, label, i), i]; };
  const price = {}, priceNodes = KEYS.map((k) => { const [n, i] = field(LABELS[k] + ' 가격(원)', { type: 'number', inputMode: 'numeric', min: 0, value: s.prices[k] ?? 0 }); price[k] = i; return n; });
  const slotBox = el('div', { className: 'slots-edit' });
  const slots = s.slots.map((x) => ({ ...x }));
  const drawSlots = () => slotBox.replaceChildren(slots.map((x, i) => el('div', { className: 'slot-row' },
    el('input', { type: 'time', value: x.time, onchange: (e) => { x.time = e.target.value; }, 'aria-label': '시간' }),
    el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 99, value: x.cap, onchange: (e) => { x.cap = Number(e.target.value); }, 'aria-label': '정원' }),
    el('span', { textContent: '명' }),
    el('button', { type: 'button', className: 'btn sm ghost', textContent: '삭제', onclick: () => { slots.splice(i, 1); drawSlots(); } }))));
  drawSlots();
  const selling = el('input', { type: 'checkbox', checked: s.selling, className: 'switch', 'aria-label': '판매 중' });
  const [minN, minI] = field('수요일 배달 확정 최소 주문(건)', { type: 'number', inputMode: 'numeric', min: 1, value: s.minDirect });
  const [dlN, dlI] = field('주문 마감 시각(화요일, 시)', { type: 'number', inputMode: 'numeric', min: 0, max: 23, value: s.deadlineHour });
  const [bkN, bkI] = field('은행', { type: 'text', value: s.bank || '' });
  const [acN, acI] = field('계좌번호', { type: 'text', value: s.account || '' });
  const [hoN, hoI] = field('예금주', { type: 'text', value: s.holder || '' });
  const [kpN, kpI] = field('카카오페이 송금 링크(https://…)', { type: 'text', value: s.kakaopayLink || '' });
  const save = el('button', { type: 'button', className: 'btn', textContent: '저장', onclick: async () => {
    const prices = Object.fromEntries(KEYS.map((k) => [k, Math.floor(Number(price[k].value)) || 0]));
    const r = await api('saveSettings', {
      prices, slots: slots.map((x) => ({ time: x.time, cap: Math.floor(Number(x.cap)) || 0 })), selling: selling.checked,
      minDirect: Math.floor(Number(minI.value)), deadlineHour: Math.floor(Number(dlI.value)),
      bank: bkI.value, account: acI.value, holder: hoI.value, kakaopayLink: kpI.value.trim(),
    });
    toast(r.ok ? '설정을 저장했어요' : r.message || '저장하지 못했어요', !r.ok);
  } });
  root.replaceChildren(
    el('div', { className: 'card' }, el('h2', { textContent: '재고' }), stockRows),
    el('div', { className: 'card' }, el('h2', { textContent: '판매' }),
      el('label', { className: 'sw-row' }, el('span', { textContent: '판매 중 (끄면 손님이 주문 못 해요)' }), selling)),
    el('div', { className: 'card' }, el('h2', { textContent: '가격' }), priceNodes,
      el('p', { className: 'note', textContent: '0원이면 손님 화면에서 숨겨져요.' })),
    el('div', { className: 'card' }, el('h2', { textContent: '직거래 시간대' }), slotBox,
      el('button', { type: 'button', className: 'btn sm ghost', textContent: '+ 시간대 추가', onclick: () => { slots.push({ time: '14:00', cap: 3 }); drawSlots(); } }), minN, dlN),
    el('div', { className: 'card' }, el('h2', { textContent: '입금 계좌' }), bkN, acN, hoN, kpN),
    save);
}
