(function () {
  var deck = document.getElementById('deck');
  var slides = Array.prototype.slice.call(deck.querySelectorAll('.s'));
  var joinUrl = new URL('./', location.href).href;
  var cur = 0;
  var phone = matchMedia('(max-aspect-ratio:1/1)'); // 휴대폰·세로 화면

  slides.forEach(function (s, i) {
    var n = s.querySelector('.run .pg');
    if (n) n.textContent = String(i + 1).padStart(2, '0');
  });

  // 참여 QR (같은 폴더의 index.html)
  document.querySelectorAll('[data-qr]').forEach(function (el) {
    var q = el.dataset.qr || '', url = /^https?:/.test(q) ? q : joinUrl + q;
    var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    var img = new Image(); img.alt = 'QR: ' + url; img.src = qr.createDataURL(8, 0);
    el.appendChild(img);
  });
  document.querySelectorAll('[data-url]').forEach(function (el) {
    el.textContent = (joinUrl + (el.dataset.url || '')).replace(/^https?:\/\//, '').replace(/\/$/, '');
  });

  // 이동: → ↓ Space PageDown 다음 / ← ↑ PageUp 이전 / F 전체화면 / N 발표 메모 / R 응답 새로 시작
  function go(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    cur = i;
    deck.scrollTo({ top: slides[i].offsetTop, behavior: 'smooth' });
  }
  document.addEventListener('keydown', function (e) {
    if (e.target.closest('input,textarea')) return;
    var k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].indexOf(k) >= 0) { e.preventDefault(); go(cur + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].indexOf(k) >= 0) { e.preventDefault(); go(cur - 1); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(slides.length - 1);
    else if (k === 'f' || k === 'F') toggleFull();
    else if (k === 'n' || k === 'N') document.getElementById('notes').classList.toggle('on');
    else if (k === 'r' || k === 'R') resetSince();
    else if (k === 'p' || k === 'P') openPresenter();
  });
  // ── 발표자 창(P): 노트북 화면에만 띄우는 운영 메모. 프로젝터에는 슬라이드만
  var pw = null, t0 = Date.now();
  function titleOf(s) { if (!s) return '끝'; var h = s.querySelector('h1,h2') || s.querySelector('.quote') || s.querySelector('.kick,.lede') || s.querySelector('.run'); return h ? h.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function openPresenter() {
    if (pw && !pw.closed) { pw.focus(); return; }
    pw = window.open('', 'gp-presenter', 'width=1000,height=700');
    if (!pw) { alert('팝업이 막혔어요. 주소창 오른쪽에서 팝업을 허용한 뒤 P를 다시 눌러 주세요.'); return; }
    t0 = Date.now();
    pw.document.open();
    pw.document.write('<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>발표자 창 · 3차시</title><style>' +
      'body{margin:0;font-family:"Apple SD Gothic Neo",sans-serif;background:#141414;color:#eee;padding:22px 28px;line-height:1.6;word-break:keep-all}' +
      '.top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #444;padding-bottom:10px}' +
      '#no{font-size:15px;color:#aaa}#ttl{font-size:26px;font-weight:800;margin:4px 0 0}#clk{font-size:34px;font-weight:800;color:#FFD24A;text-align:right}#el{font-size:14px;color:#aaa;text-align:right}' +
      '#cue{background:#E04E1F;color:#fff;font-size:21px;font-weight:700;padding:14px 18px;margin:16px 0;border-radius:6px}' +
      '#note{font-size:18px;color:#ddd}#nx{margin-top:18px;border-top:1px solid #444;padding-top:10px;color:#aaa;font-size:15px}' +
      '.bt{position:fixed;right:24px;bottom:20px;display:flex;gap:8px}.bt button{font-size:18px;padding:10px 22px;border:0;border-radius:6px;background:#333;color:#fff;cursor:pointer}.bt button.n{background:#FFD24A;color:#141414;font-weight:800}' +
      '</style></head><body><div class="top"><div><div id="no"></div><div id="ttl"></div></div><div><div id="clk"></div><div id="el"></div></div></div>' +
      '<div id="cue"></div><div id="note"></div><div id="nx"></div><div class="bt"><button id="pv">◀ 이전</button><button id="nt" class="n">다음 ▶</button></div></body></html>');
    pw.document.close();
    pw.document.getElementById('pv').onclick = function () { go(cur - 1); };
    pw.document.getElementById('nt').onclick = function () { go(cur + 1); };
    pw.document.addEventListener('keydown', function (e) {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].indexOf(e.key) >= 0) { e.preventDefault(); go(cur + 1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].indexOf(e.key) >= 0) { e.preventDefault(); go(cur - 1); }
    });
    syncPresenter();
  }
  function syncPresenter() {
    if (!pw || pw.closed) return;
    var d = pw.document, s = slides[cur], a = s.querySelector('aside'), c = a && a.querySelector('.cue');
    d.getElementById('no').textContent = (cur + 1) + ' / ' + slides.length;
    d.getElementById('ttl').textContent = titleOf(s);
    d.getElementById('cue').textContent = c ? c.textContent : '';
    var note = a ? a.cloneNode(true) : null; if (note && note.querySelector('.cue')) note.querySelector('.cue').remove();
    d.getElementById('note').innerHTML = note ? note.innerHTML : '';
    d.getElementById('nx').textContent = '다음 장 · ' + titleOf(slides[cur + 1]);
  }
  setInterval(function () {
    if (!pw || pw.closed) return;
    var m = Math.floor((Date.now() - t0) / 60000);
    pw.document.getElementById('clk').textContent = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
    pw.document.getElementById('el').textContent = '창 연 뒤 ' + Math.floor(m / 60) + '시간 ' + (m % 60) + '분';
  }, 1000);

  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
  }
  deck.addEventListener('dblclick', function () { if (!phone.matches) toggleFull(); }); // 휴대폰 두 번 탭은 확대에 양보
  document.getElementById('fsbtn').addEventListener('click', toggleFull);
  // 기본으로 첫 클릭에 전체 화면 (브라우저는 클릭 없이 전체 화면을 허용하지 않음). ?nofs 로 열면 생략
  var start = document.getElementById('start');
  if (!/[?&]nofs\b/.test(location.search) && !phone.matches) {
    start.hidden = false;
    start.addEventListener('click', function () {
      start.hidden = true;
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    });
  }

  var io = new IntersectionObserver(function (ents) {
    ents.forEach(function (en) {
      if (en.isIntersecting && en.intersectionRatio > 0.55) {
        cur = slides.indexOf(en.target);
        document.getElementById('bar').style.width = ((cur + 1) / slides.length * 100) + '%';
        document.getElementById('pg').textContent = (cur + 1) + ' / ' + slides.length;
        var a = en.target.querySelector('aside');
        document.getElementById('notes').innerHTML = '<b>' + (cur + 1) + '</b> · ' + (a ? a.innerHTML : '메모 없음');
        syncPresenter();
        if (history.replaceState) history.replaceState(null, '', location.search + '#' + (cur + 1));
      }
    });
  }, { root: deck, threshold: [0.55] });
  slides.forEach(function (s) { io.observe(s); });
  var h = parseInt(location.hash.slice(1), 10);
  if (h > 1 && slides[h - 1]) window.addEventListener('load', function () {
    cur = h - 1;
    deck.style.scrollBehavior = 'auto';
    deck.scrollTop = slides[h - 1].offsetTop;
    setTimeout(function () { deck.scrollTop = slides[h - 1].offsetTop; deck.style.scrollBehavior = ''; }, 300);
  });

  // ── 응답 범위: 송정 워크숍과 같은 시트를 쓰므로 '오늘 0시 이후'만. R을 누르면 그 순간부터 새로(오전·오후 반 나눌 때)
  function today0() { var d = new Date(); d.setHours(0, 0, 0, 0); return +d; }
  var since = +(localStorage.getItem('gp-since') || 0);
  if (since < today0()) since = today0();
  function resetSince() {
    if (!confirm('지금까지 올라온 응답을 화면에서 비우고 새로 시작할까요?\n(시트의 응답은 지워지지 않습니다)')) return;
    since = Date.now(); localStorage.setItem('gp-since', since); seen = {}; poll();
  }

  document.getElementById('mode').textContent = SJ.DEMO ? '연습 모드 (같은 브라우저에서만 보임)' : '';
  var seen = {};
  var hidden = {};
  try { hidden = JSON.parse(localStorage.getItem('sj-hidden') || '{}'); } catch (e) {}
  function keyOf(r) { return r.t + '|' + r.id; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // 댓글이 많아지면 단 수를 늘리고 글자를 줄여 한 화면에 다 담기
  function fit(wall) {
    if (phone.matches) return; // 휴대폰에서는 줄이지 않고 길게 펼침(CSS)
    var n = wall.querySelectorAll('.card:not(.hide)').length;
    var isPj = !!wall.closest('[data-q=pj]');
    wall.closest('.s').classList.toggle('busy', n > (isPj ? 3 : 9));
    var wide = wall.clientWidth / wall.clientHeight > 1.6;
    // 워크시트는 긴 카드라 단을 더 많이
    if (isPj) wall.style.columnCount = n <= 2 ? 2 : n <= 4 ? n : n <= 8 ? (wide ? 4 : 3) : (wide ? 5 : 4); else
    wall.style.columnCount = n <= 3 ? Math.max(n, 2) : n <= 8 ? 3 : n <= 18 ? (wide ? 4 : 3) : n <= 30 ? (wide ? 5 : 4) : (wide ? 6 : 5);
    var k = n <= 6 ? 1.2 : 1;
    wall.style.setProperty('--k', k);
    while (k > 0.42 && (wall.scrollHeight > wall.clientHeight + 1 || wall.scrollWidth > wall.clientWidth + 1)) {
      k = Math.round((k - 0.04) * 100) / 100;
      wall.style.setProperty('--k', k);
    }
  }
  function fitAll() { document.querySelectorAll('.wall').forEach(fit); }
  window.addEventListener('resize', fitAll);
  document.addEventListener('fullscreenchange', function () { setTimeout(fitAll, 120); });
  if (document.fonts) document.fonts.ready.then(fitAll);

  var LABEL = { q1: '아쉬웠던 순간', q2: 'AI에게 맡길 일', pj: '원페이퍼', q3: '나만의 도구' };
  var STOP = /^(문제|모을|질문|언제|성공|오기|어려운|그리고|그래서|하지만|너무|정말|진짜|조금|좀|더|잘|안|못|것|거|수|때|등|및|또|저|제|우리|내가|저는|나는|있는|없는|있어요|없어요|해요|했어요|같아요|합니다|있다|없다|하는|하고|해서|위한|위해|대한|통해|이런|그런|어떤|많이|많은|가장|함께|같이|어떻게|무엇|하기|하면|좋겠다|좋겠어요|싶어요|싶다|싶은)$/;
  function words(rows) {
    var c = {};
    rows.forEach(function (r) {
      String(r.text).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).forEach(function (w) {
        // 짧은 조사를 떼어 내고(대충), 두 글자 이상만 셈
        w = w.replace(/(으로|에서|에게|까지|부터|처럼|이랑|하고|이나|이고|이라|라는|을|를|이|가|은|는|에|의|도|로|과|와|만|요)$/, '');
        // 서술어(…어요·…해서·…었다)는 빼고 이름씨 위주로
        if (w.length < 2 || w.length > 12 || STOP.test(w) || /^\d+$/.test(w) || /(어|아|서|다|게|며|면|데|니|져|지만|는데|했|었|였)$/.test(w)) return;
        c[w] = (c[w] || 0) + 1;
      });
    });
    return Object.keys(c).map(function (w) { return [w, c[w]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 18);
  }

  function render(all) {
    // 12:30이 지나면 오후 반: 오전 응답은 R을 누르지 않아도 화면에서 뺌
    // ?f=am 오전 반만, ?f=pm 오후 반만 (12:30 기준). 없으면 시각 따라 자동
    var pm = today0() + 12.5 * 3600e3, cls = (location.search.match(/[?&]f=(am|pm)/) || [])[1] || (Date.now() >= pm ? 'pm' : 'am');
    var from = cls === 'pm' ? Math.max(since, pm) : since, to = cls === 'am' ? pm : Infinity;
    var rows = all.filter(function (r) { return r.t >= from && r.t < to && !hidden[keyOf(r)]; });
    document.querySelectorAll('.live[data-q]').forEach(function (s) {
      var q = s.dataset.q;
      var mine = rows.filter(function (r) { return r.q === q; });
      var wall = s.querySelector('.wall');
      var cnt = s.querySelector('.count b');
      if (cnt) cnt.textContent = mine.length;
      if (!wall) return;
      if (!mine.length) { wall.innerHTML = '<p class="empty">휴대폰으로 QR을 찍고 적어 주세요. 여기에 바로 올라옵니다.</p>'; wall.dataset.h = ''; return; }
      var html = mine.slice().reverse().map(function (r) {
        var key = keyOf(r);
        var isNew = !seen[key]; seen[key] = 1;
        return '<div class="card' + (isNew ? ' new' : '') + '" data-k="' + esc(key) + '" title="클릭하면 크게 보기"><p>' + esc(r.text) + '</p>' + (r.name ? '<span>' + esc(r.name) + '</span>' : '') + '</div>';
      }).join('');
      if (wall.dataset.h !== html.replace(/ new/g, '')) { wall.innerHTML = html; wall.dataset.h = html.replace(/ new/g, ''); fit(wall); }
    });

    var c = SJ.tally(rows), total = c.A + c.B + c.C, max = Math.max(c.A, c.B, c.C);
    document.querySelectorAll('.bar[data-v]').forEach(function (b) {
      var v = b.dataset.v, n = c[v];
      b.querySelector('.n').textContent = n + '표';
      b.querySelector('.fill').style.width = (total ? n / total * 100 : 0) + '%';
      b.classList.toggle('top', n > 0 && n === max);
    });
    document.querySelectorAll('.vote-total b').forEach(function (vt) { vt.textContent = total; });

    // 오늘의 대시보드
    var dash = document.querySelector('[data-dash]');
    if (!dash) return;
    var text = rows.filter(function (r) { return r.q !== 'vote'; });
    var people = {}; rows.forEach(function (r) { people[r.id] = 1; });
    dash.querySelector('[data-k=people]').textContent = Object.keys(people).length;
    dash.querySelector('[data-k=all]').textContent = text.length;
    ['q1', 'q2', 'pj', 'q3'].forEach(function (q) {
      dash.querySelector('[data-k=' + q + ']').textContent = text.filter(function (r) { return r.q === q; }).length;
    });
    var w = words(text), top = w.length ? w[0][1] : 1;
    dash.querySelector('.words').innerHTML = w.length ? w.map(function (x) {
      return '<span style="font-size:calc(var(--u)*' + (1.2 + 2.6 * x[1] / top).toFixed(2) + ')">' + esc(x[0]) + '</span>';
    }).join('') : '<p class="empty">아직 모인 말이 없어요</p>';
    dash.querySelector('.feed').innerHTML = text.slice(-7).reverse().map(function (r) {
      return '<p><i>' + LABEL[r.q] + '</i>' + esc(r.text) + '</p>';
    }).join('') || '<p class="empty">응답이 올라오면 여기에 흐릅니다</p>';
  }
  // 카드를 클릭하면 크게 보기 → 거기서 '숨기기'(부적절한 글은 이 화면에서만 숨김)
  var spot = document.getElementById('spot'), spotKey = null;
  deck.addEventListener('click', function (e) {
    var card = e.target.closest('.card[data-k]'); if (!card) return;
    spotKey = card.dataset.k;
    document.getElementById('spot-t').textContent = card.querySelector('p').textContent;
    var nm = card.querySelector('span'); document.getElementById('spot-n').textContent = nm ? nm.textContent : '';
    spot.hidden = false;
  });
  function closeSpot() { spot.hidden = true; spotKey = null; }
  document.getElementById('spot-close').addEventListener('click', closeSpot);
  spot.addEventListener('click', function (e) { if (e.target === spot) closeSpot(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !spot.hidden) closeSpot(); });
  document.getElementById('spot-hide').addEventListener('click', function () {
    hidden[spotKey] = 1;
    try { localStorage.setItem('sj-hidden', JSON.stringify(hidden)); } catch (e2) {}
    closeSpot(); poll();
  });

  var busy = false;
  async function poll() {
    if (busy) return; busy = true;
    try { render(await SJ.list()); } catch (e) { /* 네트워크 오류는 다음 주기에 다시 */ }
    busy = false;
  }
  poll();
  setInterval(poll, SJ.DEMO ? 1500 : 3000);
  window.addEventListener('storage', poll);
})();
