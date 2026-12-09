/**
 * SIGNAL 백엔드 (Google Apps Script 웹 앱)
 * 저장: 스크립트 속성 SHEET_ID의 스프레드시트 (profiles, signals 시트)
 * 관리자 비밀번호: 스크립트 속성 ADMIN_PASSWORD (결과 공개·초기화에만 필요)
 */

var BOOTHS = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'];
var ORGS = BOOTHS.concat(['other', 'public']); // public: 공동체 없이 개인으로 온 참여자
var KINDS = ['curious', 'learn', 'together', 'share'];
var CACHE_SEC = 5; // 60명이 동시에 새로고침해도 시트를 매번 읽지 않게

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEET_ID')) { Logger.log('이미 설치됨: ' + props.getProperty('SHEET_ID')); return; }
  var ss = SpreadsheetApp.create('SIGNAL 행사 데이터');
  ss.getSheets()[0].setName('profiles').appendRow(['id', 'name', 'org', 'group', 'give', 'take', 'updatedAt', 'aff', 'giveNote', 'takeNote']);
  ss.insertSheet('signals').appendRow(['from', 'to', 'kind', 'msg', 'at']);
  props.setProperty('SHEET_ID', ss.getId());
  props.setProperty('REVEALED', '0');
  Logger.log('설치 완료 · 스프레드시트: ' + ss.getUrl());
}

function doPost(e) {
  var res;
  try {
    var body = JSON.parse(e.postData.contents);
    res = route_(body);
  } catch (err) {
    res = { ok: false, message: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function route_(b) {
  switch (b.action) {
    case 'state': return state_();
    case 'join': return withLock_(function () { return join_(b.profile); });
    case 'signal': return withLock_(function () { return signal_(b.signal, false); });
    case 'unsignal': return withLock_(function () { return signal_(b.signal, true); });
    case 'apply': return withLock_(function () { return apply_(b.application); });
    case 'taste': return withLock_(function () { return taste_(b.taste); });
    case 'reveal': admin_(b.password); PropertiesService.getScriptProperties().setProperty('REVEALED', b.on ? '1' : '0'); clear_(); return { ok: true };
    case 'reset': admin_(b.password); return withLock_(reset_);
    default: return { ok: false, message: '알 수 없는 요청' };
  }
}

function sheet_(name) {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')).getSheetByName(name);
}
function rows_(name) {
  var v = sheet_(name).getDataRange().getValues();
  return v.slice(1);
}
function clear_() { CacheService.getScriptCache().remove('state'); }
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { var r = fn(); clear_(); return r; } finally { lock.releaseLock(); }
}
function admin_(pw) {
  var real = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!real || pw !== real) throw new Error('관리자 비밀번호가 맞지 않아요.');
}
function str_(v, max) { return String(v == null ? '' : v).slice(0, max); }
function list_(v) { return (Array.isArray(v) ? v : []).slice(0, 8).map(function (x) { return str_(x, 30); }); }
function id_(v) {
  var s = str_(v, 40);
  if (!/^[A-Za-z0-9]{6,40}$/.test(s)) throw new Error('잘못된 요청이에요.');
  return s;
}

function state_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('state');
  if (hit) return JSON.parse(hit);
  var profiles = rows_('profiles').map(function (r) {
    return { id: String(r[0]), name: String(r[1]), org: String(r[2]), group: Number(r[3]) || 0,
      give: r[4] ? String(r[4]).split('|') : [], take: r[5] ? String(r[5]).split('|') : [],
      aff: String(r[7] || ''), giveNote: String(r[8] || ''), takeNote: String(r[9] || '') };
  });
  var signals = rows_('signals').map(function (r) {
    return { from: String(r[0]), to: String(r[1]), kind: String(r[2]), msg: String(r[3]) };
  });
  var res = { ok: true, profiles: profiles, signals: signals,
    revealed: PropertiesService.getScriptProperties().getProperty('REVEALED') === '1' };
  var json = JSON.stringify(res);
  if (json.length < 90000) cache.put('state', json, CACHE_SEC);
  return res;
}

function join_(p) {
  p = p || {};
  var id = id_(p.id);
  var org = str_(p.org, 10);
  if (ORGS.indexOf(org) < 0) throw new Error('소속을 골라 주세요.');
  var name = str_(p.name, 20).trim();
  if (!name) throw new Error('이름을 적어 주세요.');
  var group = Math.max(1, Math.min(6, Number(p.group) || 1));
  var row = [id, name, org, group, list_(p.give).join('|'), list_(p.take).join('|'), new Date(),
    str_(p.aff, 30).trim(), str_(p.giveNote, 60).trim(), str_(p.takeNote, 60).trim()];
  var sh = sheet_('profiles');
  var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (var i = 1; i < ids.length; i++) {
    if (String(ids[i][0]) === id) { sh.getRange(i + 1, 1, 1, row.length).setValues([row]); return { ok: true }; }
  }
  sh.appendRow(row);
  return { ok: true };
}

function signal_(s, remove) {
  s = s || {};
  var from = id_(s.from);
  var to = str_(s.to, 5), kind = str_(s.kind, 10);
  if (BOOTHS.indexOf(to) < 0 || KINDS.indexOf(kind) < 0) throw new Error('잘못된 요청이에요.');
  var sh = sheet_('signals');
  var v = sh.getDataRange().getValues();
  for (var i = v.length - 1; i >= 1; i--) {
    if (String(v[i][0]) === from && String(v[i][1]) === to && String(v[i][2]) === kind) {
      if (remove) sh.deleteRow(i + 1);
      return { ok: true };
    }
  }
  if (!remove) sh.appendRow([from, to, kind, str_(s.msg, 1000), new Date()]);
  return { ok: true };
}

// 부스 맛보기 기록: 참여자가 [내 카드함]에 담을 때마다 한 줄씩 쌓는다 (tastes 시트는 처음 들어올 때 만든다)
function taste_(t) {
  t = t || {};
  var booth = str_(t.booth, 5);
  if (BOOTHS.indexOf(booth) < 0) throw new Error('잘못된 요청이에요.');
  var who = t.who ? id_(t.who) : '';
  var lines = (Array.isArray(t.lines) ? t.lines : []).slice(0, 8).map(function (x) { return str_(x, 160); });
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  var sh = ss.getSheetByName('tastes');
  if (!sh) { sh = ss.insertSheet('tastes'); sh.appendRow(['시각', '부스', '참여자 id', '이름', '결과', '내용']); }
  sh.appendRow([new Date(), booth, who, str_(t.name, 20), str_(t.title, 80), lines.join(' / ')]);
  return { ok: true };
}

// 사전신청: 참석자 한 명당 한 줄. 공동체마다 6명 이상 (js/apply-rules.js와 같은 규칙)
var APPLY_MIN = 6, APPLY_MAX = 50; // 상한은 없지만 잘못된 요청으로 시트가 넘치지 않게
function phone_(s) {
  s = str_(s, 13).trim();
  if (!/^01[0-9]-?\d{3,4}-?\d{4}$/.test(s)) throw new Error('휴대폰 번호를 확인해 주세요.');
  return s;
}
function apply_(a) {
  a = a || {};
  var person = a.type === 'person'; // 개인 신청: 소속은 선택, 본인 한 명
  var orgName = str_(a.orgName, 30).trim();
  if (!person && !orgName) throw new Error('공동체(단체) 이름을 적어 주세요.');
  if (!a.agreePrivacy) throw new Error('개인정보 수집·이용에 동의해 주세요.');
  var cName = str_(a.contactName, 20).trim();
  if (!cName) throw new Error('단체 대표 이름을 적어 주세요.');
  var cPhone = phone_(a.contactPhone);
  var people = Array.isArray(a.people) ? a.people : [];
  if (people.length > APPLY_MAX) throw new Error('한 번에 ' + APPLY_MAX + '명까지 신청할 수 있어요.');
  if (people.length < (person ? 1 : APPLY_MIN)) throw new Error('공동체별로 ' + APPLY_MIN + '명은 꼭 신청해 주세요.');
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  var sh = ss.getSheetByName('applications');
  if (!sh) { sh = ss.insertSheet('applications'); sh.appendRow(['신청시각', '공동체', '단체 대표', '단체 대표 휴대폰', '참석자', '참석자 휴대폰', '차량 번호(뒤 4자리)', '사진 동의', '구분']); }
  var now = new Date();
  var rows = people.map(function (p) {
    var name = str_(p && p.name, 20).trim();
    if (!name) throw new Error('참석자 이름을 적어 주세요.');
    var car = typeof p.car === 'string' ? p.car.trim() : ''; // 예전 화면은 true/false를 보냄
    if (car && !/^\d{4}$/.test(car)) throw new Error(name + ' 님의 차량 번호 뒤 4자리를 확인해 주세요.');
    // 앞의 '는 0123 같은 번호의 0이 지워지지 않게 글자로 넣는 표시
    return [now, orgName, cName, cPhone, name, phone_(p.phone), car ? "'" + car : '', a.agreePhoto ? 'O' : '', person ? '개인' : '공동체'];
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  return { ok: true };
}

function reset_() {
  ['profiles', 'signals'].forEach(function (n) {
    var sh = sheet_(n);
    if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  });
  PropertiesService.getScriptProperties().setProperty('REVEALED', '0');
  return { ok: true };
}
