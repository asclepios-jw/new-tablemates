/* 자리표 계산. 화면과 떨어져 있어 node에서도 그대로 돈다.
   같은 입력과 같은 씨앗이면 어느 브라우저에서든 같은 결과가 나오게 시간이 아니라 시도 횟수로 끝내고, Math.exp를 쓰지 않는다. */
var SEAT = (function () {
  'use strict';
  const C2 = x => x * (x - 1) / 2;
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // 테이블 크기: 큰 테이블이 앞에 오고 차이는 최대 1
  function sizes(n, G) { const q = Math.floor(n / G), m = n % G; return Array.from({ length: G }, (_, i) => q + (i < m ? 1 : 0)); }
  // "k명씩": k명을 넘지 않게 나누되 혼자 앉는 사람은 없게 한다
  function tablesFor(n, k) { return Math.max(1, Math.min(Math.ceil(n / k), Math.floor(n / 2))); }

  /* 만날 수 있는 짝 수의 상한. 세 가지 가운데 가장 작은 값.
     slots: 회차마다 생기는 짝 자리의 합
     person: 사람마다 만날 수 있는 수(앉는 자리로 정해지는 수와 상대가 될 수 있는 사람 수 가운데 작은 쪽)를 더해 반으로 나눈 것
     overlap: 테이블 수보다 한 테이블 인원이 많으면 두 회차는 반드시 겹친다. 합집합 <= 합 - (회차-1) x 최소 겹침 */
  function bound(n, G, R, apart) {
    const s = sizes(n, G), S = s.reduce((t, x) => t + C2(x), 0), deg = new Array(n).fill(0);
    for (const [a, b] of apart || []) { deg[a]++; deg[b]++; }
    const slots = R * S;
    const small = s[G - 1], big = s[0], base = R * (small - 1), extra = big > small ? R * big * (n % G) : 0;
    let sum = 0, room = 0;
    for (let p = 0; p < n; p++) { const cap = n - 1 - deg[p]; sum += Math.min(base, cap); room += Math.max(0, Math.min(big > small ? R : 0, cap - base)); }
    const person = Math.floor((sum + Math.min(extra, room)) / 2);
    let d = 0; for (const x of s) { const q = Math.floor(x / G), m = x % G; d += m * C2(q + 1) + (G - m) * C2(q); }
    const overlap = slots - (R - 1) * d;
    const value = Math.min(slots, person, overlap);
    return { value, slots, person, overlap, perRound: S, all: C2(n) - (apart || []).length, why: value === slots ? 'slots' : value === person ? 'person' : 'overlap' };
  }

  /* 떼어 놓기 조건을 한 회차에서 지킬 수 있는가. 조건이 걸린 사람만 테이블에 나눠 보면 된다(나머지는 남은 자리를 채운다).
     돌려주는 값: 테이블 번호 배열 | null(불가능함을 확인) | undefined(정해진 횟수 안에 결론 못 냄) */
  function place(n, G, apart, rnd, limit) {
    const s = sizes(n, G), adj = Array.from({ length: n }, () => []);
    for (const [a, b] of apart) { adj[a].push(b); adj[b].push(a); }
    const who = shuffle([...Array(n).keys()].filter(p => adj[p].length), rnd || rng(1));
    const at = new Array(n).fill(-1), left = s.slice(), block = Array.from({ length: n }, () => new Int16Array(G)), ban = new Int16Array(n);
    let nodes = 0, over = false; limit = limit || 200000;
    const rec = done => {
      if (done === who.length) return true;
      if (++nodes > limit) { over = true; return false; }
      let p = -1; for (const q of who) if (at[q] < 0 && (p < 0 || ban[q] > ban[p] || (ban[q] === ban[p] && adj[q].length > adj[p].length))) p = q;
      const tried = new Set();
      for (let t = 0; t < G; t++) {
        if (!left[t] || block[p][t]) continue;
        if (left[t] === s[t]) { if (tried.has(s[t])) continue; tried.add(s[t]); } // 빈 테이블끼리는 크기가 같으면 같은 경우다
        at[p] = t; left[t]--; for (const q of adj[p]) if (!block[q][t]++) ban[q]++;
        if (rec(done + 1)) return true;
        at[p] = -1; left[t]++; for (const q of adj[p]) if (!--block[q][t]) ban[q]--;
        if (over) return false;
      }
      return false;
    };
    if (!rec(0)) return over ? undefined : null;
    const rest = shuffle([...Array(n).keys()].filter(p => at[p] < 0), rnd || rng(1));
    for (let t = 0; t < G; t++) while (left[t] > 0) { at[rest.pop()] = t; left[t]--; }
    return at;
  }
  // 지킬 수 없을 때, 그 가운데 하나만 빼도 풀리는 조건 묶음을 추린다
  function conflict(n, G, apart) {
    let set = apart.slice();
    for (const c of apart) { const less = set.filter(x => x !== c); if (place(n, G, less) === null) set = less; }
    return set;
  }

  // 유한체의 덧셈과 곱셈. q가 소수의 거듭제곱일 때만 있다
  function field(q) {
    let p = 2; while (q % p) p++;
    let m = 0; for (let x = q; x > 1; x /= p) { if (x % p) return null; m++; }
    if (m === 1) return { add: (a, b) => (a + b) % p, mul: (a, b) => a * b % p };
    const poly = { 4: [1, 1], 8: [1, 1, 0], 16: [1, 1, 0, 0], 32: [1, 0, 1, 0, 0], 9: [1, 0], 27: [1, 2, 0], 25: [2, 0], 49: [1, 0] }[q]; // 최고차항을 뺀 계수, 낮은 차수부터
    if (!poly) return null;
    const dig = a => { const d = []; for (let i = 0; i < m; i++) { d.push(a % p); a = Math.floor(a / p); } return d; };
    const num = d => d.reduceRight((t, x) => t * p + x, 0);
    return {
      add: (a, b) => { const y = dig(b); return num(dig(a).map((x, i) => (x + y[i]) % p)); },
      mul: (a, b) => {
        const x = dig(a), y = dig(b), z = new Array(2 * m).fill(0);
        for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) z[i + j] += x[i] * y[j];
        for (let i = 2 * m - 1; i >= m; i--) { const c = z[i] % p; z[i] = 0; for (let j = 0; j < m; j++) z[i - m + j] += c * (p - poly[j]); }
        return num(z.slice(0, m).map(v => v % p));
      }
    };
  }
  /* 알려진 배치: 사람을 (줄 i, 칸 j)에 놓고 t회차에는 j + i*t 번 테이블로 보낸다. 줄 수가 테이블 수 이하면 G회차까지 아무도 두 번 만나지 않는다.
     G회차를 넘으면 한 회차는 같은 줄끼리 앉힌다. 그다음은 무작위로 채우고 탐색에 맡긴다. */
  function known(n, G, R, rnd) {
    const s = sizes(n, G), F = G > 1 && s[0] <= G && field(G); if (!F) return null;
    const rounds = [];
    for (let r = 0; r < R; r++) {
      let tabs = Array.from({ length: G }, () => []);
      if (r < G) for (let p = 0; p < n; p++) { const i = Math.floor(p / G), j = p % G; tabs[F.add(j, F.mul(i, r))].push(p); }
      else { const line = [...Array(n).keys()]; if (r > G) shuffle(line, rnd); let k = 0; tabs = s.map(x => line.slice(k, k += x)); }
      tabs.sort((a, b) => b.length - a.length);
      const at = new Array(n); tabs.forEach((t, k) => t.forEach(p => { at[p] = k; })); rounds.push(at);
    }
    return rounds;
  }

  function count(n, rounds) {
    const c = new Uint8Array(n * n);
    for (const at of rounds) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (at[a] === at[b]) { c[a * n + b]++; c[b * n + a]++; }
    return c;
  }
  function score(n, rounds, apart) {
    const c = count(n, rounds), no = new Set(); let met = 0, repeat = 0, extra = 0, broken = 0, unmet = 0, most = 0;
    for (const [a, b] of apart || []) { no.add(Math.min(a, b) * n + Math.max(a, b)); if (c[a * n + b]) broken++; }
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const k = c[a * n + b]; most = Math.max(most, k); if (k) { met++; if (k > 1) { repeat++; extra += k - 1; } } else if (!no.has(a * n + b)) unmet++; }
    return { count: c, met, unmet, repeat, extra, broken, most };
  }
  function random(n, G, R, rnd) {
    const s = sizes(n, G);
    return Array.from({ length: R }, () => { const o = shuffle([...Array(n).keys()], rnd), at = new Array(n); let k = 0; s.forEach((x, t) => { for (let i = 0; i < x; i++) at[o[k++]] = t; }); return at; });
  }

  // 식히기 탐색 한 번. 한 회차에서 다른 테이블의 두 사람을 맞바꾼다. 처음 만나면 0, 두 번째부터는 10, 11, 12…를 문다
  function* anneal(P, start, iters, t0, t1, best) {
    const { n, R, forb, rnd, goal } = P, off = [0]; for (const x of P.sizes) off.push(off[off.length - 1] + x);
    const seat = [], at = [], cnt = count(n, start), PEN = 40;
    for (let r = 0; r < R; r++) { const fill = off.slice(), S = new Int16Array(n), A = Int16Array.from(start[r]); for (let p = 0; p < n; p++) S[fill[A[p]]++] = p; seat.push(S); at.push(A); }
    const slot = seat.map(S => { const q = new Int16Array(n); S.forEach((p, i) => { q[p] = i; }); return q; });
    let ex = 0, second = 0, viol = 0;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const k = cnt[a * n + b]; if (k > 1) { ex += k - 1; second += C2(k - 1); } if (forb[a * n + b]) viol += k; }
    const keep = () => { if (!viol && (ex < best.ex || (ex === best.ex && second < best.second))) { best.ex = ex; best.second = second; best.rounds = at.map(A => Array.from(A)); } };
    keep();
    const CH = 8000;
    for (let it = 0; it < iters; it += CH) {
      if (best.ex <= goal && best.second === 0) return;
      const T = t0 * (1 - it / iters) + t1 * (it / iters);
      for (let q = 0; q < CH; q++) {
        const r = Math.floor(rnd() * R), a = Math.floor(rnd() * n), b = Math.floor(rnd() * n), A = at[r], ta = A[a], tb = A[b];
        if (ta === tb) continue;
        const S = seat[r], an = a * n, bn = b * n; let dx = 0, ds = 0, dv = 0;
        for (let i = off[ta], e = off[ta + 1]; i < e; i++) { const x = S[i]; if (x === a) continue; let k = cnt[an + x]; if (k > 1) { dx--; ds -= k - 2; } dv -= forb[an + x]; k = cnt[bn + x]; if (k) { dx++; ds += k - 1; } dv += forb[bn + x]; }
        for (let i = off[tb], e = off[tb + 1]; i < e; i++) { const x = S[i]; if (x === b) continue; let k = cnt[bn + x]; if (k > 1) { dx--; ds -= k - 2; } dv -= forb[bn + x]; k = cnt[an + x]; if (k) { dx++; ds += k - 1; } dv += forb[an + x]; }
        const d = 10 * dx + ds + PEN * dv;
        if (d > 0) { const z = d / T; if (z > 12 || rnd() * (1 + z * (1 + z / 2 * (1 + z / 3 * (1 + z / 4 * (1 + z / 5 * (1 + z / 6)))))) > 1) continue; }
        for (let i = off[ta], e = off[ta + 1]; i < e; i++) { const x = S[i]; if (x === a) continue; cnt[an + x]--; cnt[x * n + a]--; cnt[bn + x]++; cnt[x * n + b]++; }
        for (let i = off[tb], e = off[tb + 1]; i < e; i++) { const x = S[i]; if (x === b) continue; cnt[bn + x]--; cnt[x * n + b]--; cnt[an + x]++; cnt[x * n + a]++; }
        const L = slot[r], sa = L[a], sb = L[b]; S[sa] = b; S[sb] = a; L[a] = sb; L[b] = sa; A[a] = tb; A[b] = ta;
        ex += dx; second += ds; viol += dv;
        if (ex <= best.ex) keep();
      }
      yield CH;
    }
  }

  /* 자리표를 짠다. 조금씩 돌리고 진행률(0~1)을 내놓는 제너레이터. 끝나면 결과를 돌려준다.
     input: { n, tables, rounds, apart: [[a,b]…], seed, effort(1이 보통), plain(알려진 배치를 쓰지 않음, 측정용) } */
  function* solve(input) {
    const n = input.n, G = input.tables, R = input.rounds, seen = new Set(), apart = [];
    for (const [a, b] of input.apart || []) { const k = Math.min(a, b) * n + Math.max(a, b); if (a !== b && !seen.has(k)) { seen.add(k); apart.push([a, b]); } }
    const rnd = rng((input.seed || 1) * 7919 + 13), B = bound(n, G, R, apart), out = { bound: B, sizes: sizes(n, G), apart };
    const forb = new Uint8Array(n * n); for (const [a, b] of apart) forb[a * n + b] = forb[b * n + a] = 1;
    const total = R * B.perRound, best = { ex: Infinity, second: Infinity, rounds: null };
    let first = null;
    if (apart.length) {
      const p = place(n, G, apart, rnd);
      if (p === null) return { ...out, status: 'impossible', conflict: conflict(n, G, apart) };
      if (p) { first = []; for (let r = 0; r < R; r++) first.push(place(n, G, apart, rnd) || p); }
    }
    yield 0;
    const P = { n, R, forb, rnd, sizes: out.sizes, goal: total - B.value };
    const CH = 8000, iters = 300 * CH * (input.effort || 1); let used = 0;
    const go = function* (start, k, t0, t1) { for (const c of anneal(P, start, Math.max(1, Math.floor(k / CH)) * CH, t0, t1, best)) { used += c; yield Math.min(1, used / iters); } };
    if (first) yield* go(first, CH, 1, 1);
    let kn = input.plain ? null : known(n, G, R, rnd), share = 0;
    if (kn) {
      const name = shuffle([...Array(n).keys()], rnd), c = count(n, kn);
      if (apart.length) { // 떼어 놓을 사람들이 원래 만나지 않는 자리에 오도록 이름만 바꿔 앉힌다
        const bad = () => { let t = 0; for (const [a, b] of apart) if (c[name[a] * n + name[b]]) t++; return t; };
        let now = bad();
        for (let i = 0; i < 20000 && now; i++) { const x = apart[Math.floor(rnd() * apart.length)][rnd() < .5 ? 0 : 1], y = Math.floor(rnd() * n); [name[x], name[y]] = [name[y], name[x]]; const v = bad(); if (v <= now) now = v; else [name[x], name[y]] = [name[y], name[x]]; }
      }
      kn = kn.map(at => name.map(x => at[x])); share = .3;
      yield* go(kn, iters * share, 1.6, .8);
    }
    const tries = 2;
    for (let i = 0; i < tries && !(best.ex <= P.goal && best.second === 0); i++) yield* go(random(n, G, R, rnd), iters * (1 - share) / tries, 5, .9);
    if (!best.rounds) return { ...out, status: 'notfound' };
    // 1회차 테이블 번호가 이름 순서를 따르게 한다(같은 크기끼리만 바꾼다)
    const rounds = best.rounds.map((at, r) => {
      if (r) return at; const map = new Array(G).fill(-1), next = {}; out.sizes.forEach((x, t) => { (next[x] = next[x] || []).push(t); });
      return at.map(t => (map[t] < 0 ? (map[t] = next[out.sizes[t]].shift()) : map[t]));
    });
    const sc = score(n, rounds, apart);
    return { ...out, status: 'ok', rounds, ...sc, best: sc.met === B.value, iters: used };
  }
  function run(input) { const g = solve(input); let r; do r = g.next(); while (!r.done); return r.value; }
  return { sizes, tablesFor, bound, place, conflict, known, field, count, score, random, rng, solve, run };
})();
if (typeof module !== 'undefined') module.exports = SEAT;
