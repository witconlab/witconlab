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
  set('price_P15', 25000); set('price_P29', 48000); set('price_DM', 25000);
  const stock = (k, q) => {
    const rows = g.book.rows('재고');
    const r = rows.find((x) => x[0] === k);
    if (r) r[1] = q; else rows.push([k, q]);
  };
  stock('P15', 5); stock('P29', 5); stock('DM', 5);
  return { g, set, stock };
}
const base = { type: '택배', name: '홍길동', phone: '010-1234-5678', address: '서울 강남구 1', items: [{ key: 'P15', qty: 1 }], agree: true };
const direct = { ...base, type: '직거래', address: '광주광역시 북구 1', slot: '14:00', items: [{ key: 'DM', qty: 1 }] };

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

test('wed comes from the server clock (after Tue 17:00 -> next week)', () => {
  const { g } = boot('2026-12-08T17:30:00');
  assert.equal(g.call('config').wed, '2026-12-16');
  assert.equal(boot('2026-12-08T16:59:00').g.call('config').wed, '2026-12-09');
  assert.equal(boot('2026-12-08T17:00:00').g.call('config').wed, '2026-12-16');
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
  assert.equal(s.deadlineHour, 17);
  assert.deepEqual(j(s.slots[0]), { time: '14:00', cap: 3 });
});

test('setup fixes text format on id/phone/wed/slot/tracking columns', () => {
  const { g } = boot();
  const f = g.book.sheets.get('주문').formats;
  [1, 5, 9, 10, 14].forEach((c) => assert.equal(f[c], '@'));
});

test('slot as Date cell and phone as number still count toward capacity', () => {
  const { g, set } = boot();
  set('slots', '14:00|1');
  assert.equal(g.call('order', direct).ok, true);
  const row = g.book.rows('주문')[1];
  row[9] = new Date(at('2026-12-04T14:00:00')); // what Sheets hands back for a time-typed cell
  row[4] = 1012345678;                          // leading zero lost
  const o = g.ctx.rowToOrder_(row);
  assert.equal(o.slot, '14:00');
  assert.equal(o.phone, '01012345678');
  assert.equal(g.call('order', direct).error, 'SLOT_FULL');
});

test('input hardening: lengths, non-strings, formulas, qty, malformed items', () => {
  const { g } = boot();
  const err = (patch) => g.call('order', { ...base, ...patch }).error;
  assert.equal(err({ name: 'x'.repeat(31) }), 'NAME');
  assert.equal(err({ phone: '0'.repeat(21) }), 'PHONE');
  assert.equal(err({ address: 'x'.repeat(201) }), 'ADDRESS');
  assert.equal(err({ name: { a: 1 } }), undefined); // coerced to string, accepted
  assert.equal(err({ phone: 1012345678 }), 'PHONE'); // 앞의 0이 빠진 숫자는 휴대폰 번호가 아님
  assert.equal(err({ items: [{ key: 'P15', qty: 51 }] }), 'BAD_ITEM');
  assert.equal(err({ items: [{ key: 'P15', qty: 1.5 }] }), 'BAD_ITEM');
  assert.equal(err({ items: [null] }), 'BAD_ITEM');
  assert.equal(err({ items: ['P15'] }), 'BAD_ITEM');
  assert.equal(err({ items: [{ key: 'P15', qty: '2' }] }), 'BAD_ITEM');
  assert.equal(err({ items: 'P15' }), 'BAD_ITEM');
  assert.equal(err({ items: Array(21).fill({ key: 'P15', qty: 1 }) }), 'BAD_ITEM');
  const r = g.call('order', { ...base, name: '=HYPERLINK("x")', address: '@a', phone: '-01012345678' });
  assert.equal(r.ok, true);
  const row = g.book.rows('주문').at(-1);
  assert.equal(row[3], "'=HYPERLINK(\"x\")");
  assert.equal(row[5], "'@a");
  assert.equal(row[4], '010-1234-5678'); // 숫자만 뽑아 하이픈 꼴로 저장 (수식 문자 제거)
});

test('phone must be a Korean mobile number and is stored as 010-1234-5678', () => {
  const { g } = boot();
  for (const bad of ['02-123-4567', '010-12-3456', '123', '', '011-12345-6789', '01212345678'])
    assert.equal(g.call('order', { ...base, phone: bad }).error, 'PHONE', bad);
  assert.equal(g.call('order', { ...base, phone: '01012345678' }).ok, true);
  assert.equal(g.call('order', { ...base, phone: '010 1234 5678' }).ok, true);
  assert.equal(g.call('order', { ...base, phone: '016-123-4567' }).ok, true);
  const rows = g.book.rows('주문').slice(1);
  assert.deepEqual(rows.map((r) => r[4]), ['010-1234-5678', '010-1234-5678', '016-123-4567']);
  assert.equal(g.ctx.rowToOrder_(rows[0]).phone, '010-1234-5678');
});

test('malformed slot capacity counts as 0 (no unlimited slot)', () => {
  const { g, set } = boot();
  set('slots', '14:00|abc,16:00|2');
  assert.equal(g.call('order', direct).error, 'SLOT_FULL');
  assert.equal(g.call('order', { ...direct, slot: '16:00' }).ok, true);
});

test('item keys must match the order type', () => {
  const { g } = boot();
  assert.equal(g.call('order', { ...base, items: [{ key: 'DM', qty: 1 }] }).error, 'BAD_ITEM'); // 택배 + 직거래 상품
  assert.equal(g.call('order', { ...direct, items: [{ key: 'P15', qty: 1 }] }).error, 'BAD_ITEM'); // 직거래 + 택배 상품
  assert.equal(g.call('order', { ...base, items: [{ key: 'P15', qty: 1 }, { key: 'P29', qty: 1 }] }).ok, true);
});

test('a zero-price item is BAD_ITEM', () => {
  const { g, set } = boot();
  set('price_P15', 0);
  assert.equal(g.call('order', base).error, 'BAD_ITEM');
});

test('public config carries deadlineHour and wedConfirmed (live direct count >= minDirect)', () => {
  const { g } = boot();
  const c = g.call('config');
  assert.equal(c.deadlineHour, 17);
  assert.equal(c.wedConfirmed, false);
  g.book.rows('재고').find((x) => x[0] === 'DM')[1] = 20;
  const d = { type: '직거래', name: '가', phone: '010-1234-5678', address: '광주광역시 북구 1', slot: '14:00', items: [{ key: 'DM', qty: 1 }], agree: true };
  for (let i = 0; i < 5; i++) assert.equal(g.call('order', { ...d, slot: ['14:00', '16:00', '18:00'][i % 3] }).ok, true);
  assert.equal(g.call('config').wedConfirmed, true);
});

test('public config carries minDirect', () => {
  const { g, set } = boot();
  assert.equal(g.call('config').minDirect, 5);
  set('minDirect', 7);
  assert.equal(g.call('config').minDirect, 7);
});

test('a new order row gets text format on id, phone, wed, slot, tracking', () => {
  const { g } = boot();
  const before = (g.book.getSheetByName('주문').fmtLog || []).length;
  g.call('order', base);
  const log = g.book.getSheetByName('주문').fmtLog.slice(before).filter((x) => x.f === '@' && x.r === 2);
  assert.deepEqual(log.map((x) => x.c).sort((a, b) => a - b), [1, 5, 9, 10, 14]);
  assert.equal(g.book.rows('주문')[1][4], '010-1234-5678'); // 값은 그대로
});

test('public config has no customer data (only payment info the farm shows on purpose)', () => {
  const { g } = boot();
  g.call('order', { ...base, name: '김비밀', phone: '010-9999-8888', address: '서울 비밀구 1' });
  const json = JSON.stringify(g.call('config'));
  assert.doesNotMatch(json, /김비밀|9999|비밀구/);
  assert.deepEqual(Object.keys(JSON.parse(json)).sort(), ['account', 'bank', 'deadlineHour', 'holder', 'kakaopayLink', 'minDirect', 'ok', 'photos', 'prices', 'selling', 'slots', 'stock', 'wed', 'wedConfirmed']);
});
