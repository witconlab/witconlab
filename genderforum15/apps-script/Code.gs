/**
 * 광주젠더포럼 제15회 참여 신청 백엔드 (Google Apps Script 웹 앱) — SIGNAL 사전신청과 같은 방식
 * 1) setup 실행 → 내 드라이브에 '광주젠더포럼15회_참여신청' 시트가 생김
 * 2) 배포 → 웹 앱 (실행: 나, 액세스: 모든 사용자) → 나온 …/exec 주소를 ../index.html 의 API_URL 에 넣기
 * 같은 휴대폰 번호로 다시 신청하면 그 줄을 새 내용으로 바꿈(마지막 신청서 기준).
 */
var MEMBERS = ['회원', '비회원'];
var KINDS = ['일반 참석', '내빈·관계기관'];
var MEALS = ['식사함', '식사 안 함'];
var GROUPS = ['가족돌봄', '기후정의', '문화다양성', '성주류화', '여성인권', '여성일자리', '여성친화', 'NGO', '해당 없음'];
var HEAD = ['신청시각', '성함', '소속', '휴대폰', '회원 여부', '참석 구분', '소속 분과', '식사 여부', '토크쇼 사전 질문', '필요한 도움', '사진 동의'];

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEET_ID')) { Logger.log('이미 설치됨: ' + SpreadsheetApp.openById(props.getProperty('SHEET_ID')).getUrl()); return; }
  var ss = SpreadsheetApp.create('광주젠더포럼15회_참여신청');
  var sh = ss.getSheets()[0].setName('신청');
  sh.appendRow(HEAD); sh.setFrozenRows(1); sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
  sh.getRange('D:D').setNumberFormat('@'); // 0으로 시작하는 번호가 숫자로 바뀌지 않게
  props.setProperty('SHEET_ID', ss.getId());
  Logger.log('설치 완료 · 신청 명단 시트: ' + ss.getUrl());
}

function doPost(e) {
  var res;
  try {
    var b = JSON.parse(e.postData.contents);
    if (b.action !== 'apply') throw new Error('알 수 없는 요청이에요.');
    var lock = LockService.getScriptLock(); lock.waitLock(15000);
    try { res = apply_(b.application); } finally { lock.releaseLock(); }
  } catch (err) {
    res = { ok: false, message: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function str_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
// 시트 수식 주입 막기: =, +, -, @ 로 시작하는 글은 글자로 넣는다
function cell_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

// 화면(rules.js)과 같은 규칙
function apply_(a) {
  a = a || {};
  var name = str_(a.name, 20), org = str_(a.org, 40);
  var phone = str_(a.phone, 13), kind = str_(a.kind, 20), group = str_(a.group, 20);
  var member = str_(a.member, 10), meal = str_(a.meal, 10);
  if (!name) throw new Error('성함을 적어 주세요.');
  if (!org) throw new Error('소속을 적어 주세요.');
  if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(phone)) throw new Error('휴대폰 번호를 확인해 주세요.');
  if (MEMBERS.indexOf(member) < 0) throw new Error('젠더포럼 회원 여부를 골라 주세요.');
  if (KINDS.indexOf(kind) < 0) throw new Error('참석 구분을 골라 주세요.');
  if (GROUPS.indexOf(group) < 0) throw new Error('소속 분과를 골라 주세요.');
  if (MEALS.indexOf(meal) < 0) throw new Error('식사 여부를 골라 주세요.');
  if (a.agreePrivacy !== true) throw new Error('개인정보 수집·이용에 동의해 주세요.');
  phone = phone.replace(/\D/g, '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');

  var row = [new Date(), cell_(name), cell_(org), phone, member, kind, group, meal,
    cell_(str_(a.question, 300)), cell_(str_(a.help, 200)), a.agreePhoto === true ? 'O' : ''];
  var sh = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')).getSheetByName('신청');
  var n = sh.getLastRow() - 1;
  var phones = n > 0 ? sh.getRange(2, 4, n, 1).getDisplayValues() : [];
  for (var i = 0; i < phones.length; i++) {
    if (phones[i][0] === phone) { sh.getRange(i + 2, 1, 1, row.length).setValues([row]); return { ok: true, updated: true }; }
  }
  sh.appendRow(row);
  return { ok: true, updated: false };
}
