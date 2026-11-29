// node signal-web/tests/match.test.mjs
import assert from 'node:assert/strict';
import { route, currentStop, computeMatches } from '../js/match.js';
import { BOOTHS } from '../js/data.js';

// 같은 시간대에 두 조가 같은 부스에 있지 않다
const routes = [1, 2, 3, 4, 5, 6].map((g) => route(g));
for (let k = 0; k < 6; k++) {
  const ids = routes.map((r) => r[k].booth.id);
  assert.equal(new Set(ids).size, 6, `${k}번째 시간대 겹침`);
}
assert.equal(routes[0][0].from, '10:10');
assert.equal(routes[0][5].to, '11:28');

const at = (h, m) => new Date(2026, 11, 10, h, m);
assert.equal(currentStop(at(10, 0), 6), -1);
assert.equal(currentStop(at(10, 22), 6), 0);
assert.equal(currentStop(at(10, 23), 6), 1);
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
assert.deepEqual([r.pairs[0].a, r.pairs[0].b], ['b1', 'b5']);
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
console.log('match tests ok');
