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

test('tossLink maps bank names to Toss short names', () => {
  assert.ok(tossLink('지역농협', '351-1234-5678-90', 1).startsWith('supertoss://send?bank=' + encodeURIComponent('농협') + '&accountNo=3511234567890'));
  assert.ok(tossLink('국민은행', '1', 1).includes('bank=' + encodeURIComponent('국민') + '&'));
  assert.ok(tossLink('카카오뱅크', '1', 1).includes('bank=' + encodeURIComponent('카카오뱅크') + '&'));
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

import { formatPhone, isMobilePhone, joinAddress, isGwangjuAddress, isPlaceholderApi } from '../js/order-util.js';

test('formatPhone formats while typing', () => {
  assert.equal(formatPhone('0'), '0');
  assert.equal(formatPhone('0101'), '010-1');
  assert.equal(formatPhone('01012345'), '010-1234-5');
  assert.equal(formatPhone('01012345678'), '010-1234-5678');
  assert.equal(formatPhone('0111234567'), '011-123-4567');
  assert.equal(formatPhone('010-1234-56789999'), '010-1234-5678');
  assert.equal(formatPhone('abc'), '');
});

test('isMobilePhone', () => {
  assert.equal(isMobilePhone('010-1234-5678'), true);
  assert.equal(isMobilePhone('011-123-4567'), true);
  assert.equal(isMobilePhone('02-123-4567'), false);
  assert.equal(isMobilePhone('010-123-456'), false);
  assert.equal(isMobilePhone(''), false);
});

test('joinAddress and isGwangjuAddress', () => {
  assert.equal(joinAddress('광주 북구 내방로 1', ' 101동 202호 '), '광주 북구 내방로 1 101동 202호');
  assert.equal(joinAddress('서울 강남구 1', ''), '서울 강남구 1');
  assert.equal(isGwangjuAddress('광주 북구 내방로 1'), true);
  assert.equal(isGwangjuAddress('광주광역시 서구 1'), true);
  assert.equal(isGwangjuAddress('경기 광주시 오포로 1'), false);
  assert.equal(isGwangjuAddress('전남광주통합특별시 북구 용봉로 77'), true);
  assert.equal(isGwangjuAddress('전남광주통합특별시 광산구 첨단중앙로 1'), true);
  assert.equal(isGwangjuAddress('전남광주통합특별시 나주시 빛가람로 1'), false);
});

test('isPlaceholderApi', () => {
  assert.equal(isPlaceholderApi('https://script.google.com/macros/s/REPLACE_WITH_DEPLOYMENT_ID/exec'), true);
  assert.equal(isPlaceholderApi('/api'), false);
});
