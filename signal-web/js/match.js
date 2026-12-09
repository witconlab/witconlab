// 조별 투어·매칭·테이블 계산 (순수 함수). 서버는 원자료(profiles, signals)만 저장하고 계산은 여기서 한다.
import { BOOTHS, KEYWORDS, TOUR, TABLES, isBooth, isStaff } from './data.js';

const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const SLOT = TOUR.listen + TOUR.move;

/** 현장 부스 번호 순서(1~6번)의 부스 목록 */
export const tourBooths = (booths = BOOTHS) => TOUR.order.map((id) => booths.find((b) => b.id === id)).filter(Boolean);

// g조(1부터)는 g번 부스에서 시작해 번호 순서로 한 칸씩 돈다. 같은 시간에 두 조가 같은 부스에 있지 않다.
export function route(group, booths = tourBooths(), start = TOUR.start, slot = SLOT, listen = TOUR.listen) {
  const n = booths.length;
  return booths.map((_, k) => {
    const i = (group - 1 + k) % n, s = toMin(start) + k * slot;
    return { booth: booths[i], no: i + 1, from: toHHMM(s), until: toHHMM(s + listen), to: toHHMM(s + slot) };
  });
}

/** 지금 투어 상태: stop(0부터, 시작 전 -1, 끝나면 n) · phase(before|listen|move|done) · left(남은 초) */
export function tourNow(now, n = TOUR.order.length, start = TOUR.start, listen = TOUR.listen, slot = SLOT) {
  const t = (now.getHours() * 60 + now.getMinutes()) * 60 + now.getSeconds() - toMin(start) * 60;
  if (t < 0) return { stop: -1, phase: 'before', left: -t };
  const stop = Math.floor(t / (slot * 60));
  if (stop >= n) return { stop: n, phase: 'done', left: 0 };
  const within = t - stop * slot * 60;
  return within < listen * 60 ? { stop, phase: 'listen', left: listen * 60 - within } : { stop, phase: 'move', left: slot * 60 - within };
}

/**
 * 조 편성: 등록한 순서대로 사람 수가 가장 적은 조에 넣고, 그중 같은 공동체가 가장 적은 조를 고른다.
 * 앞사람의 조는 뒤에 누가 등록해도 바뀌지 않는다 (서버 시트의 줄 순서 = 등록 순서).
 */
export function assignGroups(profiles, n = TOUR.groups) {
  const size = Array(n).fill(0), same = Array.from({ length: n }, () => new Map()), out = new Map();
  for (const p of profiles) {
    if (isStaff(p)) continue; // 관계자는 조 없음
    const min = Math.min(...size);
    let best = -1;
    for (let g = 0; g < n; g++) {
      if (size[g] === min && (best < 0 || (same[g].get(p.org) || 0) < (same[best].get(p.org) || 0))) best = g;
    }
    size[best]++; same[best].set(p.org, (same[best].get(p.org) || 0) + 1); out.set(p.id, best + 1);
  }
  return out;
}

// 보내는 쪽 단위: 부스 공동체 소속이면 그 공동체, 아니면 그 사람.
const unitOf = (p) => (p && isBooth(p.org) ? p.org : 'p:' + (p && p.id));

/**
 * profiles: [{id, name, org, group, give[], take[]}]
 * signals: [{from (profile id), to (booth id), kind, msg}]
 * 결과: 서로 시그널을 보낸 공동체 쌍, 가장 많이 받은 공동체, 사람별 결과를 계산하는 함수.
 */
export function computeMatches(profiles, signals, booths = BOOTHS) {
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

  const counts = booths.map((b) => ({ booth: b.id, count: received.get(b.id).size }));
  const top = Math.max(0, ...counts.map((c) => c.count));
  const hot = top > 0 ? counts.filter((c) => c.count === top).map((c) => c.booth) : [];

  const isMatch = (x, y) => pairs.some((pr) => (pr.a === x && pr.b === y) || (pr.a === y && pr.b === x));

  // 사람별 결과
  function personal(pid) {
    const me = byId.get(pid);
    if (!me) return null;
    const mine = signals.filter((s) => s.from === pid);
    const sent = mine.map((s) => ({ ...s, match: isBooth(me.org) && isMatch(me.org, s.to) }));
    const fromOthers = isBooth(me.org)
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
    return { sent, fromOthers, fits };
  }

  return { pairs, hot, counts, personal };
}

const overlap = (a, b) => { const s = new Set(b || []); return (a || []).filter((k) => s.has(k)); };

/**
 * 사람 사이 Give·Take 연결: 그 사람이 가진 것 중 내가 필요한 것(iGet), 내가 가진 것 중 그 사람이 필요한 것(iGive).
 * 둘 다 있으면 서로 주고받는 짝(mutual). 같은 부스 공동체 사람은 뺀다. 부스 공동체가 가진 것도 함께 본다.
 */
export function connections(profiles, pid, booths = BOOTHS) {
  const me = profiles.find((p) => p.id === pid);
  if (!me) return [];
  const out = [];
  for (const p of profiles) {
    if (p.id === pid || (isBooth(me.org) && p.org === me.org)) continue;
    const iGet = overlap(p.give, me.take), iGive = overlap(me.give, p.take);
    if (!iGet.length && !iGive.length) continue;
    out.push({ person: p.id, who: p.name, org: p.org, aff: p.aff || '', note: p.giveNote || '', iGet, iGive,
      mutual: !!(iGet.length && iGive.length), score: iGet.length + iGive.length });
  }
  for (const b of booths) {
    if (b.id === me.org) continue;
    const iGet = overlap(b.give, me.take);
    if (iGet.length) out.push({ booth: b.id, who: b.name, iGet, iGive: [], mutual: false, score: iGet.length });
  }
  return out.sort((x, y) => (y.mutual - x.mutual) || (y.score - x.score));
}

/** 키워드별로 가진 사람·필요한 사람 수, 서로 주고받는 짝 수 (라이브월용) */
export function networkStats(profiles) {
  const kw = KEYWORDS.map((k) => ({ k, give: 0, take: 0 }));
  const at = new Map(kw.map((x) => [x.k, x]));
  for (const p of profiles) {
    for (const k of p.give || []) if (at.has(k)) at.get(k).give++;
    for (const k of p.take || []) if (at.has(k)) at.get(k).take++;
  }
  let mutualPairs = 0, links = 0;
  for (let i = 0; i < profiles.length; i++) {
    for (let j = i + 1; j < profiles.length; j++) {
      const a = profiles[i], b = profiles[j];
      if (isBooth(a.org) && a.org === b.org) continue;
      const ab = overlap(a.give, b.take).length, ba = overlap(b.give, a.take).length;
      if (ab || ba) links++;
      if (ab && ba) mutualPairs++;
    }
  }
  return { keywords: kw, mutualPairs, links };
}

/**
 * 테이블 6곳(data.js TABLES, 주제마다 키워드 묶음): 사람마다 필요한 것(2점) > 가진 것(1점)으로 맞는 테이블에 앉고,
 * 시그널로 닿은 사람이 앉은 테이블에 끌린다 (서로 보낸 공동체 3점, 한쪽만 1점 — 주제 1점보다 세게).
 * 테이블마다 정원(전체÷6 올림)을 넘지 않으며, 같은 부스 공동체는 한 테이블에 2명까지.
 */
export function seatTables(all, signals = [], fixed = TABLES) {
  const profiles = all.filter((p) => !isStaff(p)); // 관계자는 테이블 자리를 차지하지 않는다
  const byId = new Map(profiles.map((p) => [p.id, p]));
  // 내가 직접 보낸 시그널만 센다 (같은 공동체 사람이 보낸 것은 나에게 옮겨 붙지 않는다)
  const sent = new Set(signals.map((s) => s.from + '>' + s.to));
  const toward = (p, q) => sent.has(p.id + '>' + q.org);
  /** 두 사람 사이 시그널: 서로 보낸 공동체면 3, 한쪽만 보냈으면 1 */
  const affinity = (p, q) => (toward(p, q) && toward(q, p) ? 3 : toward(p, q) || toward(q, p) ? 1 : 0);
  const tables = fixed.map((t) => ({ ...t, people: [] }));
  const n = tables.length;
  const cap = Math.max(1, Math.ceil(profiles.length / n));
  const has = (list, t) => (list || []).some((k) => t.keys.includes(k));
  const fit = (p, t) => (has(p.take, t) ? 2 : has(p.give, t) ? 1 : 0);
  // 주제에 맞는 필요한 것이 있는 사람부터 앉힌다 (늦게 앉을수록 원하는 테이블이 찰 수 있어서)
  const order = [...profiles].sort((a, b) => Math.max(0, ...tables.map((t) => fit(b, t))) - Math.max(0, ...tables.map((t) => fit(a, t))));
  const tableOf = new Map();
  for (const p of order) {
    let best = null, bestScore = -Infinity;
    for (const t of tables) {
      if (t.people.length >= cap) continue;
      const crowd = isBooth(p.org) && t.people.filter((q) => q.org === p.org).length >= 2 ? 30 : 0;
      const pull = Math.min(4, t.people.reduce((a, q) => a + affinity(p, q), 0));
      const score = fit(p, t) * 10 + pull * 6 - crowd - t.people.length;
      if (score > bestScore) { best = t; bestScore = score; }
    }
    best.people.push(p); tableOf.set(p.id, best);
  }
  return { tables, tableOf, cap, affinity };
}
