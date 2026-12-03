// Pure helpers for the admin app (no DOM).
export const KEYS = ['P15', 'P29', 'DL', 'DM', 'DS'];
export const LABELS = { P15: '택배 15구', P29: '택배 29구', DL: '직거래 대과', DM: '직거래 중과', DS: '직거래 소과' };
export const unitOf = (k) => (k === 'P15' || k === 'P29' ? '박스' : 'kg');
export const fmtQty = (k, n) => `${n}${unitOf(k)}`;

// 'YYYY-MM-DD' in Asia/Seoul regardless of device timezone.
export const seoulToday = (now = new Date()) => new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);

// bar width percent; anything above 0 stays visible (>=2).
export function barPct(v, max) {
  if (!(v > 0) || !(max > 0)) return 0;
  return Math.min(100, Math.max(2, Math.round((v / max) * 100)));
}

export function wedText(wed, need) {
  const n = wed.count;
  return wed.confirmed ? `${n}/${need} · 배달 확정` : `${n}/${need} · ${Math.max(0, need - n)}건 더 필요`;
}

export const stockView = (n) => {
  const v = Number(n) || 0;
  return v < 0 ? { text: '−' + Math.abs(v), neg: true } : { text: String(v), neg: false };
};

export function telHref(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length >= 9 && d.length <= 12 ? 'tel:' + d : '';
}

export function periodLabel(key, unit) {
  const m = String(key).split('-').map(Number);
  if (unit === 'month') return `${m[1]}월`;
  return unit === 'week' ? `${m[1]}/${m[2]}~` : `${m[1]}/${m[2]}`;
}

export const won = (n) => Number(n).toLocaleString('en-US') + '원';

// el() helper: getter-only props (dataset) and hyphenated attrs (aria-*) cannot go through Object.assign.
export function splitProps(props) {
  const direct = {}, attrs = [], dataset = props.dataset || {};
  for (const k in props) {
    if (k === 'dataset') continue;
    if (k.includes('-')) attrs.push([k, props[k]]); else direct[k] = props[k];
  }
  return { direct, attrs, dataset };
}

// 송장 바코드 값들 중 송장번호처럼 생긴 것(숫자 10~14자리, 하이픈·공백 허용)을 고른다. 12·13자리 우선.
export function pickTracking(values) {
  const c = (values || []).map((v) => String(v || '').trim()).filter((v) => /^[\d\s-]+$/.test(v))
    .map((v) => v.replace(/\D/g, '')).filter((d) => d.length >= 10 && d.length <= 14);
  return c.find((d) => d.length === 12 || d.length === 13) || c[0] || '';
}
