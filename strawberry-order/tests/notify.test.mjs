import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { loadStrawberry } from './gas-harness.mjs';

const at = (s) => new Date(s + '+09:00').getTime();
const base = { type: '택배', name: '홍길동', phone: '010-1234-5678', address: '서울 강남구 1', items: [{ key: 'P15', qty: 2 }, { key: 'P29', qty: 1 }], agree: true };
const direct = { ...base, type: '직거래', address: '광주광역시 북구 1', slot: '14:00', items: [{ key: 'DM', qty: 1 }] };

const textKind = (t) => (t.includes('접수됐') ? 'RECEIVED' : t.includes('확정됐어요.') && !t.includes('주문내용') ? 'CONFIRMED' : t.includes('취소됐') ? 'CANCELED' : t.includes('송장') ? 'SHIPPED' : 'REMIND');

function boot(now = '2026-12-04T12:00:00') { // 금 -> 수요일 2026-12-09
  const g = loadStrawberry();
  g.ctx.__now = at(now);
  g.ctx.setup();
  const set = (k, v) => { const rows = g.book.rows('설정'); const r = rows.find((x) => x[0] === k); if (r) r[1] = v; else rows.push([k, v]); };
  set('price_P15', 25000); set('price_P29', 20000); set('price_DM', 20000); set('bank', '농협'); set('account', '123-45'); set('holder', '홍');
  g.book.rows('재고').push(['P15', 20], ['P29', 20], ['DM', 20]);
  ['SOLAPI_KEY', 'SOLAPI_SECRET', 'SOLAPI_FROM'].forEach((k) => g.props.set(k, k.toLowerCase()));
  const kinds = () => g.fetches.requests.filter((r) => r.url.includes('solapi')).map((r) => {
    return textKind(JSON.parse(r.opts.payload).message.text);
  });
  const orders = () => g.book.rows('주문').slice(1);
  return { g, kinds, orders };
}
const place = (g, i) => g.call('order', { ...direct, name: 'n' + i, slot: ['14:00', '16:00', '18:00'][i % 3] });

test('solapi signature header matches HMAC(date+salt) hex', () => {
  const { g } = boot();
  const h = g.ctx.solapiAuth_('K', 'secret', '2026-12-04T03:00:00.000Z', 'abc123');
  const hex = crypto.createHmac('sha256', 'secret').update('2026-12-04T03:00:00.000Zabc123').digest('hex');
  assert.equal(h, `HMAC-SHA256 apiKey=K, date=2026-12-04T03:00:00.000Z, salt=abc123, signature=${hex}`);
});

test('new order sends RECEIVED with variables', () => {
  const { g, kinds } = boot();
  assert.equal(g.call('order', base).ok, true);
  assert.deepEqual(kinds(), ['RECEIVED']);
  const req = g.fetches.requests[0];
  assert.equal(req.url, 'https://api.solapi.com/messages/v4/send');
  const m = JSON.parse(req.opts.payload).message;
  assert.equal(m.to, '01012345678');
  assert.equal(m.kakaoOptions, undefined);
  assert.equal(m.from, 'solapi_from');
  assert.ok(m.text.startsWith('[딸기농원] 홍길동님'));
  assert.ok(m.text.includes('15구 2박스, 29구 1박스') && m.text.includes('70000원') && m.text.includes('농협 123-45 홍'));
  assert.ok(!m.text.includes('배달:'));
  assert.match(req.opts.headers.Authorization, /^HMAC-SHA256 apiKey=solapi_key, date=.+, salt=.+, signature=[0-9a-f]{64}$/);
});

test('5th direct order confirms all five, 6th only itself', () => {
  const { g, kinds, orders } = boot();
  for (let i = 0; i < 4; i++) place(g, i);
  assert.equal(kinds().filter((k) => k === 'CONFIRMED').length, 0);
  place(g, 4);
  assert.equal(kinds().filter((k) => k === 'CONFIRMED').length, 5);
  assert.ok(orders().every((r) => r[10] === '확정'));
  place(g, 5);
  assert.equal(kinds().filter((k) => k === 'CONFIRMED').length, 6);
});

test('solapi 500 keeps the order, logs failure, shows in dashboard todo', () => {
  const { g } = boot();
  g.fetches.default = { code: 500, body: 'boom' };
  const r = g.call('order', base);
  assert.equal(r.ok, true);
  const log = g.book.rows('알림로그').slice(1);
  assert.equal(log.length, 1); assert.equal(log[0][3], false); assert.match(log[0][4], /500/);
  g.props.set('ADMIN_TOKEN_TEST', '1');
  assert.equal(g.ctx.dashboard_().todo.notifyFailed, 1);
});

test('notification log never stores phone numbers or message text', () => {
  const { g } = boot();
  g.fetches.default = { code: 400, body: '{"errorMessage":"invalid to 01012345678","text":"[딸기농원] 홍길동님"}' };
  g.call('order', base);
  const d = g.book.rows('알림로그')[1][4];
  assert.doesNotMatch(d, /01012345678|010-1234/);
  assert.match(d, /^400 /);
  assert.ok(d.length <= 120);
  g.ctx.logNotify_('x', 'k', false, 'ERR to 010-1234-5678 ' + 'z'.repeat(500));
  const d2 = g.book.rows('알림로그').at(-1)[4];
  assert.doesNotMatch(d2, /010-1234-5678/); assert.ok(d2.length <= 120);
});

test('missing config logs NOT_CONFIGURED without network', () => {
  const { g } = boot();
  g.props.delete('SOLAPI_FROM');
  g.call('order', base);
  assert.equal(g.fetches.requests.length, 0);
  assert.equal(g.book.rows('알림로그')[1][4], 'NOT_CONFIGURED');
});

test('Tuesday deadline: 4 direct orders cancel once, stock restored, no resend', () => {
  const { g, kinds, orders } = boot();
  for (let i = 0; i < 4; i++) place(g, i);
  const stockBefore = g.ctx.readStock_().DM;
  g.ctx.__now = at('2026-12-08T16:30:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'CANCELED').length, 0);
  g.ctx.__now = at('2026-12-08T17:05:00'); g.ctx.hourlyJob();
  g.ctx.__now = at('2026-12-08T18:05:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'CANCELED').length, 4);
  assert.ok(orders().every((r) => r[10] === '취소'));
  assert.equal(g.ctx.readStock_().DM, stockBefore + 4);
});

test('unpaid reminder goes out once after remindHours', () => {
  const { g, kinds } = boot();
  g.call('order', base);
  g.ctx.__now = at('2026-12-05T11:00:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'REMIND').length, 0);
  g.ctx.__now = at('2026-12-05T13:00:00'); g.ctx.hourlyJob(); g.ctx.hourlyJob();
  g.ctx.__now = at('2026-12-06T13:00:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'REMIND').length, 1);
});

test('retention blanks name/phone/address only', () => {
  const { g, orders } = boot();
  g.call('order', { ...base, agree: true });
  g.ctx.__now = at('2027-06-10T12:00:00'); g.ctx.hourlyJob();
  const r = orders()[0];
  assert.deepEqual([r[3], r[4], r[5]], ['', '', '']);
  assert.equal(r[7], 70000);
});

test('shipped notification sends tracking number', () => {
  const { g, kinds } = boot();
  const o = g.call('order', base);
  g.ctx.findOrder_(o.id).sh.getRange(2, 14).setValue('999');
  g.ctx.notifyShipped_(o.id);
  assert.equal(kinds().pop(), 'SHIPPED');
  assert.ok(JSON.parse(g.fetches.requests.pop().opts.payload).message.text.endsWith('송장번호 999'));
});

test('push: JWT signed with service-account key, token cached, dead token removed', () => {
  const { g } = boot();
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  g.props.set('FCM_PROJECT_ID', 'proj'); g.props.set('FCM_SA_JSON', JSON.stringify({ client_email: 'sa@x', private_key: pem }));
  g.props.set('FCM_TOKENS', JSON.stringify(['t1', 't2']));
  g.fetches.responses.push({ code: 200, body: JSON.stringify({ access_token: 'AT' }) }, { code: 200, body: '{}' }, { code: 404, body: '{"error":{"status":"NOT_FOUND"}}' });
  g.ctx.pushOwner_('제목', '내용');
  const [tok, a, b] = g.fetches.requests;
  assert.equal(tok.url, 'https://oauth2.googleapis.com/token');
  const jwt = tok.opts.payload.assertion, [h, p, sig] = jwt.split('.');
  assert.ok(crypto.createVerify('RSA-SHA256').update(h + '.' + p).verify(publicKey, Buffer.from(sig, 'base64url')));
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(claims.iss, 'sa@x'); assert.equal(claims.exp - claims.iat, 3600);
  assert.equal(a.url, 'https://fcm.googleapis.com/v1/projects/proj/messages:send');
  assert.equal(a.opts.headers.Authorization, 'Bearer AT');
  assert.deepEqual(JSON.parse(g.props.get('FCM_TOKENS')), ['t1']);
  g.fetches.responses.push({ code: 200, body: '{}' });
  g.ctx.pushOwner_('x', 'y');
  assert.equal(g.fetches.requests.filter((r) => r.url.includes('oauth2')).length, 1); // cached
});

test('installTriggers is idempotent', () => {
  const { g } = boot();
  g.ctx.installTriggers(); g.ctx.installTriggers();
  assert.equal(g.triggers.length, 1);
});

test('failed CANCELED send still counts in dashboard todo', () => {
  const { g } = boot();
  for (let i = 0; i < 4; i++) place(g, i);
  g.fetches.default = { code: 500, body: 'boom' };
  g.ctx.__now = at('2026-12-08T17:05:00'); g.ctx.hourlyJob();
  const failed = g.book.rows('알림로그').filter((r) => r[2] === 'CANCELED' && r[3] === false).length;
  assert.equal(failed, 4);
  assert.equal(g.ctx.dashboard_().todo.notifyFailed, 4);
});

test('RECEIVED path throwing does not skip confirmation', () => {
  const { g, orders } = boot();
  for (let i = 0; i < 4; i++) place(g, i);
  g.ctx.itemsText_ = () => { throw new Error('boom'); };
  assert.equal(place(g, 4).ok, true);
  assert.ok(orders().every((r) => r[10] === '확정'));
});

test('direct RECEIVED/CONFIRMED/CANCELED texts carry date label', () => {
  const { g } = boot();
  const texts = () => g.fetches.requests.filter((r) => r.url.includes('solapi')).map((r) => JSON.parse(r.opts.payload).message.text);
  place(g, 0);
  assert.ok(texts()[0].includes('배달: 12월 9일 (수) 14:00') && texts()[0].includes('5건 이상'));
  for (let i = 1; i < 5; i++) place(g, i);
  assert.ok(texts().some((x) => x.includes('12월 9일 (수) 14:00 직거래 배달이 확정됐어요.')));
  const h = boot();
  for (let i = 0; i < 2; i++) place(h.g, i);
  h.g.ctx.__now = at('2026-12-08T17:05:00'); h.g.ctx.hourlyJob();
  const last = h.g.fetches.requests.filter((r) => r.url.includes('solapi')).pop();
  assert.ok(JSON.parse(last.opts.payload).message.text.includes('수요일(12월 9일) 직거래가'));
});

test('deadline: an already-confirmed Wednesday is never auto-canceled; owner is pushed once', () => {
  const { g, kinds, orders } = boot();
  const pushes = [];
  g.ctx.pushOwner_ = (t, b) => pushes.push([t, b]);
  for (let i = 0; i < 5; i++) place(g, i);
  assert.ok(orders().every((r) => r[10] === '확정'));
  g.ctx.cancel_({ id: orders()[0][0] }); // 확정 뒤 한 건 취소 -> 4건
  const pushesBefore = pushes.length;
  g.ctx.__now = at('2026-12-08T17:05:00'); g.ctx.hourlyJob();
  g.ctx.__now = at('2026-12-08T18:05:00'); g.ctx.hourlyJob();
  g.ctx.__now = at('2026-12-09T09:05:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'CANCELED').length, 0);
  assert.equal(orders().filter((r) => r[10] === '확정').length, 4);
  const warns = pushes.slice(pushesBefore);
  assert.equal(warns.length, 1);
  assert.ok(warns[0][1].includes('수요일 직거래 4건') && warns[0][1].includes('확정 후 최소 건수 아래로'));
});

test('RECEIVED text says confirmed (not "n건 이상") once the Wednesday is already confirmed', () => {
  const { g } = boot();
  const texts = () => g.fetches.requests.filter((r) => r.url.includes('solapi')).map((r) => JSON.parse(r.opts.payload).message.text);
  for (let i = 0; i < 5; i++) place(g, i);
  place(g, 5);
  const t = texts().filter((x) => x.includes('주문내용')).pop();
  assert.ok(t.includes('이번 주 수요일 직거래는 배달이 확정됐어요.') && !t.includes('건 이상'));
});

test('hourlyJob: a throwing pushOwner_ never aborts reminders/retention', () => {
  const { g, kinds, orders } = boot();
  for (let i = 0; i < 5; i++) place(g, i);
  g.call('order', base);
  g.ctx.cancel_({ id: orders()[0][0] });
  g.ctx.pushOwner_ = () => { throw new Error('push down'); };
  const orig = console.error; console.error = () => {};
  try { g.ctx.__now = at('2026-12-08T17:05:00'); g.ctx.hourlyJob(); } finally { console.error = orig; }
  assert.ok(kinds().includes('REMIND')); // 3) 이전 단계가 막히지 않고 리마인드까지 도달
});

test('deadline: unconfirmed shortfall still cancels (regression)', () => {
  const { g, kinds } = boot();
  for (let i = 0; i < 4; i++) place(g, i);
  g.ctx.__now = at('2026-12-08T17:05:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'CANCELED').length, 4);
});

test('non-numeric retainDays falls back to 180 days: nothing is blanked early', () => {
  const { g, orders } = boot();
  g.book.rows('설정').find((x) => x[0] === 'retainDays')[1] = '180일';
  assert.equal(g.ctx.readSettings_().retainDays, 180);
  g.call('order', base);
  g.ctx.__now = at('2026-12-20T12:00:00'); g.ctx.hourlyJob();
  assert.equal(orders()[0][3], '홍길동');
  g.ctx.__now = at('2027-06-10T12:00:00'); g.ctx.hourlyJob(); // 180일 지나면 정상 삭제
  assert.equal(orders()[0][3], '');
});

test('non-numeric remindHours falls back to 24h: no immediate reminder', () => {
  const { g, kinds } = boot();
  g.book.rows('설정').find((x) => x[0] === 'remindHours')[1] = 'abc';
  assert.equal(g.ctx.readSettings_().remindHours, 24);
  g.call('order', base);
  g.ctx.__now = at('2026-12-04T13:00:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'REMIND').length, 0);
  g.ctx.__now = at('2026-12-05T13:00:00'); g.ctx.hourlyJob();
  assert.equal(kinds().filter((k) => k === 'REMIND').length, 1);
});

test('9am push: paid parcel orders with no tracking after 2 days, once a day', () => {
  const { g, orders } = boot('2026-12-04T12:00:00');
  const pushes = [];
  g.ctx.pushOwner_ = (t, b) => pushes.push([t, b]);
  ['a', 'b', 'c'].forEach((n) => g.call('order', { ...base, name: n }));
  const ids = orders().map((r) => r[0]);
  ids.forEach((id) => g.ctx.markPaid_({ id, paid: true }));
  g.ctx.setTracking_({ id: ids[1], tracking: '601234567890' }); // b는 송장 있음
  g.ctx.cancel_({ id: ids[2] }); // c는 취소
  const before = pushes.length;
  g.ctx.__now = at('2026-12-05T09:10:00'); g.ctx.hourlyJob(); // 하루만 지남 -> 없음
  assert.equal(pushes.length, before);
  g.ctx.__now = at('2026-12-06T10:10:00'); g.ctx.hourlyJob(); // 9시가 아니면 안 봄
  assert.equal(pushes.length, before);
  g.ctx.__now = at('2026-12-07T09:05:00'); g.ctx.hourlyJob(); g.ctx.hourlyJob(); // 2일 지남, 두 번 돌아도 1번
  const w = pushes.slice(before);
  assert.equal(w.length, 1);
  assert.equal(w[0][0], '송장 미입력 1건');
  assert.ok(w[0][1].startsWith('a — 입금 후 2일'));
});
