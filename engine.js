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

  // 모든 자리표를 따져 구한 최댓값(인원/테이블/회차, tools/exact.c). 아래 식이 이보다 느슨한 조건만 있다
  const EXACT = { '6/2/3': 13, '7/3/4': 19, '10/2/3': 42, '11/3/4': 52, '11/4/5': 49, '12/3/4': 59, '12/4/5': 57, '12/4/6': 65, '13/3/4': 74, '13/4/5': 72, '14/2/3': 87, '14/3/4': 87, '14/4/5': 88, '15/3/4': 97, '16/3/4': 116 };
  /* 만날 수 있는 짝 수의 상한. 세 가지 가운데 가장 작은 값에 이미 만난 짝(past)을 더한다.
     slots: 회차마다 생기는 짝 자리의 합
     person: 사람마다 만날 수 있는 수(앉는 자리로 정해지는 수와 상대가 될 수 있는 사람 수 가운데 작은 쪽)를 더해 반으로 나눈 것
     spread: 고르게 나눌 사람이 있으면 표시한 사람끼리, 섞인 짝, 나머지끼리로 갈라 회차마다 생기는 수를 따로 센다
     overlap: 테이블 수보다 한 테이블 인원이 많으면 두 회차는 반드시 겹친다. 합집합 <= 합 - (회차-1) x 최소 겹침 */
  function bound(n, G, R, apart, past, tags) {
    const s = sizes(n, G), S = s.reduce((t, x) => t + C2(x), 0), deg = new Array(n).fill(0), out = new Uint8Array(n * n); let had = 0;
    if (past) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (past[a * n + b]) { out[a * n + b] = 1; had++; deg[a]++; deg[b]++; }
    for (const [a, b] of apart || []) { const k = Math.min(a, b) * n + Math.max(a, b); if (!out[k]) { out[k] = 1; deg[a]++; deg[b]++; } }
    const slots = R * S;
    const small = s[G - 1], big = s[0], base = R * (small - 1), extra = big > small ? R * big * (n % G) : 0;
    let sum = 0, room = 0;
    for (let p = 0; p < n; p++) { const cap = n - 1 - deg[p]; sum += Math.min(base, cap); room += Math.max(0, Math.min(big > small ? R : 0, cap - base)); }
    const person = Math.floor((sum + Math.min(extra, room)) / 2);
    let d = 0; for (const x of s) { const q = Math.floor(x / G), m = x % G; d += m * C2(q + 1) + (G - m) * C2(q); }
    const overlap = slots - (R - 1) * d;
    let spread = Infinity;
    for (const g of tags || []) {
      const on = new Uint8Array(n); for (const p of g) on[p] = 1;
      const free = [0, 0, 0]; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (!out[a * n + b]) free[on[a] + on[b]]++;
      const lo = Math.floor(g.length / G), hi = g.length % G, bigs = n % G, most = [0, 0, 0];
      for (let x = Math.max(0, hi - (G - bigs)); x <= Math.min(hi, bigs); x++) { // 큰 테이블 가운데 x곳에 한 명 더
        const c = [0, 0, 0], put = (k, z, m) => { if (m < 0) return; c[2] += k * C2(m); c[1] += k * m * (z - m); c[0] += k * C2(z - m); };
        put(x, big, lo + 1); put(bigs - x, big, lo); put(hi - x, small, lo + 1); put(G - bigs - hi + x, small, lo);
        for (let i = 0; i < 3; i++) most[i] = Math.max(most[i], c[i]);
      }
      spread = Math.min(spread, most.reduce((t, m, i) => t + Math.min(R * m, free[i]), 0));
    }
    const exact = had ? Infinity : EXACT[`${n}/${G}/${R}`] ?? Infinity, value = Math.min(slots, person, overlap, spread, exact); // 조건을 더 걸어도 이 최댓값을 넘을 수는 없다
    return { value: value + had, had, slots, person, overlap, spread, perRound: S, why: value === exact ? 'exact' : value === slots ? 'slots' : value === person ? 'person' : 'overlap' };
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

  /* 돌림 배치: 사람을 (줄 i, 칸 j)에 놓고 r회차에 (j + m[i][r]) 번 테이블로 보낸다. 더하기는 G로 나눈 나머지(4의 배수면 2 x G/2 꼴이 겹침이 적다).
     두 줄 a, b의 차이 m[a][r]-m[b][r]가 두 회차에서 같으면 G쌍이 다시 만난다. 숫자가 k*R개뿐이라 이 겹침을 줄이는 탐색이 아주 빠르다.
     한 줄이 테이블로 딱 나뉘면 마지막 회차는 같은 줄끼리 앉혀 새 짝을 거저 얻는다 */
  function* turning(n, G, R, rnd, steps, starts, norow) {
    const k = Math.ceil(n / G), row = G % k === 0 && R > 1 && !norow, C = row ? R - 1 : R, h = G / 2;
    const add = G % 4 ? (a, b) => (a + b) % G : (a, b) => (a % h + b % h) % h + ((a >= h) !== (b >= h) ? h : 0);
    const sub = []; for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) sub[add(a, b) * G + b] = a; // sub[c*G+b] = c-b
    let best = Infinity, keep = null;
    for (let w = 0; w < starts && best; w++) {
      const m = Array.from({ length: k }, () => Array.from({ length: C }, () => Math.floor(rnd() * G)));
      const clash = (a, r, v) => { let t = 0; const A = m[a]; for (let b = 0; b < k; b++) if (b !== a) { const M = m[b], d = sub[v * G + M[r]]; for (let q = 0; q < C; q++) if (q !== r && sub[A[q] * G + M[q]] === d) t++; } return t; };
      let now = 0; for (let a = 0; a < k; a++) for (let r = 0; r < C; r++) now += clash(a, r, m[a][r]); now /= 4;
      if (now < best) { best = now; keep = m.map(x => x.slice()); }
      for (let i = 0; i < steps && best; i++) {
        const a = Math.floor(rnd() * k), r = Math.floor(rnd() * C), v = Math.floor(rnd() * G), T = .9 - .65 * i / steps, d = clash(a, r, v) - clash(a, r, m[a][r]), z = d / T;
        if (d > 0 && rnd() * (1 + z * (1 + z / 2 * (1 + z / 3 * (1 + z / 4 * (1 + z / 5 * (1 + z / 6)))))) > 1) continue;
        m[a][r] = v; now += d; if (now < best) { best = now; keep = m.map(x => x.slice()); }
        if (i % 2000 === 1999) yield 0;
      }
    }
    const s = sizes(n, G);
    return { clash: best, rounds: Array.from({ length: R }, (_, r) => {
      const at = new Array(n); let tabs = Array.from({ length: G }, () => []);
      if (r < C) for (let p = 0; p < n; p++) tabs[add(p % G, keep[Math.floor(p / G)][r])].push(p); else { let q = 0; tabs = s.map(x => Array.from({ length: x }, () => q++)); }
      tabs.sort((x, y) => y.length - x.length).forEach((t, i) => t.forEach(p => { at[p] = i; })); return at;
    }) };
  }
  function count(n, rounds, past) {
    const c = past ? Uint8Array.from(past) : new Uint8Array(n * n);
    for (const at of rounds) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (at[a] >= 0 && at[a] === at[b]) { c[a * n + b]++; c[b * n + a]++; }
    return c;
  }
  function score(n, rounds, apart, past) {
    const c = count(n, rounds, past), fresh = past ? count(n, rounds) : c, no = new Set(); let met = 0, repeat = 0, extra = 0, broken = 0, unmet = 0, most = 0;
    for (const [a, b] of apart || []) { no.add(Math.min(a, b) * n + Math.max(a, b)); if (fresh[a * n + b]) broken++; }
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const k = c[a * n + b]; most = Math.max(most, k); if (k) { met++; if (k > 1) { repeat++; extra += k - 1; } } else if (!no.has(a * n + b)) unmet++; }
    return { count: c, met, unmet, repeat, extra, broken, most };
  }
  function random(n, G, R, rnd) {
    const s = sizes(n, G);
    return Array.from({ length: R }, () => { const o = shuffle([...Array(n).keys()], rnd), at = new Array(n); let k = 0; s.forEach((x, t) => { for (let i = 0; i < x; i++) at[o[k++]] = t; }); return at; });
  }

  // 짜 둔 한 회차를 바뀐 인원과 테이블 수에 맞춘다. 남은 사람은 되도록 제자리에 둔다
  function mend(n, G, old) {
    const left = sizes(n, G), at = new Array(n).fill(-1), order = [...Array(G).keys()], had = new Array(G).fill(0);
    for (let p = 0; p < n; p++) if (old[p] >= 0 && old[p] < G) had[old[p]]++;
    order.sort((a, b) => had[b] - had[a] || a - b); const to = []; order.forEach((t, i) => { to[t] = i; }); // 사람이 많이 남은 테이블이 큰 테이블이 되게
    for (let p = 0; p < n; p++) { const t = old[p] >= 0 && old[p] < G ? to[old[p]] : -1; if (t >= 0 && left[t]) { at[p] = t; left[t]--; } }
    for (let p = 0, t = 0; p < n; p++) if (at[p] < 0) { while (!left[t]) t++; at[p] = t; left[t]--; }
    return at;
  }

  // 고르게 나눌 사람이 한 테이블에 너무 많거나 적은 수의 합(회차마다, 표시마다)
  function uneven(n, G, rounds, tags) {
    let t = 0; for (const g of tags || []) for (const at of rounds) { const c = new Array(G).fill(0); for (const p of g) c[at[p]]++; for (const x of c) t += Math.max(0, x - Math.ceil(g.length / G), Math.floor(g.length / G) - x); }
    return t;
  }

  // 식히기 탐색 한 번. 한 회차에서 다른 테이블의 두 사람을 맞바꾼다. 처음 만나면 0, 두 번째부터는 10, 11, 12…를 문다
  function* anneal(P, start, iters, t0, t1, best) {
    const { n, R, forb, rnd, goal, tags, mask } = P, G = P.sizes.length, K = tags.length, off = [0]; for (const x of P.sizes) off.push(off[off.length - 1] + x);
    const seat = [], at = [], cnt = count(n, start, P.past), PEN = 40, lo = tags.map(g => Math.floor(g.length / G)), hi = tags.map(g => Math.ceil(g.length / G)), TP = 25;
    for (let r = 0; r < R; r++) { const fill = off.slice(), S = new Int16Array(n), A = Int16Array.from(start[r]); for (let p = 0; p < n; p++) S[fill[A[p]]++] = p; seat.push(S); at.push(A); }
    const slot = seat.map(S => { const q = new Int16Array(n); S.forEach((p, i) => { q[p] = i; }); return q; });
    let ex = 0, second = 0, viol = 0;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const k = cnt[a * n + b]; if (k > 1) { ex += k - 1; second += C2(k - 1); } if (forb[a * n + b]) viol += k - (P.past ? P.past[a * n + b] : 0); }
    const tc = new Int16Array(R * G * K); for (let g = 0; g < K; g++) for (const p of tags[g]) for (let r = 0; r < R; r++) tc[(r * G + start[r][p]) * K + g]++;
    let dev = uneven(n, G, start, tags); const off1 = (g, c) => (c > hi[g] ? c - hi[g] : c < lo[g] ? lo[g] - c : 0);
    const keep = () => { if (!viol && (dev < best.dev || (dev === best.dev && (ex < best.ex || (ex === best.ex && second < best.second))))) { best.dev = dev; best.ex = ex; best.second = second; best.rounds = at.map(A => Array.from(A)); } };
    keep();
    const CH = 8000;
    for (let it = 0; it < iters; it += CH) {
      if (best.dev === 0 && best.ex <= goal && best.second === 0) return;
      const T = t0 * (1 - it / iters) + t1 * (it / iters);
      for (let q = 0; q < CH; q++) {
        const r = Math.floor(rnd() * R), a = Math.floor(rnd() * n), b = Math.floor(rnd() * n), A = at[r], ta = A[a], tb = A[b];
        if (ta === tb) continue;
        const S = seat[r], an = a * n, bn = b * n; let dx = 0, ds = 0, dv = 0;
        for (let i = off[ta], e = off[ta + 1]; i < e; i++) { const x = S[i]; if (x === a) continue; let k = cnt[an + x]; if (k > 1) { dx--; ds -= k - 2; } dv -= forb[an + x]; k = cnt[bn + x]; if (k) { dx++; ds += k - 1; } dv += forb[bn + x]; }
        for (let i = off[tb], e = off[tb + 1]; i < e; i++) { const x = S[i]; if (x === b) continue; let k = cnt[bn + x]; if (k > 1) { dx--; ds -= k - 2; } dv -= forb[bn + x]; k = cnt[an + x]; if (k) { dx++; ds += k - 1; } dv += forb[an + x]; }
        let dt = 0; const swap = K && mask[a] !== mask[b];
        if (swap) for (let g = 0; g < K; g++) { const x = (mask[b] >> g & 1) - (mask[a] >> g & 1); if (x) { const A1 = tc[(r * G + ta) * K + g], B1 = tc[(r * G + tb) * K + g]; dt += off1(g, A1 + x) - off1(g, A1) + off1(g, B1 - x) - off1(g, B1); } }
        const d = 10 * dx + ds + PEN * dv + TP * dt;
        if (d > 0) { const z = d / T; if (z > 12 || rnd() * (1 + z * (1 + z / 2 * (1 + z / 3 * (1 + z / 4 * (1 + z / 5 * (1 + z / 6)))))) > 1) continue; }
        for (let i = off[ta], e = off[ta + 1]; i < e; i++) { const x = S[i]; if (x === a) continue; cnt[an + x]--; cnt[x * n + a]--; cnt[bn + x]++; cnt[x * n + b]++; }
        for (let i = off[tb], e = off[tb + 1]; i < e; i++) { const x = S[i]; if (x === b) continue; cnt[bn + x]--; cnt[x * n + b]--; cnt[an + x]++; cnt[x * n + a]++; }
        const L = slot[r], sa = L[a], sb = L[b]; S[sa] = b; S[sb] = a; L[a] = sb; L[b] = sa; A[a] = tb; A[b] = ta;
        if (swap) for (let g = 0; g < K; g++) { const x = (mask[b] >> g & 1) - (mask[a] >> g & 1); tc[(r * G + ta) * K + g] += x; tc[(r * G + tb) * K + g] -= x; }
        ex += dx; second += ds; viol += dv; dev += dt;
        if (dev < best.dev || (dev === best.dev && ex <= best.ex)) keep();
      }
      yield CH;
    }
  }

  /* 자리표를 짠다. 조금씩 돌리고 진행률(0~1)을 내놓는 제너레이터. 끝나면 결과를 돌려준다.
     input: { n, tables, rounds, apart: [[a,b]…], seed, effort(시도 횟수 배수, 보통 1), tune(탐색 실험용), plain(알려진 배치를 쓰지 않음, 측정용),
              tags(테이블마다 고르게 나눌 사람 묶음들 [[a,b,c]…], 되도록 지킨다), past(끝난 회차에서 이미 만난 횟수 n*n), hint(원래 짜 두었던 남은 회차. 자리가 없는 사람은 -1) }
     rounds는 새로 짤 회차 수다 */
  function* solve(input) {
    const n = input.n, G = input.tables, R = input.rounds, seen = new Set(), apart = [];
    for (const [a, b] of input.apart || []) { const k = Math.min(a, b) * n + Math.max(a, b); if (a !== b && !seen.has(k)) { seen.add(k); apart.push([a, b]); } }
    const rnd = rng((input.seed || 1) * 7919 + 13), past = input.past || null, tags = (input.tags || []).filter(g => g.length > 1).slice(0, 8), B = bound(n, G, R, apart, past, tags), out = { bound: B, sizes: sizes(n, G), apart };
    const forb = new Uint8Array(n * n); for (const [a, b] of apart) forb[a * n + b] = forb[b * n + a] = 1;
    let total = R * B.perRound; if (past) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) total += past[a * n + b];
    const mask = new Uint8Array(n); tags.forEach((g, i) => { for (const p of g) mask[p] |= 1 << i; });
    const best = { dev: Infinity, ex: Infinity, second: Infinity, rounds: null };
    let first = null;
    if (apart.length) {
      const p = place(n, G, apart, rnd);
      if (p === null) return { ...out, status: 'impossible', conflict: conflict(n, G, apart) };
      if (p) { first = []; for (let r = 0; r < R; r++) first.push(place(n, G, apart, rnd) || p); }
    }
    yield 0;
    const P = { n, R, tags, mask, forb, past, rnd, sizes: out.sizes, goal: total - B.value };
    const CH = 8000, iters = 450 * CH * (input.effort || 1); let used = 0, full = 1;
    const go = function* (start, k, t0, t1) { for (const c of anneal(P, start, Math.max(1, Math.floor(k / CH)) * CH, t0, t1, best)) { used += c; yield Math.min(1, used / (iters * full)); } };
    if (first) yield* go(first, CH, 1, 1);
    if (input.hint) yield* go(input.hint.slice(0, R).map(at => mend(n, G, at)), iters * .15, 1.2, .8);
    const tune = input.tune || {}; let kn = input.plain ? null : known(n, G, R, rnd), share = kn ? .3 : 0;
    if (!kn && !input.plain && G > 1 && out.sizes[0] <= G && R <= G + 1) { kn = (yield* turning(n, G, R, rnd, tune.turn || 100000, tune.starts || 8, tags.length > 0)).rounds; share = .15; }
    if (kn && n >= 40 && !past && !apart.length && !tags.length) full = share;
    if (kn) {
      const name = shuffle([...Array(n).keys()], rnd), c = count(n, kn);
      if (tags.length) { const order = shuffle([...Array(n).keys()], rnd).sort((a, b) => mask[b] - mask[a]); order.forEach((p, i) => { name[p] = i; }); } // 한 줄은 테이블마다 한 명씩 흩어지므로 같은 표시끼리 줄을 채운다
      const avoid = apart.slice(); if (past) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (past[a * n + b] && !forb[a * n + b]) avoid.push([a, b]);
      if (avoid.length && avoid.length < 400) { // 떼어 놓거나 이미 만난 사람들이 만나지 않는 자리에 오도록 이름만 바꿔 앉힌다
        const bad = () => { let t = 0; for (const [a, b] of avoid) if (c[name[a] * n + name[b]]) t++; return t; };
        let now = bad();
        for (let i = 0; i < 20000 && now; i++) { const x = avoid[Math.floor(rnd() * avoid.length)][rnd() < .5 ? 0 : 1], y = Math.floor(rnd() * n); if (mask[x] !== mask[y]) continue; [name[x], name[y]] = [name[y], name[x]]; const v = bad(); if (v <= now) now = v; else [name[x], name[y]] = [name[y], name[x]]; }
      }
      kn = kn.map(at => name.map(x => at[x]));
      yield* go(kn, iters * share, 1.6, .8);
    }
    // 사람이 많고 다른 조건이 없으면 규칙 있는 출발점이 무작위 출발을 거의 늘 이긴다(results/v9_출발점.txt). 느린 기기를 위해 건너뛴다
    const tries = tune.tries || (kn && n >= 40 && !past && !apart.length && !tags.length ? 0 : 2);
    for (let i = 0; i < tries && !(best.dev === 0 && best.ex <= P.goal && best.second === 0); i++) yield* go(random(n, G, R, rnd), iters * (1 - share) / tries, tune.t0 || 3, tune.t1 || 1.2);
    if (!best.rounds) return { ...out, status: 'notfound' };
    // 1회차 테이블 번호가 이름 순서를 따르게 한다(같은 크기끼리만 바꾼다)
    const rounds = best.rounds.map((at, r) => {
      if (r || past) return at; const map = new Array(G).fill(-1), next = {}; out.sizes.forEach((x, t) => { (next[x] = next[x] || []).push(t); });
      return at.map(t => (map[t] < 0 ? (map[t] = next[out.sizes[t]].shift()) : map[t]));
    });
    const sc = score(n, rounds, apart, past);
    return { ...out, status: 'ok', rounds, ...sc, uneven: best.dev, best: !best.dev && sc.met === B.value, iters: used };
  }
  function run(input) { const g = solve(input); let r; do r = g.next(); while (!r.done); return r.value; }
  return { sizes, tablesFor, bound, place, conflict, known, field, count, score, random, rng, uneven, mend, solve, run };
})();
if (typeof module !== 'undefined') module.exports = SEAT;
