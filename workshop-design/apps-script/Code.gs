// 워크숍 설계실습 · 팀별 설계판 저장 백엔드
// 새 구글 스프레드시트 > 확장 프로그램 > Apps Script 에 이 파일을 붙여 넣고
// 배포 > 새 배포 > 웹 앱 (실행: 나, 액세스: 모든 사용자) 로 배포한 뒤, 주소를 ../config.js 에 넣습니다.
// 칸 하나를 고칠 때마다 한 줄씩 쌓이고(지우지 않음), 불러올 때는 날짜·칸마다 가장 마지막 값만 돌려줍니다.

var SHEET = 'boards';

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'list') return json_({ rows: latest_(p.c) });
  return json_({ ok: true });
}

function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var c = String(b.c || ''), t = String(b.t || ''), f = String(b.f || '');
    if (!/^[1-4]$/.test(c)) return json_({ error: 'bad case' });
    if (!/^([1-9]|1[0-2])$/.test(t)) return json_({ error: 'bad team' });
    if (!/^[a-z0-9_]{1,12}$/.test(f)) return json_({ error: 'bad field' });
    var v = String(b.v == null ? '' : b.v).slice(0, 3000);
    var lock = LockService.getScriptLock();
    lock.waitLock(5000);
    try {
      sheet_().appendRow([new Date(), c, t, f, safe_(v), String(b.id || '').slice(0, 40)]);
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ error: String(err) });
  }
}

// 날짜(회차)·사례(c)·팀·칸마다 마지막 값만. 다른 날 쓴 것은 덮어쓰지 않고 따로 남습니다.
function latest_(c) {
  var sh = sheet_(), n = sh.getLastRow();
  if (n < 2) return [];
  var last = {};
  sh.getRange(2, 1, n - 1, 5).getValues().forEach(function (r) {
    if (c && String(r[1]) !== String(c)) return;
    var v = String(r[4]);
    if (v.charAt(0) === "'" && /^'[=+\-@]/.test(v)) v = v.slice(1);
    var d = Utilities.formatDate(new Date(r[0]), 'Asia/Seoul', 'yyyy-MM-dd');
    last[d + '|' + r[1] + '|' + r[2] + '|' + r[3]] = { t: +new Date(r[0]), d: d, c: String(r[1]), team: String(r[2]), f: String(r[3]), v: v };
  });
  return Object.keys(last).map(function (k) { return last[k]; });
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(['시각', '사례', '팀', '칸', '내용', '기기']);
  }
  return sh;
}

// '=' '+' '-' '@' 로 시작하는 글이 시트에서 수식으로 실행되지 않게 막습니다.
function safe_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
