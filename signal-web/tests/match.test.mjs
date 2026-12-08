// node signal-web/tests/match.test.mjs
import assert from 'node:assert/strict';
import { route, currentStop, computeMatches, connections, networkStats, themeTables } from '../js/match.js';
import { BOOTHS, KEYWORDS } from '../js/data.js';

// 같은 시간대에 두 조가 같은 부스에 있지 않다
const routes = [1, 2, 3, 4, 5, 6].map((g) => route(g));
for (let k = 0; k < 6; k++) {
  const ids = routes.map((r) => r[k].booth.id);
  assert.equal(new Set(ids).size, 6, `${k}번째 시간대 겹침`);
}
assert.equal(routes[0][0].from, '10:00');
assert.equal(routes[0][5].to, '11:30');

const at = (h, m) => new Date(2026, 11, 10, h, m);
assert.equal(currentStop(at(9, 59), 6), -1);
assert.equal(currentStop(at(10, 14), 6), 0);
assert.equal(currentStop(at(10, 15), 6), 1);
assert.equal(currentStop(at(11, 40), 6), 6);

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
assert.equal(r.pairs[0].table, 1);
assert.deepEqual(r.hot, ['b1']);
const me = r.personal('u1');
assert.equal(me.table, 1);
assert.equal(me.sent.length, 2);
assert.equal(me.sent.find((s) => s.to === 'b5').match, true);
assert.ok(me.fits.some((f) => f.booth === 'b5'));
assert.equal(me.fromOthers.length, 3); // u2, u3, u4 → b1 (같은 공동체 u1의 것은 빠짐)
const other = r.personal('u3');
assert.equal(other.table, null);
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
const tt = themeTables(Q, 2);
assert.equal(tt.themes[0], '모임·활동 공간');
assert.equal(tt.themeOf(Q[0]), '홍보물·디자인');
// 'public'은 부스 공동체로 세지 않는다
assert.equal(computeMatches(Q, [{ from: 'a', to: 'b1', kind: 'curious' }]).personal('a').table, null);
console.log('match tests ok');
