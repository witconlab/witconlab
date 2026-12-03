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
  const today = seoulToday();
  const note = el('p', { className: 'note warn', textContent: '오늘 입력한 값을 고치는 중이에요', hidden: true });
  const same = el('button', {
    type: 'button', className: 'btn ghost', textContent: '어제와 같게',
    onclick: async () => {
      const r = await api('lastHarvest', { date: today }); // harvest = 오늘 이전의 가장 최근 기록
      if (!r.ok) return toast(r.message || '불러오지 못했어요', true);
      if (!r.harvest) return toast('이전 기록이 없어요', true);
      KEYS.forEach((k) => set(k, r.harvest[k]));
    },
  });
  // 서버는 같은 날짜 행을 덮어쓰므로, 오늘 이미 저장한 값이 있으면 그 값으로 시작한다
  api('lastHarvest', { date: today }).then((r) => {
    if (!r.ok || !r.today) return;
    KEYS.forEach((k) => set(k, r.today[k]));
    note.hidden = false;
  });
  dialog('오늘 수확 (' + today.slice(5).replace('-', '/') + ')', [note, rows, same], [
    { text: '닫기', kind: 'ghost', onclick: (c) => c() },
    {
      text: '저장', onclick: async (close, btn) => {
        if (btn.disabled) return;
        btn.disabled = true;
        const r = await api('harvest', { date: today, qty });
        btn.disabled = false;
        if (!r.ok) return toast(r.message || '저장하지 못했어요', true);
        close(); toast('수확을 저장했어요'); onSaved();
      },
    },
  ]);
}
