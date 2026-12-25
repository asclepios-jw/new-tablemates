(function () {
  'use strict';
  const $ = q => document.querySelector(q), el = (t, p, ...k) => { const e = Object.assign(document.createElement(t), p || {}); e.append(...k); return e; };
  const COLORS = ['#c2352b', '#1f62b5', '#1e7a46', '#6a45a8', '#ad4c08', '#0f7180', '#b02a6f', '#5f6a0e', '#2c3e73', '#6b4226', '#4a565e', '#8c1d3f'];
  const MAXN = 120, MAXR = 20;
  const st = { names: Array.from({ length: 20 }, (_, i) => '친구 ' + (i + 1)), size: 4, tables: 5, by: 'size', rounds: 3, apart: [], seed: 1 };
  let res = null, shown = null, round = 0, pick = -1, job = 0;

  function parse(t) {
    const seen = new Map(), out = [];
    for (let s of t.split(/[\n,;\t，、]+/)) {
      s = s.replace(/^\s*\d+[.)]\s+/, '').replace(/\s+/g, ' ').trim(); if (!s) continue;
      let v = s, k = 1; while (seen.has(v)) v = `${s}(${++k})`; seen.set(v, 1); out.push(v); // 같은 이름은 (2)를 붙여 나눈다
    }
    return out;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || a));
  function fit() { // 인원이 바뀌면 마지막에 고친 쪽(한 테이블 인원 또는 테이블 수)을 지킨다
    const n = st.names.length; st.rounds = clamp(st.rounds, 1, MAXR); if (n < 3) return;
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

  function tell(a, b, bad) { $('#say').textContent = a; $('#say2').textContent = b || ''; $('.say').classList.toggle('bad', !!bad); }
  function change() {
    fit(); forms(); const me = ++job, n = st.names.length;
    if (n < 3 || n > MAXN) { stale(true); return tell(n < 3 ? '이름을 세 명 이상 넣어 주세요' : `${MAXN}명까지 짤 수 있습니다`, n < 3 ? '' : `지금은 ${n}명입니다.`, true); }
    const names = st.names.slice(), g = SEAT.solve({ n, tables: st.tables, rounds: st.rounds, apart: active(), seed: st.seed }), t0 = performance.now(), ch = new MessageChannel();
    ch.port1.onmessage = () => { // 한 번에 12ms쯤만 계산하고 화면에 차례를 넘긴다. 끝나는 때는 시도 횟수로 정해져 결과는 달라지지 않는다
      if (me !== job) return; const t = performance.now(); let r;
      do r = g.next(); while (!r.done && performance.now() - t < 12);
      if (!r.done) { if (t - t0 > 150) { $('#bar').hidden = false; $('#bar').style.width = r.value * 100 + '%'; } return ch.port2.postMessage(0); }
      $('#bar').hidden = true; ch.port1.close(); done(r.value, names);
    };
    ch.port2.postMessage(0);
  }
  const stale = x => { for (const q of ['.stage', '.grid', '.sheet']) $(q).hidden = x; };
  function done(r, names) {
    document.body.dataset.done = job;
    if (r.status !== 'ok') {
      stale(true);
      if (r.status === 'impossible') { const list = r.conflict.map(([a, b]) => `${names[a]} · ${names[b]}`), G = r.sizes.length; return tell('이 조건은 모두 지킬 수 없습니다', `테이블이 ${G}개라 다음 ${list.length}개 조건을 함께 지키는 자리가 없습니다. 하나를 빼거나 테이블 수를 바꿔 주세요. ${list.join(', ')}`, true); }
      return tell('조건을 지키는 자리표를 찾지 못했습니다', '불가능하다고 확인된 것은 아닙니다. 조건을 줄이거나 자리표 번호를 바꿔 보세요.', true);
    }
    stale(false); const same = res && shown.length === names.length && shown.every((x, i) => x === names[i]);
    res = r; shown = names; if (!same) pick = -1; round = Math.min(round, r.rounds.length - 1);
    const B = r.bound, R = r.rounds.length;
    tell(`${names.length}명이 ${R}번 앉아 ${r.met}쌍이 만납니다. ${r.repeat ? `그중 ${r.repeat}쌍은 두 번 이상 만납니다.` : '두 번 만나는 짝은 없습니다.'}`,
      (r.best ? `이 조건에서 만날 수 있는 짝은 많아야 ${B.value}쌍이라, 만나는 짝 수로 더 나은 자리표는 없습니다.` : `이론 상한은 ${B.value}쌍이고 이 자리표는 ${B.value - r.met}쌍 적습니다. 상한만큼 만나는 자리표가 실제로 있는지는 모릅니다.`) + (r.apart.length ? ` 떼어 놓은 ${r.apart.length}쌍은 한 번도 같은 테이블에 앉지 않습니다.` : ''));
    tabs(); hall(!same); matrix(); lists(); paper(); $('#did').textContent = ''; $('#text').hidden = true;
  }

  function tabs() {
    $('#tabs').replaceChildren(...res.rounds.map((_, i) => { const b = el('button', { textContent: i + 1 + '회', onclick: () => { round = i; [...$('#tabs').children].forEach((x, j) => x.setAttribute('aria-pressed', j === i)); hall(); } }); b.setAttribute('aria-pressed', i === round); return b; }));
  }
  let last = '';
  function hall(fresh) {
    const n = shown.length, s = res.sizes, G = s.length, box = $('#seats'), W = $('#hall').clientWidth; if (!W) return;
    // 사람 원의 크기를 되도록 크게 잡되, 넓은 화면에서는 그림이 한눈에 들어오는 높이까지만
    let D, cell, cols, rows, ring; const most = W < 700 ? 58 : 76, high = W < 700 ? Infinity : 600;
    for (D = most; D >= 46; D -= 2) { ring = Math.max(D * .92, D * 1.08 * s[0] / 6.283); cell = 2 * ring + D + 14; cols = Math.min(G, Math.floor((W - 32) / cell)); if (!cols) continue; rows = Math.ceil(G / cols); if (rows * cell + 40 <= high && (W >= 700 || cols >= Math.min(2, G))) break; }
    if (D < 46) { D = 46; ring = Math.max(D * .92, D * 1.08 * s[0] / 6.283); cell = 2 * ring + D + 10; cols = Math.max(1, Math.min(G, Math.floor((W - 8) / cell))); rows = Math.ceil(G / cols); }
    if (W >= 700) { let c = cols; while (c > 1 && Math.ceil(G / (c - 1)) === rows) c--; cols = c; } // 줄 수가 같으면 고르게 나눈다
    const gx = Math.min(cell * 1.35, (W - 24) / cols), gy = W < 700 ? cell : Math.min(cell * 1.15, Math.max(cell, 560 / rows)), H = rows * gy + 44;
    box.style.height = H + 'px';
    const c = i => { const r = Math.floor(i / cols), k = r === rows - 1 ? G - cols * (rows - 1) : cols; return [W / 2 + (i % cols - (k - 1) / 2) * gx, 22 + gy * (r + .5)]; };
    const key = shown.join('\n') + '|' + G; 
    if (fresh || key !== last) {
      last = key; box.replaceChildren(...s.map(() => el('div', { className: 'table' })), ...shown.map((x, p) => { const b = el('button', { className: 'person', onclick: () => { pick = pick === p ? -1 : p; hall(); } }, el('span', { textContent: x })); return b; }));
    }
    const at = res.rounds[round], k = new Array(G).fill(0), first = res.rounds[0];
    s.forEach((_, i) => { const e = box.children[i], [x, y] = c(i), d = 2 * ring - D * .35; Object.assign(e.style, { width: d + 'px', height: d + 'px', left: x - d / 2 + 'px', top: y - d / 2 + 'px' }); e.textContent = i + 1; });
    for (let p = 0; p < n; p++) {
      const t = at[p], a = -Math.PI / 2 + 2 * Math.PI * (k[t]++ + (s[t] % 2 ? 0 : .5)) / s[t], [x, y] = c(t), b = box.children[G + p], name = shown[p], len = [...name].reduce((w, ch) => w + (/[ -~]/.test(ch) ? .58 : 1), 0);
      let f = Math.min(17, (D - 11) / Math.max(1, len)), txt = name; if (f < 12) { f = 12; const per = (D - 13) / 12; if (len > per * 2) { let w = 0; txt = ''; for (const ch of name) { w += /[ -~]/.test(ch) ? .58 : 1; if (w > per * 2 - 1) break; txt += ch; } txt += '…'; } }
      b.firstChild.textContent = txt; b.title = name; b.setAttribute('aria-label', `${name}, ${t + 1}번 테이블`); b.setAttribute('aria-pressed', pick === p);
      b.classList.toggle('off', pick >= 0 && pick !== p && !res.rounds.slice(0, round + 1).some(A => A[p] === A[pick]));
      Object.assign(b.style, { width: D + 'px', height: D + 'px', fontSize: f + 'px', background: COLORS[first[p] % COLORS.length], transform: `translate(${x + ring * Math.cos(a) - D / 2}px,${y + ring * Math.sin(a) - D / 2}px)` });
    }
    if (pick < 0) $('#hint').textContent = round ? '색은 1회에 앉은 테이블입니다. 사람을 누르면 그 사람이 만난 사람만 남습니다.' : res.rounds.length > 1 ? '2회를 누르면 모두 자리를 옮깁니다. 색은 1회에 앉은 테이블입니다.' : '사람을 누르면 그 사람이 만난 사람만 남습니다.';
    else { let m = 0; for (let q = 0; q < n; q++) if (q !== pick && res.rounds.slice(0, round + 1).some(A => A[q] === A[pick])) m++; $('#hint').textContent = `${shown[pick]}: ${res.rounds.map((A, i) => `${i + 1}회 ${A[pick] + 1}번`).join(', ')} 테이블. ${round + 1}회까지 ${m}명을 만납니다.`; }
  }

  const M = {};
  function matrix(hot) {
    const n = shown.length, cv = $('#matrix'), W = $('.scroll').clientWidth, x = cv.getContext('2d'), dpr = devicePixelRatio || 1, most = Math.max(...shown.map(s => { x.font = '13px Body, system-ui, sans-serif'; return x.measureText(s).width; })) + 14, L = Math.ceil(Math.min(most, n * 26 + 110 <= W ? 110 : 78)), u = Math.max(n > 40 ? 11 : 13.5, Math.min(32, (W - L - 4) / n)), f = Math.min(15, Math.max(11, u - 3));
    const w = L + n * u + 2, h = L + n * u + 2; Object.assign(M, { u, L }); cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; x.scale(dpr, dpr);
    x.font = `${f}px Body, system-ui, sans-serif`; x.textBaseline = 'middle'; const cut = s => { if (x.measureText(s).width <= L - 8) return s; while (s && x.measureText(s + '…').width > L - 8) s = s.slice(0, -1); return s + '…'; };
    const no = new Set(res.apart.flatMap(([a, b]) => [a * n + b, b * n + a])), jump = u < 11.5 ? 2 : 1;
    x.fillStyle = '#17302a';
    for (let i = 0; i < n; i++) { if (i % jump) continue; const t = cut(shown[i]); x.textAlign = 'right'; x.fillText(t, L - 6, L + (i + .5) * u); x.save(); x.translate(L + (i + .5) * u, L - 6); x.rotate(-Math.PI / 2); x.textAlign = 'left'; x.fillText(t, 0, 0); x.restore(); }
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
    const n = shown.length, no = new Set(res.apart.map(([a, b]) => Math.min(a, b) * n + Math.max(a, b))), zero = [], two = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const k = res.count[a * n + b], t = `${shown[a]} · ${shown[b]}`; if (!k && !no.has(a * n + b)) zero.push(t); if (k > 1) two.push(k > 2 ? `${t}(${k}번)` : t); }
    const show = (t, l) => (l.length && l.length <= 24 ? [el('p', {}, el('b', { textContent: t + ' ' }), l.join(', '))] : []);
    $('#lists').replaceChildren(...show('두 번 이상 만난 짝:', two), ...show('못 만난 짝:', zero));
  }
  $('#matrix').onclick = e => {
    const r = e.target.getBoundingClientRect(), n = shown.length, b = Math.floor((e.clientX - r.left - M.L) / M.u), a = Math.floor((e.clientY - r.top - M.L) / M.u); if (a < 0 || b < 0 || a >= n || b >= n || a === b) return;
    matrix([a, b]); const on = res.rounds.flatMap((A, i) => (A[a] === A[b] ? [`${i + 1}회 ${A[a] + 1}번 테이블`] : []));
    $('#cell').textContent = `${shown[a]} · ${shown[b]}: ${on.length ? on.join(', ') + '에서 만납니다.' : '만나지 않습니다.'}`;
  };

  const at = (r, t) => shown.filter((_, p) => res.rounds[r][p] === t);
  function paper() {
    const R = res.rounds.length, row = (t, ...c) => el('tr', {}, ...c.map((x, i) => el(t === 'th' || (t === 'rh' && !i) ? 'th' : 'td', { textContent: x })));
    const each = el('table', { className: 'each' }, el('thead', {}, row('th', '이름', ...res.rounds.map((_, i) => i + 1 + '회'))), el('tbody', {}, ...shown.map((x, p) => row('td', x, ...res.rounds.map(A => A[p] + 1)))));
    $('#paper').replaceChildren(el('h2', { textContent: '회차별 자리표' }), el('div', { className: 'rounds' }, ...res.rounds.map((_, r) => el('div', {}, el('h3', { textContent: r + 1 + '회' }), el('table', {}, ...res.sizes.map((_, t) => row('rh', t + 1 + '번 테이블', at(r, t).join(', '))))))),
      el('div', { className: 'people' }, el('h2', { textContent: '사람별 테이블 번호' }), el('div', { className: 'scroll' }, each)));
  }
  const text = () => res.rounds.map((_, r) => `[${r + 1}회]\n` + res.sizes.map((_, t) => `${t + 1}번 테이블: ${at(r, t).join(', ')}`).join('\n')).join('\n\n');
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
    const set = v => { if (!Number.isFinite(v)) return; if (k === 'size' || k === 'tables') st.by = k; st[k] = clamp(v, 1, k === 'seed' ? 999999 : 999); change(); };
    $('#' + k).oninput = e => { if (e.target.value !== '') set(+e.target.value); };
    $('#' + k).onblur = e => { e.target.value = st[k]; };
    document.querySelectorAll(`[data-for=${k}]`).forEach(b => { b.onclick = () => set(st[k] + +b.dataset.d); });
  }
  $('#add').onclick = () => { const a = $('#pa').value, b = $('#pb').value; if (!a || a === b || st.apart.some(p => p.includes(a) && p.includes(b))) return; st.apart.push([a, b]); change(); };
  $('#again').onclick = () => { st.seed = st.seed % 999999 + 1; change(); };
  $('#lic').onclick = () => { const p = $('#lictext'); p.textContent = LICENSES; p.hidden = !p.hidden; };
  let rw = 0; new ResizeObserver(() => { if (res && innerWidth !== rw) { rw = innerWidth; hall(); matrix(); } }).observe(document.body);
  document.fonts.ready.then(() => { if (res) matrix(); });
  change();
})();
