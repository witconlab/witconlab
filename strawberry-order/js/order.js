import { API_URL } from './config.js';
import { won, dateLabel, hourLabel, tossLink, cartTotal, clampQty, safeHttpsLink } from './order-util.js';

const LABELS = { P15: '택배 15구 (중상과)', P29: '택배 29구 (중하과)', DL: '직거래 대과', DM: '직거래 중과', DS: '직거래 소과' };
const KEYS = { 택배: ['P15', 'P29'], 직거래: ['DL', 'DM', 'DS'] };
const SIZE_NOTE = '수확 시기마다 크기가 다를 수 있습니다. 불편하신 분은 신청을 고민해 주세요.';
const PARCEL_NOTE = '가격은 택배비 포함이에요. 수확 날 상황에 따라 크기가 달라질 수 있습니다. 날씨와 운송 상황에 따라 눌림이 생길 수 있습니다.';
const PAY_NOTE = '입금자명은 주문자 이름으로 해 주세요.';
const confirmNote = () => cfg.wedConfirmed ? '이번 주 수요일 직거래는 배달이 확정됐어요.' : `이번 주 수요일 주문이 ${cfg && cfg.minDirect > 0 ? cfg.minDirect : 5}건 이상 모이면 배달이 확정되고 문자로 알려드려요.`;
const UNIT = { P15: '박스', P29: '박스', DL: 'kg', DM: 'kg', DS: 'kg' };
const TIMEOUT_MS = 30000;

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  kids.flat().forEach((k) => e.append(k));
  return e;
};

// Apps Script web apps need a "simple" request: text/plain avoids the CORS preflight.
async function post(payload, netMsg = '연결이 불안정해요. 잠시 후 다시 시도해 주세요.') {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctl.signal });
    return await r.json();
  } catch (e) {
    return { ok: false, error: 'NETWORK', message: netMsg };
  } finally { clearTimeout(timer); }
}

let cfg, type = '택배', slot = '', submitting = false;
const qtys = {};

const visibleKeys = () => KEYS[type].filter((k) => cfg.prices[k] > 0);
const total = () => cartTotal(Object.fromEntries(visibleKeys().map((k) => [k, qtys[k] || 0])), cfg.prices);

async function init() {
  const c = await post({ action: 'config' });
  if (!c.ok) {
    app.replaceChildren(el('p', { className: 'loading', textContent: '정보를 불러오지 못했어요. 새로고침 해 주세요.' }));
    return;
  }
  cfg = c;
  if (!cfg.selling) {
    app.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: '지금은 주문을 받지 않아요' }),
      el('p', { className: 'note', textContent: '다음 수확 때 다시 열릴 예정이에요. 조금만 기다려 주세요.' })));
    return;
  }
  renderForm();
}

function renderForm() {
  const tabs = el('div', { className: 'tabs', role: 'tablist' }, ['택배', '직거래'].map((t) =>
    el('button', { className: 'tab', type: 'button', role: 'tab', textContent: t, onclick: () => { type = t; slot = ''; refresh(); } })));
  tabs.dataset.tabs = '1';

  const form = el('form', { noValidate: true, onsubmit: submit });
  form.innerHTML = `
    <div class="card" id="prods"></div>
    <div class="card" id="slotCard" hidden>
      <h2>배달 시간</h2>
      <p class="note" id="wedLine"></p>
      <p class="note" id="deadlineLine"></p>
      <div class="slots" id="slots" role="group" aria-label="배달 시간 선택"></div>
      <p class="note" id="confirmNote"></p>
    </div>
    <div class="card">
      <h2>주문자 정보</h2>
      <label class="field">이름<input type="text" id="name" autocomplete="name" maxlength="30" required></label>
      <label class="field">연락처<input type="tel" id="phone" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="010-0000-0000" required></label>
      <label class="field">주소<input type="text" id="address" autocomplete="street-address" maxlength="200" required></label>
    </div>
    <div class="card">
      <label class="consent-box consent"><input type="checkbox" id="agree"><span><b>개인정보 수집·이용에 동의합니다 (필수)</b><br>
        수집 항목: 이름·연락처·주소<br>이용 목적: 주문 처리·배송·알림<br>보관 기간: 180일 후 이름·연락처·주소 삭제</span></label>
    </div>
    <p class="note" id="payNote">${PAY_NOTE}</p>
    <div class="total"><span>합계</span><strong id="total">0원</strong></div>
    <p class="error" id="err" role="alert" hidden></p>
    <button class="btn" id="submit" type="submit">주문하기</button>`;
  app.replaceChildren(tabs, form);
  refresh();
}

function refresh() {
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.textContent === type)));
  const direct = type === '직거래';
  const prods = $('#prods');
  prods.replaceChildren(el('h2', { textContent: direct ? '직거래 딸기 (kg)' : '택배 딸기' }));
  const keys = visibleKeys();
  if (!keys.length) prods.append(el('p', { className: 'note', textContent: '지금 주문할 수 있는 상품이 없어요.' }));
  keys.forEach((k) => {
    const left = Number(cfg.stock[k]) || 0;
    qtys[k] = Math.min(qtys[k] || 0, left);
    const out = left <= 0;
    const output = el('output', { id: 'q_' + k, textContent: qtys[k] });
    const btn = (txt, d, label) => el('button', { type: 'button', textContent: txt, ariaLabel: `${LABELS[k]} ${label}`, disabled: out,
      onclick: () => { qtys[k] = clampQty(qtys[k] || 0, d, left); output.textContent = qtys[k]; paintTotal(); paintBtns(); } });
    const minus = btn('−', -1, '줄이기'), plus = btn('+', 1, '늘리기');
    minus.dataset.k = plus.dataset.k = k;
    minus.dataset.d = '-1'; plus.dataset.d = '1';
    prods.append(el('div', { className: 'prod' + (out ? ' out' : '') },
      el('div', {}, el('div', { className: 'name', textContent: LABELS[k] }),
        el('div', { className: 'price', textContent: won(cfg.prices[k]) + (direct ? ' / kg' : '') + (!out && left <= 3 ? ` · ${left}${UNIT[k] === 'kg' ? ' kg' : '박스'} 남음` : '') })),
      out ? el('span', { className: 'soldout', textContent: '마감' }) : el('div', { className: 'qty' }, minus, output, plus)));
  });
  prods.append(el('p', { className: direct ? 'note warn' : 'note', textContent: direct ? SIZE_NOTE : PARCEL_NOTE }));
  paintBtns();

  $('#slotCard').hidden = !direct;
  if (direct) {
    $('#confirmNote').textContent = confirmNote();
    $('#wedLine').textContent = `배달일: ${dateLabel(cfg.wed)} · 광주광역시 권역만 가능해요`;
    $('#deadlineLine').textContent = `주문 마감: 화요일 ${hourLabel(Number.isInteger(cfg.deadlineHour) ? cfg.deadlineHour : 17)} (이후 주문은 다음 주 수요일 배달)`;
    const box = $('#slots');
    box.replaceChildren(...cfg.slots.map((s) => {
      const b = el('button', { className: 'slot', type: 'button', disabled: s.left < 1, onclick: () => { slot = s.time; refresh(); } });
      b.setAttribute('aria-pressed', String(slot === s.time));
      b.append(s.time, el('small', { textContent: s.left < 1 ? '마감' : `${s.left}자리 남음` }));
      return b;
    }));
  }
  const addr = $('#address');
  addr.placeholder = direct ? '광주광역시 …' : '주소를 적어 주세요';
  paintTotal();
}

function paintBtns() {
  document.querySelectorAll('.qty button').forEach((b) => {
    const k = b.dataset.k, left = Number(cfg.stock[k]) || 0, q = qtys[k] || 0;
    b.disabled = b.dataset.d === '-1' ? q <= 0 : q >= left;
  });
}
function paintTotal() { $('#total').textContent = won(total()); }

function showErr(msg) { const e = $('#err'); e.textContent = msg || ''; e.hidden = !msg; if (msg) e.scrollIntoView({ block: 'center' }); }

async function submit(ev) {
  ev.preventDefault();
  if (submitting) return;
  const items = visibleKeys().filter((k) => qtys[k] > 0).map((k) => ({ key: k, qty: qtys[k] }));
  if (!items.length) return showErr('상품을 1개 이상 골라 주세요.');
  if (type === '직거래' && !slot) return showErr('배달 시간을 골라 주세요.');
  if (!$('#agree').checked) return showErr('개인정보 수집·이용에 동의해 주세요.');
  const btn = $('#submit');
  submitting = true; btn.disabled = true; btn.textContent = '주문 중이에요…'; showErr('');
  const payload = { action: 'order', type, name: $('#name').value, phone: $('#phone').value, address: $('#address').value, items, agree: true };
  if (type === '직거래') payload.slot = slot;
  const r = await post(payload, '연결이 불안정해요. 주문이 이미 접수됐을 수 있어요. 다시 주문하기 전에 문자 접수 메시지를 확인하시거나 농장에 문의해 주세요.');
  submitting = false; btn.disabled = false; btn.textContent = '주문하기';
  if (r.ok) return renderDone(r, items);
  let msg = r.message || '주문하지 못했어요. 다시 시도해 주세요.';
  if (r.error === 'SOLD_OUT' && r.left) {
    for (const k in r.left) { cfg.stock[k] = r.left[k]; qtys[k] = Math.min(qtys[k] || 0, r.left[k]); }
    msg += ' 남은 수량에 맞춰 수량을 조정했어요. 확인 후 다시 주문해 주세요.';
    refresh();
  }
  if (r.error === 'SOLD_OUT' || r.error === 'SLOT_FULL') { // 재고·남은 자리를 최신으로
    const c = await post({ action: 'config' });
    if (c.ok) { cfg = c; if (r.error === 'SLOT_FULL') slot = ''; refresh(); }
  }
  showErr(msg);
}

function renderDone(r, items) {
  const acct = [cfg.bank, cfg.account].filter(Boolean).join(' ');
  const copyMsg = el('p', { className: 'note', role: 'status' });
  const acctBox = el('div', { className: 'acct', textContent: acct + (cfg.holder ? ` (예금주 ${cfg.holder})` : '') });
  const copy = el('button', { className: 'btn ghost', type: 'button', textContent: '계좌번호 복사', onclick: async () => {
    try { await navigator.clipboard.writeText(acct); copyMsg.textContent = '복사했어요!'; } catch (e) {
      const sel = getSelection(), range = document.createRange();
      range.selectNodeContents(acctBox); sel.removeAllRanges(); sel.addRange(range);
      copyMsg.textContent = '길게 눌러 복사해 주세요';
    }
  } });
  const parts = [
    el('h2', { textContent: '주문이 접수됐어요 🎉' }),
    el('p', {}, '주문번호 ', el('b', { textContent: r.id })),
    el('div', { className: 'total' }, el('span', { textContent: '입금하실 금액' }), el('strong', { textContent: won(r.total) })),
    el('p', { className: 'note', textContent: items.map((i) => `${LABELS[i.key]} ${i.qty}${UNIT[i.key]}`).join(', ') }),
  ];
  if (type === '직거래') parts.push(el('p', {}, `배달: ${dateLabel(r.wed || cfg.wed)} ${slot}`), el('p', { className: 'note warn', textContent: confirmNote() }));
  parts.push(acctBox, copy, copyMsg);
  if (cfg.bank && cfg.account) parts.push(el('a', { className: 'btn ghost', href: tossLink(cfg.bank, cfg.account, r.total), textContent: '토스로 송금' }));
  if (safeHttpsLink(cfg.kakaopayLink)) parts.push(el('a', { className: 'btn kakao', href: cfg.kakaopayLink.trim(), rel: 'noopener', textContent: '카카오페이 송금' }));
  parts.push(el('p', { className: 'note', textContent: PAY_NOTE }));
  app.replaceChildren(el('div', { className: 'card done' }, parts));
  scrollTo(0, 0);
}

init();
