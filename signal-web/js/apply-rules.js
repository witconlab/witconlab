// 사전신청 검사 (화면과 테스트가 같이 쓴다). 서버(Code.gs)도 같은 규칙으로 다시 검사한다.
import { BOOTHS, EVENT, OTHER } from './data.js';

export const phoneOk = (s) => /^01[0-9]-?\d{3,4}-?\d{4}$/.test(String(s).trim());
// 시트가 01012345678을 숫자로 바꿔 앞의 0을 지우지 않게 하이픈 꼴로 맞춘다
export const formatPhone = (s) => String(s).replace(/\D/g, '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');

// 빈 줄은 빼고 센다. 이름이나 연락처 하나만 적힌 줄은 오류.
export function validateApplication(a) {
  if (!a || !(BOOTHS.some((b) => b.id === a.org) || a.org === OTHER)) return '공동체를 골라 주세요.';
  if (a.org === OTHER && !String(a.orgName || '').trim()) return '공동체(단체) 이름을 적어 주세요.';
  if (!String(a.contactName || '').trim()) return '단체 대표 이름을 적어 주세요.';
  if (!phoneOk(a.contactPhone)) return '단체 대표 휴대폰 번호를 확인해 주세요. (예: 010-1234-5678)';
  const people = (a.people || []).filter((p) => String(p.name || '').trim() || String(p.phone || '').trim());
  for (const [i, p] of people.entries()) {
    if (!String(p.name || '').trim()) return `${i + 1}번째 참석자 이름을 적어 주세요.`;
    if (!phoneOk(p.phone)) return `${p.name} 님의 휴대폰 번호를 확인해 주세요.`;
  }
  if (people.length < EVENT.applyMin) return `공동체별로 ${EVENT.applyMin}명은 꼭 신청해 주세요. (지금 ${people.length}명)`;
  if (people.length > EVENT.applyMax) return `한 번에 ${EVENT.applyMax}명까지 신청할 수 있어요.`;
  if (!a.agreePrivacy) return '개인정보 수집·이용에 동의해 주세요.';
  return '';
}
