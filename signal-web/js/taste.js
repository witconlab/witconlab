// 부스 맛보기의 계산만 모은 곳 (화면 없이 시험할 수 있게)

export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// 재난가방: 고른 것 중 꼭 필요한 것 / 덜 필요한 것 / 못 넣은 필요한 것
export function bagResult(items, picked) {
  const set = new Set(picked);
  const chosen = items.filter((x) => set.has(x.id));
  return { good: chosen.filter((x) => x.need), odd: chosen.filter((x) => !x.need), missed: items.filter((x) => x.need && !set.has(x.id)) };
}

// 기사: "{여의사|의사}"로 표시한 곳이 찾을 표현. 나머지 글은 낱말 단위로 쪼갠다
export function parseArticle(text) {
  const out = [];
  for (const part of text.split(/(\{[^{}|]+\|[^{}]*\})/)) {
    const m = part.match(/^\{([^{}|]+)\|([^{}]*)\}$/);
    if (m) { out.push({ word: m[1], fix: m[2] }); continue; }
    for (const w of part.split(/(\s+)/)) if (w) out.push(/^\s+$/.test(w) ? { space: w } : { word: w });
  }
  return out;
}

// 퍼즐: 조각 순서가 0,1,2… 이면 다 맞춤
export const solved = (order) => order.every((v, i) => v === i);
export function swap(order, i, j) { const a = order.slice(); [a[i], a[j]] = [a[j], a[i]]; return a; }
// 섞었는데 이미 맞춰져 있으면 다시 섞는다
export function scrambled(n, rnd = Math.random) {
  let o; do { o = shuffle([...Array(n).keys()], rnd); } while (n > 1 && solved(o));
  return o;
}

// 모두의 시그널 마음쌓기: 아래부터 4·3·2·1칸. 위 칸은 바로 아래 두 카드 중 하나와 같은 종류만
export const ROWS = [4, 3, 2, 1];
export function canPlace(rows, r, c, type) {
  if (rows[r][c]) return false;
  if (r === 0) return true;
  const a = rows[r - 1][c], b = rows[r - 1][c + 1];
  return !!a && !!b && (a === type || b === type);
}
// 맨 아래 줄과 손패를 나눠 준다. 손패로 반드시 완성할 수 있게 완성본을 먼저 만든다
export function dealPyramid(types, rnd = Math.random) {
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const full = [Array.from({ length: ROWS[0] }, () => pick(types))];
  for (let r = 1; r < ROWS.length; r++) full.push(Array.from({ length: ROWS[r] }, (_, c) => pick([full[r - 1][c], full[r - 1][c + 1]])));
  return { base: full[0], hand: shuffle(full.slice(1).flat(), rnd) };
}
