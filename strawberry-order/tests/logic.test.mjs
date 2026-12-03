import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

function loadLogic() {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL('../apps-script/Logic.gs', import.meta.url), 'utf8'), ctx);
  return ctx;
}
const L = loadLogic();
const d = (s) => new Date(s + '+09:00');

test('nextDeliveryWed', () => {
  assert.equal(L.nextDeliveryWed(d('2026-12-01T16:59:00'), 17), '2026-12-02');
  assert.equal(L.nextDeliveryWed(d('2026-12-01T17:00:00'), 17), '2026-12-09');
  assert.equal(L.nextDeliveryWed(d('2026-12-02T09:00:00'), 20), '2026-12-09');
  assert.equal(L.nextDeliveryWed(d('2026-12-03T12:00:00'), 20), '2026-12-09');
  assert.equal(L.nextDeliveryWed(d('2026-12-06T12:00:00'), 20), '2026-12-09'); // 일
  assert.equal(L.nextDeliveryWed(d('2026-12-07T00:30:00'), 20), '2026-12-09'); // 월
});

test('priceOrder', () => {
  const r = L.priceOrder([{ key: 'P15', qty: 2 }, { key: 'DM', qty: 1 }], { P15: 30000, DM: 15000 });
  assert.equal(r.total, 75000);
  assert.deepEqual(JSON.parse(JSON.stringify(r.lines[0])), { key: 'P15', qty: 2, unit: 30000, amount: 60000 });
  const prices = { P15: 30000 };
  assert.throws(() => L.priceOrder([{ key: 'P15', qty: 0 }], prices), /BAD_ITEM/);
  assert.throws(() => L.priceOrder([{ key: 'P15', qty: 1.5 }], prices), /BAD_ITEM/);
  assert.throws(() => L.priceOrder([{ key: 'XX', qty: 1 }], prices), /BAD_ITEM/);
});

test('isGwangju', () => {
  assert.equal(L.isGwangju('광주광역시 북구 용봉로 1'), true);
  assert.equal(L.isGwangju('광주 광산구 1'), true);
  assert.equal(L.isGwangju('전남 광주시 동구 1'), true);
  assert.equal(L.isGwangju('경기도 광주시 오포읍 1'), false);
  assert.equal(L.isGwangju('(61000) 광주광역시 북구 1'), true);
  assert.equal(L.isGwangju('대한민국 광주광역시 북구 1'), true);
  assert.equal(L.isGwangju('서울 강남구'), false);
  assert.equal(L.isGwangju('전남광주통합특별시 서구 상무중앙로 1'), true);
  assert.equal(L.isGwangju('전남광주통합특별시 목포시 1'), false);
});

test('validateOrder', () => {
  const settings = { selling: true, slots: [{ time: '14:00', cap: 3 }] };
  const ok = { type: '직거래', name: '홍길동', phone: '010-1234-5678', address: '광주광역시 북구 1', items: [], slot: '14:00', agree: true };
  assert.equal(L.validateOrder(ok, settings), null);
  assert.equal(L.validateOrder({ ...ok, address: '서울 강남구 1' }, settings), 'REGION');
  assert.equal(L.validateOrder({ ...ok, agree: false }, settings), 'AGREE');
  assert.equal(L.validateOrder(ok, { ...settings, selling: false }), 'CLOSED');
  assert.equal(L.validateOrder({ ...ok, slot: '09:00' }, settings), 'SLOT');
  assert.equal(L.validateOrder({ ...ok, name: ' ' }, settings), 'NAME');
  assert.equal(L.validateOrder({ ...ok, phone: '123' }, settings), 'PHONE');
  assert.equal(L.validateOrder({ ...ok, address: '' }, settings), 'ADDRESS');
  assert.equal(L.validateOrder({ ...ok, type: '기타' }, settings), 'TYPE');
  const parcel = { ...ok, type: '택배', address: '서울 강남구 1', slot: '' };
  assert.equal(L.validateOrder(parcel, settings), null);
});

test('periodKey', () => {
  const t = d('2026-12-03T10:00:00');
  assert.equal(L.periodKey(t, 'day'), '2026-12-03');
  assert.equal(L.periodKey(t, 'week'), '2026-11-30');
  assert.equal(L.periodKey(t, 'month'), '2026-12');
  assert.equal(L.periodKey(d('2026-12-06T23:59:00'), 'week'), '2026-11-30'); // 일요일
  assert.equal(L.periodKey(d('2026-12-01T00:30:00'), 'day'), '2026-12-01'); // KST 자정 직후(UTC로는 전날)
});

test('aggregate', () => {
  const mk = (id, status, paid, total, key, qty) => ({
    id, createdAt: d('2026-12-03T10:00:00'), type: '택배', status, paid, total,
    items: [{ key, qty, unit: total / qty, amount: total }],
  });
  const orders = [
    mk(1, '확정', true, 30000, 'P15', 1),
    mk(2, '접수', false, 15000, 'DM', 1),
    mk(3, '취소', false, 30000, 'P15', 1),
  ];
  const harvests = [{ date: '2026-12-02', P15: 10, P29: 0, DL: 0, DM: 5, DS: 0 }];
  const r = JSON.parse(JSON.stringify(L.aggregate(orders, harvests, 'day')));
  assert.equal(r.length, 2);
  assert.equal(r[0].key, '2026-12-02');
  assert.equal(r[0].count, 0);
  assert.equal(r[0].harvested.P15, 10);
  assert.deepEqual(r[1], {
    key: '2026-12-03', revenue: 30000, pending: 15000, count: 2,
    byKey: { P15: 1, DM: 1 }, harvested: {},
  });
  const w = L.aggregate(orders, harvests, 'week');
  assert.equal(w.length, 1);
  assert.equal(w[0].harvested.DM, 5);
});

test('priceOrder rejects a zero or missing unit price', () => {
  assert.throws(() => L.priceOrder([{ key: 'P15', qty: 1 }], { P15: 0 }), /BAD_ITEM/);
  assert.throws(() => L.priceOrder([{ key: 'P15', qty: 1 }], {}), /BAD_ITEM/);
});

test('normalizePhone and maskPii', () => {
  assert.equal(L.normalizePhone('01012345678'), '010-1234-5678');
  assert.equal(L.normalizePhone(' 010.1234.5678 '), '010-1234-5678');
  assert.equal(L.normalizePhone('0111234567'), '011-123-4567');
  assert.equal(L.normalizePhone('02-1234-5678'), '');
  assert.equal(L.normalizePhone('010123456789'), '');
  assert.equal(L.maskPii('{"to":"01012345678","msg":"x"}'), '{"to":"***","msg":"x"}');
  assert.equal(L.maskPii('invalid 010-1234-5678 / 011 123 4567'), 'invalid *** / ***');
  assert.equal(L.maskPii(null), '');
});
