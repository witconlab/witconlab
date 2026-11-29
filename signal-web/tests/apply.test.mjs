// node signal-web/tests/apply.test.mjs
import assert from 'node:assert/strict';
import { validateApplication, phoneOk, formatPhone } from '../js/apply-rules.js';
assert.equal(formatPhone('01012345678'), '010-1234-5678');
assert.equal(formatPhone('010-123-4567'), '010-123-4567');
assert.equal(formatPhone(' 010 1234 5678 '), '010-1234-5678');

const person = (i) => ({ name: '참석' + i, phone: '010-1234-56' + String(10 + i) });
const base = { org: 'b1', contactName: '담당', contactPhone: '01012345678', agreePrivacy: true,
  people: [1, 2, 3, 4, 5].map(person) };

assert.ok(phoneOk('010-1234-5678') && phoneOk('01012345678') && !phoneOk('02-123-4567'));
assert.equal(validateApplication(base), '');
assert.match(validateApplication({ ...base, people: base.people.slice(0, 4) }), /5명은 꼭/);
assert.equal(validateApplication({ ...base, people: [...base.people, { name: '', phone: '' }] }), ''); // 빈 줄은 무시
assert.match(validateApplication({ ...base, people: [...base.people.slice(0, 4), { name: '', phone: '010-1111-2222' }] }), /이름/);
assert.match(validateApplication({ ...base, agreePrivacy: false }), /동의/);
assert.match(validateApplication({ ...base, org: 'other' }), /단체\) 이름/);
assert.equal(validateApplication({ ...base, org: 'other', orgName: '○○마을' }), '');
assert.match(validateApplication({ ...base, people: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(person) }), /8명까지/);
console.log('apply tests ok');
