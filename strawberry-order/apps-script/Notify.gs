// 손님 문자(솔라피 SMS/LMS)·관리자 푸시(FCM)·시간 트리거.
//
// 손님 문자 종류 (문구는 이 파일의 smsText_에 고정, 모두 "[딸기농원]"으로 시작; type은 보내지 않아 솔라피가 길이로 SMS/LMS를 고른다)
//   RECEIVED  주문 접수: 이름·주문내용·금액·입금계좌 (직거래면 배달 일시와 확정 조건 추가)
//   CONFIRMED 직거래 확정: 이름·배달 일시
//   CANCELED  직거래 취소: 이름·수요일 날짜
//   SHIPPED   발송: 이름·송장번호
//   REMIND    미입금 안내: 이름·금액·입금계좌
// 스크립트 속성: SOLAPI_KEY SOLAPI_SECRET SOLAPI_FROM, FCM_PROJECT_ID FCM_SA_JSON FCM_TOKENS

var ITEM_LABEL = { P15: '15구', P29: '29구', DL: '대과', DM: '중과', DS: '소과' };

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

// detail: 상태 코드와 짧은 오류만. 번호·문자 내용은 저장하지 않는다 (번호 모양은 가림)
function logNotify_(orderId, kind, ok, detail) {
  sheet_('알림로그').appendRow([new Date(), orderId, kind, ok, maskPii(detail).slice(0, 120)]);
}

function hex_(bytes) {
  return bytes.map(function (b) { return ((b + 256) % 256 < 16 ? '0' : '') + ((b + 256) % 256).toString(16); }).join('');
}

function solapiAuth_(key, secret, date, salt) {
  var sig = hex_(Utilities.computeHmacSha256Signature(date + salt, secret));
  return 'HMAC-SHA256 apiKey=' + key + ', date=' + date + ', salt=' + salt + ', signature=' + sig;
}

// 문자 1건. 실패해도 던지지 않고 false, 결과는 알림로그에 남긴다.
function sendSms_(orderId, kind, phone, text) {
  try {
    var key = prop_('SOLAPI_KEY'), secret = prop_('SOLAPI_SECRET'), from = prop_('SOLAPI_FROM');
    if (!key || !secret || !from) { logNotify_(orderId, kind, false, 'NOT_CONFIGURED'); return false; }
    var date = new Date().toISOString(), salt = Utilities.getUuid().replace(/-/g, '');
    var res = UrlFetchApp.fetch('https://api.solapi.com/messages/v4/send', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: solapiAuth_(key, secret, date, salt) },
      payload: JSON.stringify({ message: { to: String(phone).replace(/\D/g, ''), from: from, text: text } })
    });
    var code = res.getResponseCode(), ok = code >= 200 && code < 300;
    logNotify_(orderId, kind, ok, ok ? 'OK' : code + ' ' + maskPii(res.getContentText()).slice(0, 80)); // 문자 내용·번호는 남기지 않는다
    return ok;
  } catch (err) {
    try { logNotify_(orderId, kind, false, 'ERR ' + errText_(err)); } catch (e2) { console.error(errText_(e2)); }
    return false;
  }
}

// ---------- FCM 푸시 ----------

function b64url_(x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); }

function fcmAccessToken_(sa) {
  var cache = CacheService.getScriptCache(), hit = cache.get('FCM_AT');
  if (hit) return hit;
  var iat = Math.floor(Date.now() / 1000);
  var input = b64url_(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64url_(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: iat, exp: iat + 3600 }));
  var jwt = input + '.' + b64url_(Utilities.computeRsaSha256Signature(input, sa.private_key));
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }
  });
  var t = JSON.parse(res.getContentText()).access_token;
  if (!t) throw new Error('FCM_TOKEN ' + res.getResponseCode());
  cache.put('FCM_AT', t, 3000); // 50분
  return t;
}

function pushOwner_(title, body, link) {
  try {
    var pid = prop_('FCM_PROJECT_ID'), saJson = prop_('FCM_SA_JSON');
    var tokens = JSON.parse(prop_('FCM_TOKENS') || '[]');
    if (!pid || !saJson || !tokens.length) { console.log('push skipped'); return; }
    var at = fcmAccessToken_(JSON.parse(saJson)), dead = [];
    tokens.forEach(function (tk) {
      try {
        var msg = { token: tk, notification: { title: title, body: body } };
        if (link) msg.webpush = { fcm_options: { link: link } };
        var res = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + pid + '/messages:send', {
          method: 'post', contentType: 'application/json', muteHttpExceptions: true,
          headers: { Authorization: 'Bearer ' + at }, payload: JSON.stringify({ message: msg })
        });
        if (res.getResponseCode() === 404 || /UNREGISTERED/.test(res.getContentText())) dead.push(tk);
      } catch (e) { console.error(errText_(e)); }
    });
    if (dead.length) {
      var left = tokens.filter(function (t) { return dead.indexOf(t) < 0; });
      PropertiesService.getScriptProperties().setProperty('FCM_TOKENS', JSON.stringify(left));
    }
  } catch (err) { console.error(errText_(err)); }
}

// ---------- 손님 알림 ----------

function account_(s) { return [s.bank, s.account, s.holder].filter(String).join(' '); }

function itemsText_(items) {
  return items.map(function (it) {
    return ITEM_LABEL[it.key] + ' ' + it.qty + (it.key === 'P15' || it.key === 'P29' ? '박스' : 'kg');
  }).join(', ');
}

// '2026-12-09' -> '12월 9일 (수)'
function wedText_(ymd) {
  var p = String(ymd).split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  return (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 (' + '일월화수목금토'.charAt(d.getUTCDay()) + ')';
}

function smsText_(o, kind, s) {
  var P = '[딸기농원] ', when = wedText_(o.wed) + ' ' + o.slot;
  if (kind === 'RECEIVED') {
    var t = P + o.name + '님, 주문이 접수됐어요.\n주문내용: ' + itemsText_(o.items) + '\n금액: ' + o.total + '원\n입금계좌: ' + account_(s) +
      '\n입금자명은 주문자 이름으로 해 주세요.';
    if (o.type === '직거래') t += '\n배달: ' + when + '\n' + (wedConfirmed_(s, o.wed) ? '이번 주 수요일 직거래는 배달이 확정됐어요.' :
      '이번 주 수요일 주문이 ' + s.minDirect + '건 이상 모이면 배달이 확정되고 문자로 알려드려요.');
    return t;
  }
  if (kind === 'CONFIRMED') return P + o.name + '님, ' + when + ' 직거래 배달이 확정됐어요.';
  if (kind === 'CANCELED') {
    return P + o.name + '님, 이번 주 수요일(' + wedText_(o.wed).replace(/ \(.\)$/, '') + ') 직거래가 최소 주문 수에 못 미쳐 취소됐어요. 입금하셨다면 환불해 드릴게요.';
  }
  if (kind === 'SHIPPED') return P + o.name + '님, 딸기를 보냈어요. 송장번호 ' + o.tracking;
  return P + o.name + '님, 주문하신 딸기 ' + o.total + '원 입금이 아직 확인되지 않았어요. ' + account_(s); // REMIND
}

function notifyOrder_(o, kind) {
  return sendSms_(o.id, kind, o.phone, smsText_(o, kind, readSettings_()));
}

function notifyNewOrder_(id) {
  var f = findOrder_(id);
  if (!f) return;
  try { notifyOrder_(f.o, 'RECEIVED'); } catch (e) { console.error(errText_(e)); } // 실패해도 푸시·확정 단계는 계속
  pushOwner_('새 주문', f.o.name + ' ' + f.o.total + '원 (' + f.o.type + ')');
  if (f.o.type !== '직거래') return;
  // 상태가 중복 방지 장치: 접수 -> 확정으로 바꾼 주문에만 CONFIRMED를 보낸다
  var s = readSettings_();
  var ids = locked_(function () {
    var live = ordersFor_(f.o.wed).filter(function (o) { return o.type === '직거래' && o.status !== '취소'; });
    if (live.length < s.minDirect) return [];
    var out = [];
    live.forEach(function (o) {
      if (o.status !== '접수') return;
      var g = findOrder_(o.id);
      g.sh.getRange(g.row, 11).setValue('확정');
      out.push(o.id);
    });
    return out;
  });
  ids.forEach(function (oid) {
    try { notifyOrder_(findOrder_(oid).o, 'CONFIRMED'); } catch (e) { console.error(errText_(e)); }
  });
}

function notifyShipped_(id) {
  var f = findOrder_(id);
  if (f) notifyOrder_(f.o, 'SHIPPED');
}

// ---------- 시간 트리거 ----------

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'hourlyJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('hourlyJob').timeBased().everyHours(1).create();
}

function hourlyJob() {
  var s = readSettings_(), now = new Date(), sn = seoul_(now), dow = sn.getUTCDay();

  // 1) 화요일 마감 후 수요일(목요일 0시 전까지)에 직거래가 minDirect 미만이면 전원 취소
  var wed = null;
  if (dow === 2 && sn.getUTCHours() >= s.deadlineHour) wed = ymd_(new Date(sn.getTime() + 86400000));
  else if (dow === 3) wed = ymd_(sn);
  if (wed) {
    var warn = '';
    var canceled = locked_(function () {
      var live = ordersFor_(wed).filter(function (o) { return o.type === '직거래' && o.status !== '취소'; });
      if (!live.length || live.length >= s.minDirect) return [];
      if (live.some(function (o) { return o.status === '확정'; })) { // 이미 확정된 수요일은 자동 취소하지 않고 사장님에게 한 번만 알린다
        var wk = 'WARNED_' + wed;
        if (!prop_(wk)) {
          PropertiesService.getScriptProperties().setProperty(wk, '1');
          warn = '수요일 직거래 ' + live.length + '건 — 확정 후 최소 건수 아래로 줄었어요';
        }
        return [];
      }
      live.forEach(function (o) {
        var g = findOrder_(o.id), d = {};
        g.sh.getRange(g.row, 11).setValue('취소');
        o.items.forEach(function (it) { d[it.key] = (d[it.key] || 0) + it.qty; });
        addStock_(d);
      });
      return live;
    });
    canceled.forEach(function (o) { try { notifyOrder_(o, 'CANCELED'); } catch (e) { console.error(errText_(e)); } });
    // 푸시 실패가 뒤 단계(리마인드·보관 삭제)를 막지 않게
    try { if (warn) pushOwner_('직거래 확인 필요', warn); } catch (e) { console.error(errText_(e)); }
    try { if (canceled.length) pushOwner_('이번 주 직거래 취소', '이번 주 직거래 취소 (' + canceled.length + '건)'); } catch (e) { console.error(errText_(e)); }
  }

  // 2) 미입금 리마인드 1회 (remindedAt을 잠금 안에서 먼저 채운다)
  var due = locked_(function () {
    var out = [];
    allOrders_().forEach(function (o) {
      if (o.status === '취소' || o.paid || o.remindedAt !== '' || o.createdAt.getTime() + s.remindHours * 3600000 > now.getTime()) return;
      var g = findOrder_(o.id);
      g.sh.getRange(g.row, 15).setValue(now);
      out.push(o);
    });
    return out;
  });
  due.forEach(function (o) { try { notifyOrder_(o, 'REMIND'); } catch (e) { console.error(errText_(e)); } });

  // 3) 보관 기간이 지난 주문은 이름·연락처·주소만 비운다
  locked_(function () {
    var cut = now.getTime() - s.retainDays * 86400000;
    allOrders_().forEach(function (o) {
      if (o.createdAt.getTime() >= cut || (!o.name && !o.phone && !o.address)) return;
      var g = findOrder_(o.id);
      g.sh.getRange(g.row, 4, 1, 3).setValues([['', '', '']]);
    });
  });

  // 4) 아침 9시에 하루 한 번: 입금 후 shipWarnDays일이 지나도 송장이 없는 택배를 동생에게 푸시
  if (sn.getUTCHours() === 9) {
    var wk9 = 'SHIPWARN_' + ymd_(sn);
    if (!prop_(wk9)) {
      PropertiesService.getScriptProperties().setProperty(wk9, '1');
      var late = lateShipments_(allOrders_(), now, s.shipWarnDays);
      try {
        if (late.length) pushOwner_('송장 미입력 ' + late.length + '건',
          late.slice(0, 5).map(function (o) { return o.name || '(이름 없음)'; }).join(', ') + (late.length > 5 ? ' 외' : '') +
          ' — 입금 후 ' + s.shipWarnDays + '일 지났어요');
      } catch (e) { console.error(errText_(e)); }
    }
  }
}

// 입금 확인 후 days일이 지나도 송장이 없는 택배 주문 (취소·발송 제외)
function lateShipments_(orders, now, days) {
  return orders.filter(function (o) {
    if (o.type !== '택배' || !o.paid || o.status === '취소' || String(o.tracking || '').trim()) return false;
    var p = isDate_(o.paidAt) ? o.paidAt : new Date(o.paidAt);
    return !isNaN(p.getTime()) && p.getTime() + days * 86400000 <= now.getTime();
  });
}

// 편집기에서 실행: 알림을 켠 폰으로 시험 푸시를 보낸다
function testPush() {
  var n = JSON.parse(prop_('FCM_TOKENS') || '[]').length;
  if (!prop_('FCM_PROJECT_ID') || !prop_('FCM_SA_JSON')) return console.log('FCM_PROJECT_ID / FCM_SA_JSON 스크립트 속성을 먼저 넣어 주세요');
  if (!n) return console.log('알림을 켠 폰이 없어요. 관리 앱에서 [🔔 알림 받기]를 먼저 눌러 주세요');
  pushOwner_('딸기 주문 알림 시험', '이 알림이 보이면 설정 완료예요 🍓');
  console.log('폰 ' + n + '대에 보냈어요');
}
