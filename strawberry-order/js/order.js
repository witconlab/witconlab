import { API_URL } from './config.js';
import { won, dateLabel, hourLabel, tossLink, cartTotal, clampQty, safeHttpsLink, formatPhone, isMobilePhone, joinAddress, isGwangjuAddress, isPlaceholderApi } from './order-util.js';

const LABELS = { P15: '택배 15구 (중상과)', P29: '택배 29구 (중하과)', DL: '직거래 대과', DM: '직거래 중과', DS: '직거래 소과' };
const KEYS = { 택배: ['P15', 'P29'], 직거래: ['DL', 'DM', 'DS'] };
const SIZE_NOTE = '수확 시기마다 크기가 다를 수 있습니다. 불편하신 분은 신청을 고민해 주세요.';
const PACK_PHOTOS = [['img/berry-trays.jpg', '트레이에 한 알씩 담은 딸기'], ['img/berry-packed.jpg', '상자 안에 트레이 두 개를 넣은 모습'], ['img/berry-box.jpg', 'BERRY MAKERS 딸기 상자']];
const PARCEL_CHECKS = ['가격은 택배비 포함이에요.', '수확 날 상황에 따라 크기가 달라질 수 있어요.', '날씨와 운송 상황에 따라 눌림이 생길 수 있어요.'];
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

const POSTCODE_SRC = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
let postcodeLoad;
// 주소 검색 스크립트는 [주소 검색]을 누를 때 처음 불러온다 (실패하면 다음에 다시 시도)
function loadPostcode() {
  if (window.daum && window.daum.Postcode) return Promise.resolve();
  postcodeLoad ||= new Promise((ok, no) => {
    const sc = el('script', { src: POSTCODE_SRC, async: true, onload: ok, onerror: () => { postcodeLoad = null; sc.remove(); no(new Error('postcode')); } });
    document.head.append(sc);
  });
  return postcodeLoad;
}

async function init() {
  if (isPlaceholderApi(API_URL)) {
    app.replaceChildren(el('p', { className: 'loading', textContent: '주문 받을 준비 중이에요. 곧 열릴게요 🍓' }));
    return;
  }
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
      <label class="field">휴대폰 번호 (필수)<input type="tel" id="phone" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="010-1234-5678" required></label>
      <p class="note">주문 확인·배달 안내 문자를 이 번호로 보내드려요.</p>
      <p class="error inline" id="phoneErr" role="alert" hidden></p>
      <div class="field">주소
        <button type="button" class="btn ghost" id="addrBtn">🔍 주소 검색</button>
        <input type="text" id="addrBase" readonly placeholder="[주소 검색]을 눌러 주세요" autocomplete="off" maxlength="150" aria-label="기본 주소">
        <small class="zip" id="zip"></small>
        <input type="text" id="addrDetail" placeholder="동·호수 등 나머지 주소" autocomplete="address-line2" maxlength="50" aria-label="상세 주소">
      </div>
      <p class="note" id="addrHint"></p>
      <p class="error inline" id="regionErr" role="alert" hidden></p>
    </div>
    <div class="card">
      <label class="consent-box consent"><input type="checkbox" id="agree"><span><b>개인정보 수집·이용에 동의합니다 (필수)</b><br>
        수집 항목: 이름·연락처·주소<br>이용 목적: 주문 처리·배송·알림<br>보관 기간: 180일 후 이름·연락처·주소 삭제<br>
        처리 위탁: 문자 발송 - 솔라피(문자 발송 대행)<br>제공: 택배 주문 시 배송을 위해 택배사에 이름·연락처·주소 제공</span></label>
    </div>
    <p class="note" id="payNote">${PAY_NOTE}</p>
    <p class="error" id="err" role="alert" hidden></p>
    <div class="buybar">
      <div class="total"><span>합계</span><strong id="total">0원</strong></div>
      <button class="btn" id="submit" type="submit">주문하기</button>
    </div>`;
  const news = cfg.photos && cfg.photos.length ? el('section', { className: 'news', ariaLabel: '농장 소식' },
    el('h2', { textContent: '농장 소식' }),
    el('div', { className: 'news-row' }, cfg.photos.map((p) => el('figure', {},
      el('img', { src: p.url, alt: p.caption || '농장 사진', loading: 'lazy' }), p.caption ? el('figcaption', { textContent: p.caption }) : '')))) : '';
  app.replaceChildren(...[news, tabs, form].filter(Boolean));
  const phone = $('#phone');
  phone.addEventListener('input', () => { phone.value = formatPhone(phone.value); $('#phoneErr').hidden = true; });
  $('#addrBtn').onclick = openPostcode;
  $('#addrDetail').addEventListener('input', paintAddr);
  paintAddr();
  refresh();
}

let manual = false; // 주소 검색을 못 불러와 직접 입력 중

function paintAddr() {
  const base = $('#addrBase').value.trim();
  $('#addrHint').textContent = manual ? '주소 검색이 안 되면 직접 입력해 주세요' : base && !$('#addrDetail').value.trim() ? '동·호수가 없으면 비워 두셔도 돼요' : '';
  const re = $('#regionErr');
  const bad = type === '직거래' && base && !isGwangjuAddress(base);
  re.textContent = bad ? '직거래는 광주 동·서·남·북·광산구만 가능해요. 택배로 주문해 주세요.' : '';
  re.hidden = !bad;
}

function useManual() {
  manual = true;
  const b = $('#addrBase');
  b.readOnly = false; b.placeholder = '주소를 직접 적어 주세요';
  b.oninput = paintAddr;
  b.focus(); paintAddr();
}

async function openPostcode() {
  const btn = $('#addrBtn');
  btn.disabled = true; btn.textContent = '불러오는 중…';
  try { await loadPostcode(); } catch (e) { btn.disabled = false; btn.textContent = '🔍 주소 검색'; return useManual(); }
  btn.disabled = false; btn.textContent = '🔍 주소 검색';
  const box = el('div', { className: 'pc-box' });
  const layer = el('div', { className: 'pc-layer', role: 'dialog', 'aria-modal': 'true', 'aria-label': '주소 검색' },
    el('div', { className: 'pc-bar' }, el('strong', { textContent: '주소 검색' }),
      el('button', { type: 'button', className: 'pc-close', textContent: '닫기 ✕', onclick: () => layer.remove() })), box);
  document.body.append(layer);
  new window.daum.Postcode({
    width: '100%', height: '100%',
    oncomplete: (d) => {
      $('#addrBase').value = d.roadAddress || d.jibunAddress || '';
      $('#zip').textContent = d.zonecode ? `우편번호 ${d.zonecode}` : '';
      manual = false;
      $('#addrBase').readOnly = true; $('#addrBase').oninput = null;
      layer.remove(); paintAddr(); $('#addrDetail').focus();
    },
  }).embed(box);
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
      el('img', { className: 'thumb', src: direct ? 'img/berry-close.jpg' : 'img/berry-box.jpg', alt: '', loading: 'lazy' }),
      el('div', { className: 'info' }, el('div', { className: 'name', textContent: LABELS[k] }),
        el('div', { className: 'price', textContent: won(cfg.prices[k]) + (direct ? ' / kg' : '') }),
        el('div', { className: 'sub', textContent: [direct ? '' : '택배비 포함', !out && left <= 3 ? `${left}${UNIT[k] === 'kg' ? ' kg' : '박스'} 남음` : ''].filter(Boolean).join(' · ') })),
      out ? el('span', { className: 'soldout', textContent: '마감' }) : el('div', { className: 'qty' }, minus, output, plus)));
  });
  prods.append(direct ? el('p', { className: 'note warn', textContent: SIZE_NOTE }) : el('div', { className: 'check' },
    el('strong', { textContent: '주문 전 체크사항' }), el('ul', {}, PARCEL_CHECKS.map((t) => el('li', { textContent: t })))));
  if (!direct) prods.append(el('figure', { className: 'pack' }, // 실제 택배 포장 사진
    el('figcaption', { textContent: '택배는 이렇게 보내 드려요' }),
    el('div', { className: 'pack-row' }, PACK_PHOTOS.map(([src, alt]) => el('img', { src, alt, loading: 'lazy' })))));
  paintBtns();

  $('#slotCard').hidden = !direct;
  if (direct) {
    $('#confirmNote').textContent = confirmNote();
    $('#wedLine').textContent = `배달일: ${dateLabel(cfg.wed)} · 광주 동·서·남·북·광산구만 가능해요`;
    $('#deadlineLine').textContent = `주문 마감: 화요일 ${hourLabel(Number.isInteger(cfg.deadlineHour) ? cfg.deadlineHour : 17)} (이후 주문은 다음 주 수요일 배달)`;
    const box = $('#slots');
    box.replaceChildren(...cfg.slots.map((s) => {
      const b = el('button', { className: 'slot', type: 'button', disabled: s.left < 1, onclick: () => { slot = s.time; refresh(); } });
      b.setAttribute('aria-pressed', String(slot === s.time));
      b.append(s.time, el('small', { textContent: s.left < 1 ? '마감' : `${s.left}자리 남음` }));
      return b;
    }));
  }
  paintAddr();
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
  const name = $('#name').value.trim(), base = $('#addrBase').value.trim(), phone = $('#phone');
  if (!name) { $('#name').focus(); return showErr('이름을 적어 주세요.'); }
  if (!isMobilePhone(phone.value)) {
    const pe = $('#phoneErr'); pe.textContent = '휴대폰 번호를 확인해 주세요. (010으로 시작하는 11자리)'; pe.hidden = false;
    phone.focus(); return showErr('');
  }
  if (!base) { (manual ? $('#addrBase') : $('#addrBtn')).focus(); return showErr(manual ? '주소를 적어 주세요.' : '[주소 검색]을 눌러 주소를 골라 주세요.'); }
  if (type === '직거래' && !$('#regionErr').hidden) { $('#regionErr').scrollIntoView({ block: 'center' }); return showErr('직거래는 광주 동·서·남·북·광산구만 가능해요. 택배로 주문해 주세요.'); }
  if (!$('#agree').checked) return showErr('개인정보 수집·이용에 동의해 주세요.');
  const btn = $('#submit');
  submitting = true; btn.disabled = true; btn.textContent = '주문 중이에요…'; showErr('');
  const payload = { action: 'order', type, name, phone: phone.value, address: joinAddress(base, $('#addrDetail').value), items, agree: true };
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
