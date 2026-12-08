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

// 모두의 시그널 마음쌓기 (신은미 샘 12/8 규칙): 1층 8장에서 시작해 8·7·…·1칸.
// 위 칸은 바로 아래 두 카드 중 하나와 같은 종류만. 3~5명이 돌아가며 한 장씩, 못 올리면 넘긴다.
// (못 올릴 때 한 장 가져오게 하면 손패가 불어나 판이 끝나지 않아서 뺐다)
export const ROWS = [8, 7, 6, 5, 4, 3, 2, 1];
export const HAND = 5;
export function canPlace(rows, r, c, type) {
  if (rows[r][c]) return false;
  if (r === 0) return true;
  const a = rows[r - 1][c], b = rows[r - 1][c + 1];
  return !!a && !!b && (a === type || b === type);
}
// 카드 더미: 종류마다 each장씩 섞는다
export const newDeck = (types, rnd = Math.random, each = 12) => shuffle(types.flatMap((t) => Array(each).fill(t)), rnd);
// 더미 앞에서 n장을 나눠 준다. 한두 종류로 몰리지 않게 kinds종류 이상 섞일 때까지 더미를 다시 섞는다
export function dealHand(deck, rnd = Math.random, n = HAND, kinds = 3) {
  if (new Set(deck).size >= kinds) {
    let d = deck;
    while (new Set(d.slice(0, n)).size < kinds) d = shuffle(d, rnd);
    deck.splice(0, deck.length, ...d);
  }
  return deck.splice(0, n);
}
// 지금 손패로 올릴 수 있는 곳 전부
export function legalMoves(rows, hand) {
  const out = [];
  rows.forEach((row, r) => row.forEach((_, c) => new Set(hand).forEach((t) => { if (canPlace(rows, r, c, t)) out.push({ r, c, t }); })));
  return out;
}
// 컴퓨터 차례: 가장 많이 든 종류를 먼저 낸다 (같으면 아무거나)
export function botMove(rows, hand, rnd = Math.random) {
  const ms = legalMoves(rows, hand); if (!ms.length) return null;
  const n = (t) => hand.filter((x) => x === t).length, best = Math.max(...ms.map((m) => n(m.t)));
  const top = ms.filter((m) => n(m.t) === best);
  return top[Math.floor(rnd() * top.length)];
}
