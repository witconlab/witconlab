// 서버 연결. API_URL이 'mock'이면 이 기기의 localStorage에만 저장하는 연습 모드.
// 실제 행사 전에 Apps Script 웹 앱 주소로 바꾼다 (SETUP.md).
const SERVER_URL = 'https://script.google.com/macros/s/AKfycbyGa7PxA4dKxaWtcUFT20BtNP-ttNj-Qmdu9dQOX7VcvRnTysXYaOpPbmjz6crSZ-2I/exec';
// 시연용: 주소 끝에 ?practice 를 붙이면 이 브라우저만 연습 모드(실제 시트에 안 쌓임), ?live 로 되돌린다.
// 같은 브라우저의 다른 탭(참여자 화면·라이브월)도 함께 연습 모드가 된다.
const PRACTICE_KEY = 'signal.practice';
function practiceFlag() {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('practice')) localStorage.setItem(PRACTICE_KEY, '1');
    if (q.has('live')) localStorage.removeItem(PRACTICE_KEY);
    return localStorage.getItem(PRACTICE_KEY) === '1';
  } catch (e) { return false; }
}
export const API_URL = globalThis.location && practiceFlag() ? 'mock' : SERVER_URL;

const DB_KEY = 'signal.db';
const ME_KEY = 'signal.me';
const safe = (fn, fallback = null) => { try { return fn(); } catch (e) { return fallback; } };
let memMe = null; // localStorage를 못 쓰는 브라우저용

export const isPractice = () => API_URL === 'mock';

export function getMe() { return safe(() => JSON.parse(localStorage.getItem(ME_KEY))) || memMe; }
export function saveMe(me) { memMe = me; safe(() => localStorage.setItem(ME_KEY, JSON.stringify(me))); }
export function newId() {
  return (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()).replace(/[^a-z0-9]/gi, '').slice(0, 24);
}

// ---------- 연습 모드 ----------
function mockDb() { return safe(() => JSON.parse(localStorage.getItem(DB_KEY))) || { profiles: [], signals: [], revealed: false }; }
function mockSave(db) { safe(() => localStorage.setItem(DB_KEY, JSON.stringify(db))); }
function mock(action, body) {
  const db = mockDb();
  if (action === 'state') return { ok: true, ...db };
  if (action === 'join') {
    db.profiles = db.profiles.filter((p) => p.id !== body.profile.id).concat(body.profile);
    mockSave(db); return { ok: true };
  }
  if (action === 'signal') {
    const s = body.signal;
    if (!db.signals.some((x) => x.from === s.from && x.to === s.to && x.kind === s.kind)) db.signals.push(s);
    mockSave(db); return { ok: true };
  }
  if (action === 'unsignal') {
    const s = body.signal;
    db.signals = db.signals.filter((x) => !(x.from === s.from && x.to === s.to && x.kind === s.kind));
    mockSave(db); return { ok: true };
  }
  if (action === 'apply') {
    db.applications = (db.applications || []).concat({ ...body.application, at: new Date().toISOString() });
    mockSave(db); return { ok: true };
  }
  if (action === 'taste') { db.tastes = (db.tastes || []).concat({ ...body.taste, at: new Date().toISOString() }); mockSave(db); return { ok: true }; }
  if (action === 'reveal') { db.revealed = !!body.on; mockSave(db); return { ok: true }; }
  if (action === 'reset') { mockSave({ profiles: [], signals: [], revealed: false }); return { ok: true }; }
  return { ok: false, message: '알 수 없는 요청' };
}

// 연습 모드에서 화면을 둘러보기 위한 예시 자료 (실제 참여자가 아님)
export function seedDemo() {
  const kw = ['안전·재난 교육', '생활수리', '홍보물·디자인', '모임·활동 공간', '강사·전문가 연결', '공모사업·예산 정보', '돌봄(아이·어르신)', '사진·영상 기록'];
  const orgs = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'public'];
  const kinds = ['curious', 'learn', 'together', 'share'];
  const db = mockDb();
  for (let i = 0; i < 14; i++) {
    db.profiles = db.profiles.filter((p) => p.id !== 'demo' + i).concat({
      id: 'demo' + i, name: '예시 참여자 ' + (i + 1), org: orgs[i % 7], group: 1, aff: orgs[i % 7] === 'public' ? '북구 주민' : '',
      give: [kw[i % 8], kw[(i + 6) % 8]], take: [kw[(i + 3) % 8]], giveNote: i % 4 === 0 ? '토요일 오전에 함께할 수 있어요' : '' });
  }
  const to = ['b5', 'b1', 'b4', 'b2', 'b6', 'b1', 'b1', 'b3', 'b1', 'b5', 'b2', 'b4', 'b3'];
  const from = [0, 4, 1, 3, 2, 6, 7, 8, 9, 11, 12, 13, 5];
  db.signals = db.signals.filter((s) => !String(s.from).startsWith('demo'))
    .concat(to.map((t, k) => ({ from: 'demo' + from[k], to: t, kind: kinds[k % 4], msg: k % 3 === 0 ? '다음에 꼭 같이 해요' : '' })));
  mockSave(db);
}

// ---------- 서버 ----------
export async function call(action, body = {}) {
  let res;
  if (isPractice()) {
    res = mock(action, body);
  } else {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Apps Script가 받는 형식 (사전 요청 없음)
        body: JSON.stringify({ action, ...body }),
        signal: ctl.signal,
      });
      res = await r.json();
    } catch (e) {
      throw new Error('인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally { clearTimeout(timer); }
  }
  if (!res || !res.ok) throw new Error((res && res.message) || '잠시 뒤 다시 눌러 주세요.');
  return res;
}
