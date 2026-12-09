import { EVENT, BOOTHS, KEYWORDS, SIGNALS, PROGRAM, TOUR, OTHER, PUBLIC, STAFF, isStaff, QUESTIONS, tableQuestion, isBooth, sessionAt } from './data.js';
import { computeMatches, connections, seatTables, assignGroups, route, tourNow } from './match.js';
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
        h('div', { class: 'card' }, h('b', {}, '① 적기'), h('span', { class: 'small' }, '가진 것·필요한 것 적기')),
        h('div', { class: 'card' }, h('b', {}, '② 보내기'), h('span', { class: 'small' }, '조별로 부스 돌며 시그널')),
        h('div', { class: 'card' }, h('b', {}, '③ 만나기'), h('span', { class: 'small' }, '내 테이블에서 연결')))),
      h('a', { class: 'btn ghost', href: 'how.html', style: 'text-align:center;text-decoration:none' }, '시그널 보내는 방법 보기'),
    sec('오늘의 세션', ...PROGRAM.map((p, i) => h('div', { class: 'card' + (i === now ? ' now' : '') },
      h('div', { class: 'row' }, h('span', { class: 'tag' }, `${p.time}~${p.end}`), i === now && h('span', { class: 'tag ok' }, '지금')),
      h('h3', {}, p.name),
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
      h('p', {}, `· 10명씩 ${TOUR.groups}조로 나눠 부스를 돌아요. 부스마다 ${TOUR.listen}분 설명을 듣고, 종이 울리면 ${TOUR.move}분 안에 다음 부스로 옮겨요. 내 조와 순서는 [부스] 탭 맨 위에 있어요.`),
      h('p', {}, '· 부스에 붙은 QR을 찍으면 그 부스의 시그널 보내기가 바로 열려요.'),
      h('p', {}, `· ${EVENT.revealAt}에 라이브월에서 매칭 결과가 공개되면, [연결] 탭에 뜬 내 테이블로 이동해요.`),
      h('p', {}, '· 시그널은 한 사람 한 사람이 직접 보내요. 라이브월에는 이름 대신 소속(또는 \'참여자\')으로 보여요.'),
      h('p', {}, '· 주차는 나가실 때 한꺼번에 정산해요.'))),
    sec('사전신청', h('div', { class: 'card small' },
      h('p', {}, `공동체마다 ${EVENT.applyMin}명은 꼭 신청해 주세요. 개인 신청도 받아요. 행사 당일 현장 신청도 가능해요.`),
      h('a', { href: 'apply.html' }, '사전신청 하러 가기'))),
    sec('운영진용 화면', h('div', { class: 'card small' },
      h('a', { href: 'screen.html' }, '라이브월 (메인 스크린 · 매칭 공개)'),
      h('a', { href: 'stage.html' }, '무대 화면 (여는 시간·인사말씀·방법·투어·공개, ←→로 넘기기)'),
      h('a', { href: 'reception.html' }, '접수처 화면 (포스터 + 등록 QR + 등록 현황)'),
      h('a', { href: 'tables.html' }, '테이블 안내판 인쇄 (A5 양면)'),
      h('a', { href: 'ops.html' }, '총괄 운영 시스템 가이드'),
      h('a', { href: 'guide.html' }, '컨설턴트 가이드 (부스별)'))),
  ];
}

// ---------- 내 정보 ----------
function me() {
  const cur = getMe() || { give: [], take: [] };
  const state = { give: new Set(cur.give), take: new Set(cur.take) };
  let kind = isStaff(cur) ? 'staff' : cur.org === PUBLIC ? 'public' : 'group';
  const err = h('p', { class: 'err', role: 'alert' });
  const name = h('input', { type: 'text', id: 'f-name', maxlength: 20, value: cur.name || '', autocomplete: 'nickname' });
  const org = h('select', { id: 'f-org' },
    h('option', { value: '' }, '골라 주세요'),
    BOOTHS.map((b) => h('option', { value: b.id, selected: cur.org === b.id }, `${b.name} (${b.gu})`)),
    h('option', { value: OTHER, selected: cur.org === OTHER }, '그 밖의 공동체·기관'));
  const aff = h('input', { type: 'text', id: 'f-aff', maxlength: 24, value: isStaff(cur) ? String(cur.aff).replace(/^관계자\s*·?\s*/, '') : cur.aff || '' });
  const affLabel = h('span', {});
  const orgField = h('label', { class: 'field' }, h('span', {}, '소속 공동체'), org);
  const affField = h('label', { class: 'field' }, affLabel, aff);
  const kindBtn = (k, label) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(kind === k) }, label);
    b.addEventListener('click', () => { kind = k; sync(); });
    return b;
  };
  const kGroup = kindBtn('group', '공동체에서 왔어요'), kPublic = kindBtn('public', '개인으로 왔어요'), kStaff = kindBtn('staff', '관계자예요 (재단·컨설턴트·운영진)');
  function sync() {
    kGroup.setAttribute('aria-pressed', String(kind === 'group'));
    kPublic.setAttribute('aria-pressed', String(kind === 'public'));
    kStaff.setAttribute('aria-pressed', String(kind === 'staff'));
    staffNote.hidden = kind !== 'staff';
    orgField.hidden = kind !== 'group';
    affField.hidden = kind === 'group' && org.value !== OTHER;
    affLabel.textContent = kind === 'group' ? '공동체·기관 이름' : kind === 'staff' ? '역할 (선택)' : '소속이나 사는 곳 (선택)';
    aff.placeholder = kind === 'group' ? '예: ○○마을 공동체' : kind === 'staff' ? '예: 재단, 컨설턴트, 운영진' : '예: 북구 주민, ○○센터';
  }
  const staffNote = h('p', { class: 'small muted' }, '관계자는 조와 테이블 배정에서 빠져요. 시그널은 똑같이 보낼 수 있어요. 가진 것·필요한 것은 골라도 되고 안 골라도 돼요.');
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
    h('div', { class: 'field' }, h('span', {}, '어떻게 오셨어요?'), h('div', { class: 'sig' }, kGroup, kPublic, kStaff), staffNote),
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
    if (kind !== 'staff' && !state.give.size && !state.take.size) { err.textContent = '가진 것이나 필요한 것을 하나 이상 골라 주세요.'; return; }
    const profile = { id: cur.id || newId(), name: name.value.trim(), org: kind === 'group' ? org.value : PUBLIC, group: 1, // 조 없음 (서버 칸만 유지)
      aff: kind === 'staff' ? [STAFF, aff.value.trim().replace(/^관계자\s*·?\s*/, '')].filter(Boolean).join(' · ').slice(0, 30)
        : kind === 'group' && isBooth(org.value) ? '' : aff.value.trim(),
      give: [...state.give], take: [...state.take], giveNote: giveNote.value.trim(), takeNote: takeNote.value.trim() };
    save.disabled = true; save.textContent = '저장하는 중…';
    try {
      const first = !cur.id;
      await call('join', { profile });
      saveMe(profile);
      const next = sessionStorage.getItem('signal.next') || '#booths';
      try { sessionStorage.removeItem('signal.next'); } catch (e) {}
      if (first) { await load(); await signalOn(profile, assignGroups(data.profiles).get(profile.id)); }
      location.hash = next;
    } catch (ex) {
      err.textContent = ex.message; save.disabled = false; save.textContent = '저장하고 연결 보기';
    }
  });
  return [h('h2', {}, cur.id ? '내 정보 고치기' : '내 정보 만들기'), form];
}

// 처음 등록하면: 하트 선이 그려지며 시그널이 퍼지고, 내 조 번호가 뜬다 (누르거나 6초 뒤 닫힘)
function signalOn(profile, group) {
  const LINE = 'M0 70 C12 70 24 66 34 58 C12 40 8 18 22 12 C30 9 36 15 37 22 C38 15 45 9 53 12 C68 19 60 42 34 58 C70 78 120 30 190 60 S320 92 400 40';
  const box = h('div', { class: 'signal-on', role: 'dialog', 'aria-live': 'assertive' });
  box.innerHTML = `<div class="waves"><i></i><i></i><i></i></div><svg viewBox="0 0 400 96" aria-hidden="true"><path d="${LINE}"/></svg>`;
  box.append(h('p', { class: 'on-t' }, '시그널 ON!'),
    h('p', { class: 'on-n' }, `${profile.name}님, 등록됐어요`),
    group ? h('p', { class: 'on-g' }, `${group}조`) : '',
    group ? h('p', { class: 'on-s' }, `${group}번 부스에서 시작해요 · 내 조 자리에 앉아 기다려 주세요`) : h('p', { class: 'on-s' }, isStaff(profile) ? '관계자로 등록했어요 · 조 없이 자유롭게 다녀요' : '[부스] 탭에서 내 조를 확인해 주세요'),
    h('button', { class: 'btn', type: 'button' }, '내 투어 보기'));
  document.body.append(box);
  return new Promise((done) => {
    const close = () => { clearTimeout(t); box.remove(); done(); };
    const t = setTimeout(close, 6000);
    box.addEventListener('click', close);
  });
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
  const group = assignGroups(data.profiles).get(my.id);
  const stops = group ? route(group) : [];
  const now = tourNow(new Date());
  const map = h('div', { class: 'card' }, h('p', { class: 'label' }, '부스 위치 (무대 쪽에서 본 모습)'),
    h('img', { src: 'img/layout.png', alt: '행사장 부스 배치: 오른쪽 앞부터 1·2·3번, 왼쪽 앞부터 4·5·6번, 가운데 안쪽 인사이트존', style: 'width:100%;border-radius:10px' }),
    h('p', { class: 'small muted' }, '오른쪽 1·2·3번, 왼쪽 4·5·6번, 가운데 안쪽은 인사이트존이에요.'));
  return [
    map,
    group ? h('div', { class: 'card now' }, h('p', { class: 'label' }, '나의 투어'),
      h('p', { class: 'big' }, `${group}조`),
      h('p', { class: 'small' }, `${group}번 부스에서 시작해요. 부스마다 ${TOUR.listen}분 듣고, 종이 울리면 ${TOUR.move}분 안에 다음 부스로.`),
      h('div', { class: 'tl' }, stops.flatMap((x, k) => [h('span', { class: 't' }, x.from),
        h('span', {}, k === now.stop ? h('b', {}, `${x.no}번 ${x.booth.short} ← 지금`) : `${x.no}번 ${x.booth.short}`)])))
      : h('div', { class: 'card small muted' }, isStaff(my) ? '관계자는 조가 없어요. 부스를 자유롭게 돌며 시그널을 보낼 수 있어요.' : '내 정보를 저장하면 잠시 뒤 내 조가 나와요. 안 보이면 새로고침해 주세요.'),
    h('div', { class: 'row' }, h('h2', {}, '성과 발표 부스'), h('span', { class: 'small muted' }, `시그널 보낸 부스 ${count}/${others}`)),
    h('p', { class: 'small muted' }, '컨설턴트의 설명을 듣고 마음에 든 곳에 시그널을 보내 주세요. 부스의 QR을 찍으면 그 부스가 바로 열려요. '),
    h('a', { href: 'how.html', class: 'small' }, '시그널 보내는 방법'),
    ...(stops.length ? stops.map((x) => x.booth) : BOOTHS).map((b) => boothCard(b, my)),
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
  const conns = connections(data.profiles.some((p) => p.id === my.id) ? data.profiles : data.profiles.concat(my), my.id);
  const people = conns.filter((c) => c.person), booths = conns.filter((c) => c.booth);
  const mutual = people.filter((c) => c.mutual).length;
  const m = computeMatches(data.profiles, data.signals);
  const p = m.personal(my.id);
  const seat6 = seatTables(data.profiles, data.signals);
  const myTable = seat6.tableOf.get(my.id);
  const mySent = data.signals.filter((s) => s.from === my.id);

  const seat = !data.revealed
    ? h('div', { class: 'card' }, h('p', { class: 'label' }, '매칭 공개'),
        h('h2', {}, `${EVENT.revealAt}에 라이브월에서 내 테이블이 공개돼요`),
        h('p', { class: 'small muted' }, `부스에 보낸 시그널 ${mySent.length}개`))
    : h('div', { class: 'card now' }, h('p', { class: 'label' }, '나의 테이블'),
        myTable ? [h('p', { class: 'big' }, `${myTable.no}번 테이블`),
          h('h3', {}, `주제 · ${myTable.theme}`),
          h('p', { class: 'small muted' }, myTable.keys.join(' · ')),
          h('p', { class: 'small' }, `${myTable.consultant ? myTable.consultant + ' 컨설턴트와 함께 ' : ''}${myTable.people.length}명이 앉아요. 같은 것이 필요하거나 가진 분들이에요.`),
          (() => { const near = myTable.people.filter((q) => q.id !== my.id && seat6.affinity(my, q) > 0);
            return near.length ? h('p', { class: 'small' }, h('span', { class: 'tag ok' }, '시그널로 닿은 분'), ' ', near.map((q) => `${q.name}(${affOf(q)})`).join(', ')) : null; })(),
          h('p', { class: 'small muted' }, '함께 앉는 분: ' + myTable.people.filter((q) => q.id !== my.id).map((q) => q.name).join(', '))]
          : h('p', { class: 'small' }, isStaff(my) ? '관계자는 테이블 배정에서 빠져요. 테이블을 돌며 이야기를 도와주세요.' : '내 정보가 아직 서버에 없어요. [내 정보]에서 저장한 뒤 다시 열어 주세요.'));
  // 테이블 이야기 질문: 누를 때마다 다음 질문
  const qs = myTable ? [tableQuestion(myTable), ...QUESTIONS] : QUESTIONS;
  let qi = 0;
  const qText = h('p', { class: 'q-text' }, qs[0]);
  const ask = data.revealed ? h('div', { class: 'card ask' }, h('p', { class: 'label' }, '테이블 이야기 질문'), qText,
    h('button', { class: 'btn ghost', type: 'button', onclick: () => { qi = (qi + 1) % qs.length; qText.textContent = qs[qi]; } }, '다음 질문 →'),
    h('p', { class: 'small muted' }, '돌아가며 한 사람씩 답해요. 답하기 어려우면 "통과"도 좋아요.')) : null;
  // 내가 직접 보낸 시그널 (부스별로 모아서)
  const sentBy = {};
  for (const s of mySent) (sentBy[s.to] = sentBy[s.to] || []).push(sigById[s.kind] ? sigById[s.kind].name : s.kind);
  const mine = Object.keys(sentBy);
  return [
    seat,
    ask,
    mine.length ? sec(`내가 보낸 시그널 · ${mine.length}곳`, h('div', { class: 'card' }, ...mine.map((id) =>
      h('p', { class: 'small' }, h('b', {}, (boothById[id] || {}).name || id), ' · ', sentBy[id].join(', '))))) : null,
    sec(`나와 연결될 사람 ${people.length}명${mutual ? ` · 서로 주고받는 짝 ${mutual}명` : ''}`,
      people.length ? people.slice(0, 12).map(connCard)
        : h('div', { class: 'card small muted' }, '아직 맞는 분이 없어요. 참여자가 늘수록 새로 나타나요. [내 정보]에서 키워드를 더 골라 봐도 좋아요.')),
    booths.length ? sec('내가 필요한 것을 가진 부스', booths.map(connCard)) : null,
    data.revealed ? sec('오늘의 테이블 6곳', h('div', { class: 'chips' }, seat6.tables.map((t) => h('span', { class: 'tag plain' }, `${t.no} · ${t.theme}`)))) : null,
    p && p.fromOthers.length ? sec(`우리 부스에 닿은 시그널 ${p.fromOthers.length}개`, p.fromOthers.map((s) => h('div', { class: 'card' },
      h('div', { class: 'row' }, h('b', {}, s.fromName || '익명'), h('span', { class: 'tag' }, sigById[s.kind].name)),
      s.msg && h('p', { class: 'msg' }, s.msg)))) : null,
    data.revealed && m.hot.length ? sec('가장 많은 시그널', h('div', { class: 'card' },
      h('p', {}, m.hot.map((id) => boothById[id].name).join(', ')),
      h('p', { class: 'small muted' }, '시그널이 가장 많이 닿은 부스예요'))) : null,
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
