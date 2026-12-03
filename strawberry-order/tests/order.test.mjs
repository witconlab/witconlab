import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStrawberry } from './gas-harness.mjs';

const j = (x) => JSON.parse(JSON.stringify(x)); // vm objects are cross-realm; normalize before deepEqual
const at = (s) => new Date(s + '+09:00').getTime();

function boot(now = '2026-12-04T12:00:00') { // 금요일 -> 배송 수요일 2026-12-09
  const g = loadStrawberry();
  g.ctx.__now = at(now);
  g.ctx.setup();
  const set = (k, v) => {
    const rows = g.book.rows('설정');
    const r = rows.find((x) => x[0] === k);
    if (r) r[1] = v; else rows.push([k, v]);
  };
  set('price_P15', 25000); set('price_P29', 48000);
  const stock = (k, q) => {
    const rows = g.book.rows('재고');
    const r = rows.find((x) => x[0] === k);
    if (r) r[1] = q; else rows.push([k, q]);
  };
  stock('P15', 5); stock('P29', 5);
  return { g, set, stock };
}
const base = { type: '택배', name: '홍길동', phone: '010-1234-5678', address: '서울 강남구 1', items: [{ key: 'P15', qty: 1 }], agree: true };
const direct = { ...base, type: '직거래', address: '광주광역시 북구 1', slot: '14:00' };

test('config returns prices, stock, slot space, wed', () => {
  const { g } = boot();
  g.book.rows('주문'); // exists after setup
  const r = g.call('config');
  assert.equal(r.ok, true);
  assert.equal(r.prices.P15, 25000);
  assert.equal(r.stock.P29, 5);
  assert.deepEqual(j(r.slots), [{ time: '14:00', left: 3 }, { time: '16:00', left: 3 }, { time: '18:00', left: 3 }]);
  assert.equal(r.wed, '2026-12-09');
  assert.equal(r.selling, true);
});

test('parcel order stores a row, decrements stock, ignores client total', () => {
  const { g } = boot();
  const r = g.call('order', { ...base, total: 1, items: [{ key: 'P15', qty: 2 }] });
  assert.equal(r.ok, true);
  assert.equal(r.total, 50000);
  const rows = g.book.rows('주문');
  assert.equal(rows.length, 2); // header + 1
  assert.equal(rows[1][0], r.id);
  assert.equal(rows[1][7], 50000);
  assert.equal(rows[1][8], '2026-12-09');
  assert.equal(g.ctx.readStock_().P15, 3);
});

test('not enough stock -> SOLD_OUT with remaining, no change', () => {
  const { g, stock } = boot();
  stock('P15', 1);
  const r = g.call('order', { ...base, items: [{ key: 'P15', qty: 2 }] });
  assert.equal(r.error, 'SOLD_OUT');
  assert.deepEqual(j(r.left), { P15: 1 });
  assert.equal(g.book.rows('주문').length, 1);
  assert.equal(g.ctx.readStock_().P15, 1);
});

test('stock taken by another order while waiting for the lock -> SOLD_OUT', () => {
  const { g, stock } = boot();
  stock('P15', 1);
  g.lockState.onLock = () => g.ctx.addStock_({ P15: -1 });
  const r = g.call('order', base);
  assert.equal(r.error, 'SOLD_OUT');
  assert.equal(g.book.rows('주문').length, 1);
});

test('full slot -> SLOT_FULL; cancelled orders free the slot', () => {
  const { g, set } = boot();
  set('slots', '14:00|1,16:00|3');
  assert.equal(g.call('order', direct).ok, true);
  const r = g.call('order', direct);
  assert.equal(r.error, 'SLOT_FULL');
  assert.equal(g.call('order', { ...direct, slot: '16:00' }).ok, true);
  g.book.rows('주문')[1][10] = '취소';
  assert.equal(g.call('order', direct).ok, true);
});

test('selling FALSE -> CLOSED; validation codes pass through; agree must be strictly true', () => {
  const { g, set } = boot();
  assert.equal(g.call('order', { ...base, agree: 'yes' }).error, 'AGREE');
  assert.equal(g.call('order', { ...base, items: [] }).error, 'BAD_ITEM');
  assert.equal(g.call('order', { ...base, items: [{ key: 'XX', qty: 1 }] }).error, 'BAD_ITEM');
  set('selling', 'FALSE');
  assert.equal(g.call('order', base).error, 'CLOSED');
  set('selling', false);
  assert.equal(g.call('order', base).error, 'CLOSED');
});

test('wed comes from the server clock (after Tue 20:00 -> next week)', () => {
  const { g } = boot('2026-12-08T20:30:00');
  assert.equal(g.call('config').wed, '2026-12-16');
});

test('notify failure does not fail the order, and runs after the lock', () => {
  const { g } = boot();
  let lockedDuring = null;
  g.ctx.notifyNewOrder_ = () => { throw new Error('boom'); };
  const orig = console.error; console.error = () => {};
  try { assert.equal(g.call('order', base).ok, true); } finally { console.error = orig; }
  g.ctx.notifyNewOrder_ = (id) => { lockedDuring = id; };
  const r = g.call('order', base);
  assert.equal(lockedDuring, r.id);
});

test('rowToOrder_ / rowToHarvest_ normalize Sheets types', () => {
  const { g } = boot();
  const row = ['a1', new Date(at('2026-12-04T10:00:00')), '택배', '홍', '010', '서울', '[{"key":"P15","qty":2}]', 50000,
    new Date(at('2026-12-09T00:00:00')), '', '접수', 'TRUE', '', '', '', ''];
  const o = g.ctx.rowToOrder_(row);
  assert.equal(o.wed, '2026-12-09');
  assert.equal(o.paid, true);
  assert.equal(o.items[0].qty, 2);
  assert.equal(g.ctx.rowToOrder_(['a', '', '택배', '', '', '', '', 0, '2026-12-09', '', '접수', false]).paid, false);
  assert.deepEqual(j(g.ctx.rowToOrder_(['a', '', '택배', '', '', '', '', 0, '2026-12-09', '', '접수', false]).items), []);
  const h = g.ctx.rowToHarvest_([new Date(at('2026-12-02T00:00:00')), 3, '', 0, 1, 2]);
  assert.equal(h.date, '2026-12-02');
  assert.equal(h.P15, 3); assert.equal(h.P29, 0);
});

test('readSettings_ parses types', () => {
  const { g } = boot();
  const s = g.ctx.readSettings_();
  assert.equal(s.selling, true);
  assert.equal(s.minDirect, 5);
  assert.equal(s.deadlineHour, 20);
  assert.deepEqual(j(s.slots[0]), { time: '14:00', cap: 3 });
});
