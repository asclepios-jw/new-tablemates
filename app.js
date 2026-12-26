(function () {
  'use strict';
  const $ = q => document.querySelector(q), el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p || {}); e.append(...k); return e; };
  const COLORS = ['#c2352b', '#1f62b5', '#1e7a46', '#6a45a8', '#ad4c08', '#0f7180', '#b02a6f', '#5f6a0e', '#2c3e73', '#6b4226', '#4a565e', '#8c1d3f'];
  const MAXN = 120, MAXR = 20;
  const st = { names: Array.from({ length: 20 }, (_, i) => '친구 ' + (i + 1)), size: 4, tables: 5, by: 'size', rounds: 3, apart: [], seed: 1, done: [], tags: new Map() }; // tags: 표시 → 그 표시가 붙은 이름들
  // done: 마친 회차 [{names, at, sizes}]
  // res.rounds는 회차마다 shown 순서의 테이블 번호이고 그 회차에 없던 사람은 -1. shown은 지금 명단 뒤에 먼저 간 사람을 붙인 것
  let res = null, shown = null, round = 0, pick = -1, job = 0;

  function parse(t) {
    const seen = new Map(), out = [], tags = new Map();
    for (let s of t.split(/[\n,;\t，、]+/)) {
      const mark = new Set([...s.matchAll(/#([^\s#]+)/g)].map(m => m[1]));
      s = s.replace(/#[^\s#]*/g, '').replace(/^\s*\d+[.)]\s+/, '').replace(/\s+/g, ' ').trim(); if (!s) continue;
      let v = s, k = 1; while (seen.has(v)) v = `${s}(${++k})`; seen.set(v, 1); out.push(v); mark.forEach(m => tags.set(m, [...(tags.get(m) || []), v])); // 같은 이름은 (2)를 붙여 나눈다
    }
    st.tags = tags; return out;
  }
  // 자리에 맞게 줄인 이름. 줄여서 같아지면 뒤쪽을 살리고(친…10), 그래도 같으면 명단 차례를 붙인다
  function labels(names, fits) {
    const cut = (x, tail) => { if (fits(x)) return x; const c = [...x]; for (let k = c.length - 1; k > 0; k--) { const t = tail ? Math.min(k - 1, Math.max(1, Math.ceil(k * .6))) : 0, y = c.slice(0, k - t).join('') + '…' + (t ? c.slice(-t).join('') : ''); if (fits(y)) return y; } return c[0]; };
    const twin = a => { const m = {}; a.forEach(x => { m[x] = (m[x] || 0) + 1; }); return x => m[x] > 1; };
    const a = names.map(x => cut(x)), d1 = twin(a), b = a.map((x, i) => (d1(x) ? cut(names[i], true) : x)), d2 = twin(b);
    return b.map((x, i) => (d2(x) ? cut(`${i + 1}.${names[i]}`) : x));
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || a));
  function fit() { // 인원이 바뀌면 마지막에 고친 쪽(한 테이블 인원 또는 테이블 수)을 지킨다
    const n = st.names.length; st.rounds = clamp(st.rounds, Math.max(1, st.done.length), MAXR); if (n < 3) return;
    if (st.by === 'size') { st.size = clamp(st.size, 2, n); st.tables = SEAT.tablesFor(n, st.size); }
    else { st.tables = clamp(st.tables, 1, Math.floor(n / 2)); st.size = Math.ceil(n / st.tables); }
  }
  function forms() {
    for (const k of ['size', 'tables', 'rounds', 'seed']) if (document.activeElement !== $('#' + k)) $('#' + k).value = st[k];
    const n = st.names.length; $('#n').textContent = n + '명';
    if (n >= 3) { const s = SEAT.sizes(n, st.tables), a = s[0], b = s.at(-1), m = s.filter(x => x === a).length; $('#split').textContent = a === b ? `${n}명이 ${a}명씩 앉습니다.` : `${n}명이 ${a}명 테이블 ${m}개, ${b}명 테이블 ${s.length - m}개에 앉습니다.`; }
    for (const [q, d] of [['#pa', 0], ['#pb', 1]]) { const e = $(q), v = e.value; e.replaceChildren(...st.names.map(x => el('option', { value: x, textContent: x }))); e.value = st.names.includes(v) ? v : st.names[d] || ''; }
    $('#apart').replaceChildren(...st.apart.map((p, i) => { const on = p.every(x => st.names.includes(x)), b = el('button', { className: 'link', textContent: '빼기', onclick: () => { st.apart.splice(i, 1); change(); } }); b.setAttribute('aria-label', `${p[0]}, ${p[1]} 떼어 놓기 빼기`); return el('li', {}, `${p[0]} · ${p[1]}${on ? '' : ' (명단에 없어 쓰지 않음)'}`, b); }));
  }
  const active = () => st.apart.map(p => p.map(x => st.names.indexOf(x))).filter(p => p[0] >= 0 && p[1] >= 0);

  function tell(a, b, bad) { $('#say').textContent = a; $('#say2').textContent = b || ''; $('.say').classList.toggle('bad', !!bad); $('#why').replaceChildren(); }
  function change(anew) {
    fit(); forms(); const me = ++job, n = st.names.length;
    if (n < 3 || n > MAXN) { stale(true); return tell(n < 3 ? '이름을 세 명 이상 넣어 주세요' : `${MAXN}명까지 짤 수 있습니다`, n < 3 ? '' : `지금은 ${n}명입니다.`, true); }
    const names = st.names.slice(), fixed = st.done.slice(), left = st.rounds - fixed.length, input = { n, tables: st.tables, rounds: left, apart: active(), seed: st.seed }, tags = [...st.tags].filter(x => x[1].length > 1).slice(0, 8);
    input.tags = tags.map(x => x[1].map(y => names.indexOf(y)));
    const seats = (who, at) => { const m = new Map(who.map((x, i) => [x, at[i]])); return names.map(x => m.get(x) ?? -1); };
    if (fixed.length) {
      input.past = SEAT.count(n, fixed.map(d => seats(d.names, d.at)));
      if (!left) { const b = SEAT.bound(n, st.tables, 0, input.apart, input.past), sc = SEAT.score(n, [], input.apart, input.past); return done({ status: 'ok', rounds: [], sizes: [], bound: b, apart: input.apart, ...sc, best: true }, names, fixed, []); }
      if (!anew && res && res.rounds.length > fixed.length) { input.hint = res.rounds.slice(fixed.length).map(at => seats(shown, at)); while (input.hint.length < left) input.hint.push(new Array(n).fill(-1)); }
    }
    const g = SEAT.solve(input), t0 = performance.now(), ch = new MessageChannel();
    ch.port1.onmessage = () => { // 한 번에 12ms쯤만 계산하고 화면에 차례를 넘긴다. 끝나는 때는 시도 횟수로 정해져 결과는 달라지지 않는다
      if (me !== job) return; const t = performance.now(); let r;
      do r = g.next(); while (!r.done && performance.now() - t < 12);
      if (!r.done) { if (t - t0 > 150) { $('#bar').hidden = false; $('#bar').style.width = r.value * 100 + '%'; } return ch.port2.postMessage(0); }
      $('#bar').hidden = true; ch.port1.close(); done(r.value, names, fixed, tags);
    };
    ch.port2.postMessage(0);
  }
  const stale = x => { for (const q of ['.stage', '.grid', '.sheet']) $(q).hidden = x; };
  // 함께 지킬 수 없는 조건 묶음을 알아보기 쉬운 말로 바꾼다
  function why(list, names, sizes) {
    const G = sizes.length, who = [...new Set(list.flat())], k = who.length, hub = who.find(p => list.every(c => c.includes(p))), say = who.map(p => names[p]).join(', ');
    const head = '떼어 놓기 조건을 모두 지킬 수는 없습니다';
    if (list.length === k * (k - 1) / 2 && k === G + 1) return tell(head, `${say}. 이 ${k}명을 서로 모두 떼어 놓으려면 테이블이 ${k}개 있어야 하는데 지금은 ${G}개입니다. 테이블을 늘리거나 이 가운데 한 조건을 빼 주세요.`, true);
    if (hub !== undefined && list.length > 1) return tell(head, `${names[hub]}: 떼어 놓을 사람이 ${list.length}명이라 함께 앉을 사람이 모자랍니다. 이 가운데 한 조건을 빼 주세요.`, true);
    tell(head, `테이블 ${G}개로는 아래 ${list.length}개 조건을 함께 지킬 수 없습니다. 이 가운데 하나를 빼거나 테이블 수를 바꿔 주세요.`, true);
    $('#why').replaceChildren(...list.map(([a, b]) => el('li', { textContent: `${names[a]} · ${names[b]}` })));
  }
  function done(r, now, fixed, tags) {
    document.body.dataset.done = job;
    if (r.status !== 'ok') {
      stale(true);
      if (r.status === 'impossible') { why(r.conflict, now, r.sizes); return; }
      return tell('조건을 지키는 자리표를 찾지 못했습니다', '불가능하다고 확인된 것은 아닙니다. 조건을 줄이거나 자리표 번호를 바꿔 보세요.', true);
    }
    const names = [...new Set([...now, ...fixed.flatMap(d => d.names)])], ghost = names.slice(now.length).map(() => -1);
    const all = now.map((_, p) => p);
    r = { ...r, n: now.length, order: [...fixed.map(d => d.names.map(x => names.indexOf(x))), ...r.rounds.map(() => all)], sizesOf: [...fixed.map(d => d.sizes), ...r.rounds.map(() => r.sizes)], rounds: [...fixed.map(d => { const m = new Map(d.names.map((x, i) => [x, d.at[i]])); return names.map(x => m.get(x) ?? -1); }), ...r.rounds.map(at => [...at, ...ghost])] };
    stale(false); const same = res && shown.length === names.length && shown.every((x, i) => x === names[i]);
    res = r; shown = names; if (!same) pick = -1; round = Math.min(round, r.rounds.length - 1);
    const B = r.bound, R = r.rounds.length;
    tell(`${fixed.length ? `끝난 ${fixed.length}회까지 합쳐 지금 ${r.n}명 가운데` : `${r.n}명이 ${R}번 앉아`} ${r.met}쌍이 만납니다. ${r.repeat ? `그중 ${r.repeat}쌍은 두 번 이상 만납니다.` : '두 번 만나는 짝은 없습니다.'}`,
      (R === fixed.length ? '모든 회차를 마쳤습니다.' : r.best ? `${fixed.length ? '끝난 회차를 그대로 두면' : '이 조건에서'} 만날 수 있는 짝은 많아야 ${B.value}쌍이라, 만나는 짝 수로 더 나은 자리표는 없습니다.` : `이론 상한은 ${B.value}쌍이고 이 자리표는 ${B.value - r.met}쌍 적습니다. 상한만큼 만나는 자리표가 실제로 있는지는 모릅니다.`) + (r.apart.length && R > fixed.length ? ` 떼어 놓은 ${r.apart.length}쌍은 ${fixed.length ? '남은 회차에서' : '한 번도'} 같은 테이블에 앉지 않습니다.` : '')
      + tags.map(([t, l]) => { const G = r.sizes.length, lo = Math.floor(l.length / G), hi = Math.ceil(l.length / G); return ` #${t} ${l.length}명은 테이블마다 ${lo === hi ? lo : lo ? `${lo}~${hi}` : '많아야 ' + hi}명씩 앉습니다.`; }).join('') + (r.uneven ? ' 다만 조건이 서로 부딪쳐 이 수에 맞지 않는 테이블이 있습니다.' : ''));
    tabs(); hall(!same); matrix(); lists(); paper(); $('#did').textContent = ''; $('#text').hidden = true;
  }

  function tabs() {
    const k = st.done.length;
    $('#tabs').replaceChildren(...res.rounds.map((_, i) => { const b = el('button', { textContent: i + 1 + '회' + (i < k ? ' 끝' : ''), onclick: () => { round = i; tabs(); hall(); $('#tabs').children[i].focus(); } }); b.setAttribute('aria-pressed', i === round); return b; }));
    $('#finish').textContent = `${round + 1}회까지 마침`; $('#finish').hidden = round < k; $('#undo').hidden = !k; $('#undo').textContent = `${k}회 마침 표시 풀기`; $('#live').hidden = !k;
  }
  // 마친 회차는 그때의 명단과 자리를 그대로 간직한다
  $('#finish').onclick = () => {
    for (let i = st.done.length; i <= round; i++) { const who = shown.map((_, p) => p).filter(p => res.rounds[i][p] >= 0); st.done.push({ names: who.map(p => shown[p]), at: who.map(p => res.rounds[i][p]), sizes: res.sizesOf[i] }); }
    if (round < res.rounds.length - 1) round++; reset(); tabs(); hall(); $('#undo').focus();
  };
  $('#undo').onclick = () => { st.done.pop(); round = st.done.length; change(); $('#finish').focus(); };
  let last = '';
  function hall(fresh) {
    const n = shown.length, s = res.sizesOf[round], G = s.length, GM = Math.max(...res.sizesOf.map(x => x.length)), box = $('#seats'), W = $('#hall').clientWidth; if (!W) return;
    // 사람 원의 크기를 되도록 크게 잡되, 넓은 화면에서는 그림이 한눈에 들어오는 높이까지만
    const big = $('.stage').classList.contains('big'), H0 = big ? innerHeight - $('.tabs').offsetHeight - $('.turn').offsetHeight - $('#hint').offsetHeight - 14 : 0;
    let D, cell, cols, rows, ring; const most = big ? 150 : W < 700 ? 58 : 76, high = big && W >= 700 ? H0 : W < 700 ? Infinity : 600;
    for (D = most; D >= 46; D -= 2) { ring = Math.max(D * .92, D * 1.08 * s[0] / 6.283); cell = 2 * ring + D + 14; cols = Math.min(G, Math.floor((W - 32) / cell)); if (!cols) continue; rows = Math.ceil(G / cols); if (rows * cell + 40 <= high && (W >= 700 || cols >= Math.min(2, G))) break; }
    if (D < 46) { D = 46; ring = Math.max(D * .92, D * 1.08 * s[0] / 6.283); cell = 2 * ring + D + 10; cols = Math.max(1, Math.min(G, Math.floor((W - 8) / cell))); rows = Math.ceil(G / cols); }
    if (W >= 700) { let c = cols; while (c > 1 && Math.ceil(G / (c - 1)) === rows) c--; cols = c; } // 줄 수가 같으면 고르게 나눈다
    const gx = Math.min(cell * 1.35, (W - 24) / cols), gy = W < 700 ? cell : Math.min(cell * (big ? 1.4 : 1.15), Math.max(cell, big ? (H0 - 44) / rows : 560 / rows)), H = Math.max(rows * gy + 44, W < 700 ? 0 : H0), top = (H - rows * gy) / 2;
    box.style.height = H + 'px';
    const c = i => { const r = Math.floor(i / cols), k = r === rows - 1 ? G - cols * (rows - 1) : cols; return [W / 2 + (i % cols - (k - 1) / 2) * gx, top + gy * (r + .5)]; };
    const key = shown.join('\n') + '|' + GM;
    if (fresh || key !== last) {
      last = key; box.replaceChildren(...Array.from({ length: GM }, () => el('div', { className: 'table' })), ...shown.map((x, p) => { const b = el('button', { className: 'person', onclick: () => { pick = pick === p ? -1 : p; hall(); } }, el('span', { textContent: x })); return b; }));
    }
    const at = res.rounds[round], k = new Array(G).fill(0), first = p => (res.rounds.find(A => A[p] >= 0) || [])[p] || 0;
    for (let i = 0; i < GM; i++) box.children[i].hidden = i >= G;
    s.forEach((_, i) => { const e = box.children[i], [x, y] = c(i), d = 2 * ring - D * .35; Object.assign(e.style, { width: d + 'px', height: d + 'px', left: x - d / 2 + 'px', top: y - d / 2 + 'px' }); e.style.fontSize = Math.max(30, D * .42) + 'px'; e.textContent = i + 1; });
    for (let p = 0; p < n; p++) box.children[GM + p].hidden = at[p] < 0;
    const wide = x => [...x].reduce((w, ch) => w + (/[ -~]/.test(ch) ? .58 : 1), 0), per = (D - 13) / 12, lab = labels(shown, x => wide(x) <= per * 2 - .6);
    const [tag, lead] = [...st.tags][0] || [];
    for (const p of res.order[round]) {
      const t = at[p], b = box.children[GM + p];
      const a = -Math.PI / 2 + 2 * Math.PI * (k[t]++ + (s[t] % 2 ? 0 : .5)) / s[t], [x, y] = c(t), name = shown[p], len = wide(name);
      let f = Math.min(big ? D * .27 : 17, (D - 11) / Math.max(1, len)), txt = name; if (f < 12) { f = 12; txt = lab[p]; }
      b.firstChild.textContent = txt; b.title = name; b.setAttribute('aria-label', `${name}, ${t + 1}번 테이블`); b.setAttribute('aria-pressed', pick === p);
      b.classList.toggle('mark', !!lead && lead.includes(name)); b.classList.toggle('off', pick >= 0 && pick !== p && !res.rounds.slice(0, round + 1).some(A => A[p] >= 0 && A[p] === A[pick]));
      Object.assign(b.style, { width: D + 'px', height: D + 'px', fontSize: f + 'px', background: COLORS[first(p) % COLORS.length], transform: `translate(${x + ring * Math.cos(a) - D / 2}px,${y + ring * Math.sin(a) - D / 2}px)` });
    }
    if (pick < 0) $('#hint').textContent = round ? '색은 처음 앉은 테이블입니다. 사람을 누르면 그 사람이 만난 사람만 남습니다.' : res.rounds.length > 1 ? '2회를 누르면 모두 자리를 옮깁니다. 색은 처음 앉은 테이블입니다.' : '사람을 누르면 그 사람이 만난 사람만 남습니다.';
    if (pick < 0 && lead) $('#hint').textContent += ` 흰 테두리가 굵은 사람은 #${tag}입니다.`;
    if (pick >= 0) { let m = 0; for (let q = 0; q < n; q++) if (q !== pick && res.rounds.slice(0, round + 1).some(A => A[q] >= 0 && A[q] === A[pick])) m++; $('#hint').textContent = `${shown[pick]}: ${res.rounds.flatMap((A, i) => (A[pick] < 0 ? [] : [`${i + 1}회 ${A[pick] + 1}번`])).join(', ')} 테이블. ${round + 1}회까지 ${m}명을 만납니다.`; }
  }

  // 진행 화면과 시계
  const clock = { end: 0, left: 600, on: 0 }; let ac = null;
  const mmss = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  function tick() {
    if (clock.on) { clock.left = Math.max(0, Math.ceil((clock.end - Date.now()) / 1000)); if (!clock.left) { stop(); beep(); } }
    const over = !clock.left; $('.stage').classList.toggle('over', over); const t = over ? '자리를 옮길 시간입니다' : mmss(clock.left); if ($('#time').textContent !== t) $('#time').textContent = t; $('#go').textContent = clock.on ? '멈춤' : over ? '처음부터' : '시작';
  }
  function stop() { clearInterval(clock.on); clock.on = 0; }
  function reset() { stop(); clock.left = clamp(+$('#min').value, 1, 180) * 60; tick(); }
  function beep() { if (ac) for (const t of [0, .35, .7]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(.2, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + .28); o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .3); } }
  $('#go').onclick = () => {
    if (clock.on) { stop(); return tick(); } if (!clock.left) return reset();
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { /* 소리 없이도 시계는 간다 */ }
    clock.end = Date.now() + clock.left * 1000; clock.on = setInterval(tick, 250); tick();
  };
  $('#min').oninput = reset;
  function large(on) {
    $('.stage').classList.toggle('big', on); $('#clock').hidden = !on; $('#big').textContent = on ? '크게 보기 닫기' : '크게 보기'; $('#big').setAttribute('aria-pressed', on); document.body.style.overflow = on ? 'hidden' : '';
    for (const e of [...document.querySelectorAll('.top>:not(.stage),.grid,.sheet')]) e.inert = on; hall(); if (!on) $('#big').focus();
  }
  $('#big').onclick = () => large(!$('.stage').classList.contains('big'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('.stage').classList.contains('big')) large(false); });

  const M = {};
  function matrix(hot) {
    const n = res.n, cv = $('#matrix'), W = $('.scroll').clientWidth, x = cv.getContext('2d'), dpr = devicePixelRatio || 1, type = f => { x.font = `${f}px Body, system-ui, sans-serif`; };
    const lim = n * 26 + 130 <= W ? 130 : 78; let f = 15, L, u;
    for (; ; f--) { type(f); L = Math.ceil(Math.min(lim, Math.max(...shown.slice(0, n).map(s => x.measureText(s).width)) + 10)); u = Math.max(n > 40 ? 11 : 13.5, Math.min(32, (W - L - 4) / n)); if (f <= 11 || f <= u - 3) break; }
    const lab = labels(shown.slice(0, n), s => x.measureText(s).width <= L - 9);
    const w = L + n * u + 2, h = L + n * u + 2; Object.assign(M, { u, L }); cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; x.scale(dpr, dpr);
    type(f); x.textBaseline = 'middle'; cv.dataset.names = JSON.stringify(lab);
    const no = new Set(res.apart.flatMap(([a, b]) => [a * n + b, b * n + a])), jump = u < 11.5 ? 2 : 1;
    x.fillStyle = '#17302a';
    for (let i = 0; i < n; i++) { if (i % jump) continue; const t = lab[i]; x.textAlign = 'right'; x.fillText(t, L - 6, L + (i + .5) * u); x.save(); x.translate(L + (i + .5) * u, L - 6); x.rotate(-Math.PI / 2); x.textAlign = 'left'; x.fillText(t, 0, 0); x.restore(); }
    x.textAlign = 'center';
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const k = res.count[a * n + b], X = L + b * u, Y = L + a * u;
      x.fillStyle = a === b ? '#9db3ab' : k > 2 ? '#c2352b' : k === 2 ? '#e39a2b' : k ? '#2b8a69' : '#fff'; x.fillRect(X + .5, Y + .5, u - 1, u - 1);
      if (no.has(a * n + b)) { x.strokeStyle = '#17302a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X + 3, Y + 3); x.lineTo(X + u - 3, Y + u - 3); x.moveTo(X + u - 3, Y + 3); x.lineTo(X + 3, Y + u - 3); x.stroke(); }
      if (k > 1) { x.fillStyle = k > 2 ? '#fff' : '#17302a'; x.fillText(k, X + u / 2, Y + u / 2 + 1); }
    }
    if (hot) { x.strokeStyle = '#123f8c'; x.lineWidth = 3; x.strokeRect(L + hot[1] * u, L + hot[0] * u, u, u); }
    cv.setAttribute('aria-label', `만난 횟수 표. 만난 짝 ${res.met}, 못 만난 짝 ${res.unmet}, 두 번 이상 만난 짝 ${res.repeat}`);
    const sw = (c, t) => el('li', {}, el('i', { style: `background:${c}` }), t);
    $('#legend').replaceChildren(sw('#2b8a69', `한 번 만난 짝 ${res.met - res.repeat}`), sw('#fff', `못 만난 짝 ${res.unmet}`), sw('#e39a2b', `두 번 이상 만난 짝 ${res.repeat}`), ...(res.apart.length ? [el('li', { textContent: `× 떼어 놓은 짝 ${res.apart.length}` })] : []));
  }
  function lists() {
    const n = res.n, no = new Set(res.apart.map(([a, b]) => Math.min(a, b) * n + Math.max(a, b))), zero = [], two = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const k = res.count[a * n + b], t = `${shown[a]} · ${shown[b]}`; if (!k && !no.has(a * n + b)) zero.push(t); if (k > 1) two.push(k > 2 ? `${t}(${k}번)` : t); }
    const show = (t, l) => (l.length && l.length <= 24 ? [el('p', {}, el('b', { textContent: t + ' ' }), l.join(', '))] : []);
    $('#lists').replaceChildren(...show('두 번 이상 만난 짝:', two), ...show('못 만난 짝:', zero));
  }
  $('#matrix').onclick = e => {
    const r = e.target.getBoundingClientRect(), n = res.n, b = Math.floor((e.clientX - r.left - M.L) / M.u), a = Math.floor((e.clientY - r.top - M.L) / M.u); if (a < 0 || b < 0 || a >= n || b >= n || a === b) return;
    matrix([a, b]); const on = res.rounds.flatMap((A, i) => (A[a] >= 0 && A[a] === A[b] ? [`${i + 1}회 ${A[a] + 1}번 테이블`] : []));
    $('#cell').textContent = `${shown[a]} · ${shown[b]}: ${on.length ? on.join(', ') + '에서 만납니다.' : '만나지 않습니다.'}`;
  };

  const at = (r, t) => res.order[r].filter(p => res.rounds[r][p] === t).map(p => shown[p]);
  function paper() {
    const R = res.rounds.length, row = (t, ...c) => el('tr', {}, ...c.map((x, i) => el(t === 'th' || (t === 'rh' && !i) ? 'th' : 'td', { textContent: x })));
    const each = el('table', { className: 'each' }, el('thead', {}, row('th', '이름', ...res.rounds.map((_, i) => i + 1 + '회'))), el('tbody', {}, ...shown.map((x, p) => row('td', x, ...res.rounds.map(A => (A[p] < 0 ? '–' : A[p] + 1))))));
    $('#paper').replaceChildren(el('h2', { textContent: '회차별 자리표' }), el('div', { className: 'rounds' }, ...res.rounds.map((_, r) => el('div', {}, el('h3', { textContent: r + 1 + '회' }), el('table', {}, ...res.sizesOf[r].map((_, t) => row('rh', t + 1 + '번 테이블', at(r, t).join(', '))))))),
      el('div', { className: 'people' }, el('h2', { textContent: '사람별 테이블 번호' }), el('div', { className: 'scroll' }, each)));
  }
  const text = () => res.rounds.map((_, r) => `[${r + 1}회]\n` + res.sizesOf[r].map((_, t) => `${t + 1}번 테이블: ${at(r, t).join(', ')}`).join('\n')).join('\n\n');
  $('#copy').onclick = async () => {
    const t = text(); let ok = false;
    try { await Promise.race([navigator.clipboard.writeText(t), new Promise((_, no) => setTimeout(no, 1000))]); ok = true; } catch (e) { /* 막힌 곳에서는 아래에 글을 보여 준다 */ }
    const b = $('#text'); b.hidden = ok; if (!ok) { b.value = t; b.focus(); b.select(); } $('#did').textContent = ok ? '회차별 자리표를 글로 복사했습니다.' : '바로 복사할 수 없는 곳입니다. 아래 글을 골라 복사해 주세요.';
  };
  async function printFile() {
    const css = 'body{font:12pt/1.6 system-ui,sans-serif;margin:14mm}table{border-collapse:collapse}td,th{border-bottom:1px solid #888;padding:4px 12px 4px 0;text-align:left;font-weight:400}.rounds>div{break-inside:avoid;margin-bottom:9mm}.people{break-before:page}';
    const blob = new Blob([`<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>자리표</title><style>${css}</style>${$('#paper').innerHTML}</html>`], { type: 'text/html' });
    const d = await window.claude.use('downloads'); await d.save({ filename: '자리표_인쇄용.html', data: blob });
  }
  $('#print').onclick = async () => {
    let on = false; const f = () => { on = true; }; addEventListener('beforeprint', f, { once: true });
    try { window.print(); } catch (e) { /* 아래에서 다룬다 */ }
    await new Promise(r => setTimeout(r, 400)); removeEventListener('beforeprint', f); if (on) return;
    try { await printFile(); $('#did').textContent = '여기서는 인쇄 창을 열 수 없어 인쇄용 파일로 저장했습니다.'; } catch (e) { $('#did').textContent = '여기서는 인쇄 창을 열 수 없습니다. 글로 복사하기를 써 주세요.'; }
  };

  let wait; $('#names').value = st.names.join('\n'); 
  $('#names').oninput = e => { clearTimeout(wait); wait = setTimeout(() => { st.names = parse(e.target.value); change(); }, 500); };
  for (const k of ['size', 'tables', 'rounds', 'seed']) {
    const set = v => { if (!Number.isFinite(v)) return; if (k === 'size' || k === 'tables') st.by = k; st[k] = clamp(v, 1, k === 'seed' ? 999999 : 999); change(k === 'seed'); };
    $('#' + k).oninput = e => { if (e.target.value !== '') set(+e.target.value); };
    $('#' + k).onblur = e => { e.target.value = st[k]; };
    document.querySelectorAll(`[data-for=${k}]`).forEach(b => { b.onclick = () => set(st[k] + +b.dataset.d); });
  }
  $('#add').onclick = () => { const a = $('#pa').value, b = $('#pb').value; if (!a || a === b || st.apart.some(p => p.includes(a) && p.includes(b))) return; st.apart.push([a, b]); change(); };
  $('#again').onclick = () => { st.seed = st.seed % 999999 + 1; change(true); };
  $('#lic').onclick = () => { const p = $('#lictext'); p.textContent = LICENSES; p.hidden = !p.hidden; };
  let rw = 0; new ResizeObserver(() => { const w = innerWidth + ($('.stage').classList.contains('big') ? 'x' + innerHeight : ''); if (res && w !== rw) { rw = w; hall(); matrix(); } }).observe(document.documentElement); addEventListener('resize', () => { if (res && $('.stage').classList.contains('big')) hall(); });
  document.fonts.ready.then(() => { if (res) matrix(); });
  change();
})();
