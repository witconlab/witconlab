// 주문 계산 규칙 (순수 함수). 기계의 시간대와 무관하게 서울(+9h) 기준으로 계산한다.

var KST_MS = 9 * 3600 * 1000;

// 서울 현지 시각을 UTC 필드에 담은 Date (get*은 반드시 getUTC* 사용)
function seoul_(date) {
  return new Date(date.getTime() + KST_MS);
}

function pad2_(n) {
  return (n < 10 ? '0' : '') + n;
}

function ymd_(s) { // 'shifted' Date -> 'YYYY-MM-DD'
  return s.getUTCFullYear() + '-' + pad2_(s.getUTCMonth() + 1) + '-' + pad2_(s.getUTCDate());
}

// 화요일 deadlineHour시까지 주문하면 이번 수요일, 이후면 다음 주 수요일
function nextDeliveryWed(now, deadlineHour) {
  var s = seoul_(now);
  var dow = s.getUTCDay();
  var add = (3 - dow + 7) % 7; // 수요일 당일은 0
  if (dow === 3 || (dow === 2 && s.getUTCHours() >= deadlineHour)) add += 7;
  return ymd_(new Date(s.getTime() + add * 86400000));
}

function priceOrder(items, prices) {
  var lines = [], total = 0;
  items.forEach(function (it) {
    var unit = prices[it.key];
    if (typeof unit !== 'number' || !(unit > 0) || !(it.qty >= 1) || Math.floor(it.qty) !== it.qty) throw new Error('BAD_ITEM');
    var amount = unit * it.qty;
    lines.push({ key: it.key, qty: it.qty, unit: unit, amount: amount });
    total += amount;
  });
  return { lines: lines, total: total };
}

function isGwangju(address) {
  var a = String(address || '').trim();
  // 2026 전남광주통합특별시: 옛 광주광역시 5개 구(동·서·남·북·광산)만 직거래 권역
  return /광주광역시/.test(a) || /^광주 /.test(a) || /광주시\s*(동|서|남|북|광산)구/.test(a) ||
    /전남광주\S*\s+(광주\s*)?(동|서|남|북|광산)구/.test(a);
}

// settings: {selling: boolean, slots: [{time:'14:00', cap:3}]}. 슬롯 정원 초과 검사는 시트 데이터가 필요해 여기서 하지 않는다.
function validateOrder(o, settings) {
  if (!settings.selling) return 'CLOSED';
  if (!String(o.name || '').trim()) return 'NAME';
  if (!normalizePhone(o.phone)) return 'PHONE';
  if (!String(o.address || '').trim()) return 'ADDRESS';
  if (o.type !== '택배' && o.type !== '직거래') return 'TYPE';
  if (o.type === '직거래') {
    if (!isGwangju(o.address)) return 'REGION';
    var ok = (settings.slots || []).some(function (s) { return s.time === o.slot; });
    if (!ok) return 'SLOT';
  }
  if (!o.agree) return 'AGREE';
  return null;
}

function periodKey(date, unit) {
  var s = seoul_(date);
  if (unit === 'month') return s.getUTCFullYear() + '-' + pad2_(s.getUTCMonth() + 1);
  if (unit === 'week') s = new Date(s.getTime() - ((s.getUTCDay() + 6) % 7) * 86400000);
  return ymd_(s);
}

function aggregate(orders, harvests, unit) {
  var map = {};
  function bucket(k) {
    return map[k] || (map[k] = { key: k, revenue: 0, pending: 0, count: 0, byKey: {}, harvested: {} });
  }
  orders.forEach(function (o) {
    if (o.status === '취소') return;
    var b = bucket(periodKey(o.createdAt, unit));
    b.count++;
    if (o.paid) b.revenue += o.total; else b.pending += o.total;
    o.items.forEach(function (it) { b.byKey[it.key] = (b.byKey[it.key] || 0) + it.qty; });
  });
  harvests.forEach(function (h) {
    var b = bucket(periodKey(new Date(h.date + 'T00:00:00+09:00'), unit));
    ['P15', 'P29', 'DL', 'DM', 'DS'].forEach(function (k) {
      if (h[k]) b.harvested[k] = (b.harvested[k] || 0) + h[k];
    });
  });
  return Object.keys(map).sort().map(function (k) { return map[k]; });
}

// 휴대폰: 숫자만 뽑아 01[016789] + 7~8자리면 '010-1234-5678'(10자리는 3-3-4)로, 아니면 ''
function normalizePhone(raw) {
  var d = String(raw == null ? '' : raw).replace(/\D/g, '');
  if (!/^01[016789]\d{7,8}$/.test(d)) return '';
  return d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
}

// 로그·오류 글에 섞인 휴대폰 번호(01X + 7~8자리, 구분자 허용)를 가린다
function maskPii(text) {
  return String(text == null ? '' : text).replace(/01[016789](?:[-.\s]?\d){7,8}/g, '***');
}
