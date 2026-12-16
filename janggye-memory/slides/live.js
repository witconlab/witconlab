// 휴대폰에서 적은 것을 앞 화면에 띄운다. 저장 주소는 janggye-memory/config.js, 열쇠는 이 노트북 브라우저에만 남는다.
(function () {
  var API = window.JG_API, q = new URLSearchParams(location.search), btn = document.getElementById('host');
  var key = null, rows = [], seen = {}, first = true, sent = null, busy = false, ver = '', had = null;
  var DAY = q.get('d') || ''; // index.html?d=2026-12-17 로 열면 그날 적은 것을 다시 본다
  if (/^http:\/\/localhost:\d+$/.test(q.get('api') || '')) API = q.get('api'); // 연습 서버
  try { key = localStorage.jgKey || null; } catch (e) {}
  var steps = [].slice.call(document.querySelectorAll('.step')), lives = [].slice.call(document.querySelectorAll('[data-live]'));
  var STEP = { cert: 'sign' };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function post(o) { o.k = key; return fetch(API, { method: 'POST', body: JSON.stringify(o) }).then(function (r) { return r.json(); }); }
  function status(t, ok) { btn.textContent = t; btn.style.color = ok ? '#b9e08a' : ''; }
  function item(r, node, also) { // 새로 온 것은 잠깐 강조, 누르면 숨기기
    var id = r.id + r.kind + r.n + r.v;
    if (!seen[id]) { seen[id] = 1; if (!first) node.classList.add('new'); }
    node.title = '누르면 화면에서 숨겨요';
    node.onclick = function () {
      if (!confirm('이 글을 화면에서 숨길까요?\n' + r.name + ' · ' + (r.kind === 'sign' || r.kind === 'join' ? '입학증' : r.v))) return;
      Promise.all([r.kind].concat(also || []).map(function (k) { return post({ kind: 'hide', id: r.id, n: r.n, tag: k }); })).then(load);
    };
    return node;
  }
  function of(k) { return rows.filter(function (r) { return r.kind === k; }); }
  function sign(v) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 500 200');
    v.split(';').forEach(function (p) { var l = document.createElementNS(ns, 'polyline'); l.setAttribute('points', p); s.appendChild(l); });
    return s;
  }
  function think(box) { var k = box.dataset.live; of(k).forEach(function (r) { var c = item(r, el('div', 'say1 wide')); c.appendChild(el('b', '', r.v)); c.appendChild(el('small', '', r.village + ' ' + r.name)); box.appendChild(c); }); }
  var RI = {}; // 마을 → 리
  function where(t) { // 직접 쓴 마을 이름(예: '장계면 주촌 마을')에서 리를 찾는다. 못 찾으면 '장계리 · 그 밖'
    t = t.replace(/\s/g, ''); var k = Object.keys(RI).filter(function (n) { return n && t.indexOf(n) >= 0; }).sort(function (a, b) { return b.length - a.length; })[0];
    return k ? RI[k] : '';
  }
  // 어느 장에서든 새로 들어온 것을 아래에 잠깐 알린다
  var toast = document.body.appendChild(el('div', 'toasts')), SAY = { join: '입학증을 만들었어요!', sign: '사인을 마쳤어요. 입학을 축하해요!' };
  function cheer() {
    var now = {}, fresh = [];
    rows.forEach(function (r) { var id = r.id + '|' + r.kind + '|' + r.n; now[id] = r.v || 1; if (had && had[id] !== now[id]) fresh.push(r); });
    had = now;
    fresh.forEach(function (r, i) { setTimeout(function () {
      var t = el('p', 'toast'); t.appendChild(el('b', '', r.name + ' 님')); t.appendChild(document.createTextNode(SAY[r.kind] || r.v)); toast.appendChild(t);
      if (toast.children.length > 3) toast.firstChild.remove(); setTimeout(function () { t.remove(); }, 5000);
    }, i * 500); });
  }
  function count() { // 지금 장에 몇 명이 참여했는지
    var k = cur(), who = {}; of(k).forEach(function (r) { who[r.id] = 1; });
    var c = document.querySelector('.step.on .cnt'); if (c) c.textContent = first ? '' : Object.keys(who).length + '명 참여';
  }
  var draw = {
    join: function (box) { of('join').forEach(function (r) { box.appendChild(item(r, el('span', 'chip', r.name))); }); },
    word: function (box) { of('word').forEach(function (r) { var c = item(r, el('div', 'say1')); c.appendChild(el('b', '', r.v)); c.appendChild(el('small', '', r.village + ' ' + r.name)); box.appendChild(c); }); },
    why: think, next: think, 'do': think,
    cert: function (box) {
      var J = of('join'), G = {}; of('sign').forEach(function (r) { G[r.id] = r; });
      J.sort(function (a, b) { return (G[a.id] ? G[a.id].i : 1e9 + a.i) - (G[b.id] ? G[b.id].i : 1e9 + b.i); }); // 사인한 차례대로
      var n = J.length; box.style.setProperty('--n', n <= 2 ? 2 : n <= 3 ? 3 : n <= 8 ? 4 : n <= 15 ? 5 : 7);
      J.forEach(function (r) {
        var g = G[r.id], c = item(g || r, el('div', 'ct' + (g ? '' : ' wait')), g ? ['join'] : []), d = new Date();
        c.appendChild(el('h3', '', '입학증')); c.appendChild(el('strong', '', r.name)); c.appendChild(el('em', '', r.village));
        c.appendChild(el('p', '', '장계 기억곳간지기 · ' + (DAY || d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()).replace(/-/g, '. ')));
        c.appendChild(g ? sign(g.v) : el('i', '', '사인 기다리는 중'));
        box.appendChild(c);
      });
    },
    poll: function (box, kind, opts) {
      var R = of(kind), max = Math.max(1, R.length);
      opts.forEach(function (o) {
        var n = R.filter(function (r) { return r.v === o; }).length, li = el('div', 'poll'), b = el('i');
        b.style.width = n / max * 100 + '%'; li.appendChild(el('span', '', o)); var t = el('u'); t.appendChild(b); li.appendChild(t); li.appendChild(el('b', '', n + '명')); box.appendChild(li);
      });
    },
    piece: function (box, V) {
      var B = {};
      V.forEach(function (v) { var d = el('div', 'ri'); d.appendChild(el('h3', '', v[0])); d.appendChild(el('small', '', v[1])); box.appendChild(d); v[1].split(' · ').forEach(function (n) { RI[n] = v[0]; }); B[v[0]] = d; if (v[1]) RI[v[0].slice(0, -1)] = v[0]; });
      of('piece').forEach(function (r) { (B[where(r.village)] || B['장계리 · 그 밖']).appendChild(item(r, el('span', 'pc t' + ['사람', '장소', '맛·솜씨'].indexOf(r.tag), r.v))); });
    }
  };
  function render() {
    lives.forEach(function (box) {
      var k = box.dataset.live, e = box.dataset.empty;
      box.innerHTML = ''; box.style.fontSize = '';
      if (k === 'song' || k === 'date') draw.poll(box, k, e.split('|'));
      else if (k === 'piece') draw.piece(box, JSON.parse(e));
      else { draw[k](box); if (!box.children.length) box.appendChild(el('p', 'empty', e)); }
    });
    fit();
  }
  function fit() { // 칸을 넘치면 글자를 줄인다
    var s = document.querySelector('.step.on'), box = s && s.querySelector('[data-live]'); if (!box) return;
    box.style.fontSize = '';
    if (box.dataset.live === 'cert') { // 입학증이 세로로도 다 들어가게
      var n = +box.style.getPropertyValue('--n') || 4, rows = Math.ceil(box.children.length / n), gap = parseFloat(getComputedStyle(box).rowGap) || 0;
      box.style.setProperty('--mw', Math.min(innerWidth * .34, (box.clientHeight - gap * (rows - 1)) / rows * 1.5 - 2) + 'px'); return;
    }
    var cells = box.querySelectorAll('.ri'); // 기억 지도는 마을 칸마다 따로 맞춘다
    [].forEach.call(cells.length ? cells : [box], function (c) {
      c.style.fontSize = '';
      for (var z = 1, px = parseFloat(getComputedStyle(c).fontSize); z > .4 && c.scrollHeight > c.clientHeight + 2; z -= .05) c.style.fontSize = px * z + 'px';
    });
  }
  function cur() { var s = document.querySelector('.step.on'), l = s && s.querySelector('[data-live],[data-step]'), k = l && (l.dataset.live || l.dataset.step); return k ? STEP[k] || k : ''; }
  async function load() {
    if (!API || !key || busy) return; busy = true;
    try {
      var o = await (await fetch(API + '?action=list&k=' + encodeURIComponent(key) + (DAY ? '&d=' + DAY : '') + '&v=' + ver + '&t=' + Date.now(), { signal: AbortSignal.timeout(12000) })).json();
      if (o.error === 'key') { key = null; try { delete localStorage.jgKey; } catch (e) {} status('열쇠가 달라요 · 다시 넣기'); }
      else if (o.rows) { var s = JSON.stringify(o.rows); if (s !== JSON.stringify(rows) || first) { rows = o.rows; render(); first = false; } ver = o.ver || ''; cheer(); }
      if (o.rows || o.same) { status('연결됨 · ' + of('join').length + '명', true); count(); }
    } catch (e) { status('연결 끊김 · 다시 시도 중'); }
    busy = false;
  }
  async function tell() { // 지금 장을 휴대폰에 알린다(지난 날짜를 볼 때는 알리지 않음)
    var k = cur(); if (!API || !key || DAY || k === sent) return; sent = k;
    try { if (!(await post({ kind: 'step', v: k })).ok) sent = null; } catch (e) { sent = null; }
  }
  var T; new MutationObserver(function () { fit(); count(); clearTimeout(T); T = setTimeout(tell, 300); }).observe(document.querySelector('.stage'), { subtree: true, attributes: true, attributeFilter: ['class'] });
  btn.onclick = function () {
    if (!API) { alert('저장 주소가 아직 연결되지 않았어요.'); return; }
    var k = prompt('진행자 열쇠를 넣어 주세요 (구글 시트 ‘설정’ 탭)', key || ''); btn.blur(); if (!k) return;
    key = k.trim(); sent = null; ver = ''; try { localStorage.jgKey = key; } catch (e) {} status('연결 중…'); load(); tell();
  };
  addEventListener('resize', fit); render();
  (function loop() { tell(); load().then(function () { setTimeout(loop, 700); }); })(); // 답이 오면 곧바로 다시 묻는다
})();
