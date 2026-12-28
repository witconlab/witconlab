// 회고진 그리기. A4 가로 한 장 = 4×2, 한 쪽 74.25×105mm. 윗줄은 뒤집어 놓아야 접었을 때 바로 선다.
// 배치는 web-zine/js/imposition.js 와 같다: 위 5 4 3 2(180도), 아래 6 7 8 1.
// 배경은 쪽마다 4mm 안쪽에서 끝난다: 프린터 여백과 접는 오차가 있어도 흰 테두리가 고르게 남는다.
(function () {
  var W = 74.25, H = 105, SLOT = [5, 4, 3, 2, 6, 7, 8, 1], INK = '#1c1c1c', uid = 0;
  var PINK = '#f4a9c4', SKY = '#8ec9f5', YEL = '#fbd97a', SAGE = '#c3dcb8', RED = '#d8484c', LILAC = '#cdb9ee';
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  // ---- 스티커: [쪽, 모양, 색, x‰, y‰, 크기 0.1mm, 기울기]
  function burst(n, a, b) { var p = []; for (var i = 0; i < n * 2; i++) { var t = i * Math.PI / n - Math.PI / 2, k = i % 2 ? b : a * (i % 4 ? 1.05 : .95); p.push((12 + k * Math.cos(t)).toFixed(1) + ' ' + (12 + k * Math.sin(t)).toFixed(1)); } return 'M' + p.join('L') + 'Z'; }
  function petals(n, r, d) { var s = ''; for (var i = 0; i < n; i++) { var t = i * 2 * Math.PI / n - Math.PI / 2; s += '<circle cx="' + (12 + d * Math.cos(t)).toFixed(1) + '" cy="' + (12 + d * Math.sin(t)).toFixed(1) + '" r="' + r + '"/>'; } return s; }
  var FACE = '<path d="M9 10.5v1.6M15 10.3v1.6M8.8 15c2 2 4.4 2 6.4 0" fill="none"/>';
  var SHAPES = [
    ['별', '<path d="' + burst(5, 11, 5) + '"/>'],
    ['하트', '<path d="M12 7C10 1 2 1.500 1.600 8 1.500 14 7 18.500 12.200 22.500 17.500 18 22.800 13.500 22.300 7.600 21.600 1.300 13.800 1.600 12 7Z"/>'],
    ['반짝이', '<path d="M12.300.8C13 8 15.500 10.700 23 12 15.600 13.600 13.200 16 12 23.200 10.700 16 8.300 13.300 1 12.200 8.500 10.600 11 8 12.300.8Z"/>'],
    ['꽃', petals(5, 4.6, 6.2) + '<circle cx="12" cy="12" r="3.200" fill="#fff"/>'],
    ['웃는 얼굴', '<path d="M12 1.500C18.500 1.300 22.700 6 22.500 12.200 22.200 18.500 17.700 22.700 11.700 22.500 5.500 22.200 1.300 17.700 1.500 11.700 1.800 5.700 6 1.700 12 1.500Z"/>' + FACE],
    ['구름', '<path d="M6 19C1 19 .200 12.500 5 11.500 5 6 12 4 14.500 8.500 19 6.500 22.300 10.500 20.700 13.500 24.500 15 22.700 19 19 19 14.500 19.400 10 19.300 6 19Z"/>'],
    ['달', '<path d="M15.500 1.800C5.500 1 .800 9.500 3.500 16 6 22.500 15 24.500 20.500 18.500 11.500 18.500 8.500 9 15.500 1.800Z"/>'],
    ['번개', '<path d="M14.500.900L4 13.500 10.500 13.200 7.500 23.200 20 9.300 12.800 9.700Z"/>'],
    ['새싹', '<path d="M12 23C12.300 18 11.700 15 12 11.500" fill="none"/><path d="M12 12C5 12.500 1.500 8.500 1.300 3 8 2.500 12 6 12 12ZM12 13C12 7 15.500 3.500 22.700 4 22.500 10 18.500 13.200 12 13Z"/>'],
    ['리본', '<path d="M12 11C8 5 2 4 1.300 7 .800 11 1.200 15 2 17.500 5 18.500 9 16 12 13 15 16 19 18.500 22 17.300 23 14 23 10 22.500 6.700 21 4 15.500 5.500 12 11Z"/><circle cx="12" cy="12" r="2.500"/>']
  ];
  var WORDS = ['수고했어', '좋았다!', '최고야', '고마워', '또 보자'];
  var COLORS = ['#f0699c', '#f6bd3a', '#5cc08b', '#6aaef0', '#a583e0', '#f08a5d'];
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  function size(s) { return s[1] < SHAPES.length ? [s[5] / 10, s[5] / 10] : [WORDS[s[1] - SHAPES.length].length * s[5] * .044 + s[5] * .05, s[5] * .07]; }
  // 스티커가 접는 선에 걸리지 않게 가장자리에서 3mm 안쪽에 둔다
  function fix(s) {
    s = s.map(Math.round); s[0] = clamp(s[0], 1, 8); s[1] = clamp(s[1], 0, SHAPES.length + WORDS.length - 1); s[2] = clamp(s[2], 0, COLORS.length - 1); s[5] = clamp(s[5], 60, 240); s[6] = ((s[6] + 180) % 360 + 360) % 360 - 180;
    var z = size(s), t = Math.abs(s[6]) * Math.PI / 180, c = Math.abs(Math.cos(t)), d = Math.abs(Math.sin(t)), hx = (z[0] * c + z[1] * d) / 2 + 3, hy = (z[0] * d + z[1] * c) / 2 + 3;
    if (s[1] < SHAPES.length) hx = hy = z[0] / 2 + 3;
    s[3] = Math.round(clamp(s[3], hx / W * 1000, 1000 - hx / W * 1000)); s[4] = Math.round(clamp(s[4], hy / H * 1000, 1000 - hy / H * 1000));
    return s;
  }
  function parse(str) { return String(str || '').split(';').map(function (x) { return x.split(',').map(Number); }).filter(function (s) { return s.length === 7 && s.every(isFinite); }).slice(0, 40).map(fix); }
  function shape(t, c) { var o = SHAPES[t][1].replace(/ fill="[^"]*"/g, ''); // 흰 테두리: 칼선 딴 스티커처럼, 남색 표지에서도 선이 보이게
    return '<svg viewBox="-1 -1 26 26" aria-hidden="true"><g fill="#fff" stroke="#fff" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">' + o + '</g><g fill="' + c + '" stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">' + SHAPES[t][1] + '</g></svg>'; }
  function sticker(s, i) {
    var pos = 'left:' + s[3] / 10 + '%;top:' + s[4] / 10 + '%;--r:' + s[6] + 'deg;', c = COLORS[s[2]];
    if (s[1] < SHAPES.length) return '<div class="stk" data-i="' + i + '" style="' + pos + 'width:' + s[5] / 10 + 'mm;height:' + s[5] / 10 + 'mm">' + shape(s[1], c) + '</div>';
    return '<div class="stk word" data-i="' + i + '" style="' + pos + 'font-size:' + s[5] * .05 + 'mm;background:color-mix(in srgb,' + c + ' 48%,#fff)">' + WORDS[s[1] - SHAPES.length] + '</div>';
  }
  var SPOT = { 1: [[14, 17], [60, 18], [15, 88], [60, 87]], 2: [[62, 17], [11, 76], [64, 77]], 3: [[61, 17], [13, 31], [64, 90]], 4: [[62, 24], [13, 28], [65, 96]], 5: [[62, 16], [11, 74], [63, 73]], 6: [[62, 17], [66, 52], [9, 52]], 7: [[14, 16], [61, 17], [12, 70]], 8: [[63, 15], [10, 90], [65, 88]] };
  function auto(p) {
    var R = Math.random;
    return SPOT[p].map(function (q, i) { var word = i === 0 && p !== 1 && R() < .3, t = word ? SHAPES.length + Math.floor(R() * WORDS.length) : Math.floor(R() * SHAPES.length); return fix([p, t, Math.floor(R() * COLORS.length), (q[0] + R() * 3 - 1.5) / W * 1000, (q[1] + R() * 3 - 1.5) / H * 1000, word ? 90 : 95 + R() * 35, R() * 40 - 20]); });
  }

  // ---- 쪽 그림: 굵은 마커처럼 같은 선을 살짝 어긋나게 두 번 긋는다
  function ink(d, fill) { return '<path d="' + d + '" fill="' + (fill || 'none') + '" stroke="' + INK + '" stroke-width="1"/><path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width=".7" transform="translate(.28 .22)"/>'; }
  function dots(c) { var id = 'ht' + (++uid); return '<defs><pattern id="' + id + '" width="1.9" height="1.9" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><circle cx=".5" cy=".5" r=".36" fill="' + c + '"/><circle cx="1.45" cy="1.45" r=".27" fill="' + c + '"/></pattern></defs><path d="M4.500 4.300C26 3.800 50 4.400 70 4 70.500 36 69.900 70 70.300 100.800 48 101.300 26 100.700 4.100 101.100 4.500 70 3.900 36 4.500 4.300Z" fill="url(#' + id + ')"/>'; }
  function art(b) { return '<svg class="art" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round" fill="none">' + b + '</g></svg>'; }
  function hrt(x, y, s, c) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="M12 7C10 1 2 1.500 1.600 8 1.500 14 7 18.500 12.200 22.500 17.500 18 22.800 13.500 22.300 7.600 21.600 1.300 13.800 1.600 12 7Z" fill="' + c + '" stroke="' + INK + '" stroke-width="' + .8 / s + '"/></g>'; }
  function person(x, c) { return ink('M' + (x - 11) + ' 101C' + (x - 11) + ' 91 ' + (x - 6) + ' 87 ' + x + ' 87 ' + (x + 7) + ' 87 ' + (x + 11) + ' 92 ' + (x + 11) + ' 101', c) + ink('M' + (x - 9) + ' 93C' + (x - 14) + ' 86 ' + (x - 13) + ' 75 ' + (x - 11) + ' 66M' + (x + 9) + ' 93C' + (x + 14) + ' 86 ' + (x + 13) + ' 75 ' + (x + 11) + ' 66') + ink('M' + (x - 7) + ' 79C' + (x - 7) + ' 74 ' + (x - 3) + ' 71.500 ' + x + ' 71.500 ' + (x + 5) + ' 71.500 ' + (x + 7) + ' 75 ' + (x + 7) + ' 79 ' + (x + 6.6) + ' 84 ' + (x + 3) + ' 86.500 ' + x + ' 86.500 ' + (x - 4) + ' 86.300 ' + (x - 7) + ' 83 ' + (x - 7) + ' 79Z', '#fff') + '<path d="M' + (x - 2.4) + ' 77.500v1.300M' + (x + 2.6) + ' 77.500v1.300M' + (x - 2) + ' 81.500c1.300 1.400 3 1.400 4.300 0" stroke="' + INK + '" stroke-width=".8"/><circle cx="' + (x - 4.5) + '" cy="81" r="1" fill="' + PINK + '"/><circle cx="' + (x + 4.7) + '" cy="81" r="1" fill="' + PINK + '"/>'; }
  function scallop(x, y, r, n) { var d = ''; for (var i = 0; i <= n; i++) { var t = i * 2 * Math.PI / n, px = (x + r * Math.cos(t)).toFixed(1), py = (y + r * Math.sin(t)).toFixed(1); d += i ? 'A' + r * .24 + ' ' + r * .24 + ' 0 0 1 ' + px + ' ' + py : 'M' + px + ' ' + py; } return d + 'Z'; }

  // 각 쪽: 테이프 색, 테이프 자리, 답 칸 [왼쪽, 위, 너비, 높이](mm), 그림
  var PAGES = {
    2: { c: PINK, x: 'left:4mm', box: [15, 29.5, 44, 34], a: function () { return dots('#f3b6cb') + person(24, YEL) + person(50, SKY) + ink('M12 27C28 25 46 26.300 62.500 25.500 63.500 39 63 52 62 66.500 45 67.500 28 66.300 12.500 67.300 11 54 11.500 40 12 27Z', '#fff') + hrt(33.5, 88, .32, RED); } },
    3: { c: SKY, x: 'left:5mm', box: [15.5, 47, 37, 38], a: function () { return dots('#a5d3f0') + ink('M55.500 51C68 47 71.500 57 66.500 67 63.500 73 58 75 53 74', '#fff') + ink('M10.500 42C11.500 62 13 78 17 88 28 92 42 92 51 88 55 78 56.500 62 57 41.500 41 44.500 26 44.500 10.500 42Z', '#fff') + ink('M8 95.500C24 98.500 44 98.500 61 95') + '<g stroke="' + RED + '" stroke-width="1.2"><path d="M25 38C21 33 29 30 25 24M34 37C30 32 38 28 34 22M43 38C39 33 47 30 43 24"/></g>'; } },
    4: { c: YEL, x: 'left:4mm', box: [16, 52, 42, 36], a: function () { return dots('#f6d583') + ink('M37.500 50C37 42 38 36 37.200 30') + ink('M37.200 33C29 34 25 30 24.500 23.500 32 23 37 26 37.200 33ZM37.500 38C37.500 31 42 27.500 50 28 49.500 35 45 38.500 37.500 38Z', '#9fd08e') + ink('M12 48L5.800 39C14 36.500 22 36 30 36.500L28 49ZM62 47.500L68.800 38.500C60 36 53 36 45 36.500L47 49Z', '#f1c99a') + ink('M12 48C28 49.500 46 49.500 62 47.500L60.500 91C45 92.500 29 92.500 14 91.500Z', '#fff'); } },
    5: { c: SAGE, x: 'left:5mm', box: [18.5, 32, 37.5, 36], a: function () { return dots('#b9dcb0') + ink('M24 68L15 97 26 91.500 33 100 40 73Z', PINK) + ink('M50 68L59.500 96.500 48.500 91.500 41.500 99.500 34 73Z', SKY) + ink(scallop(37.2, 50, 27, 16), YEL) + ink('M37 26.500C51 26.300 60.500 37 60.500 50 60.300 63.500 50 73.500 37 73.300 23.500 73 13.800 63 13.900 50 14.100 36.500 24 26.700 37 26.500Z', '#fff'); } },
    6: { c: LILAC, x: 'left:4mm', box: [18.5, 29, 37.5, 37], a: function () { return dots('#d5c5f1') + ink('M8 64L16 56 58.500 55.500 66.500 63.500 65.500 97.500C46 99.500 27 99.500 9 98Z', SKY) + ink('M14.500 26.500C29 25 45 26 59.500 25.500L60 88 14 88.500Z', '#fff') + ink('M8 64L33.500 82C36 84 38.500 84 41 82L66.500 63.500 65.500 97.500C46 99.500 27 99.500 9 98Z', '#cfe8fa') + ink('M9 98L31 80.500M65.500 97.500L43.500 80') + hrt(30.3, 76, .58, RED); } },
    7: { box: [9, 28.5, 56, 24], a: function () { return '<g transform="translate(0 5)">' + ink('M27 81V69.500L45.500 69.300V84.500', '#fff') + ink('M23.500 71L36 60.500 49 70.700Z', RED) + ink('M33.500 80V74.500L38.500 74.300V82', YEL) + '</g>' + ink('M4 90C18 80 30 79 42 84 53 88 62 87 70.500 82L70.300 101 4.100 101.100Z', SAGE) + '<g stroke="' + INK + '" stroke-width=".8" fill="' + YEL + '"><path d="M62 65.500C65.300 65.300 67 67.500 66.900 70 66.700 72.700 64.700 74.300 62 74.200 59.300 74 57.700 72 57.800 69.800 58 67.300 59.700 65.600 62 65.500Z"/></g>'; } }
  };
  function at(b) { return 'left:' + b[0] + 'mm;top:' + b[1] + 'mm;width:' + b[2] + 'mm;height:' + b[3] + 'mm'; }
  function lines(b, n) { return '<div class="lines" style="' + at(b) + '">' + '<i></i>'.repeat(n) + '</div>'; }
  function tape(t, c, x, r) { return '<p class="tape" style="' + x + ';background:' + c + ';transform:rotate(' + r + 'deg)">' + esc(t) + '</p>'; }

  function page(n, r, st) {
    var h;
    if (n === 1) h = art('<path d="M4.500 4.300C26 3.800 50 4.400 70 4 70.500 36 69.900 70 70.300 100.800 48 101.300 26 100.700 4.100 101.100 4.500 70 3.900 36 4.500 4.300Z" fill="#0d1b26"/><path d="M37 32C33 20 18.500 16.500 11.500 24 4.500 32 6.500 45 14.500 55 21 64 30 71 38 78 47 71 56 64 62 55 69 45 69 33 61.500 26 53 19.500 40 22 37 32Z" stroke="#b23a3a" stroke-width="1.2"/><path d="M22 60q2.500-2.400 5 0t5 0 5 0 5 0 5 0 5 0" stroke="' + SKY + '" stroke-width=".9"/>') +
      '<p class="mid" style="top:35mm;font-size:12mm;line-height:1;color:#fff">Bye<br>2026</p>' + (r.name ? '<p class="mid" style="top:83.500mm"><span style="display:inline-block;background:' + YEL + ';padding:0 3.500mm;transform:rotate(-2deg);max-width:60mm">' + esc(r.name) + '의 회고진</span></p>' : '<p class="mid" style="top:83.500mm"><span style="display:inline-block;background:' + YEL + ';padding:0 3.500mm;transform:rotate(-2deg);width:52mm;text-align:right">의 회고진</span></p>');
    else if (n === 8) h = art(dots('#a5d3f0') + ink('M10 23C28 21.500 47 22.500 64.500 21.800 65 45 64.300 68 64.600 90 46 91 28 90 10.300 91 9.500 68 10.500 45 10 23Z', '#fff')) + tape('친구들의 한마디 ♡', PINK, 'left:5mm', -2) + lines([14, 24, 46.5, 62], 8) + '<p class="mid" style="top:93.500mm;font-size:3.600mm">2026. 12. 29. 함께 만들었어요</p>';
    else {
      var P = PAGES[n], i = n - 2, v = r.a[i];
      h = art(P.a()) + (n === 7 ? '<p class="mid" style="top:20.500mm">2026년은 나에게</p><p class="mid" style="top:53mm">한 해였다.</p>' : tape(window.BYE_Q[i].t, P.c, P.x, i % 2 ? 1.5 : -2)) +
        (v ? '<div class="ans" style="' + at(P.box) + '"><span>' + esc(v) + '</span></div>' : lines(P.box, n === 7 ? 3 : 4));
    }
    return '<div class="pg" data-p="' + n + '">' + h + st.map(function (s, k) { return s[0] === n ? sticker(s, k) : ''; }).join('') + '</div>';
  }
  function sheet(r) {
    var st = parse(r.st);
    return '<section class="sheet" aria-label="' + (esc(r.name) || '빈') + ' 회고진">' + SLOT.map(function (n, i) { return '<div class="slot' + (i < 4 ? ' up' : '') + '" style="left:' + (i % 4) * W + 'mm;top:' + (i < 4 ? 0 : H) + 'mm">' + page(n, r, st) + '</div>'; }).join('') +
      // 접는 자리 눈금(가장자리 3~7mm)과 가운데 자르는 선
      '<svg class="fold" viewBox="0 0 297 210" aria-hidden="true"><g stroke="#8a959e" stroke-width=".25" fill="none"><path d="M74.250 0v7M148.500 0v7M222.750 0v7M74.250 203v7M148.500 203v7M222.750 203v7M0 105h7M290 105h7"/><path d="M74.250 105H222.750" stroke-dasharray="2 1.5" stroke="#444"/></g></svg></section>';
  }
  // 긴 답은 칸에 들어갈 때까지 글씨를 줄인다(줄 간격은 그대로)
  function fit(root) {
    root.querySelectorAll('.ans').forEach(function (b) {
      var s = b.firstChild, z = b.closest('[data-p="7"]') ? 7.5 : 6.6;
      do { s.style.fontSize = z + 'mm'; z -= .15; } while (z >= 2.6 && (s.offsetHeight > b.clientHeight || s.scrollWidth > b.clientWidth));
    });
  }
  window.Zine = { sheet: sheet, page: page, fit: fit, parse: parse, fix: fix, auto: auto, shape: shape, SHAPES: SHAPES, WORDS: WORDS, COLORS: COLORS, str: function (a) { return a.map(function (s) { return s.join(','); }).join(';'); } };
})();
