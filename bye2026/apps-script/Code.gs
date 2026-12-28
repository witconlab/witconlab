// Bye 2026 회고 모임 · 답 저장. 구글 시트에 붙은 웹 앱(실행: 나, 액세스: 모든 사용자).
// 쓰기는 누구나, 읽기는 진행자 열쇠(시트 '설정' B1)가 있어야 한다. 한 사람 = 한 줄, 고치면 덮어쓴다.

var N = 6; // 질문 수

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action !== 'list') return json_({ ok: true });
  if (!isHost_(p.k)) return json_({ error: 'key' });
  var sh = sheet_(), n = sh.getLastRow();
  return json_({ rows: n < 2 ? [] : sh.getRange(2, 1, n - 1, 5 + N).getValues().map(function (r) {
    return { id: String(r[1]), name: raw_(r[2]), hide: String(r[3]).slice(1), a: r.slice(4, 4 + N).map(raw_), st: String(r[4 + N]).slice(1) };
  }) });
}

function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var id = String(b.id || ''), name = clip_(b.name, 12), hide = String(b.hide || '');
    if (!/^[a-z0-9]{12}$/.test(id)) return json_({ error: 'bad id' });
    if (!name) return json_({ error: 'no name' });
    if (!/^[01]{6}$/.test(hide)) return json_({ error: 'bad hide' });
    if (!Array.isArray(b.a) || b.a.length !== N) return json_({ error: 'bad answers' });
    var st = String(b.st || '');
    if (st.length > 1600 || !/^[-\d,;]*$/.test(st)) return json_({ error: 'bad stickers' });
    // hide 와 스티커 앞의 글자는 시트가 숫자나 날짜로 바꾸지 않게 한다.
    var row = [new Date(), id, safe_(name), 'h' + hide].concat(b.a.map(function (s) { return safe_(clip_(s, 80)); }), 's' + st);
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var sh = sheet_(), n = sh.getLastRow();
      var ids = n < 2 ? [] : sh.getRange(2, 2, n - 1, 1).getValues().map(function (r) { return String(r[0]); });
      var at = ids.indexOf(id);
      if (at < 0 && ids.length >= 60) return json_({ error: 'full' });
      sh.getRange(at < 0 ? n + 1 : at + 2, 1, 1, row.length).setValues([row]);
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ error: String(err) });
  }
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('답');
  if (!sh) {
    sh = ss.insertSheet('답');
    sh.getRange('B:K').setNumberFormat('@'); // '12/24' 같은 답이 날짜로 바뀌지 않게
    sh.appendRow(['시각', '참여자', '이름', '퀴즈 빼기', '좋은 사람', '일상의 낙', '그만둔 일', '이런 힘이', '고마운 말', '2026년은', '스티커']);
  }
  return sh;
}

function isHost_(k) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName('설정');
  if (!sh) {
    sh = ss.insertSheet('설정');
    sh.appendRow(['진행자 열쇠', 'k' + Utilities.getUuid().replace(/-/g, '').slice(0, 12)]);
  }
  var key = String(sh.getRange(1, 2).getValue()).trim();
  return !!key && String(k || '').trim() === key;
}

function clip_(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }
// '=' '+' '-' '@' 로 시작하는 글이 시트에서 수식으로 실행되지 않게 막는다.
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
function raw_(v) { v = String(v); return /^'[=+\-@]/.test(v) ? v.slice(1) : v; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
