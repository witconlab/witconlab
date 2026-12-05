import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStrawberry } from './gas-harness.mjs';

const j = (x) => JSON.parse(JSON.stringify(x));
const at = (s) => new Date(s + '+09:00').getTime();

function boot(now = '2026-12-04T12:00:00') { // 금요일 -> 배송 수요일 2026-12-09
  const g = loadStrawberry();
  g.ctx.__now = at(now);
  g.ctx.setup();
  g.props.set('ADMIN_PIN', '123456');
  const set = (k, v) => { const r = g.book.rows('설정').find((x) => x[0] === k); if (r) r[1] = v; else g.book.rows('설정').push([k, v]); };
  set('price_P15', 25000); set('price_P29', 48000); set('price_DM', 25000);
  g.book.rows('재고').push(['P15', 10], ['P29', 10], ['DM', 10]);
  const tok = g.call('adminLogin', { pin: '123456' }).adminToken;
  const a = (action, body = {}) => g.call(action, { adminToken: tok, ...body });
  return { g, a, set, tok };
}
const base = { type: '택배', name: '홍길동', phone: '010-1234-5678', address: '서울 강남구 1', items: [{ key: 'P15', qty: 2 }], agree: true };
const direct = { ...base, type: '직거래', address: '광주광역시 북구 1', slot: '14:00', items: [{ key: 'DM', qty: 2 }] };

test('no token -> AUTH; 5 wrong PINs -> LOCKED, even for the right PIN', () => {
  const { g } = boot();
  assert.equal(g.call('dashboard').error, 'AUTH');
  assert.equal(g.call('dashboard', { adminToken: 'adm_x' }).error, 'AUTH');
  for (let i = 0; i < 4; i++) assert.equal(g.call('adminLogin', { pin: '0000' }).error, 'AUTH');
  assert.equal(g.call('adminLogin', { pin: '0000' }).error, 'LOCKED');
  assert.equal(g.call('adminLogin', { pin: '123456' }).error, 'LOCKED');
  g.ctx.__now += 11 * 60 * 1000;
  assert.equal(g.call('adminLogin', { pin: '123456' }).ok, true);
});

test('token expires after 6 hours', () => {
  const { g, a } = boot();
  assert.equal(a('dashboard').ok, true);
  g.ctx.__now += 6 * 3600 * 1000 + 1000;
  assert.equal(a('dashboard').error, 'AUTH');
});

test('cancel restores stock once, drops wed count and revenue; shipped cannot cancel', () => {
  const { g, a } = boot();
  const o1 = g.call('order', direct), o2 = g.call('order', { ...direct, name: '김' });
  assert.equal(a('dashboard').wed.count, 2);
  assert.equal(g.ctx.readStock_().DM, 6);
  a('markPaid', { id: o1.id, paid: true });
  assert.equal(a('stats', { unit: 'week' }).stats[0].revenue, 50000);
  assert.equal(a('cancel', { id: o1.id }).ok, true);
  assert.equal(a('cancel', { id: o1.id }).ok, true); // no-op
  assert.equal(g.ctx.readStock_().DM, 8);
  const d = a('dashboard');
  assert.equal(d.wed.count, 1);
  assert.equal(d.wed.confirmed, false);
  const st = a('stats', { unit: 'week' }).stats[0];
  assert.equal(st.revenue, 0); assert.equal(st.count, 1);
  const p = g.call('order', base);
  a('markPaid', { id: p.id, paid: true });
  a('setTracking', { id: p.id, tracking: '123' });
  assert.equal(a('cancel', { id: p.id }).error, 'BAD_STATE');
  assert.equal(o2.ok, true);
});

test('price change does not alter past orders in stats', () => {
  const { g, a, set } = boot();
  const o = g.call('order', base);
  a('markPaid', { id: o.id, paid: true });
  set('price_P15', 99999);
  assert.equal(a('stats', { unit: 'week' }).stats[0].revenue, 50000);
});

test('harvest twice on same date (6 -> 4): both inputs kept, net +4', () => {
  const { g, a } = boot();
  assert.equal(a('harvest', { date: '2026-12-03', qty: { P15: 6 } }).ok, true);
  assert.equal(g.ctx.readStock_().P15, 16);
  assert.equal(a('harvest', { date: '2026-12-03', qty: { P15: 4 } }).ok, true);
  assert.equal(g.ctx.readStock_().P15, 14);
  const rows = g.book.rows('수확');
  assert.equal(rows.length, 3); // 머리글 + 입력 2번 모두 남는다
  assert.equal(Number(rows[1][1]), 6); assert.equal(Number(rows[2][1]), -2);
  assert.equal(a('harvest', { date: '2026-12-03', qty: { P15: 4 } }).ok, true); // 바뀐 게 없으면 줄을 더하지 않는다
  assert.equal(g.book.rows('수확').length, 3);
  assert.equal(j(a('lastHarvest').harvest).P15, 4);
  assert.equal(a('dashboard').harvestedTotal.P15, 4);
  assert.equal(a('harvest', { date: '2026-12-03', qty: { XX: 1 } }).error, 'BAD_INPUT');
  assert.equal(a('harvest', { date: '12/03', qty: { P15: 1 } }).error, 'BAD_INPUT');
  assert.equal(a('harvest', { date: '2026-12-03', qty: { P15: 1.5 } }).error, 'BAD_INPUT');
});

test('setTracking -> 발송 and notifyShipped_ once; toShip todo', () => {
  const { g, a } = boot();
  const calls = [];
  g.ctx.notifyShipped_ = (id) => calls.push(id);
  const o = g.call('order', base);
  assert.equal(a('dashboard').todo.toShip, 0);
  a('markPaid', { id: o.id, paid: true });
  assert.equal(a('dashboard').todo.toShip, 1);
  assert.equal(a('setTracking', { id: o.id, tracking: '=1234' }).ok, true);
  assert.deepEqual(calls, [o.id]);
  const row = g.book.rows('주문')[1];
  assert.equal(row[10], '발송'); assert.equal(row[13], "'=1234");
  assert.equal(a('dashboard').todo.toShip, 0);
  g.ctx.notifyShipped_ = () => { throw new Error('x'); };
  const o2 = g.call('order', base);
  assert.equal(a('setTracking', { id: o2.id, tracking: '9' }).ok, true); // 알림 실패는 무시
});

test('stats month keys are YYYY-MM; orders filters newest first', () => {
  const { g, a } = boot();
  const o1 = g.call('order', base);
  g.ctx.__now += 60000;
  const o2 = g.call('order', direct);
  assert.deepEqual(j(a('stats', { unit: 'month' }).stats.map((x) => x.key)), ['2026-12']);
  assert.deepEqual(a('orders', { filter: 'all' }).orders.map((o) => o.id), [o2.id, o1.id]);
  assert.equal(typeof a('orders').orders[0].createdAt, 'string');
  assert.deepEqual(a('orders', { filter: 'direct' }).orders.map((o) => o.id), [o2.id]);
  assert.equal(a('orders', { filter: 'unpaid' }).orders.length, 2);
});

test('adjustStock sets absolute; registerPush dedups', () => {
  const { g, a } = boot();
  a('adjustStock', { key: 'P15', qty: 3 });
  const log = g.book.rows('재고수정'); // 손으로 고친 재고도 기록에 남는다
  assert.equal(log.length, 2); assert.equal(log[1][1], 'P15'); assert.equal(Number(log[1][3]), 3);
  assert.equal(g.ctx.readStock_().P15, 3);
  assert.equal(a('adjustStock', { key: 'ZZ', qty: 3 }).error, 'BAD_INPUT');
  a('registerPush', { fcmToken: 't1' }); a('registerPush', { fcmToken: 't1' }); a('registerPush', { fcmToken: 't2' });
  assert.deepEqual(JSON.parse(g.props.get('FCM_TOKENS')), ['t1', 't2']);
});

test('saveSettings validates and writes slots string; readSettings_ round-trips', () => {
  const { g, a } = boot();
  const r = a('saveSettings', { prices: { P15: 26000 }, slots: [{ time: '10:00', cap: 2 }, { time: '15:30', cap: 4 }],
    selling: false, bank: '=카카오', minDirect: 4, deadlineHour: 18, kakaopayLink: 'https://x.y/z' });
  assert.equal(r.ok, true);
  const s = g.ctx.readSettings_();
  assert.equal(s.prices.P15, 26000); assert.equal(s.selling, false); assert.equal(s.minDirect, 4);
  assert.deepEqual(j(s.slots), [{ time: '10:00', cap: 2 }, { time: '15:30', cap: 4 }]);
  assert.equal(s.bank, "'=카카오");
  for (const bad of [{ prices: { P15: -1 } }, { prices: { P15: 1.5 } }, { slots: [{ time: '25:00', cap: 1 }] },
    { slots: [{ time: '10:00', cap: 100 }] }, { selling: 'yes' }, { minDirect: 0 }, { deadlineHour: 24 },
    { kakaopayLink: 'http://x' }, { bank: 'x'.repeat(101) }]) {
    assert.equal(a('saveSettings', bad).error, 'BAD_INPUT', JSON.stringify(bad));
  }
  assert.equal(g.ctx.readSettings_().minDirect, 4); // 거절된 저장은 아무것도 바꾸지 않음
});

test('dashboard: confirmed at minDirect, unpaid, notifyFailed excludes cancelled', () => {
  const { g, a } = boot();
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push(g.call('order', { ...direct, slot: ['14:00', '16:00', '18:00'][i % 3], name: 'n' + i, items: [{ key: 'DM', qty: 1 }] }).id);
  const d = a('dashboard');
  assert.equal(d.wed.date, '2026-12-09'); assert.equal(d.wed.count, 5); assert.equal(d.wed.confirmed, true);
  assert.equal(d.week.unpaid, 5); assert.equal(d.todo.unpaid, 5); assert.equal(d.week.pending, 125000);
  g.book.rows('알림로그').length = 1; // 알림 설정 전이라 쌓인 NOT_CONFIGURED 기록은 비운다
  g.book.rows('알림로그').push([new Date(), ids[0], 'new', false, ''], [new Date(), ids[1], 'new', 'FALSE', ''], [new Date(), ids[2], 'new', true, '']);
  assert.equal(a('dashboard').todo.notifyFailed, 2);
  a('cancel', { id: ids[1] });
  assert.equal(a('dashboard').todo.notifyFailed, 1);
});

test('second setTracking fixes the number without notifying again', () => {
  const { g, a } = boot();
  const calls = [];
  g.ctx.notifyShipped_ = (id) => calls.push(id);
  const o = g.call('order', base);
  a('setTracking', { id: o.id, tracking: '111' });
  assert.equal(a('setTracking', { id: o.id, tracking: '222' }).ok, true);
  assert.equal(g.book.rows('주문')[1][13], '222');
  assert.equal(calls.length, 1);
});

test('registerPush keeps only the latest 10 tokens', () => {
  const { g, a } = boot();
  for (let i = 0; i < 12; i++) a('registerPush', { fcmToken: 't' + i });
  assert.deepEqual(JSON.parse(g.props.get('FCM_TOKENS')), Array.from({ length: 10 }, (_, i) => 't' + (i + 2)));
});

test('setup text-formats 설정 column B; settings still parse from text cells', () => {
  const { g, a } = boot();
  assert.equal(g.book.getSheetByName('설정').formats[2], '@');
  const set = (k, v) => { g.book.rows('설정').find((x) => x[0] === k)[1] = v; };
  set('minDirect', '4'); set('deadlineHour', '18'); set('price_P15', '26000'); set('selling', 'TRUE');
  const s = g.ctx.readSettings_();
  assert.equal(s.minDirect, 4); assert.equal(s.deadlineHour, 18); assert.equal(s.prices.P15, 26000); assert.equal(s.selling, true);
  assert.equal(a('saveSettings', { account: '0123456789' }).ok, true);
  assert.equal(g.ctx.readSettings_().account, '0123456789');
});

test('settings returns slot caps/minDirect/deadlineHour; stats accepts day', () => {
  const { a } = boot();
  const s = a('settings');
  assert.equal(s.ok, true);
  assert.equal(s.prices.P15, 25000);
  assert.equal(typeof s.minDirect, 'number');
  assert.equal(typeof s.deadlineHour, 'number');
  assert.ok(Array.isArray(s.slots) && 'cap' in s.slots[0]);
  assert.equal(a('stats', { unit: 'day' }).ok, true);
  assert.equal(a('stats', { unit: 'year' }).error, 'BAD_INPUT');
});

test('lastHarvest(date): today row and previous-day row come back separately', () => {
  const { a } = boot();
  a('harvest', { date: '2026-12-03', qty: { P15: 6 } });
  a('harvest', { date: '2026-12-04', qty: { P15: 2, P29: 1 } });
  const r = j(a('lastHarvest', { date: '2026-12-04' }));
  assert.equal(r.today.P15, 2); assert.equal(r.today.P29, 1); assert.equal(r.harvest.date, '2026-12-03'); assert.equal(r.harvest.P15, 6);
  const none = j(a('lastHarvest', { date: '2026-12-05' }));
  assert.equal(none.today, null); assert.equal(none.harvest.date, '2026-12-04');
  assert.equal(j(a('lastHarvest', { date: '2026-12-03' })).harvest, null);
  assert.equal(j(a('lastHarvest')).harvest.date, '2026-12-04'); // 날짜 없이 부르면 가장 최근 행
});

test('unpaid filter lists oldest first, the others newest first', () => {
  const { g, a } = boot();
  const o1 = g.call('order', base); g.ctx.__now += 60000;
  const o2 = g.call('order', base); g.ctx.__now += 60000;
  const o3 = g.call('order', base);
  a('markPaid', { id: o2.id, paid: true });
  assert.deepEqual(a('orders', { filter: 'unpaid' }).orders.map((o) => o.id), [o1.id, o3.id]);
  assert.deepEqual(a('orders', { filter: 'all' }).orders.map((o) => o.id), [o3.id, o2.id, o1.id]);
});

test('a blank row left in 주문 (content cleared, row kept) is skipped everywhere', () => {
  const { g, a } = boot();
  const o = g.call('order', base);
  g.book.rows('주문').push(['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  const r = a('orders', { filter: 'all' });
  assert.equal(r.ok, true); assert.deepEqual(r.orders.map((x) => x.id), [o.id]);
  assert.equal(a('dashboard').ok, true); assert.equal(a('stats', { unit: 'week' }).ok, true);
  g.ctx.hourlyJob(); // 리마인드·보관 단계도 빈 행에서 죽거나 문자를 보내지 않는다
  assert.equal(g.fetches.requests.length, 0);
});

test('5th wrong PIN pushes the owner once (after the lock), a locked attempt does not', () => {
  const { g } = boot();
  const pushes = [];
  g.ctx.pushOwner_ = (t, b) => pushes.push([t, b]);
  for (let i = 0; i < 4; i++) g.call('adminLogin', { pin: '000000' });
  assert.equal(pushes.length, 0);
  const r = g.call('adminLogin', { pin: '000000' });
  assert.equal(r.error, 'LOCKED'); assert.equal(r.justLocked, undefined);
  assert.deepEqual(pushes, [['관리자 로그인 잠김', '비밀번호가 5번 틀려 10분간 잠겼어요']]);
  g.call('adminLogin', { pin: '000000' });
  assert.equal(pushes.length, 1);
});

test('a throwing push does not break the lockout response', () => {
  const { g } = boot();
  g.ctx.pushOwner_ = () => { throw new Error('boom'); };
  for (let i = 0; i < 4; i++) g.call('adminLogin', { pin: '000000' });
  assert.equal(g.call('adminLogin', { pin: '000000' }).error, 'LOCKED');
});

test('photos: add (JPEG only, public view), list in order, move, delete, shown in customer config', () => {
  const { g, a } = boot();
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  assert.equal(a('addPhoto', { data: Buffer.from('GIF89a').toString('base64') }).error, 'BAD_INPUT');
  assert.equal(a('addPhoto', { data: jpg, caption: 'x'.repeat(41) }).error, 'BAD_INPUT');
  assert.equal(g.call('addPhoto', { data: jpg }).error, 'AUTH');
  const p1 = a('addPhoto', { data: jpg, caption: '12월 하우스' }).id, p2 = a('addPhoto', { data: jpg, caption: '=수확' }).id;
  assert.equal(g.drive.files.get(p1).sharing, 'ANYONE_WITH_LINK:VIEW');
  assert.equal(g.drive.folders.size, 1); // 폴더는 한 번만 만든다
  assert.deepEqual(a('photos').photos.map((p) => p.caption), ['12월 하우스', "'=수확"]);
  assert.equal(a('movePhoto', { id: p2, dir: 1 }).error, 'BAD_INPUT'); // 이미 맨 뒤
  assert.equal(a('movePhoto', { id: p2, dir: -1 }).ok, true);
  assert.deepEqual(a('photos').photos.map((p) => p.id), [p2, p1]);
  assert.equal(a('deletePhoto', { id: p2 }).ok, true);
  assert.equal(g.drive.files.get(p2).trashed, true);
  const cfg = g.call('config');
  assert.deepEqual(j(cfg.photos), [{ url: `https://lh3.googleusercontent.com/d/${p1}=w1200`, caption: '12월 하우스' }]);
  assert.equal(a('deletePhoto', { id: p2 }).error, 'NOT_FOUND');
});

test('photos: limit of 20', () => {
  const { a } = boot();
  const jpg = Buffer.from([0xff, 0xd8, 0]).toString('base64');
  for (let i = 0; i < 20; i++) assert.equal(a('addPhoto', { data: jpg }).ok, true);
  assert.equal(a('addPhoto', { data: jpg }).error, 'FULL');
});
