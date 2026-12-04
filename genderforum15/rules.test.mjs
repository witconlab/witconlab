// node genderforum15/rules.test.mjs
import assert from 'node:assert/strict';
import { validateApplication, formatPhone, phoneOk } from './rules.js';

assert.equal(formatPhone('01012345678'), '010-1234-5678');
assert.equal(formatPhone(' 010 123 4567 '), '010-123-4567');
assert.ok(phoneOk('010-1234-5678') && phoneOk('01012345678') && !phoneOk('02-123-4567') && !phoneOk('010-12-3456'));

const ok = { name: '김광주', org: '개인', phone: '010-1234-5678', member: '비회원', kind: '일반 참석', group: '해당 없음', meal: '식사함', agreePrivacy: true };
assert.equal(validateApplication(ok), '');
assert.match(validateApplication({ ...ok, name: ' ' }), /성함/);
assert.match(validateApplication({ ...ok, org: '' }), /소속을/);
assert.match(validateApplication({ ...ok, phone: '02-123-4567' }), /휴대폰/);
assert.match(validateApplication({ ...ok, kind: '' }), /참석 구분/);
assert.match(validateApplication({ ...ok, group: '없는분과' }), /분과/);
assert.match(validateApplication({ ...ok, member: '' }), /회원 여부/);
assert.match(validateApplication({ ...ok, meal: '' }), /식사/);
assert.match(validateApplication({ ...ok, meal: '모름' }), /식사/);
assert.match(validateApplication({ ...ok, agreePrivacy: false }), /동의/);
console.log('genderforum15 rules ok');
