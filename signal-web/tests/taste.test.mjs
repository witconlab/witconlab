// node signal-web/tests/taste.test.mjs
import assert from 'node:assert/strict';
import { bagResult, parseArticle, solved, swap, scrambled, shuffle, ROWS, canPlace, dealPyramid } from '../js/taste.js';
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

// 마음쌓기: 아래 두 칸이 차야 하고, 둘 중 하나와 같은 종류만
const rows = [['yes', 'no', null, 'yes'], [null, null, null], [null, null], [null]];
assert.ok(canPlace(rows, 1, 0, 'no') && canPlace(rows, 1, 0, 'yes') && !canPlace(rows, 1, 0, 'line'));
assert.ok(!canPlace(rows, 1, 1, 'no')); // 아래 칸이 비어 있음
// 나눠 준 손패로 늘 완성할 수 있다 (욕심껏 올려도 막히면 되돌릴 수 있지만, 완성본이 존재하는지 확인)
for (let i = 0; i < 200; i++) {
  const { base, hand } = dealPyramid(['yes', 'no', 'line', 'body', 'birth']);
  assert.equal(base.length, 4); assert.equal(hand.length, 6);
  const solve = (rs, left) => {
    const r = rs.findIndex((row) => row.some((x) => !x)); if (r < 0) return true;
    const c = rs[r].findIndex((x) => !x);
    return [...new Set(left)].some((t) => { if (!canPlace(rs, r, c, t)) return false;
      const next = rs.map((row) => row.slice()); next[r][c] = t; const l = left.slice(); l.splice(l.indexOf(t), 1); return solve(next, l); });
  };
  assert.ok(solve([base, ...ROWS.slice(1).map((n) => Array(n).fill(null))], hand));
}

// 책 목록: 엑셀 104권, 책방 5곳, 빈칸 없음
import { BOOKS } from '../js/books.js';
assert.equal(BOOKS.length, 104); assert.equal(new Set(BOOKS.map((b) => b.shop)).size, 5);
for (const b of BOOKS) assert.ok(b.no && b.title && b.author && b.shop && b.line && b.why && b.line.length <= 70, b.no);

// 자료가 없으면 준비 중
assert.ok(ready(TASTES.b1) && ready(TASTES.b2) && ready(TASTES.b3) && ready(TASTES.b6));
console.log('taste ok');
