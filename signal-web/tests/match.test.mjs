// node signal-web/tests/match.test.mjs
import assert from 'node:assert/strict';
import { route, tourNow, assignGroups, seatTables, computeMatches, connections, networkStats } from '../js/match.js';
import { BOOTHS, KEYWORDS, TABLES } from '../js/data.js';

// 같은 시간대에 두 조가 같은 부스에 있지 않고, 조마다 6곳을 한 번씩 돈다
const routes = [1, 2, 3, 4, 5, 6].map((g) => route(g));
for (let k = 0; k < 6; k++) assert.equal(new Set(routes.map((r) => r[k].booth.id)).size, 6, `${k}번째 시간대 겹침`);
for (const r of routes) assert.equal(new Set(r.map((x) => x.booth.id)).size, 6);
assert.equal(routes[0][0].no, 1); assert.equal(routes[2][0].no, 3); assert.equal(routes[5][1].no, 1); // 6조는 6번 → 1번
assert.deepEqual([routes[0][0].from, routes[0][0].until, routes[0][0].to, routes[0][5].to], ['10:18', '10:29', '10:31', '11:36']);

const at = (h, m, s = 0) => new Date(2026, 11, 10, h, m, s);
assert.deepEqual(tourNow(at(10, 17)), { stop: -1, phase: 'before', left: 60 });
assert.deepEqual(tourNow(at(10, 28, 30)), { stop: 0, phase: 'listen', left: 30 });
assert.deepEqual(tourNow(at(10, 29)), { stop: 0, phase: 'move', left: 120 });
assert.equal(tourNow(at(10, 31)).stop, 1);
assert.equal(tourNow(at(11, 36)).phase, 'done');

// 조 편성: 60명이면 10명씩, 같은 공동체는 고르게, 뒤에 등록해도 앞사람 조는 그대로
const crowd = Array.from({ length: 60 }, (_, i) => ({ id: 'p' + i, org: i < 36 ? 'b' + (1 + Math.floor(i / 6)) : 'public' }));
const g60 = assignGroups(crowd);
for (let g = 1; g <= 6; g++) assert.equal([...g60.values()].filter((x) => x === g).length, 10);
for (let g = 1; g <= 6; g++) assert.equal(crowd.filter((p) => p.org === 'b1' && g60.get(p.id) === g).length, 1); // 신안동 6명은 6개 조에 한 명씩
const g40 = assignGroups(crowd.slice(0, 40));
for (const [id, g] of g40) assert.equal(g60.get(id), g);

// 테이블 6곳: 정원을 넘지 않고, 같은 공동체 2명까지, 필요한 것 주제에 먼저 앉는다
const kw = ['안전·재난 교육', '생활수리', '홍보물·디자인', '모임·활동 공간', '공모사업·예산 정보', '돌봄(아이·어르신)', '사진·영상 기록'];
const people = crowd.map((p, i) => ({ ...p, take: [kw[i % 7]], give: [kw[(i + 3) % 7]] }));
const st = seatTables(people);
assert.equal(st.tables.length, 6); assert.equal(st.cap, 10);
assert.equal(new Set(st.tables.map((t) => t.consultant)).size, 6);   // 컨설턴트 6명이 한 곳씩
for (const t of st.tables) {
  assert.ok(t.people.length <= 10);
  for (const b of ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']) assert.ok(t.people.filter((p) => p.org === b).length <= 2, `${t.no}번 ${b}`);
}
assert.equal(st.tableOf.size, 60);
const happy = people.filter((p) => st.tableOf.get(p.id).keys.includes(p.take[0])).length;
// 이 자료는 안전과 돌봄(4번)에 26명이 몰려 정원 10명에 막힌다: 가능한 최대는 1번 9 + 2번 9 + 3번 10 + 4번 10 = 38
assert.ok(happy >= 32, `필요한 것 주제에 앉은 사람 ${happy}`);
// 서로 시그널을 보낸 두 공동체(b1↔b4)는 주제가 달라도 같은 테이블에 함께 앉는다
const pairSig = [{ from: 'p0', to: 'b4' }, { from: 'p18', to: 'b1' }]; // p0: b1, p18: b4
const sp = seatTables(people, pairSig);
const tb1 = people.filter((p) => p.org === 'b1').map((p) => sp.tableOf.get(p.id).no);
const tb4 = people.filter((p) => p.org === 'b4').map((p) => sp.tableOf.get(p.id).no);
assert.ok(tb1.some((t) => tb4.includes(t)), '서로 닿은 공동체가 한 테이블에 없음');
for (const t of sp.tables) assert.ok(t.people.length <= sp.cap);

const P = [
  { id: 'u1', name: '가', org: 'b1', take: ['책·독서 모임'], give: [] },
  { id: 'u2', name: '나', org: 'b5', take: [], give: ['생활수리'] },
  { id: 'u3', name: '다', org: 'other', take: ['생활수리'], give: [] },
  { id: 'u4', name: '라', org: 'b2', take: [], give: [] },
];
const S = [
  { from: 'u1', to: 'b5', kind: 'learn' },
  { from: 'u2', to: 'b1', kind: 'together' },
  { from: 'u3', to: 'b1', kind: 'curious' },
  { from: 'u4', to: 'b1', kind: 'share' },
  { from: 'u1', to: 'b1', kind: 'share' }, // 자기 공동체에 보낸 건 무시
];
const r = computeMatches(P, S);
assert.equal(r.pairs.length, 1);
assert.deepEqual([r.pairs[0].a, r.pairs[0].b].sort(), ['b1', 'b5']); // 쌍 안의 순서는 부스 목록 순서를 따른다
assert.deepEqual(r.hot, ['b1']);
const me = r.personal('u1');
assert.equal(me.sent.length, 2);
assert.equal(me.sent.find((s) => s.to === 'b5').match, true);
assert.ok(me.fits.some((f) => f.booth === 'b5'));
assert.equal(me.fromOthers.length, 3); // u2, u3, u4 → b1 (같은 공동체 u1의 것은 빠짐)
const other = r.personal('u3');
assert.equal(other.sent[0].match, false);
assert.ok(other.fits.some((f) => f.booth === 'b1') && other.fits.some((f) => f.person === 'u2'));
assert.equal(BOOTHS.length, 6);
// 부스가 가진 것은 모두 키워드 목록에 있다 (매칭에 쓰이므로)
for (const b of BOOTHS) for (const k of b.give) assert.ok(KEYWORDS.includes(k), k);

// 사람 사이 Give·Take: 일반 참여자(public)도 같이 연결된다
const Q = [
  { id: 'a', name: '공간 있는 분', org: 'public', give: ['모임·활동 공간'], take: ['홍보물·디자인'] },
  { id: 'b', name: '디자이너', org: 'other', give: ['홍보물·디자인'], take: ['모임·활동 공간'] },
  { id: 'c', name: '신안동1', org: 'b1', give: [], take: ['모임·활동 공간', '생활수리'] },
  { id: 'd', name: '신안동2', org: 'b1', give: ['모임·활동 공간'], take: [] },
];
const ca = connections(Q, 'a');
assert.equal(ca[0].person, 'b'); assert.equal(ca[0].mutual, true);   // 서로 주고받는 짝이 먼저
assert.ok(ca.some((x) => x.person === 'c' && x.iGive[0] === '모임·활동 공간'));
const cc = connections(Q, 'c');
assert.ok(!cc.some((x) => x.person === 'd'));                          // 같은 부스 공동체 사람은 빼기
assert.ok(cc.some((x) => x.booth === 'b5') === false && cc.some((x) => x.person === 'a'));
const ns = networkStats(Q);
assert.equal(ns.mutualPairs, 1);
assert.equal(ns.keywords.find((x) => x.k === '모임·활동 공간').take, 2);
// 'public'은 부스 공동체로 세지 않는다
assert.equal(computeMatches(Q, [{ from: 'a', to: 'b1', kind: 'curious' }]).personal('a').sent[0].match, false);
// 키워드 20개가 테이블 주제 6개에 빠짐없이 한 번씩 들어간다
assert.deepEqual(TABLES.flatMap((t) => t.keys).sort(), [...KEYWORDS].sort());
// 관계자(staff)는 조와 테이블에 들어가지 않고, 참여자 조 순서도 바꾸지 않는다
{
  const ppl = Array.from({ length: 12 }, (_, i) => ({ id: 'u' + i, org: 'public', give: ['생태·환경'], take: ['홍보물·디자인'] }));
  const withStaff = [...ppl.slice(0, 5), { id: 's1', org: 'public', aff: '관계자 · 운영진', give: [], take: [] }, ...ppl.slice(5)];
  const g1 = assignGroups(ppl), g2 = assignGroups(withStaff);
  assert.equal(g2.has('s1'), false);
  for (const p of ppl) assert.equal(g2.get(p.id), g1.get(p.id));
  const st = seatTables(withStaff);
  assert.equal(st.tableOf.has ? st.tableOf.has('s1') : !!st.tableOf['s1'], false);
  assert.equal(st.tables.reduce((n, t) => n + t.people.length, 0), 12);
}
console.log('match tests ok');
