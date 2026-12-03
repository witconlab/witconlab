// Pure helpers for the order page (no DOM).
export const won = (n) => Number(n).toLocaleString('en-US') + '원';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
export function dateLabel(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${+m[2]}월 ${+m[3]}일 (${DAYS[d.getUTCDay()]})`;
}

// 토스 송금 링크는 '농협'·'국민' 같은 짧은 은행 이름만 알아듣는다
// shortcut: 토스 공식 문서가 없어 흔한 이름만 맞춤, 다른 은행에서 오류가 나면 여기에 추가
export const tossBank = (bank) => {
  const b = String(bank || '').replace(/\s/g, '');
  if (/농협|농축협/.test(b)) return '농협';
  if (/^(카카오|토스|케이)뱅크$/.test(b)) return b;
  return b.replace(/^(NH|KB|IBK)/i, '').replace(/은행$/, '');
};
export const tossLink = (bank, account, amount) =>
  `supertoss://send?bank=${encodeURIComponent(tossBank(bank))}&accountNo=${encodeURIComponent(String(account).replace(/\D/g, ''))}&amount=${encodeURIComponent(amount)}`;

export function cartTotal(qtys, prices) {
  let t = 0;
  for (const k in qtys) if (prices[k] > 0 && qtys[k] > 0) t += prices[k] * qtys[k];
  return t;
}

export const clampQty = (cur, delta, stock) => Math.max(0, Math.min(stock, cur + delta));

export const safeHttpsLink = (link) => /^https:\/\//i.test(String(link || '').trim());

// 0~23시 -> '오전 9시' / '오후 5시' / '오후 12시'
export const hourLabel = (h) => `${h < 12 ? '오전' : '오후'} ${h % 12 || (h === 12 ? 12 : 0)}시`;

// 010-1234-5678 꼴로 자동 정리 (숫자만 11자리까지). 10자리면 010-123-4567.
export function formatPhone(raw) {
  const d = String(raw || '').replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

// 한국 휴대폰만 (서버 Logic.gs normalizePhone과 같은 규칙)
export const isMobilePhone = (raw) => /^01[016789]\d{7,8}$/.test(String(raw || '').replace(/\D/g, ''));

export const joinAddress = (base, detail) => `${String(base || '').trim()} ${String(detail || '').trim()}`.trim();

// 서버 isGwangju와 같은 규칙
export const isGwangjuAddress = (a) => /광주광역시/.test(a) || /^광주 /.test(String(a || '').trim()) || /광주시\s*(동|서|남|북|광산)구/.test(a) ||
  /전남광주\S*\s+(광주\s*)?(동|서|남|북|광산)구/.test(a);

// API 주소가 아직 배포 전 자리표시자인지
export const isPlaceholderApi = (url) => /REPLACE_WITH/.test(String(url || ''));
