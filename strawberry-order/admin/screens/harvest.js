import { api } from '../api.js';
import { el, toast, dialog, num } from '../ui.js';
import { KEYS, LABELS, unitOf, seoulToday } from '../admin-util.js';

export function openHarvest(onSaved) {
  const qty = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const outs = {};
  const set = (k, v) => { qty[k] = num(v); outs[k].textContent = qty[k]; };
  const rows = KEYS.map((k) => {
    outs[k] = el('output', { className: 'big-n', textContent: '0' });
    return el('div', { className: 'hv-row' },
      el('div', { className: 'hv-name' }, LABELS[k], el('small', { textContent: unitOf(k) })),
      el('div', { className: 'stepper' },
        el('button', { type: 'button', className: 'step', textContent: '−', 'aria-label': LABELS[k] + ' 줄이기', onclick: () => set(k, qty[k] - 1) }),
        outs[k],
        el('button', { type: 'button', className: 'step', textContent: '+', 'aria-label': LABELS[k] + ' 늘리기', onclick: () => set(k, qty[k] + 1) })));
  });
  const same = el('button', {
    type: 'button', className: 'btn ghost', textContent: '어제와 같게',
    onclick: async () => {
      const r = await api('lastHarvest');
      if (!r.ok) return toast(r.message || '불러오지 못했어요', true);
      if (!r.harvest) return toast('이전 기록이 없어요', true);
      KEYS.forEach((k) => set(k, r.harvest[k]));
    },
  });
  dialog('오늘 수확 (' + seoulToday().slice(5).replace('-', '/') + ')', [rows, same], [
    { text: '닫기', kind: 'ghost', onclick: (c) => c() },
    {
      text: '저장', onclick: async (close, btn) => {
        if (btn.disabled) return;
        btn.disabled = true;
        const r = await api('harvest', { date: seoulToday(), qty });
        btn.disabled = false;
        if (!r.ok) return toast(r.message || '저장하지 못했어요', true);
        close(); toast('수확을 저장했어요'); onSaved();
      },
    },
  ]);
}
