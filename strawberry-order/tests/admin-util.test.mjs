import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seoulToday, barPct, wedText, unitOf, fmtQty, stockView, telHref, periodLabel, pickTracking } from '../admin/admin-util.js';

test('seoulToday uses Seoul date across the UTC boundary', () => {
  assert.equal(seoulToday(new Date('2026-12-03T15:30:00Z')), '2026-12-04');
  assert.equal(seoulToday(new Date('2026-12-03T14:59:00Z')), '2026-12-03');
});
test('barPct scales to max, floors at 0, min visible for >0', () => {
  assert.equal(barPct(50, 100), 50);
  assert.equal(barPct(0, 100), 0);
  assert.equal(barPct(-3, 100), 0);
  assert.equal(barPct(1, 1000), 2);
  assert.equal(barPct(5, 0), 0);
  assert.equal(barPct(500, 100), 100);
});
test('wedText', () => {
  assert.equal(wedText({ count: 3, confirmed: false }, 5), '3/5 · 2건 더 필요');
  assert.equal(wedText({ count: 5, confirmed: true }, 5), '5/5 · 배달 확정');
  assert.equal(wedText({ count: 7, confirmed: true }, 5), '7/5 · 배달 확정');
});
test('units and qty', () => {
  assert.equal(unitOf('P15'), '박스');
  assert.equal(unitOf('DL'), 'kg');
  assert.equal(fmtQty('P29', 3), '3박스');
  assert.equal(fmtQty('DM', 2), '2kg');
});
test('stockView marks negatives', () => {
  assert.deepEqual(stockView(-2), { text: '−2', neg: true });
  assert.deepEqual(stockView(4), { text: '4', neg: false });
  assert.deepEqual(stockView(undefined), { text: '0', neg: false });
});
test('telHref keeps digits only', () => {
  assert.equal(telHref('010-1234-5678'), 'tel:01012345678');
  assert.equal(telHref('"><script>'), '');
});
test('periodLabel', () => {
  assert.equal(periodLabel('2026-12-04', 'day'), '12/4');
  assert.equal(periodLabel('2026-12-01', 'week'), '12/1~');
  assert.equal(periodLabel('2026-12', 'month'), '12월');
});

import { splitProps } from '../admin/admin-util.js';
test('splitProps separates dataset and hyphenated attrs', () => {
  const r = splitProps({ className: 'a', dataset: { tab: 'x' }, 'aria-label': 'L', type: 'button' });
  assert.deepEqual(r.direct, { className: 'a', type: 'button' });
  assert.deepEqual(r.attrs, [['aria-label', 'L']]);
  assert.deepEqual(r.dataset, { tab: 'x' });
});

test('pickTracking picks the tracking-number-looking barcode', () => {
  assert.equal(pickTracking(['ABC123', '6012-3456-7890', '12']), '601234567890');
  assert.equal(pickTracking(['12345678901', '1234567890123']), '1234567890123'); // 12·13자리 우선
  assert.equal(pickTracking(['https://x.y/1234567890', 'A1']), '');
  assert.equal(pickTracking([]), '');
});
