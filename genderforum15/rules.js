// 참여 신청 검사 (화면과 테스트가 같이 쓴다). 서버(apps-script/Code.gs)도 같은 규칙으로 다시 검사한다.
export const MEMBERS = ['회원', '비회원'];
export const KINDS = ['일반 참석', '내빈·관계기관'];
export const MEALS = ['식사함', '식사 안 함'];
export const GROUPS = ['가족돌봄', '기후정의', '문화다양성', '성주류화', '여성인권', '여성일자리', '여성친화', 'NGO', '해당 없음'];

export const phoneOk = (s) => /^01[016789]-?\d{3,4}-?\d{4}$/.test(String(s).trim());
// 시트가 01012345678을 숫자로 바꿔 앞의 0을 지우지 않게 하이픈 꼴로 맞춘다
export const formatPhone = (s) => String(s).replace(/\D/g, '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');

export function validateApplication(a) {
  const t = (k) => String((a && a[k]) || '').trim();
  if (!t('name')) return '성함을 적어 주세요.';
  if (!t('org')) return '소속을 적어 주세요. 없으면 “개인”이라고 적어 주세요.';
  if (!phoneOk(t('phone'))) return '휴대폰 번호를 확인해 주세요. (예: 010-1234-5678)';
  if (!MEMBERS.includes(t('member'))) return '젠더포럼 회원 여부를 골라 주세요.';
  if (!KINDS.includes(t('kind'))) return '참석 구분을 골라 주세요.';
  if (!GROUPS.includes(t('group'))) return '소속 분과를 골라 주세요. 회원이 아니면 “해당 없음”을 골라 주세요.';
  if (!MEALS.includes(t('meal'))) return '식사 여부를 골라 주세요.';
  if (!a.agreePrivacy) return '개인정보 수집·이용에 동의해 주세요.';
  return '';
}
