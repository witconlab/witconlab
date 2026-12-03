// 알림톡(솔라피)·관리자 푸시(FCM)·시간 트리거.
//
// 알림톡 템플릿 변수 (Script Properties TPL_<종류>에 솔라피 템플릿 ID를 넣는다)
//   RECEIVED  (주문 접수) #{이름} #{주문내용} #{금액} #{계좌}  (+ 직거래면 #{수요일} #{시간})
//   CONFIRMED (직거래 확정) #{이름} #{수요일} #{시간}
//   CANCELED  (직거래 취소) #{이름} #{수요일}
//   SHIPPED   (발송) #{이름} #{송장번호}
//   REMIND    (미입금 안내) #{이름} #{금액} #{계좌}
// 그 밖의 스크립트 속성: SOLAPI_KEY SOLAPI_SECRET SOLAPI_FROM SOLAPI_PFID FCM_PROJECT_ID FCM_SA_JSON FCM_TOKENS

var ITEM_LABEL = { P15: '15구', P29: '29구', DL: '대과', DM: '중과', DS: '소과' };

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

function logNotify_(orderId, kind, ok, detail) {
  sheet_('알림로그').appendRow([new Date(), orderId, kind, ok, String(detail).slice(0, 300)]);
}

function hex_(bytes) {
  return bytes.map(function (b) { return ((b + 256) % 256 < 16 ? '0' : '') + ((b + 256) % 256).toString(16); }).join('');
}

function solapiAuth_(key, secret, date, salt) {
  var sig = hex_(Utilities.computeHmacSha256Signature(date + salt, secret));
  return 'HMAC-SHA256 apiKey=' + key + ', date=' + date + ', salt=' + salt + ', signature=' + sig;
}

// 알림톡 1건. 실패해도 던지지 않고 false, 결과는 알림로그에 남긴다.
function sendAlimtalk_(orderId, kind, phone, vars) {
  try {
    var key = prop_('SOLAPI_KEY'), secret = prop_('SOLAPI_SECRET'), from = prop_('SOLAPI_FROM'),
      pf = prop_('SOLAPI_PFID'), tpl = prop_('TPL_' + kind);
    if (!key || !secret || !from || !pf || !tpl) { logNotify_(orderId, kind, false, 'NOT_CONFIGURED'); return false; }
    var date = new Date().toISOString(), salt = Utilities.getUuid().replace(/-/g, '');
    var res = UrlFetchApp.fetch('https://api.solapi.com/messages/v4/send', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: solapiAuth_(key, secret, date, salt) },
      payload: JSON.stringify({ message: { to: String(phone).replace(/\D/g, ''), from: from,
        kakaoOptions: { pfId: pf, templateId: tpl, variables: vars } } })
    });
    var code = res.getResponseCode(), ok = code >= 200 && code < 300;
    logNotify_(orderId, kind, ok, ok ? 'OK' : code + ' ' + res.getContentText());
    return ok;
  } catch (err) {
    try { logNotify_(orderId, kind, false, 'ERR ' + err); } catch (e2) { console.error(e2); }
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
      } catch (e) { console.error(e); }
    });
    if (dead.length) {
      var left = tokens.filter(function (t) { return dead.indexOf(t) < 0; });
      PropertiesService.getScriptProperties().setProperty('FCM_TOKENS', JSON.stringify(left));
    }
  } catch (err) { console.error(err); }
}

// ---------- 손님 알림 ----------

function account_(s) { return [s.bank, s.account, s.holder].filter(String).join(' '); }

function itemsText_(items) {
  return items.map(function (it) {
    return ITEM_LABEL[it.key] + ' ' + it.qty + (it.key === 'P15' || it.key === 'P29' ? '박스' : 'kg');
  }).join(', ');
}

function wedText_(ymd) { return ymd; }

function notifyOrder_(o, kind) {
  var s = readSettings_(), v = { '#{이름}': o.name };
  if (kind === 'RECEIVED') {
    v['#{주문내용}'] = itemsText_(o.items); v['#{금액}'] = String(o.total); v['#{계좌}'] = account_(s);
  }
  if (kind === 'REMIND') { v['#{금액}'] = String(o.total); v['#{계좌}'] = account_(s); }
  if (kind === 'SHIPPED') v['#{송장번호}'] = String(o.tracking);
  if ((kind === 'RECEIVED' && o.type === '직거래') || kind === 'CONFIRMED') { v['#{수요일}'] = wedText_(o.wed); v['#{시간}'] = o.slot; }
  if (kind === 'CANCELED') v['#{수요일}'] = wedText_(o.wed);
  return sendAlimtalk_(o.id, kind, o.phone, v);
}

function notifyNewOrder_(id) {
  var f = findOrder_(id);
  if (!f) return;
  try { notifyOrder_(f.o, 'RECEIVED'); } catch (e) { console.error(e); } // 실패해도 푸시·확정 단계는 계속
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
    try { notifyOrder_(findOrder_(oid).o, 'CONFIRMED'); } catch (e) { console.error(e); }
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
    var canceled = locked_(function () {
      var live = ordersFor_(wed).filter(function (o) { return o.type === '직거래' && o.status !== '취소'; });
      if (!live.length || live.length >= s.minDirect) return [];
      live.forEach(function (o) {
        var g = findOrder_(o.id), d = {};
        g.sh.getRange(g.row, 11).setValue('취소');
        o.items.forEach(function (it) { d[it.key] = (d[it.key] || 0) + it.qty; });
        addStock_(d);
      });
      return live;
    });
    canceled.forEach(function (o) { try { notifyOrder_(o, 'CANCELED'); } catch (e) { console.error(e); } });
    if (canceled.length) pushOwner_('이번 주 직거래 취소', '이번 주 직거래 취소 (' + canceled.length + '건)');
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
  due.forEach(function (o) { try { notifyOrder_(o, 'REMIND'); } catch (e) { console.error(e); } });

  // 3) 보관 기간이 지난 주문은 이름·연락처·주소만 비운다
  locked_(function () {
    var cut = now.getTime() - s.retainDays * 86400000;
    allOrders_().forEach(function (o) {
      if (o.createdAt.getTime() >= cut || (!o.name && !o.phone && !o.address)) return;
      var g = findOrder_(o.id);
      g.sh.getRange(g.row, 4, 1, 3).setValues([['', '', '']]);
    });
  });
}
