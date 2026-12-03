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
