// 참여자 페이지와 발표 화면이 함께 쓰는 저장·불러오기
window.SJ = (function () {
  var API = (window.SJ_API || '').trim();
  var DEMO = !API;
  var KEY = 'sj-demo-rows';

  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }
  var dev = store('sj-dev');
  if (!dev) { dev = Math.random().toString(36).slice(2, 10); store('sj-dev', dev); }

  function demoRows() {
    try { return JSON.parse(store(KEY) || '[]'); } catch (e) { return []; }
  }

  async function add(q, text, name) {
    var row = { q: q, text: String(text).trim().slice(0, 1000), name: String(name || '').trim().slice(0, 20), id: dev };
    if (!row.text) throw new Error('empty');
    // 같은 질문에 방금 보낸 글과 똑같으면 다시 보내지 않음 (두 번 누름 중복 방지)
    var last = 'sj-last-' + q;
    if (store(last) === row.text) return { ok: true, dup: true };
    if (DEMO) {
      var rows = demoRows();
      row.t = Date.now();
      rows.push(row);
      store(KEY, JSON.stringify(rows));
      store(last, row.text);
      return { ok: true };
    }
    // text/plain 으로 보내야 Apps Script에서 CORS 사전요청이 생기지 않습니다.
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(row) });
    var j = await r.json();
    if (j.error) throw new Error(j.error);
    store(last, row.text);
    return j;
  }

  async function list() {
    if (DEMO) return demoRows();
    var r = await fetch(API + '?action=list&_=' + Date.now(), { cache: 'no-store' });
    var j = await r.json();
    return j.rows || [];
  }

  // 투표는 기기마다 마지막 한 표만 셉니다.
  function tally(rows) {
    var last = {};
    rows.filter(function (r) { return r.q === 'vote'; }).forEach(function (r) { last[r.id] = r.text; });
    var c = { A: 0, B: 0, C: 0 };
    Object.keys(last).forEach(function (k) { if (c[last[k]] !== undefined) c[last[k]]++; });
    return c;
  }

  return { add: add, list: list, tally: tally, DEMO: DEMO, dev: dev };
})();
