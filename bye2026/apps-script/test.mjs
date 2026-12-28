// Code.gs 를 가짜 시트로 돌려 본다.  node test.mjs → 점검 · node test.mjs serve → http://localhost:8799 연습 서버(열쇠 kdemo)
import fs from 'node:fs'; import vm from 'node:vm'; import http from 'node:http'; import assert from 'node:assert';
const sheets = {};
const mk = () => { const R = []; return { R, appendRow: r => R.push(r), getLastRow: () => R.length, getRange: (a, b, c = 1, d = 1) => ({ setNumberFormat() {}, getValue: () => R[a - 1][b - 1], getValues: () => R.slice(a - 1, a - 1 + c).map(r => r.slice(b - 1, b - 1 + d)), setValues: v => { R[a - 1] = v[0]; } }) }; };
const ctx = vm.createContext({
  SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n], insertSheet: n => (sheets[n] = mk()) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: { getUuid: () => 'demo' },
  ContentService: { MimeType: {}, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
});
vm.runInContext(fs.readFileSync(new URL('Code.gs', import.meta.url), 'utf8'), ctx);
const get = p => JSON.parse(ctx.doGet({ parameter: p }).s), post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).s);

if (process.argv[2] === 'serve') {
  http.createServer((q, s) => {
    const done = o => { s.writeHead(200, { 'access-control-allow-origin': '*', 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    if (q.method === 'POST') { let b = ''; q.on('data', c => b += c).on('end', () => done(post(JSON.parse(b)))); }
    else done(get(Object.fromEntries(new URL(q.url, 'http://x').searchParams)));
  }).listen(8799, '127.0.0.1', () => console.log('연습 서버 http://localhost:8799 · 열쇠 kdemo'));
} else {
  const A = { id: 'aaaaaaaaaaaa', name: '가을', hide: '000010', a: ['친구', '=산책', '', '12/24', '고마워', '단단한'], st: '1,0,2,500,100,90,-12' };
  assert.deepEqual(get({ action: 'list' }), { error: 'key' });
  assert.deepEqual(get({ action: 'list', k: 'x' }), { error: 'key' });
  assert.equal(post(A).ok, true);
  assert.equal(post({ ...A, id: 'bbbbbbbbbbbb', name: '나무' }).ok, true);
  assert.equal(post({ ...A, name: '가을이', a: ['친구들', ...A.a.slice(1)] }).ok, true); // 고치면 덮어쓰기
  const L = get({ action: 'list', k: 'kdemo' }).rows;
  assert.equal(L.length, 2);
  assert.deepEqual(L[0], { id: A.id, name: '가을이', hide: '000010', a: ['친구들', '=산책', '', '12/24', '고마워', '단단한'], st: A.st });
  assert.equal(sheets['답'].R[1][5], "'=산책");
  for (const bad of [{ id: 'x' }, { name: ' ' }, { hide: '2' }, { a: ['하나'] }, { a: 'x' }, { st: '<b>' }]) assert.ok(post({ ...A, ...bad }).error);
  assert.equal(get({ action: 'list', k: 'kdemo' }).rows.length, 2);
  console.log('OK');
}
