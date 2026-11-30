// 조별 투어 순서와 매칭 계산 (순수 함수). 서버는 원자료(profiles, signals)만 저장하고 계산은 여기서 한다.
import { BOOTHS, OTHER } from './data.js';

const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// g조(1부터)는 g번째 부스에서 시작해 한 칸씩 돈다. 같은 시간에 두 조가 같은 부스에 있지 않다.
export function route(group, booths = BOOTHS, start = '10:00', slot = 15) {
  const n = booths.length;
  return booths.map((_, k) => {
    const b = booths[(group - 1 + k) % n];
    const s = toMin(start) + k * slot;
    return { booth: b, from: toHHMM(s), to: toHHMM(s + slot) };
  });
}

// 지금 몇 번째 부스인지 (0부터). 시작 전 -1, 끝나면 n.
export function currentStop(now, n, start = '10:00', slot = 15) {
  const t = now.getHours() * 60 + now.getMinutes() - toMin(start);
  if (t < 0) return -1;
  return Math.min(n, Math.floor(t / slot));
}

// 보내는 쪽 단위: 부스 공동체 소속이면 그 공동체, 아니면 그 사람.
const unitOf = (p) => (p && p.org && p.org !== OTHER ? p.org : 'p:' + (p && p.id));

/**
 * profiles: [{id, name, org, group, give[], take[]}]
 * signals: [{from (profile id), to (booth id), kind, msg}]
 * 결과: 공동체 쌍 MATCH(테이블 배정), HOT 공동체, 사람별 결과를 계산하는 함수.
 */
export function computeMatches(profiles, signals, booths = BOOTHS, maxTables = 6) {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const edges = new Map(); // "fromUnit>toBooth" → 시그널 수
  const received = new Map(booths.map((b) => [b.id, new Set()]));
  for (const s of signals) {
    const p = byId.get(s.from);
    if (!p || !received.has(s.to) || p.org === s.to) continue;
    const key = unitOf(p) + '>' + s.to;
    edges.set(key, (edges.get(key) || 0) + 1);
    received.get(s.to).add(s.from);
  }

  // 부스 공동체끼리 서로 보낸 쌍
  const pairs = [];
  for (let i = 0; i < booths.length; i++) {
    for (let j = i + 1; j < booths.length; j++) {
      const a = booths[i].id, b = booths[j].id;
      const ab = edges.get(a + '>' + b) || 0, ba = edges.get(b + '>' + a) || 0;
      if (ab && ba) pairs.push({ a, b, weight: ab + ba });
    }
  }
  pairs.sort((x, y) => y.weight - x.weight);

  // 센 쌍부터 테이블 배정. 이미 테이블이 있는 공동체가 낀 쌍은 테이블 없이 MATCH로만 남는다.
  const tableOf = new Map();
  let next = 1;
  for (const pr of pairs) {
    if (next > maxTables) break;
    if (tableOf.has(pr.a) || tableOf.has(pr.b)) continue;
    pr.table = next++;
    tableOf.set(pr.a, pr.table);
    tableOf.set(pr.b, pr.table);
  }

  const counts = booths.map((b) => ({ booth: b.id, count: received.get(b.id).size }));
  const top = Math.max(0, ...counts.map((c) => c.count));
  const hot = top > 0 ? counts.filter((c) => c.count === top).map((c) => c.booth) : [];

  const isMatch = (x, y) => pairs.some((pr) => (pr.a === x && pr.b === y) || (pr.a === y && pr.b === x));

  // 사람별 결과
  function personal(pid) {
    const me = byId.get(pid);
    if (!me) return null;
    const mine = signals.filter((s) => s.from === pid);
    const sent = mine.map((s) => ({ ...s, match: me.org !== OTHER && isMatch(me.org, s.to) }));
    const fromOthers = me.org && me.org !== OTHER
      ? signals.filter((s) => s.to === me.org && (byId.get(s.from) || {}).org !== me.org).map((s) => ({ ...s, fromName: (byId.get(s.from) || {}).name || '' }))
      : [];
    // 내가 필요한 것을 가진 곳: 부스 공동체의 give + 다른 참여자의 give
    const need = new Set(me.take || []);
    const fits = [];
    for (const b of booths) {
      if (b.id === me.org) continue;
      const hit = (b.give || []).filter((k) => need.has(k));
      if (hit.length) fits.push({ who: b.short, booth: b.id, keywords: hit });
    }
    for (const p of profiles) {
      if (p.id === pid) continue;
      const hit = (p.give || []).filter((k) => need.has(k));
      if (hit.length) fits.push({ who: p.name, person: p.id, keywords: hit });
    }
    return { table: tableOf.get(me.org) || null, sent, fromOthers, fits };
  }

  return { pairs, tableOf, hot, counts, personal };
}
