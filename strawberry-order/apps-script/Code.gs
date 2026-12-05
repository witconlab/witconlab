// 딸기 주문: 시트 저장 + 손님 API. 순수 계산은 Logic.gs, 알림은 Notify.gs.

var KEYS = ['P15', 'P29', 'DL', 'DM', 'DS'];
var SHEETS = {
  '주문': ['id', 'createdAt', 'type', 'name', 'phone', 'address', 'items', 'total', 'wed', 'slot', 'status', 'paid', 'paidAt', 'tracking', 'remindedAt', 'memo'],
  '설정': ['key', 'value'],
  '재고': ['key', 'qty'],
  '수확': ['date'].concat(KEYS, ['입력시각']),
  '알림로그': ['at', 'orderId', 'kind', 'ok', 'detail'],
  '재고수정': ['at', 'key', 'before', 'after'],
  '사진': ['id', 'caption', 'order', 'at']
};
var DEFAULT_SETTINGS = [
  ['selling', true], ['minDirect', 5], ['deadlineHour', 17], ['remindHours', 24], ['retainDays', 180], ['shipWarnDays', 2],
  ['slots', '14:00|3,16:00|3,18:00|3'],
  ['price_P15', ''], ['price_P29', ''], ['price_DL', ''], ['price_DM', ''], ['price_DS', ''],
  ['bank', ''], ['account', ''], ['holder', ''], ['kakaopayLink', '']
];

// 스크립트 속성 SHEET_ID가 있으면 그 스프레드시트, 없으면 이 스크립트가 붙은 스프레드시트
function book_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_(name) {
  var sh = book_().getSheetByName(name);
  if (!sh && SHEETS[name]) { sh = book_().insertSheet(name); sh.appendRow(SHEETS[name]); } // 나중에 추가한 기록 시트
  if (!sh) throw new Error('NO_SHEET ' + name);
  return sh;
}

// 편집기에서 한 번 실행: 시트·헤더·기본 설정을 만든다. 다시 실행해도 기존 값은 그대로 둔다.
function setup() {
  var ss = book_();
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) sh.appendRow(SHEETS[name]);
  });
  // 시트가 '14:00'을 시간, 01012345678을 숫자로 바꾸지 않도록 글자 서식으로 고정 (id, phone, wed, slot, tracking)
  var ord = ss.getSheetByName('주문');
  [1, 5, 9, 10, 14].forEach(function (c) { ord.getRange(1, c, ord.getMaxRows(), 1).setNumberFormat('@'); });
  // 설정 값 칸(B): 계좌번호가 숫자·날짜로 바뀌지 않게. readSettings_가 숫자·불리언을 글자에서 되돌린다.
  var set = ss.getSheetByName('설정');
  set.getRange(1, 2, set.getMaxRows(), 1).setNumberFormat('@');
  var have = {};
  readRows_('설정').forEach(function (r) { have[r[0]] = true; });
  DEFAULT_SETTINGS.forEach(function (kv) { if (!have[kv[0]]) sheet_('설정').appendRow(kv); });
  installTriggers();
}

function readRows_(name) { // 헤더 제외, 첫 칸(id/날짜/키)이 빈 행(내용만 지운 행)은 건너뜀
  return sheet_(name).getDataRange().getValues().slice(1).filter(function (r) { return r[0] !== '' && r[0] != null; });
}

function truthy_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

function readSettings_() {
  var raw = {};
  readRows_('설정').forEach(function (r) { raw[r[0]] = r[1]; });
  var s = {};
  Object.keys(raw).forEach(function (k) { s[k] = raw[k]; });
  s.selling = truthy_(raw.selling);
  ['minDirect', 'deadlineHour', 'remindHours', 'retainDays', 'shipWarnDays'].forEach(function (k) { s[k] = Number(raw[k]); });
  // '180일'처럼 숫자가 아니거나 0 이하면 기본값 (NaN이 개인정보 삭제·전원 리마인드로 번지지 않게)
  if (!(s.remindHours > 0)) s.remindHours = 24;
  if (!(s.retainDays > 0)) s.retainDays = 180;
  if (!(s.shipWarnDays > 0)) s.shipWarnDays = 2;
  s.slots = String(raw.slots || '').split(',').filter(String).map(function (p) {
    var a = p.trim().split('|');
    return { time: a[0], cap: Number(a[1]) || 0 }; // 잘못된 정원(NaN)은 0 = 받지 않음
  });
  s.prices = {};
  KEYS.forEach(function (k) {
    var v = raw['price_' + k];
    if (v !== '' && v != null && !isNaN(Number(v))) s.prices[k] = Number(v);
  });
  return s;
}

function readStock_() {
  var st = {};
  readRows_('재고').forEach(function (r) { st[r[0]] = Number(r[1]) || 0; });
  return st;
}

// deltas: {key: +n|-n}. 없는 키는 새 행으로 추가. 호출하는 쪽이 잠금을 잡을 것.
function addStock_(deltas) {
  var sh = sheet_('재고');
  var rows = sh.getDataRange().getValues();
  Object.keys(deltas).forEach(function (k) {
    for (var i = 1; i < rows.length; i++) {
      if (rows[i][0] === k) {
        rows[i][1] = (Number(rows[i][1]) || 0) + deltas[k];
        sh.getRange(i + 1, 2).setValue(rows[i][1]);
        return;
      }
    }
    sh.appendRow([k, deltas[k]]);
    rows.push([k, deltas[k]]);
  });
}

// ---------- 행 <-> 객체 ----------

// 시트는 날짜처럼 보이는 칸을 Date로, TRUE/FALSE를 불리언·문자열로 돌려줄 수 있어 여기서 맞춘다.
function isDate_(v) { return !!v && typeof v.getTime === 'function'; }

function ymdCell_(v) {
  if (isDate_(v)) return ymd_(seoul_(v));
  return String(v || '');
}

// 시트가 시간 칸을 Date로 돌려주면 서울 'HH:mm'으로
function slotCell_(v) {
  return isDate_(v) ? Utilities.formatDate(v, 'Asia/Seoul', 'HH:mm') : String(v || '');
}

// 숫자로 바뀌어 앞의 0이 빠진 전화번호를 되돌린다 (1012345678 -> 01012345678)
function phoneCell_(v) {
  var s = String(v == null ? '' : v);
  return typeof v === 'number' && /^[1-9]\d{8,9}$/.test(s) ? '0' + s : s;
}

function rowToOrder_(r) {
  var items = [];
  try { items = JSON.parse(r[6]) || []; } catch (e) { items = []; }
  return {
    id: String(r[0]), createdAt: isDate_(r[1]) ? r[1] : new Date(r[1]), type: r[2], name: r[3],
    phone: phoneCell_(r[4]), address: r[5], items: items, total: Number(r[7]) || 0, wed: ymdCell_(r[8]),
    slot: slotCell_(r[9]), status: r[10], paid: truthy_(r[11]), paidAt: r[12], tracking: r[13],
    remindedAt: r[14], memo: r[15]
  };
}

function rowToHarvest_(r) {
  var h = { date: ymdCell_(r[0]) };
  KEYS.forEach(function (k, i) { h[k] = Number(r[i + 1]) || 0; });
  return h;
}

// 그 수요일 주문 전부(취소 포함). 필요하면 호출하는 쪽에서 status로 거른다.
function ordersFor_(wed) {
  return readRows_('주문').map(rowToOrder_).filter(function (o) { return o.wed === wed; });
}

function appendOrder_(o) {
  var id = Utilities.getUuid().slice(0, 8);
  var sh = sheet_('주문');
  var vals = [id, new Date(), o.type, o.name, o.phone, o.address, JSON.stringify(o.items), o.total,
    o.wed, o.slot || '', '접수', false, '', '', '', ''];
  sh.appendRow(vals);
  // 새 행도 글자 서식으로 고정 (id, phone, wed, slot, tracking): 서식을 바꾼 뒤 같은 값을 다시 쓴다
  var r = sh.getLastRow();
  [1, 5, 9, 10, 14].forEach(function (c) { sh.getRange(r, c).setNumberFormat('@').setValue(vals[c - 1]); });
  return id;
}

// ---------- API ----------

function doPost(e) {
  var res;
  try {
    var body = JSON.parse(e.postData.contents);
    res = dispatch_(body || {});
  } catch (err) {
    console.error(errText_(err));
    res = fail_('SERVER', '서버에 문제가 생겼어요. 잠시 뒤에 다시 해 보세요.');
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}

function fail_(error, message, extra) {
  var r = { ok: false, error: error, message: message };
  if (extra) for (var k in extra) r[k] = extra[k];
  return r;
}

function locked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function dispatch_(b) {
  switch (b.action) {
    case 'config': return config_();
    case 'order': return order_(b);
    default: return admin_(b); // Admin.gs: 관리자 액션, 모르는 액션은 BAD_ACTION
  }
}

function slotsLeft_(s, wed) {
  var used = {};
  ordersFor_(wed).forEach(function (o) {
    if (o.type === '직거래' && o.status !== '취소') used[o.slot] = (used[o.slot] || 0) + 1;
  });
  return s.slots.map(function (sl) { return { time: sl.time, left: Math.max(0, sl.cap - (used[sl.time] || 0)) }; });
}

// 그 수요일 직거래(취소 제외)가 minDirect 이상이면 배달 확정
function wedConfirmed_(s, wed) {
  return ordersFor_(wed).filter(function (o) { return o.type === '직거래' && o.status !== '취소'; }).length >= s.minDirect;
}

function config_() {
  var s = readSettings_();
  var wed = nextDeliveryWed(new Date(), s.deadlineHour);
  return {
    ok: true, prices: s.prices, stock: readStock_(), slots: slotsLeft_(s, wed), wed: wed, selling: s.selling, minDirect: s.minDirect,
    deadlineHour: s.deadlineHour, wedConfirmed: wedConfirmed_(s, wed),
    bank: s.bank, account: s.account, holder: s.holder, kakaopayLink: s.kakaopayLink,
    photos: photoList_().map(function (p) { return { url: p.url, caption: p.caption }; })
  };
}

var VALIDATION_MSG = {
  CLOSED: '지금은 주문을 받지 않아요.', NAME: '이름을 적어 주세요.', PHONE: '휴대폰 번호를 확인해 주세요. (010으로 시작하는 번호)',
  ADDRESS: '주소를 적어 주세요.', TYPE: '받는 방법을 골라 주세요.', REGION: '직거래는 광주 동·서·남·북·광산구에서만 가능해요.',
  SLOT: '만날 시간을 골라 주세요.', AGREE: '안내 사항에 동의해 주세요.'
};

// 오류 글은 휴대폰 번호를 가리고 짧게만 로그에 남긴다
function errText_(e) { return maskPii(e && e.message ? e.message : e).slice(0, 200); }

function str_(v) { return v == null ? '' : String(v).trim(); }

// = + - @ 로 시작하면 시트가 수식으로 읽을 수 있어 앞에 '를 붙인다
function noFormula_(s) { return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }

// 상품 1~20줄, 각 줄은 {key: 글자, qty: 1~50 정수}. 택배는 P15·P29, 직거래는 DL·DM·DS만. 틀리면 BAD_ITEM
var TYPE_KEYS = { '택배': ['P15', 'P29'], '직거래': ['DL', 'DM', 'DS'] };
function validItems_(items, type) {
  var allowed = TYPE_KEYS[type] || [];
  return Array.isArray(items) && items.length >= 1 && items.length <= 20 && items.every(function (it) {
    return it && typeof it === 'object' && allowed.indexOf(it.key) >= 0 && typeof it.qty === 'number' &&
      Math.floor(it.qty) === it.qty && it.qty >= 1 && it.qty <= 50;
  });
}

function order_(b) {
  var out = locked_(function () {
    var s = readSettings_();
    var o = {
      type: str_(b.type), name: str_(b.name), phone: str_(b.phone), address: str_(b.address), items: b.items,
      slot: str_(b.slot),
      agree: b.agree === true // 문자열 "false" 등이 통과하지 않게
    };
    var code = validateOrder(o, s);
    // 시트 칸 한계를 넘는 입력은 잘라 넣지 않고 거절 (이름 30, 전화 20, 주소 200자)
    if (!code && o.name.length > 30) code = 'NAME';
    if (!code && o.phone.length > 20) code = 'PHONE';
    if (!code && o.address.length > 200) code = 'ADDRESS';
    if (code) return fail_(code, VALIDATION_MSG[code]);
    o.phone = normalizePhone(o.phone); // 010-1234-5678 꼴로 저장

    var priced;
    try {
      if (!validItems_(o.items, o.type)) throw new Error('BAD_ITEM');
      priced = priceOrder(o.items, s.prices); // 금액은 서버가 계산, 클라이언트 값은 무시
    } catch (err) {
      if (err.message !== 'BAD_ITEM') throw err;
      return fail_('BAD_ITEM', '주문 상품을 확인해 주세요.');
    }

    var stock = readStock_(), need = {}, left = {}, short = false;
    priced.lines.forEach(function (l) { need[l.key] = (need[l.key] || 0) + l.qty; });
    Object.keys(need).forEach(function (k) {
      if (need[k] > (stock[k] || 0)) { short = true; left[k] = stock[k] || 0; }
    });
    if (short) return fail_('SOLD_OUT', '남은 수량이 부족해요.', { left: left });

    var wed = nextDeliveryWed(new Date(), s.deadlineHour);
    if (o.type === '직거래') {
      var sl = slotsLeft_(s, wed).filter(function (x) { return x.time === o.slot; })[0];
      if (!sl || sl.left < 1) return fail_('SLOT_FULL', '그 시간은 가득 찼어요. 다른 시간을 골라 주세요.');
    }

    var id = appendOrder_({ type: o.type, name: noFormula_(o.name), phone: noFormula_(o.phone), address: noFormula_(o.address),
      items: priced.lines.map(function (l) { return { key: l.key, qty: l.qty, unit: l.unit }; }),
      total: priced.total, wed: wed, slot: o.type === '직거래' ? o.slot : '' });
    var d = {};
    Object.keys(need).forEach(function (k) { d[k] = -need[k]; });
    addStock_(d);
    return { ok: true, id: id, total: priced.total, wed: wed };
  });
  if (out.ok) {
    try { notifyNewOrder_(out.id); } catch (err) { console.error(errText_(err)); } // 알림 실패로 주문을 실패시키지 않는다
  }
  return out;
}
