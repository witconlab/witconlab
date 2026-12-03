import { api } from '../api.js';
import { el, toast, dialog, fill } from '../ui.js';
import { LABELS, won, fmtQty, telHref, pickTracking } from '../admin-util.js';

const FILTERS = [['all', '전체'], ['unpaid', '미입금'], ['toShip', '송장 필요'], ['direct', '수요일 직거래']];

export async function renderOrders(root, ctx) {
  const filter = ctx.filter || 'all';
  const head = el('div', { className: 'chips' }, FILTERS.map(([f, t]) =>
    el('button', { type: 'button', className: 'chip' + (f === filter ? ' on' : ''), textContent: t, onclick: () => ctx.go('orders', f) })));
  const note = ctx.note ? el('p', { className: 'note warn', textContent: ctx.note }) : '';
  const r = await api('orders', { filter });
  if (!r.ok) return fill(root, head, el('p', { className: 'error', textContent: r.message || '불러오지 못했어요' }));
  const redo = () => ctx.go('orders', filter, ctx.note);
  fill(root, head, note, r.orders.length ? r.orders.map((o) => row(o, redo)) : el('p', { className: 'loading', textContent: '주문이 없어요' }));
}

function row(o, redo) {
  const cancelled = o.status === '취소';
  const tel = telHref(o.phone);
  const unpaid = !cancelled && !o.paid; // 입금 알림과 맞춰 보기 쉽게 금액·이름을 크게
  const badges = [el('span', { className: 'badge ' + (cancelled ? 'gray' : o.paid ? 'ok' : 'warn'), textContent: cancelled ? '취소' : o.paid ? '입금완료' : '미입금' })];
  if (!cancelled && o.status === '발송') badges.push(el('span', { className: 'badge ok', textContent: '발송' }));
  const act = async (action, extra, okMsg) => {
    const r = await api(action, { id: o.id, ...extra });
    if (!r.ok) return toast(r.message || '처리하지 못했어요', true);
    toast(okMsg); redo();
  };
  const btns = [];
  if (!cancelled) {
    btns.push(el('button', { type: 'button', className: 'btn sm' + (o.paid ? ' ghost' : ''), textContent: o.paid ? '입금 취소' : '입금✓', onclick: () => act('markPaid', { paid: !o.paid }, o.paid ? '입금 확인을 풀었어요' : '입금 확인했어요') }));
    if (o.type === '택배') btns.push(el('button', { type: 'button', className: 'btn sm ghost', textContent: o.tracking ? '송장 수정' : '송장 입력', onclick: () => trackingDialog(o, act) }));
    if (o.status !== '발송') btns.push(el('button', { type: 'button', className: 'btn sm ghost', textContent: '취소', onclick: () => dialog('주문을 취소할까요?', [el('p', { textContent: `${o.name} · ${won(o.total)}. 재고가 되돌아가요.` })], [
      { text: '아니요', kind: 'ghost', onclick: (c) => c() },
      { text: '취소하기', onclick: (c) => { c(); act('cancel', {}, '취소했어요'); } }]) }));
  }
  return el('div', { className: 'card order' + (cancelled ? ' dim' : '') },
    el('div', { className: 'o-top' }, unpaid ? el('strong', { className: 'o-big', textContent: `${won(o.total)} · ${o.name}` }) : el('strong', { textContent: o.name }), el('span', { className: 'badges' }, badges)),
    tel ? el('a', { className: 'tel', href: tel, textContent: o.phone }) : el('span', { textContent: o.phone }),
    el('p', { className: 'o-items', textContent: o.items.map((it) => `${LABELS[it.key] || it.key} ${fmtQty(it.key, it.qty)}`).join(' · ') }),
    el('p', { className: 'o-meta', textContent: `${won(o.total)} · ${o.type === '직거래' ? `직거래 ${o.wed} ${o.slot}` : '택배'}${o.tracking ? ' · 송장 ' + o.tracking : ''}` }),
    el('div', { className: 'o-btns' }, btns));
}

// 사진 속 바코드에서 송장번호 읽기 (폰 안에서만 읽고 서버로 보내지 않는다)
async function readTracking(file) {
  if (!('BarcodeDetector' in window)) return { error: '이 폰에서는 바코드 읽기가 안 돼요. 번호를 직접 적어 주세요' };
  try {
    const codes = await new window.BarcodeDetector().detect(await createImageBitmap(file));
    const t = pickTracking(codes.map((c) => c.rawValue));
    return t ? { tracking: t } : { error: '바코드를 못 찾았어요. 바코드가 크게 나오게 다시 찍어 주세요' };
  } catch (e) { return { error: '사진을 읽지 못했어요. 다시 찍어 주세요' }; }
}

function trackingDialog(o, act) {
  const inp = el('input', { type: 'text', value: o.tracking || '', maxLength: 50, inputMode: 'numeric', placeholder: '송장번호' });
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true });
  const hint = el('p', { className: 'note', role: 'status' });
  const scan = el('button', { type: 'button', className: 'btn ghost scan', textContent: '📷 송장 찍기 · 사진 고르기', onclick: () => file.click() });
  file.onchange = async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    scan.disabled = true; scan.textContent = '바코드 읽는 중…';
    const r = await readTracking(f);
    scan.disabled = false; scan.textContent = '📷 송장 찍기 · 사진 고르기';
    hint.className = r.error ? 'note warn' : 'note';
    hint.textContent = r.error || '바코드에서 읽었어요. 번호가 맞는지 보고 [저장]을 눌러 주세요.';
    if (!r.error) { inp.value = r.tracking; inp.focus(); }
  };
  dialog('송장번호', [scan, file, inp, hint], [
    { text: '닫기', kind: 'ghost', onclick: (c) => c() },
    { text: '저장', onclick: (c) => { const t = inp.value.trim(); if (!t) return toast('송장번호를 적어 주세요', true); c(); act('setTracking', { tracking: t }, '송장 저장됐어요'); } }]);
  inp.focus();
}
