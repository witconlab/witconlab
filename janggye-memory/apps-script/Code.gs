// 장계 기억곳간지기 1회차 · 참여자 기입 저장. 새 구글 시트에 붙은 웹 앱(실행: 나, 액세스: 모든 사용자).
// 쓰기는 누구나, 읽기(이름·사인 포함)는 진행자 열쇠가 있어야 한다. 열쇠는 시트 '설정' 탭 B1.
// 고칠 때마다 한 줄씩 쌓이고(지우지 않음), 읽을 때는 그날(한국 날짜)의 마지막 값만 준다.

var KINDS = { join: 1, word: 1, sign: 1, song: 1, date: 1, piece: 1, why: 1, next: 1, 'do': 1 };
var HEAD = ['시각', '참여자', '종류', '번호', '이름', '마을', '구분', '내용'];

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'now') return json_({ step: CacheService.getScriptCache().get('step') || '' });
  if (p.action === 'list') {
    if (!isHost_(p.k)) return json_({ error: 'key' });
    var ver = CacheService.getScriptCache().get('ver') || bump_(); // 시트를 읽기 전에 본 판 번호라, 사이에 온 글은 다음번에 온다
    if (p.v === ver) return json_({ same: 1, ver: ver });
    return json_({ ver: ver, rows: latest_(/^\d{4}-\d\d-\d\d$/.test(p.d || '') ? p.d : day_(new Date())) });
  }
  return json_({ ok: true });
}

function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var kind = String(b.kind || '');
    if (kind === 'step') {
      if (!isHost_(b.k)) return json_({ error: 'key' });
      var step = String(b.v || '');
      if (step && !KINDS[step]) return json_({ error: 'bad step' });
      CacheService.getScriptCache().put('step', step, 21600);
      return json_({ ok: true });
    }
    var id = String(b.id || ''), n = Number(b.n || 0), tag = clip_(b.tag, 10), v = clip_(b.v, kind === 'sign' ? 9000 : 120);
    if (!/^[a-z0-9]{8,20}$/.test(id)) return json_({ error: 'bad id' });
    if (!(n >= 0 && n < 30 && n % 1 === 0)) return json_({ error: 'bad n' });
    if (kind === 'hide') {
      if (!isHost_(b.k)) return json_({ error: 'key' });
      if (!KINDS[tag]) return json_({ error: 'bad kind' });
    } else {
      if (!KINDS[kind]) return json_({ error: 'bad kind' });
      if (!clip_(b.name, 20)) return json_({ error: 'no name' });
      if (kind === 'sign' && !/^[\d ,;]+$/.test(v)) return json_({ error: 'bad sign' });
      if (kind !== 'join' && !v) return json_({ error: 'empty' });
    }
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      sheet_('기입', HEAD).appendRow([new Date(), id, kind, n, safe_(clip_(b.name, 20)), safe_(clip_(b.village, 20)), safe_(tag), kind === 'sign' ? 's' + v : safe_(v)]);
      SpreadsheetApp.flush();
      bump_();
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ error: String(err) });
  }
}

function latest_(d) {
  var sh = sheet_('기입', HEAD), n = sh.getLastRow(), last = {}, hid = {};
  if (n < 2) return [];
  sh.getRange(2, 1, n - 1, 8).getValues().forEach(function (r, i) {
    if (day_(new Date(r[0])) !== d) return;
    var kind = String(r[2]);
    if (kind === 'hide') { hid[r[1] + '|' + r[6] + '|' + r[3]] = i; return; }
    var v = kind === 'sign' ? String(r[7]).slice(1) : raw_(r[7]);
    last[r[1] + '|' + kind + '|' + r[3]] = { i: i, id: String(r[1]), kind: kind, n: Number(r[3]), name: raw_(r[4]), village: raw_(r[5]), tag: raw_(r[6]), v: v };
  });
  return Object.keys(last).filter(function (k) { return !(hid[k] > last[k].i); }).map(function (k) { return last[k]; });
}

function bump_() { var v = String(Date.now()) + Math.random().toString(36).slice(2, 6); CacheService.getScriptCache().put('ver', v, 21600); return v; }

function isHost_(k) {
  var c = CacheService.getScriptCache(), key = c.get('key'); // 시트에서 열쇠를 바꾸면 5분 안에 적용된다
  if (key && String(k || '').trim() === key) return true;
  // 열쇠가 숫자로만 나와도 시트가 바꾸지 못하게 앞에 k 를 붙인다.
  var sh = sheet_('설정', ['진행자 열쇠', 'k' + Utilities.getUuid().replace(/-/g, '').slice(0, 10)]);
  key = String(sh.getRange(1, 2).getValue());
  c.put('key', key, 300);
  return !!k && String(k).trim() === key;
}

function sheet_(name, head) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange('E:H').setNumberFormat('@'); // '12/24' 같은 글이 날짜로 바뀌지 않게
    sh.appendRow(head);
  }
  return sh;
}

function day_(t) { return Utilities.formatDate(t, 'Asia/Seoul', 'yyyy-MM-dd'); }
function clip_(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }
// '=' '+' '-' '@' 로 시작하는 글이 시트에서 수식으로 실행되지 않게 막는다.
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
function raw_(v) { v = String(v); return /^'[=+\-@]/.test(v) ? v.slice(1) : v; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
