// node signal-web/tests/apply.test.mjs
import assert from 'node:assert/strict';
import { validateApplication, phoneOk, formatPhone } from '../js/apply-rules.js';
assert.equal(formatPhone('01012345678'), '010-1234-5678');
assert.equal(formatPhone('010-123-4567'), '010-123-4567');
assert.equal(formatPhone(' 010 1234 5678 '), '010-1234-5678');

const person = (i) => ({ name: '참석' + i, phone: '010-1234-56' + String(10 + i) });
const base = { orgName: '신안동 안전넷', contactName: '담당', contactPhone: '01012345678', agreePrivacy: true,
  people: [1, 2, 3, 4, 5, 6].map(person) };

assert.ok(phoneOk('010-1234-5678') && phoneOk('01012345678') && !phoneOk('02-123-4567'));
assert.equal(validateApplication(base), '');
assert.match(validateApplication({ ...base, people: base.people.slice(0, 5) }), /6명은 꼭/);
assert.equal(validateApplication({ ...base, people: [...base.people, { name: '', phone: '' }] }), ''); // 빈 줄은 무시
assert.match(validateApplication({ ...base, people: [...base.people.slice(0, 5), { name: '', phone: '010-1111-2222' }] }), /이름/);
assert.match(validateApplication({ ...base, agreePrivacy: false }), /동의/);
assert.match(validateApplication({ ...base, orgName: ' ' }), /단체\) 이름/);
assert.equal(validateApplication({ ...base, people: [{ ...person(1), car: '0123' }, ...base.people.slice(1)] }), '');
assert.match(validateApplication({ ...base, people: [{ ...person(1), car: '12가' }, ...base.people.slice(1)] }), /차량/);
assert.equal(validateApplication({ ...base, people: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(person) }), ''); // 인원 상한 없음
// 개인 신청: 소속 없이 본인 한 명이면 된다
const solo = { type: 'person', orgName: '', contactName: '개인', contactPhone: '010-2222-3333', agreePrivacy: true,
  people: [{ name: '개인', phone: '010-2222-3333', car: '' }] };
assert.equal(validateApplication(solo), '');
assert.match(validateApplication({ ...solo, contactName: '' }), /^이름을/);
assert.match(validateApplication({ ...solo, people: [{ name: '개인', phone: '010-2222-3333', car: '12' }] }), /차량/);
console.log('apply tests ok');
