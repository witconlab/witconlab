// 송정다누리 마을 디자인단 워크숍 · 참여자 응답 저장 백엔드
// 새 Google 스프레드시트 > 확장 프로그램 > Apps Script 에 붙여 넣고 웹 앱으로 배포합니다. (SETUP.md 참고)

var SHEET = 'responses';
// 응답이 쌓이는 스프레드시트: 송정다누리 워크숍 응답 (2026.12.3)
var SPREADSHEET_ID = '1NHOIMbMa9PenJ5hMhK5mAGQiyZVEX1ePi0w1MrfTdCE';
var QUESTIONS = { pj: 1, q1: 1, q2: 1, q3: 1, vote: 1 };
var VOTES = { A: 1, B: 1, C: 1 };

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'list') return json_({ rows: list_() });
  return json_({ ok: true });
}

function doPost(e) {
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!QUESTIONS[b.q]) return json_({ error: 'bad q' });
    var text = String(b.text || '').trim().slice(0, 1000);
    var name = String(b.name || '').trim().slice(0, 20);
    var id = String(b.id || '').slice(0, 40);
    if (!text) return json_({ error: 'empty' });
    if (b.q === 'vote' && !VOTES[text]) return json_({ error: 'bad vote' });
    var lock = LockService.getScriptLock();
    lock.waitLock(5000);
    try {
      sheet_().appendRow([new Date(), b.q, safe_(name), safe_(text), safe_(id)]);
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ error: String(err) });
  }
}

function list_() {
  var sh = sheet_();
  var n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 5).getValues().map(function (r) {
    return { t: +new Date(r[0]), q: r[1], name: String(r[2]), text: String(r[3]), id: String(r[4]) };
  });
}

function sheet_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(['시각', '질문', '이름', '내용', '기기']);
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
