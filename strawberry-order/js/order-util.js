// Pure helpers for the order page (no DOM).
export const won = (n) => Number(n).toLocaleString('en-US') + '원';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
export function dateLabel(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${+m[2]}월 ${+m[3]}일 (${DAYS[d.getUTCDay()]})`;
}

export const tossLink = (bank, account, amount) =>
  `supertoss://send?bank=${encodeURIComponent(bank)}&accountNo=${encodeURIComponent(String(account).replace(/\D/g, ''))}&amount=${encodeURIComponent(amount)}`;

export function cartTotal(qtys, prices) {
  let t = 0;
  for (const k in qtys) if (prices[k] > 0 && qtys[k] > 0) t += prices[k] * qtys[k];
  return t;
}

export const clampQty = (cur, delta, stock) => Math.max(0, Math.min(stock, cur + delta));

export const safeHttpsLink = (link) => /^https:\/\//i.test(String(link || '').trim());

// 0~23시 -> '오전 9시' / '오후 5시' / '오후 12시'
export const hourLabel = (h) => `${h < 12 ? '오전' : '오후'} ${h % 12 || (h === 12 ? 12 : 0)}시`;
