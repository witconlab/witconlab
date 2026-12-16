// Code.gs 를 가짜 시트로 돌려 본다.  node test.mjs        → 점검
//                                    node test.mjs serve  → http://localhost:8799 연습 서버(열쇠 kdemo)
import fs from 'node:fs'; import vm from 'node:vm'; import http from 'node:http'; import assert from 'node:assert';
const sheets = {}, cache = {};
const mk = () => { const R = []; return { R, appendRow: r => R.push(r), getLastRow: () => R.length, getRange: (a, b, c = 1, d = 1) => ({ setNumberFormat() {}, getValue: () => R[a - 1][b - 1], getValues: () => R.slice(a - 1, a - 1 + c).map(r => r.slice(b - 1, b - 1 + d)) }) }; };
const ctx = vm.createContext({
  SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n], insertSheet: n => (sheets[n] = mk()) }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k], put: (k, v) => { cache[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: { getUuid: () => 'demo', formatDate: t => new Date(+t + 324e5).toISOString().slice(0, 10) },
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
  const A = { id: 'aaaaaaaa', name: '가', village: '원오동' };
  assert.deepEqual(get({ action: 'list' }), { error: 'key' });
  assert.deepEqual(get({ action: 'list', k: 'demo' }), { error: 'key' });
  assert.equal(post({ ...A, kind: 'join' }).ok, true);
  post({ ...A, kind: 'word', v: '사과' }); post({ ...A, kind: 'word', v: '=논개' });
  post({ ...A, kind: 'piece', n: 0, tag: '장소', v: '샘' }); post({ ...A, kind: 'piece', n: 1, tag: '사람', v: '이장님' });
  post({ ...A, kind: 'sign', v: '1,2 3,4;5,6' });
  assert.ok(post({ ...A, kind: 'sign', v: '<svg>' }).error); assert.ok(post({ ...A, kind: 'nope', v: 'x' }).error);
  assert.ok(post({ ...A, name: '', kind: 'word', v: 'x' }).error); assert.ok(post({ kind: 'step', v: 'word' }).error);
  let L = get({ action: 'list', k: 'kdemo' }).rows;
  assert.equal(L.length, 5); assert.equal(L.find(r => r.kind === 'word').v, '=논개'); assert.equal(L.find(r => r.kind === 'sign').v, '1,2 3,4;5,6');
  assert.equal(sheets['기입'].R.find(r => String(r[7]).includes('논개'))[7], "'=논개");
  assert.ok(post({ kind: 'hide', id: A.id, n: 0, tag: 'word' }).error);
  post({ kind: 'hide', k: 'kdemo', id: A.id, n: 0, tag: 'word' });
  assert.ok(!get({ action: 'list', k: 'kdemo' }).rows.some(r => r.kind === 'word'));
  post({ ...A, kind: 'word', v: '다시' }); assert.ok(get({ action: 'list', k: 'kdemo' }).rows.some(r => r.v === '다시'));
  assert.deepEqual(get({ action: 'list', k: 'kdemo', d: '2020-01-01' }).rows, []);
  post({ kind: 'step', k: 'kdemo', v: 'sign' }); assert.equal(get({ action: 'now' }).step, 'sign');
  const l1 = get({ action: 'list', k: 'kdemo' }); assert.equal(get({ action: 'list', k: 'kdemo', v: l1.ver }).same, 1);
  post({ ...A, kind: 'why', v: '잊히기 전에' }); assert.ok(get({ action: 'list', k: 'kdemo', v: l1.ver }).rows.some(r => r.kind === 'why'));
  console.log('모두 통과');
}
