/**
 * 2강 AI 활용 사전 설문 · 응답 저장 (Google Apps Script 웹 앱)
 * script.new 로 만든 독립 프로젝트에 붙여넣고 (응답은 SPREADSHEET_ID 시트에 쌓임),
 * 웹 앱으로 배포(실행: 나, 액세스: 모든 사용자)한 /exec 주소를 index.html 의 ENDPOINT 에 넣는다.
 */

var SPREADSHEET_ID = '12Ey3ygYSkXxM6GExNhvFbZTqbBD-eVWbK-yMCxVkOoU'; // 구글 드라이브 '2강 사전설문 응답'
var SHEET_NAME = '응답';
var HEADERS = ['제출 시각', '이름', 'AI 경험', '휴대폰', '설치된 앱', '시간 많이 드는 일', '1강 고민', '해보고 싶은 것'];
var FIELDS = ['name', 'experience', 'phone', 'apps', 'tasks', 'concern', 'wish'];
var MAX_LEN = 500;

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (data.website) return json_({ ok: true }); // 스팸 봇이 숨은 칸을 채운 경우: 저장하지 않고 성공처럼 응답
    if (!data.experience || !data.phone || !data.tasks || !data.concern) return json_({ ok: false, error: '필수 문항이 비었어요.' });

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
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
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
