// node signal-web/tests/taste.test.mjs
import assert from 'node:assert/strict';
import { bagResult, parseArticle, solved, swap, scrambled, shuffle, ROWS, HAND, canPlace, newDeck, dealHand, legalMoves, botMove } from '../js/taste.js';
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
// 손패 5장·1층 8장은 늘 3종류 이상 섞인다 (같은 카드만 몰리지 않게)
const T5 = ['yes', 'no', 'line', 'body', 'birth'];
for (let i = 0; i < 300; i++) {
  const deck = newDeck(T5); assert.equal(deck.length, 60);
  const base = dealHand(deck, Math.random, ROWS[0]), hand = dealHand(deck);
  assert.equal(base.length, 8); assert.equal(hand.length, HAND); assert.equal(deck.length, 47);
  assert.ok(new Set(base).size >= 3 && new Set(hand).size >= 3);
}
assert.deepEqual(legalMoves([['yes', 'no'], [null]], ['no', 'line', 'no']), [{ r: 1, c: 0, t: 'no' }]);
assert.equal(botMove([['yes', 'no'], [null]], ['line']), null);
// 컴퓨터 3명이 끝까지 두면 늘 끝난다: 누가 손패를 다 내거나, 피라미드가 차거나, 아무도 못 둔다
for (let g = 0; g < 200; g++) {
  const deck = newDeck(T5), rs = [dealHand(deck, Math.random, ROWS[0]), ...ROWS.slice(1).map((n) => Array(n).fill(null))];
  const ps = [dealHand(deck), dealHand(deck), dealHand(deck)];
  let t = 0, passes = 0, turns = 0;
  while (ps.every((p) => p.length) && rs.some((row) => row.some((x) => !x)) && passes < ps.length) {
    const p = ps[t], m = botMove(rs, p);
    if (m) { rs[m.r][m.c] = p.splice(p.indexOf(m.t), 1)[0]; passes = 0; } else passes++;
    t = (t + 1) % ps.length; assert.ok(++turns < 60);
  }
}

// 책 목록: 엑셀 104권, 책방 5곳, 빈칸 없음
import { BOOKS } from '../js/books.js';
assert.equal(BOOKS.length, 104); assert.equal(new Set(BOOKS.map((b) => b.shop)).size, 5);
for (const b of BOOKS) assert.ok(b.no && b.title && b.author && b.shop && b.line && b.why && b.line.length <= 70, b.no);

// 자료가 없으면 준비 중
assert.ok(ready(TASTES.b1) && ready(TASTES.b2) && ready(TASTES.b3) && ready(TASTES.b6));
console.log('taste ok');
