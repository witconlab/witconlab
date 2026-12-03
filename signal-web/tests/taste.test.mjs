// node signal-web/tests/taste.test.mjs
import assert from 'node:assert/strict';
import { bagResult, parseArticle, solved, swap, scrambled, shuffle } from '../js/taste.js';
import { BAG, ARTICLES, TASTES, ready } from '../js/taste-data.js';

// 재난가방: 꼭 필요한 것 10개, 8칸
assert.equal(BAG.items.filter((x) => x.need).length, 10);
const r = bagResult(BAG.items, ['water', 'food', 'game']);
assert.deepEqual(r.good.map((x) => x.id), ['water', 'food']);
assert.deepEqual(r.odd.map((x) => x.id), ['game']);
assert.equal(r.missed.length, 8);

// 기사: 표시한 표현만 찾을 곳, 나머지는 낱말
const t = parseArticle('{여의사|의사} 박 씨는 "{여자답게|나답게}" 웃었다.');
assert.deepEqual(t.filter((x) => 'fix' in x).map((x) => [x.word, x.fix]), [['여의사', '의사'], ['여자답게', '나답게']]);
assert.equal(t.map((x) => x.word ?? x.space).join(''), '여의사 박 씨는 "여자답게" 웃었다.');
for (const a of ARTICLES) assert.ok(parseArticle(a.text).some((x) => 'fix' in x), a.title);

// 퍼즐
assert.ok(solved([0, 1, 2]) && !solved([1, 0, 2]));
assert.deepEqual(swap([0, 1, 2], 0, 2), [2, 1, 0]);
// 처음 8번은 0.99(섞어도 그대로) → 다시 섞어서 맞춰지지 않은 순서가 나와야 함
let k = 0; assert.ok(!solved(scrambled(9, () => (k++ < 8 ? 0.99 : 0))));
assert.deepEqual(shuffle([1, 2, 3]).sort(), [1, 2, 3]);

// 자료가 없으면 준비 중
assert.ok(ready(TASTES.b3) && ready(TASTES.b6) && !ready(TASTES.b2));
console.log('taste ok');
