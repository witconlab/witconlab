// 관리자 API. 모든 액션은 adminToken 필요(adminLogin 제외). 쓰기는 locked_ 안에서.

var ADMIN_MAX_FAILS = 5;
var ADMIN_LOCK_MS = 10 * 60 * 1000;
var ADMIN_TOKEN_TTL = 6 * 60 * 60; // 초

function adminAuthFail_() { return fail_('AUTH', '다시 로그인해 주세요.'); }

function isAdmin_(b) {
  var t = b.adminToken;
  return typeof t === 'string' && t.indexOf('adm_') === 0 && CacheService.getScriptCache().get(t) === 'admin';
}

function adminLogin_(b) {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty('ADMIN_FAIL');
  var f = raw ? JSON.parse(raw) : { count: 0, until: 0 };
  var now = Date.now();
  if (f.until && f.until > now) return fail_('LOCKED', '비밀번호를 여러 번 틀려서 잠겼어요. 10분 뒤에 다시 해 보세요.', { until: f.until });
  if (f.until) f = { count: 0, until: 0 };
  var pin = props.getProperty('ADMIN_PIN');
  if (!pin || typeof b.pin !== 'string' || b.pin !== pin) {
    f.count += 1;
    if (f.count >= ADMIN_MAX_FAILS) {
      var until = now + ADMIN_LOCK_MS;
      props.setProperty('ADMIN_FAIL', JSON.stringify({ count: 0, until: until }));
      return fail_('LOCKED', '비밀번호를 5번 틀려서 10분 동안 잠겼어요.', { until: until, justLocked: true });
    }
    props.setProperty('ADMIN_FAIL', JSON.stringify(f));
    return fail_('AUTH', '비밀번호가 달라요.', { remaining: ADMIN_MAX_FAILS - f.count });
  }
  props.deleteProperty('ADMIN_FAIL');
  var t = 'adm_' + Utilities.getUuid();
  CacheService.getScriptCache().put(t, 'admin', ADMIN_TOKEN_TTL);
  return { ok: true, adminToken: t };
}

var ADMIN_WRITES = { markPaid: 1, cancel: 1, setTracking: 1, harvest: 1, adjustStock: 1, saveSettings: 1, registerPush: 1, addPhoto: 1, deletePhoto: 1, movePhoto: 1 };

function admin_(b) {
  if (b.action === 'adminLogin') {
    var res = locked_(function () { return adminLogin_(b); });
    if (res.justLocked) { // 잠금을 푼 뒤에 알린다
      delete res.justLocked;
      try { pushOwner_('관리자 로그인 잠김', '비밀번호가 5번 틀려 10분간 잠겼어요'); } catch (err) { console.error(errText_(err)); }
    }
    return res;
  }
  var fn = { dashboard: dashboard_, settings: settings_, orders: orders_, stats: stats_, lastHarvest: lastHarvest_,
    markPaid: markPaid_, cancel: cancel_, setTracking: setTracking_, harvest: harvest_,
    adjustStock: adjustStock_, saveSettings: saveSettings_, registerPush: registerPush_,
    photos: photos_, addPhoto: addPhoto_, deletePhoto: deletePhoto_, movePhoto: movePhoto_ }[b.action];
  if (!fn) return fail_('BAD_ACTION', '알 수 없는 요청이에요.');
  if (!isAdmin_(b)) return adminAuthFail_();
  var out = ADMIN_WRITES[b.action] ? locked_(function () { return fn(b); }) : fn(b);
  if (b.action === 'setTracking' && out.ok && out.notify) {
    try { notifyShipped_(b.id); } catch (err) { console.error(errText_(err)); }
  }
  return out;
}

function badInput_(msg) { return fail_('BAD_INPUT', msg || '입력을 확인해 주세요.'); }
function isInt_(v, min, max) { return typeof v === 'number' && Math.floor(v) === v && v >= min && v <= max; }

function allOrders_() { return readRows_('주문').map(rowToOrder_); }
function allHarvests_() { return readRows_('수확').map(rowToHarvest_); }

// 주문 행 찾기: {sh, row(1-based), o}
function findOrder_(id) {
  var rows = sheet_('주문').getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(id)) return { sh: sheet_('주문'), row: i + 1, o: rowToOrder_(rows[i]) };
  }
  return null;
}

function dashboard_() {
  var s = readSettings_(), now = new Date();
  var orders = allOrders_(), live = orders.filter(function (o) { return o.status !== '취소'; });
  var wk = periodKey(now, 'week');
  var cur = aggregate(orders, allHarvests_(), 'week').filter(function (x) { return x.key === wk; })[0] ||
    { revenue: 0, pending: 0, count: 0, harvested: {} };
  var unpaidWeek = live.filter(function (o) { return !o.paid && periodKey(o.createdAt, 'week') === wk; }).length;
  var wed = nextDeliveryWed(now, s.deadlineHour);
  var wedCount = live.filter(function (o) { return o.type === '직거래' && o.wed === wed; }).length;
  var cancelled = {};
  orders.forEach(function (o) { if (o.status === '취소') cancelled[o.id] = true; });
  var notifyFailed = readRows_('알림로그').filter(function (r) {
    // 취소된 주문의 실패 기록은 빼되, 취소 안내(CANCELED) 실패는 손님이 가장 필요한 알림이라 항상 센다
    return String(r[3]).toUpperCase() === 'FALSE' && (r[2] === 'CANCELED' || !cancelled[String(r[1])]);
  }).length;
  return {
    ok: true,
    week: { revenue: cur.revenue, pending: cur.pending, count: cur.count, unpaid: unpaidWeek },
    stock: readStock_(), harvestedTotal: cur.harvested,
    wed: { date: wed, count: wedCount, confirmed: wedCount >= s.minDirect },
    todo: {
      unpaid: live.filter(function (o) { return !o.paid; }).length,
      toShip: live.filter(function (o) { return o.type === '택배' && o.paid && o.status !== '발송'; }).length,
      notifyFailed: notifyFailed
    }
  };
}

function orders_(b) {
  var f = b.filter || 'all';
  var list = allOrders_();
  if (f === 'unpaid') list = list.filter(function (o) { return o.status !== '취소' && !o.paid; });
  else if (f === 'toShip') list = list.filter(function (o) { return o.status !== '취소' && o.type === '택배' && o.paid && o.status !== '발송'; });
  else if (f === 'direct') {
    var wed = nextDeliveryWed(new Date(), readSettings_().deadlineHour);
    list = list.filter(function (o) { return o.type === '직거래' && o.wed === wed; });
  } else if (f !== 'all') return badInput_();
  var dir = f === 'unpaid' ? -1 : 1; // 미입금은 오래된 순 (입금 알림과 맞춰 보기), 나머지는 최신순
  list.sort(function (a, c) { return dir * (c.createdAt.getTime() - a.createdAt.getTime()); });
  list.forEach(function (o) { o.createdAt = o.createdAt.toISOString(); });
  return { ok: true, orders: list };
}

function markPaid_(b) {
  var f = findOrder_(b.id);
  if (!f) return fail_('NOT_FOUND', '주문을 찾을 수 없어요.');
  if (typeof b.paid !== 'boolean') return badInput_();
  if (f.o.status === '취소') return fail_('BAD_STATE', '취소된 주문이에요.');
  f.sh.getRange(f.row, 12, 1, 2).setValues([[b.paid, b.paid ? new Date() : '']]);
  return { ok: true };
}

function cancel_(b) {
  var f = findOrder_(b.id);
  if (!f) return fail_('NOT_FOUND', '주문을 찾을 수 없어요.');
  if (f.o.status === '취소') return { ok: true }; // 재고를 두 번 되돌리지 않는다
  if (f.o.status === '발송') return fail_('BAD_STATE', '이미 발송한 주문은 취소할 수 없어요.');
  f.sh.getRange(f.row, 11).setValue('취소');
  var d = {};
  f.o.items.forEach(function (it) { d[it.key] = (d[it.key] || 0) + it.qty; });
  addStock_(d);
  return { ok: true };
}

function setTracking_(b) {
  var f = findOrder_(b.id);
  if (!f) return fail_('NOT_FOUND', '주문을 찾을 수 없어요.');
  var t = str_(b.tracking);
  if (!t || t.length > 50) return badInput_('송장번호를 확인해 주세요.');
  if (f.o.type !== '택배' || f.o.status === '취소') return fail_('BAD_STATE', '택배 주문에만 입력할 수 있어요.');
  var first = f.o.status !== '발송'; // 송장 오타 수정은 손님에게 다시 알리지 않는다
  f.sh.getRange(f.row, 11).setValue('발송');
  f.sh.getRange(f.row, 14).setValue(noFormula_(t));
  return first ? { ok: true, notify: true } : { ok: true };
}

function validQty_(q) {
  return q && typeof q === 'object' && Object.keys(q).every(function (k) { return KEYS.indexOf(k) >= 0 && isInt_(q[k], 0, 9999); });
}

function harvest_(b) {
  if (typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.date) || isNaN(new Date(b.date + 'T00:00:00+09:00').getTime())) return badInput_('날짜를 확인해 주세요.');
  if (!validQty_(b.qty)) return badInput_('수량을 확인해 주세요.');
  // 기록은 지우거나 덮어쓰지 않는다: 화면의 값(그날 합계)과 지금까지 합계의 차이를 새 줄로 쌓는다
  var sh = sheet_('수확'), old = harvestsByDate_().filter(function (h) { return h.date === b.date; })[0] || {};
  var vals = [b.date], d = {}, changed = false;
  KEYS.forEach(function (k) {
    var diff = (b.qty[k] || 0) - (old[k] || 0);
    vals.push(diff);
    if (diff) { d[k] = diff; changed = true; }
  });
  if (!changed) return { ok: true };
  vals.push(new Date());
  if (!sh.getRange(1, 7).getValue()) sh.getRange(1, 7).setValue('입력시각'); // 예전 시트에 머리글 추가
  var row = sh.getLastRow() + 1;
  sh.getRange(row, 1).setNumberFormat('@'); // 날짜가 Date로 바뀌지 않게
  sh.getRange(row, 1, 1, 7).setValues([vals]);
  addStock_(d);
  return { ok: true };
}

// b.date(오늘)를 주면 harvest = 그 날짜 이전의 가장 최근 행, today = 그 날짜의 행. 안 주면 harvest = 가장 최근 행.
// 같은 날짜 줄을 더해 날짜별 합계로
function harvestsByDate_() {
  var m = {};
  allHarvests_().forEach(function (h) {
    var t = m[h.date] || (m[h.date] = { date: h.date });
    KEYS.forEach(function (k) { t[k] = (t[k] || 0) + h[k]; });
  });
  return Object.keys(m).map(function (k) { return m[k]; });
}

function lastHarvest_(b) {
  var all = harvestsByDate_().sort(function (a, c) { return a.date < c.date ? 1 : -1; });
  var d = b && typeof b.date === 'string' ? b.date : '';
  var prev = all.filter(function (h) { return !d || h.date < d; })[0];
  var today = d ? all.filter(function (h) { return h.date === d; })[0] : null;
  return { ok: true, harvest: prev || null, today: today || null };
}

function adjustStock_(b) {
  if (KEYS.indexOf(b.key) < 0 || !isInt_(b.qty, 0, 9999)) return badInput_();
  var d = {}, before = readStock_()[b.key] || 0;
  d[b.key] = b.qty - before;
  addStock_(d);
  sheet_('재고수정').appendRow([new Date(), b.key, before, b.qty]); // 손으로 고친 재고도 기록으로 남긴다
  return { ok: true };
}

function setSetting_(key, value) {
  var sh = sheet_('설정'), rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === key) { sh.getRange(i + 1, 2).setValue(value); return; }
  }
  sh.appendRow([key, value]);
}

function saveSettings_(b) {
  var w = []; // [key, value] — 전부 검증한 뒤에만 쓴다
  if (b.prices !== undefined) {
    if (!b.prices || typeof b.prices !== 'object') return badInput_();
    for (var k in b.prices) {
      if (KEYS.indexOf(k) < 0 || !isInt_(b.prices[k], 0, 1e8)) return badInput_('가격을 확인해 주세요.');
      w.push(['price_' + k, b.prices[k]]);
    }
  }
  if (b.slots !== undefined) {
    if (!Array.isArray(b.slots) || !b.slots.every(function (s) {
      return s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) && isInt_(s.cap, 0, 99);
    })) return badInput_('시간대를 확인해 주세요.');
    w.push(['slots', b.slots.map(function (s) { return s.time + '|' + s.cap; }).join(',')]);
  }
  if (b.selling !== undefined) {
    if (typeof b.selling !== 'boolean') return badInput_();
    w.push(['selling', b.selling]);
  }
  if (b.minDirect !== undefined) {
    if (!isInt_(b.minDirect, 1, 9999)) return badInput_();
    w.push(['minDirect', b.minDirect]);
  }
  if (b.deadlineHour !== undefined) {
    if (!isInt_(b.deadlineHour, 0, 23)) return badInput_();
    w.push(['deadlineHour', b.deadlineHour]);
  }
  var bad = false;
  ['bank', 'account', 'holder', 'kakaopayLink'].forEach(function (k) {
    if (b[k] === undefined) return;
    var v = str_(b[k]);
    if (v.length > 100 || (k === 'kakaopayLink' && v && v.indexOf('https://') !== 0)) bad = true;
    w.push([k, noFormula_(v)]);
  });
  if (bad) return badInput_('입력을 확인해 주세요.');
  w.forEach(function (kv) { setSetting_(kv[0], kv[1]); });
  return { ok: true };
}

function stats_(b) {
  if (b.unit !== 'day' && b.unit !== 'week' && b.unit !== 'month') return badInput_();
  return { ok: true, stats: aggregate(allOrders_(), allHarvests_(), b.unit) };
}

// 설정 화면용: 공개 config에 없는 정원·minDirect·deadlineHour를 포함해 돌려준다
function settings_() {
  var s = readSettings_();
  return { ok: true, prices: s.prices, slots: s.slots, selling: s.selling, minDirect: s.minDirect, deadlineHour: s.deadlineHour,
    bank: s.bank, account: s.account, holder: s.holder, kakaopayLink: s.kakaopayLink };
}

function registerPush_(b) {
  if (typeof b.fcmToken !== 'string' || !b.fcmToken || b.fcmToken.length > 4096) return badInput_();
  var props = PropertiesService.getScriptProperties();
  var list = [];
  try { list = JSON.parse(props.getProperty('FCM_TOKENS') || '[]'); } catch (e) { list = []; }
  if (list.indexOf(b.fcmToken) < 0) list.push(b.fcmToken);
  list = list.slice(-10); // 속성 값 크기 한계: 최근 10개만
  props.setProperty('FCM_TOKENS', JSON.stringify(list));
  return { ok: true };
}

// ---------- 사진 (드라이브 '딸기 주문 사진' 폴더, 손님 페이지 '농장 소식') ----------

var PHOTO_MAX = 20;
var PHOTO_MAX_B64 = 3000000; // 관리 앱이 1200px JPEG로 줄여 보낸다 (보통 0.3MB)

function photoUrl_(id) { return 'https://lh3.googleusercontent.com/d/' + id + '=w1200'; }

// [{id, caption, order, row}] 순서대로
function photoList_() {
  return sheet_('사진').getDataRange().getValues().map(function (r, i) {
    return { id: String(r[0]), caption: String(r[1] || ''), order: Number(r[2]) || 0, row: i + 1, url: photoUrl_(r[0]) };
  }).slice(1).filter(function (p) { return p.id; }).sort(function (a, c) { return a.order - c.order; });
}

function photoFolder_() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('PHOTO_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* 지워졌으면 새로 만든다 */ } }
  var f = DriveApp.createFolder('딸기 주문 사진');
  props.setProperty('PHOTO_FOLDER', f.getId());
  return f;
}

function photos_() {
  return { ok: true, max: PHOTO_MAX, photos: photoList_().map(function (p) { return { id: p.id, caption: p.caption, url: p.url }; }) };
}

function addPhoto_(b) {
  var caption = str_(b.caption);
  if (typeof b.data !== 'string' || !b.data || b.data.length > PHOTO_MAX_B64 || caption.length > 40) return badInput_('사진이나 설명을 확인해 주세요.');
  var list = photoList_();
  if (list.length >= PHOTO_MAX) return fail_('FULL', '사진은 ' + PHOTO_MAX + '장까지 올릴 수 있어요. 안 쓰는 사진을 지워 주세요.');
  var bytes;
  try { bytes = Utilities.base64Decode(b.data); } catch (e) { return badInput_('사진을 읽지 못했어요.'); }
  if (bytes[0] !== -1 || bytes[1] !== -40) return badInput_('JPEG 사진만 올릴 수 있어요.'); // FF D8
  var file = photoFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', 'berry-' + Date.now() + '.jpg'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); // 손님 페이지에 보이려면 공개 보기
  var order = list.length ? list[list.length - 1].order + 1 : 1;
  sheet_('사진').appendRow([file.getId(), noFormula_(caption), order, new Date()]);
  return { ok: true, id: file.getId() };
}

function deletePhoto_(b) {
  var p = photoList_().filter(function (x) { return x.id === String(b.id); })[0];
  if (!p) return fail_('NOT_FOUND', '사진을 찾을 수 없어요.');
  sheet_('사진').getRange(p.row, 1, 1, 4).setValues([['', '', '', '']]); // 내용만 지운 행은 읽을 때 건너뜀
  try { DriveApp.getFileById(p.id).setTrashed(true); } catch (e) { console.error(errText_(e)); } // 휴지통(30일 복구 가능)
  return { ok: true };
}

function movePhoto_(b) {
  var list = photoList_(), i = list.map(function (x) { return x.id; }).indexOf(String(b.id)), j = i + b.dir;
  if (i < 0) return fail_('NOT_FOUND', '사진을 찾을 수 없어요.');
  if ((b.dir !== -1 && b.dir !== 1) || j < 0 || j >= list.length) return badInput_();
  var t = list[i]; list[i] = list[j]; list[j] = t;
  var sh = sheet_('사진');
  list.forEach(function (p, k) { sh.getRange(p.row, 3).setValue(k + 1); });
  return { ok: true };
}

// 편집기에서 한 번 실행: 드라이브 권한을 허용하고 '딸기 주문 사진' 폴더를 만든다.
function authorizeDrive() { Logger.log('사진 폴더: ' + photoFolder_().getName()); }
