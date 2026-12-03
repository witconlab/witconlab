(function () {
  var deck = document.getElementById('deck');
  var slides = Array.prototype.slice.call(deck.querySelectorAll('.s'));
  var joinUrl = new URL('./', location.href).href;
  var cur = 0;

  // 러닝 헤더에 쪽 번호
  slides.forEach(function (s, i) {
    var n = s.querySelector('.run .pg');
    if (n) n.textContent = String(i + 1).padStart(2, '0');
  });

  // 참여 QR (같은 폴더의 index.html)
  document.querySelectorAll('[data-qr]').forEach(function (el) {
    var url = joinUrl + (el.dataset.qr || '');
    var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    var img = new Image(); img.alt = '참여 페이지 QR: ' + url; img.src = qr.createDataURL(8, 0);
    el.appendChild(img);
  });
  document.querySelectorAll('[data-url]').forEach(function (el) {
    el.textContent = (joinUrl + (el.dataset.url || '')).replace(/^https?:\/\//, '').replace(/\/$/, '');
  });

  // 새 사진이 아직 없으면 예전 사진으로 대신 보이기
  document.querySelectorAll('img[data-fallback]').forEach(function (img) {
    img.addEventListener('error', function () {
      if (img.dataset.fallback && img.getAttribute('src') !== img.dataset.fallback) img.src = img.dataset.fallback;
    }, { once: true });
    // 스크립트보다 먼저 실패한 경우
    if (img.complete && img.naturalWidth === 0) img.src = img.dataset.fallback;
  });

  // 아직 없는 이미지는 '넣을 자리'로 표시
  document.querySelectorAll('img[data-slot]').forEach(function (img) {
    img.addEventListener('error', function () {
      var d = document.createElement('div'); d.className = 'slot';
      d.textContent = '이미지 넣을 자리 · ' + img.getAttribute('src');
      img.replaceWith(d);
    });
  });

  // 이동: → ↓ Space PageDown 다음 / ← ↑ PageUp 이전 / F 전체화면 / N 발표 메모
  function go(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    cur = i; // 부드럽게 넘어가는 중에 키를 또 눌러도 다음 장으로 가도록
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
  });
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
  }
  deck.addEventListener('dblclick', toggleFull);
  document.getElementById('fsbtn').addEventListener('click', toggleFull);
  // ?present 로 열면: 첫 클릭에 전체 화면 (브라우저는 클릭 없이 전체 화면을 허용하지 않음)
  var start = document.getElementById('start');
  if (/[?&]present\b/.test(location.search)) {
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
        if (history.replaceState) history.replaceState(null, '', '#' + (cur + 1));
      }
    });
  }, { root: deck, threshold: [0.55] });
  slides.forEach(function (s) { io.observe(s); });
  var h = parseInt(location.hash.slice(1), 10);
  // 글꼴·사진이 다 불러와져 높이가 정해진 뒤에 이동
  if (h > 1 && slides[h - 1]) window.addEventListener('load', function () {
    cur = h - 1;
    deck.style.scrollBehavior = 'auto';
    deck.scrollTop = slides[h - 1].offsetTop;
    setTimeout(function () { deck.scrollTop = slides[h - 1].offsetTop; deck.style.scrollBehavior = ''; }, 300);
  });

  // 실시간 응답
  document.getElementById('mode').textContent = SJ.DEMO ? '연습 모드 (같은 브라우저에서만 보임)' : '';
  var seen = {};
  var hidden = {};
  try { hidden = JSON.parse(localStorage.getItem('sj-hidden') || '{}'); } catch (e) {}

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function render(rows) {
    document.querySelectorAll('.live[data-q]').forEach(function (s) {
      var q = s.dataset.q;
      var mine = rows.filter(function (r) { return r.q === q; });
      var wall = s.querySelector('.wall');
      var cnt = s.querySelector('.count b');
      if (cnt) cnt.textContent = mine.length;
      if (!wall) return;
      if (!mine.length) { wall.innerHTML = '<p class="empty">휴대폰으로 QR을 찍고 적어 주세요. 여기에 바로 올라옵니다.</p>'; return; }
      var html = mine.slice().reverse().map(function (r) {
        var key = r.t + '|' + r.id;
        var isNew = !seen[key]; seen[key] = 1;
        return '<div class="card' + (isNew ? ' new' : '') + (hidden[key] ? ' hide' : '') + '" data-k="' + esc(key) + '" title="클릭하면 화면에서 숨깁니다"><p>' + esc(r.text) + '</p>' + (r.name ? '<span>' + esc(r.name) + '</span>' : '') + '</div>';
      }).join('');
      if (wall.dataset.h !== html.replace(/ new/g, '')) { wall.innerHTML = html; wall.dataset.h = html.replace(/ new/g, ''); }
    });
    var c = SJ.tally(rows), total = c.A + c.B + c.C, max = Math.max(c.A, c.B, c.C);
    document.querySelectorAll('.bar[data-v]').forEach(function (b) {
      var v = b.dataset.v, n = c[v];
      b.querySelector('.n').textContent = n + '표';
      b.querySelector('.fill').style.width = (total ? n / total * 100 : 0) + '%';
      b.classList.toggle('top', n > 0 && n === max);
    });
    var vt = document.querySelector('.vote-total b'); if (vt) vt.textContent = total;
  }
  // 부적절한 글은 클릭해서 이 화면에서만 숨기기
  deck.addEventListener('click', function (e) {
    var card = e.target.closest('.card[data-k]'); if (!card) return;
    hidden[card.dataset.k] = 1; card.classList.add('hide');
    try { localStorage.setItem('sj-hidden', JSON.stringify(hidden)); } catch (e2) {}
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
