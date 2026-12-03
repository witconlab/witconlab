import { EVENT, BOOTHS, KEYWORDS, SIGNALS, PROGRAM, OTHER, PUBLIC, isBooth, sessionAt } from './data.js';
import { computeMatches, connections, themeTables } from './match.js';
import { call, getMe, saveMe, newId, isPractice } from './api.js';
import { TASTES, ready } from './taste-data.js';

const view = document.getElementById('view');
document.getElementById('practice').hidden = !isPractice();
const boothById = Object.fromEntries(BOOTHS.map((b) => [b.id, b]));
const sigById = Object.fromEntries(SIGNALS.map((s) => [s.id, s]));
let data = { profiles: [], signals: [], revealed: false };
let timer = null;

// 글자는 항상 textContent로 넣는다 (참여자가 쓴 이름·한마디가 섞이므로)
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const sec = (label, ...kids) => h('section', { class: 'sec' }, h('p', { class: 'label' }, label), ...kids);
const affOf = (p) => (isBooth(p.org) ? (boothById[p.org] || {}).short : p.aff || (p.org === PUBLIC ? '개인 참여' : '공동체·기관'));
const consultant = (b) => b.consultant ? `${b.consultant} 컨설턴트` : '담당 컨설턴트';

async function load() {
  try { data = await call('state'); } catch (e) { /* 마지막 자료로 계속 보여 준다 */ }
}

// ---------- 행사 안내 ----------
function home() {
  const me = getMe();
  const now = sessionAt();
  return [
    !me && h('div', { class: 'card' },
      h('h3', {}, '처음 오셨나요?'),
      h('p', { class: 'small muted' }, '공동체에서 오셨든 개인으로 오셨든, 내가 가진 것과 필요한 것을 적으면 서로 맞는 사람과 연결돼요.'),
      h('a', { class: 'btn', href: '#me', style: 'text-align:center;text-decoration:none' }, '내 정보 만들기')),
    sec('오늘의 세 걸음',
      h('div', { class: 'steps' },
        h('div', { class: 'card' }, h('b', {}, 'SHARE'), h('span', { class: 'small' }, '가진 것·필요한 것 적기')),
        h('div', { class: 'card' }, h('b', {}, 'SEND'), h('span', { class: 'small' }, '부스 성과 듣고 시그널')),
        h('div', { class: 'card' }, h('b', {}, 'CONNECT'), h('span', { class: 'small' }, '맞는 사람과 테이블에서')))),
    sec('오늘의 세션', ...PROGRAM.map((p, i) => h('div', { class: 'card' + (i === now ? ' now' : '') },
      h('div', { class: 'row' }, h('span', { class: 'tag' }, `${p.time}~${p.end}`), i === now && h('span', { class: 'tag ok' }, '지금')),
      h('h3', {}, `${p.en} · ${p.name}`),
      h('p', { class: 'small' }, h('b', {}, p.concept)),
      h('p', { class: 'small muted' }, p.what)))),
    sec('여섯 마을의 부스', ...BOOTHS.map((b) => h('a', { class: 'card', href: '#' + b.id, style: 'text-decoration:none;color:inherit' },
      h('div', { class: 'row' }, h('span', { class: 'tag plain' }, b.gu), h('h3', {}, b.name)),
      h('p', { class: 'small' }, b.line),
      h('p', { class: 'small muted' }, consultant(b))))),
    sec('보낼 수 있는 시그널', h('div', { class: 'sig' }, SIGNALS.map((s) =>
      h('div', { class: 'card', style: 'padding:12px;gap:2px' }, h('b', { class: 'small' }, s.name), h('span', { class: 'small muted' }, `“${s.say}”`))))),
    sec('알아 두세요', h('div', { class: 'card small' },
      h('p', {}, '· 오늘은 공동체 활동가와 일반 참여자가 함께해요. 여성친화마을 일을 하며 내가 나눌 수 있는 것과 필요한 것을 적어 주세요.'),
      h('p', {}, '· [연결] 탭에서 내가 필요한 것을 가진 사람, 내가 가진 것이 필요한 사람을 바로 볼 수 있어요.'),
      h('p', {}, '· 부스는 정해진 순서 없이 자유롭게 돌아요. 부스마다 담당 컨설턴트가 성과를 설명해 드려요.'),
      h('p', {}, '· 부스에 붙은 QR을 찍으면 그 부스의 시그널 보내기가 바로 열려요.'),
      h('p', {}, `· ${EVENT.revealAt}에 라이브월에서 매칭 결과가 공개되고, 컨설팅 테이블로 이동해요.`),
      h('p', {}, '· 시그널과 한마디는 라이브월 화면에 공동체 이름으로 보여요.'),
      h('p', {}, '· 주차는 나가실 때 한꺼번에 정산해요.'))),
    sec('사전신청', h('div', { class: 'card small' },
      h('p', {}, `공동체마다 ${EVENT.applyMin}명은 꼭 신청해 주세요. 개인 신청도 받아요. 마감 ${EVENT.applyBy}`),
      h('a', { href: 'apply.html' }, '사전신청 하러 가기'))),
    sec('운영진용 화면', h('div', { class: 'card small' },
      h('a', { href: 'screen.html' }, '라이브월 (메인 스크린 · 매칭 공개)'),
      h('a', { href: 'guide.html' }, '컨설턴트 가이드 (부스별)'))),
  ];
}

// ---------- 내 정보 ----------
function me() {
  const cur = getMe() || { give: [], take: [] };
  const state = { give: new Set(cur.give), take: new Set(cur.take) };
  let kind = cur.org === PUBLIC ? 'public' : 'group';
  const err = h('p', { class: 'err', role: 'alert' });
  const name = h('input', { type: 'text', id: 'f-name', maxlength: 20, value: cur.name || '', autocomplete: 'nickname' });
  const org = h('select', { id: 'f-org' },
    h('option', { value: '' }, '골라 주세요'),
    BOOTHS.map((b) => h('option', { value: b.id, selected: cur.org === b.id }, `${b.name} (${b.gu})`)),
    h('option', { value: OTHER, selected: cur.org === OTHER }, '그 밖의 공동체·기관'));
  const aff = h('input', { type: 'text', id: 'f-aff', maxlength: 30, value: cur.aff || '' });
  const affLabel = h('span', {});
  const orgField = h('label', { class: 'field' }, h('span', {}, '소속 공동체'), org);
  const affField = h('label', { class: 'field' }, affLabel, aff);
  const kindBtn = (k, label) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(kind === k) }, label);
    b.addEventListener('click', () => { kind = k; sync(); });
    return b;
  };
  const kGroup = kindBtn('group', '공동체에서 왔어요'), kPublic = kindBtn('public', '개인으로 왔어요');
  function sync() {
    kGroup.setAttribute('aria-pressed', String(kind === 'group'));
    kPublic.setAttribute('aria-pressed', String(kind === 'public'));
    orgField.hidden = kind !== 'group';
    affField.hidden = kind === 'group' && org.value !== OTHER;
    affLabel.textContent = kind === 'group' ? '공동체·기관 이름' : '소속이나 사는 곳 (선택)';
    aff.placeholder = kind === 'group' ? '예: ○○마을 공동체' : '예: 북구 주민, ○○센터';
  }
  org.addEventListener('change', sync);
  const chips = (key) => h('div', { class: 'chips' }, KEYWORDS.map((k) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state[key].has(k)) }, k);
    b.addEventListener('click', () => {
      if (state[key].has(k)) state[key].delete(k);
      else if (state[key].size < 5) state[key].add(k);
      else { err.textContent = '5개까지 고를 수 있어요.'; return; }
      err.textContent = '';
      b.setAttribute('aria-pressed', String(state[key].has(k)));
    });
    return b;
  }));
  const giveNote = h('input', { type: 'text', id: 'f-give-note', maxlength: 60, value: cur.giveNote || '', placeholder: '한 줄로 더 (선택) 예: 토요일 오전에 마을회관을 빌려줄 수 있어요' });
  const takeNote = h('input', { type: 'text', id: 'f-take-note', maxlength: 60, value: cur.takeNote || '', placeholder: '한 줄로 더 (선택) 예: 내년 공모사업 계획서를 같이 볼 사람' });
  const save = h('button', { class: 'btn', type: 'submit' }, '저장하고 연결 보기');
  const form = h('form', { class: 'sec' },
    h('div', { class: 'field' }, h('span', {}, '어떻게 오셨어요?'), h('div', { class: 'sig' }, kGroup, kPublic)),
    h('label', { class: 'field' }, h('span', {}, '이름 또는 별명'), name),
    orgField, affField,
    h('div', { class: 'field' }, h('span', {}, '내가 가진 것 (나눌 수 있는 것)'), h('span', { class: 'small muted' }, '여성친화마을 일을 하며 다른 분께 나눌 수 있는 것 · 5개까지'), chips('give'), giveNote),
    h('div', { class: 'field' }, h('span', {}, '내가 필요한 것'), h('span', { class: 'small muted' }, '우리 마을·내 활동에 도움이 될 것 · 5개까지'), chips('take'), takeNote),
    h('p', { class: 'small muted' }, '이름, 소속, 가진 것·필요한 것은 오늘 참여자의 [연결] 탭과 라이브월에 보여요. 연락처는 받지 않아요.'),
    err, save);
  sync();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!name.value.trim()) { err.textContent = '이름을 적어 주세요.'; name.focus(); return; }
    if (kind === 'group' && !org.value) { err.textContent = '소속 공동체를 골라 주세요.'; org.focus(); return; }
    if (kind === 'group' && org.value === OTHER && !aff.value.trim()) { err.textContent = '공동체·기관 이름을 적어 주세요.'; aff.focus(); return; }
    if (!state.give.size && !state.take.size) { err.textContent = '가진 것이나 필요한 것을 하나 이상 골라 주세요.'; return; }
    const profile = { id: cur.id || newId(), name: name.value.trim(), org: kind === 'public' ? PUBLIC : org.value, group: 1, // 조 없음 (서버 칸만 유지)
      aff: kind === 'group' && isBooth(org.value) ? '' : aff.value.trim(),
      give: [...state.give], take: [...state.take], giveNote: giveNote.value.trim(), takeNote: takeNote.value.trim() };
    save.disabled = true; save.textContent = '저장하는 중…';
    try {
      await call('join', { profile });
      saveMe(profile);
      location.hash = sessionStorage.getItem('signal.next') || '#result';
      try { sessionStorage.removeItem('signal.next'); } catch (e) {}
    } catch (ex) {
      err.textContent = ex.message; save.disabled = false; save.textContent = '저장하고 연결 보기';
    }
  });
  return [h('h2', {}, cur.id ? '내 정보 고치기' : '내 정보 만들기'), form];
}

function needMe() {
  // 부스 QR로 처음 들어온 분은 내 정보를 만든 뒤 그 부스로 돌아온다
  try { if (/^#b\d$/.test(location.hash)) sessionStorage.setItem('signal.next', location.hash); } catch (e) {}
  return [h('div', { class: 'card' }, h('h3', {}, '먼저 내 정보를 만들어 주세요'),
    h('a', { class: 'btn', href: '#me', style: 'text-align:center;text-decoration:none' }, '내 정보 만들기'))];
}

// ---------- 부스 (자유 관람, 부스 QR은 #b1~#b6) ----------
function boothCard(b, my) {
  const sent = (kind) => data.signals.some((s) => s.from === my.id && s.to === b.id && s.kind === kind);
  const mine = b.id === my.org;
  const note = h('input', { type: 'text', id: 'msg-' + b.id, maxlength: 80, placeholder: '한마디 남기기 (선택, 라이브월에 보여요)' });
  const err = h('p', { class: 'err', role: 'alert' });
  const buttons = SIGNALS.map((s) => {
    const btn = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(sent(s.id)) }, s.name, h('small', {}, s.say));
    btn.addEventListener('click', async () => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.disabled = true;
      const signal = { from: my.id, to: b.id, kind: s.id, msg: note.value.trim() };
      try {
        await call(on ? 'signal' : 'unsignal', { signal });
        data.signals = on ? data.signals.concat(signal)
          : data.signals.filter((x) => !(x.from === my.id && x.to === b.id && x.kind === s.id));
        btn.setAttribute('aria-pressed', String(on)); err.textContent = '';
      } catch (ex) { err.textContent = ex.message; }
      btn.disabled = false;
    });
    return btn;
  });
  const done = SIGNALS.some((s) => sent(s.id));
  return h('div', { class: 'card' + (location.hash === '#' + b.id ? ' now' : ''), id: 'card-' + b.id },
    h('div', { class: 'row' }, h('span', { class: 'tag plain' }, b.gu), done && h('span', { class: 'tag ok' }, '시그널 보냄'),
      h('span', { class: 'small muted' }, consultant(b))),
    h('h3', {}, b.name),
    h('p', { class: 'small' }, h('b', {}, b.line)),
    h('p', { class: 'small muted' }, b.did),
    h('p', { class: 'small' }, h('b', {}, '체험 '), b.try),
    ready(TASTES[b.id]) && h('a', { class: 'btn ghost', href: 'taste.html#' + b.id, style: 'text-align:center;text-decoration:none' }, `휴대폰으로 맛보기 · ${TASTES[b.id].title}`),
    mine ? h('p', { class: 'small muted' }, '우리 공동체 부스예요. 찾아온 분들께 이야기를 보태 주세요.')
      : [h('p', { class: 'label' }, '시그널 보내기 · 여러 개 골라도 돼요'), h('div', { class: 'sig' }, buttons), note, err]);
}

function booths() {
  const my = getMe();
  if (!my) return needMe();
  const count = BOOTHS.filter((b) => b.id !== my.org && data.signals.some((s) => s.from === my.id && s.to === b.id)).length;
  const others = BOOTHS.filter((b) => b.id !== my.org).length;
  return [
    h('div', { class: 'row' }, h('h2', {}, '성과 발표 부스'), h('span', { class: 'small muted' }, `시그널 보낸 부스 ${count}/${others}`)),
    h('p', { class: 'small muted' }, '순서 없이 자유롭게 돌아요. 컨설턴트의 설명을 듣고 마음에 든 곳에 시그널을 보내 주세요. 부스의 QR을 찍으면 그 부스가 바로 열려요.'),
    ...BOOTHS.map((b) => boothCard(b, my)),
  ];
}

function oneBooth(id) {
  const my = getMe();
  if (!my) return needMe();
  const b = boothById[id];
  return [h('a', { href: '#booths', class: 'small' }, '← 부스 전체 보기'), boothCard(b, my)];
}

// ---------- 연결 (가진 것·필요한 것으로 맞는 사람 + 공개 뒤 테이블) ----------
function connCard(c) {
  return h('div', { class: 'card' },
    h('div', { class: 'row' },
      c.mutual ? h('span', { class: 'tag ok' }, '서로 주고받아요') : c.booth ? h('span', { class: 'tag plain' }, '부스') : null,
      h('b', {}, c.who), c.person && h('span', { class: 'small muted' }, affOf(data.profiles.find((p) => p.id === c.person) || {}))),
    c.iGet.length ? h('p', { class: 'small' }, h('b', {}, '나에게 줄 수 있는 것 '), c.iGet.join(', ')) : null,
    c.iGive.length ? h('p', { class: 'small' }, h('b', {}, '내가 줄 수 있는 것 '), c.iGive.join(', ')) : null,
    c.note ? h('p', { class: 'msg' }, `“${c.note}”`) : null);
}

function result() {
  const my = getMe();
  if (!my) return needMe();
  const fresh = data.profiles.find((p) => p.id === my.id) || my;
  const conns = connections(data.profiles.some((p) => p.id === my.id) ? data.profiles : data.profiles.concat(my), my.id);
  const people = conns.filter((c) => c.person), booths = conns.filter((c) => c.booth);
  const mutual = people.filter((c) => c.mutual).length;
  const m = computeMatches(data.profiles, data.signals);
  const p = m.personal(my.id);
  const { themes, themeOf } = themeTables(data.profiles);
  const mySent = data.signals.filter((s) => s.from === my.id);

  const seat = !data.revealed
    ? h('div', { class: 'card' }, h('p', { class: 'label' }, 'SIGNAL MATCHING'),
        h('h2', {}, `${EVENT.revealAt}에 라이브월에서 내 테이블이 공개돼요`),
        h('p', { class: 'small muted' }, `부스에 보낸 시그널 ${mySent.length}개`))
    : h('div', { class: 'card now' }, h('p', { class: 'label' }, '나의 자리'),
        p && p.table ? [h('p', { class: 'big' }, `${p.table}번 컨설팅 테이블`),
          h('p', { class: 'small' }, '서로 시그널을 보낸 공동체와 컨설턴트가 함께 앉아요.')]
          : [h('h2', {}, themeOf(fresh) ? `오픈 테이블 · ${themeOf(fresh)}` : '오픈 테이블 · 자유 주제'),
            h('p', { class: 'small' }, '같은 것을 필요로 하거나 가진 분들이 모이는 테이블이에요. 아래 연결된 분들을 찾아 인사해 보세요.')]);
  const pairs = data.revealed ? m.pairs.filter((pr) => pr.a === my.org || pr.b === my.org) : [];
  return [
    seat,
    pairs.length ? sec('MATCH! 우리 공동체와 서로 시그널을 보냈어요', pairs.map((pr) => {
      const other = pr.a === my.org ? pr.b : pr.a;
      return h('div', { class: 'card' }, h('div', { class: 'row' }, h('span', { class: 'tag ok' }, 'MATCH'),
        h('b', {}, boothById[other].name), pr.table && h('span', { class: 'small muted' }, `${pr.table}번 컨설팅 테이블`)));
    })) : null,
    sec(`나와 연결될 사람 ${people.length}명${mutual ? ` · 서로 주고받는 짝 ${mutual}명` : ''}`,
      people.length ? people.slice(0, 12).map(connCard)
        : h('div', { class: 'card small muted' }, '아직 맞는 분이 없어요. 참여자가 늘수록 새로 나타나요. [내 정보]에서 키워드를 더 골라 봐도 좋아요.')),
    booths.length ? sec('내가 필요한 것을 가진 부스', booths.map(connCard)) : null,
    data.revealed && themes.length ? sec('오늘의 오픈 테이블 주제', h('div', { class: 'chips' }, themes.map((t) => h('span', { class: 'tag plain' }, t)))) : null,
    p && p.fromOthers.length ? sec(`우리 공동체가 받은 시그널 ${p.fromOthers.length}개`, p.fromOthers.map((s) => h('div', { class: 'card' },
      h('div', { class: 'row' }, h('b', {}, s.fromName || '익명'), h('span', { class: 'tag' }, sigById[s.kind].name)),
      s.msg && h('p', { class: 'msg' }, s.msg)))) : null,
    data.revealed && m.hot.length ? sec('HOT SIGNAL!', h('div', { class: 'card' },
      h('p', {}, m.hot.map((id) => boothById[id].name).join(', ')),
      h('p', { class: 'small muted' }, '가장 많은 시그널을 받은 공동체예요'))) : null,
  ];
}

const VIEWS = { home, me, booths, result };
async function render() {
  const name = (location.hash || '#home').slice(1);
  const fn = boothById[name] ? () => oneBooth(name) : VIEWS[name] || home;
  document.querySelectorAll('nav.tabs a').forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + (boothById[name] ? 'booths' : VIEWS[name] ? name : 'home')));
  document.querySelectorAll('nav.tabs a[aria-current]').forEach((a) => a.setAttribute('aria-current', 'page'));
  if (fn !== home && fn !== me) await load();
  view.replaceChildren(...fn().flat().filter(Boolean));
  clearInterval(timer);
  if (fn === result) timer = setInterval(async () => { await load(); view.replaceChildren(...result().flat().filter(Boolean)); }, 15000);
  window.scrollTo(0, 0);
}
addEventListener('hashchange', render);
render();
