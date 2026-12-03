import { test } from 'node:test';
import assert from 'node:assert/strict';
import { won, dateLabel, tossLink, cartTotal, clampQty, safeHttpsLink, hourLabel } from '../js/order-util.js';

test('won formats with thousands separator', () => {
  assert.equal(won(0), '0원');
  assert.equal(won(1234567), '1,234,567원');
});

test('dateLabel gives month/day/weekday', () => {
  assert.equal(dateLabel('2026-12-09'), '12월 9일 (수)');
  assert.equal(dateLabel('2027-01-03'), '1월 3일 (일)');
  assert.equal(dateLabel(''), '');
});

test('tossLink encodes bank and strips non-digits from account', () => {
  assert.equal(tossLink('농협', '351-0000-0000-00', 52000),
    'supertoss://send?bank=' + encodeURIComponent('농협') + '&accountNo=3510000000000&amount=52000');
});

test('cartTotal sums price*qty and ignores unpriced/zero items', () => {
  const prices = { P15: 30000, DL: 20000 };
  assert.equal(cartTotal({ P15: 2, DL: 1, XX: 5, P29: 0 }, prices), 80000);
  assert.equal(cartTotal({}, prices), 0);
});

test('clampQty stays within 0..stock', () => {
  assert.equal(clampQty(5, 1, 3), 3);
  assert.equal(clampQty(0, -1, 3), 0);
  assert.equal(clampQty(2, 1, 8), 3);
});

test('safeHttpsLink accepts only https urls', () => {
  assert.equal(safeHttpsLink('https://qr.kakaopay.com/abc'), true);
  assert.equal(safeHttpsLink('javascript:alert(1)'), false);
  assert.equal(safeHttpsLink('http://x.com'), false);
  assert.equal(safeHttpsLink(''), false);
});

test('hourLabel formats 0-23 as 오전/오후', () => {
  assert.equal(hourLabel(17), '오후 5시');
  assert.equal(hourLabel(9), '오전 9시');
  assert.equal(hourLabel(12), '오후 12시');
  assert.equal(hourLabel(0), '오전 0시');
});
