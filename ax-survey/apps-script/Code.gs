/**
 * AX 워크숍 사전 설문 · 응답 저장 (Google Apps Script 웹 앱, 시트에 붙은 스크립트)
 * 응답은 이 스크립트가 붙은 스프레드시트의 '응답' 시트에 쌓인다.
 * 웹 앱(실행: 나, 액세스: 모든 사용자)으로 배포한 /exec 주소를 ../index.html 의 ENDPOINT 에 넣는다.
 */

var SHEET_NAME = '응답';
var HEADERS = ['제출 시각', '이름', '담당 업무', '자주 만드는 결과물', '가장 힘든 단계', '최근 번거로웠던 일·걸린 시간',
  'AI 사용 경험', 'AI 써본 일·아쉬운 점', '걱정되는 점', '해보고 싶은 업무', '꼭 가져가고 싶은 것', '실습 준비', '개인정보 동의'];
var FIELDS = ['name', 'role', 'outputs', 'hardest', 'recent', 'aiExp', 'aiUse', 'worries', 'wants', 'takeaway', 'prep', 'consent'];
var REQUIRED = ['name', 'role', 'outputs', 'hardest', 'recent', 'aiExp', 'worries', 'wants', 'takeaway', 'consent'];
var MAX_LEN = 1000;

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (data.website) return json_({ ok: true }); // 스팸 봇이 숨은 칸을 채운 경우: 저장하지 않고 성공처럼 응답
    for (var i = 0; i < REQUIRED.length; i++) {
      if (!data[REQUIRED[i]]) return json_({ ok: false, error: '필수 문항이 비었어요.' });
    }
    var row = [new Date()].concat(FIELDS.map(function (k) { return clean_(data[k]); }));
    lock.waitLock(10000);
    sheet_().appendRow(row);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: '저장 중 오류가 났어요.' });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function doGet() {
  return json_({ ok: true, message: '설문 저장 주소가 정상 작동 중입니다.' });
}

// 길이 제한 + 수식으로 해석될 수 있는 첫 글자(= + - @) 무력화
function clean_(v) {
  var s = String(v == null ? '' : v).slice(0, MAX_LEN);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 배포 전 편집기에서 한 번 실행: 시트 만들기 + 권한 승인
function setup() {
  sheet_();
  Logger.log('준비 완료');
}
