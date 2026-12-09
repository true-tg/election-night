// Графическое ядро: SVG/DOM + GSAP. Прозрачный фон → Browser Source в vMix/OBS (1920x1080, 60 fps).
const view = new URLSearchParams(location.search).get('view') || 'program';
const stage = document.getElementById('stage');
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const EASE = 'expo.out';

let state = load('state'), scene = load('scene_' + view), built = null;

// --- offline / fail-safe: показываем последние кэшированные данные ---
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const socket = io({ reconnectionDelay: 500, reconnectionDelayMax: 3000 });
socket.on('connect', () => (document.getElementById('stale').style.display = 'none'));
socket.on('disconnect', () => view === 'preview' && (document.getElementById('stale').style.display = 'block'));
socket.on('init', (m) => { state = m.data; save('state', state); scene = m[view]; save('scene_' + view, scene); mount(); });
socket.on('data', (d) => { state = d; save('state', d); update(); });
socket.on('scene', (m) => { if (m.view !== view) return; scene = m.scene; save('scene_' + view, scene); mount(); });

// --- helpers ---
const cand = (id) => state.candidates.find((c) => c.id === id);
const color = (id) => cand(id)?.color || '#475569';
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const fmt = (n) => Math.round(n).toLocaleString('uk-UA').replace(/,/g, ' ');
function shares(votes) { const t = sum(votes); return Object.fromEntries(Object.entries(votes || {}).map(([k, v]) => [k, t ? (v / t) * 100 : 0])); }
function leaderOf(r) { const e = Object.entries(r.votes || {}).sort((a, b) => b[1] - a[1]); return e[0]?.[0] || null; }
function avgProcessed() { const w = state.regionMeta; return w.reduce((a, m) => a + state.regions[m.id].processed * m.weight, 0) / w.reduce((a, m) => a + m.weight, 0); }

function mount() {
  if (built) { const old = built; gsap.to(stage, { opacity: 0, duration: .25, ease: EASE, onComplete: () => { old.destroy?.(); stage.innerHTML = ''; draw(); } }); }
  else draw();
}
function draw() {
  stage.innerHTML = ''; built = null; gsap.set(stage, { opacity: 1 });
  if (!scene || !state) return;
  const f = { exit_poll_bars: sceneBars, race_bar: (s) => sceneBars(s, true), probability_needle: sceneNeedle,
    lower_third: sceneLower, '3d_map_zoom': sceneMap, split_screen: sceneSplit, countdown: sceneCountdown }[scene.scene_type];
  if (!f) return;
  built = f(scene);
  // «раскрытие из плюса»
  const plus = el('div', 'plus', '+', stage); plus.style.left = '50%'; plus.style.top = '50%';
  gsap.fromTo(plus, { scale: 0, opacity: 1 }, { scale: 1, duration: .15, ease: EASE })
      .to(plus, { opacity: 0, duration: .1 });
  gsap.from(stage.children, { opacity: 0, y: 30, duration: .25, delay: .1, ease: EASE, stagger: .03 });
  tickerFor(scene); update();
}
function update() { if (state && built) built.update?.(); }
function el(tag, cls, html, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; (parent || stage).appendChild(e); return e; }
function head(s, parent) {
  const h = el('div', '', '', parent);
  const t = el('div', 'title', '', h), u = el('div', 'sub', '', h);
  t.textContent = s.on_air_texts?.headline || ''; u.textContent = s.on_air_texts?.subheadline || '';
  t.contentEditable = u.contentEditable = view === 'preview';          // inline-редактирование в Preview
  const send = (path) => (e) => window.parent !== window && window.parent.postMessage({ type: 'inline-edit', path, value: e.target.textContent }, '*');
  t.oninput = send('on_air_texts.headline'); u.oninput = send('on_air_texts.subheadline');
  return h;
}
function tickerFor(s) {
  const txt = s.on_air_texts?.ticker_text; if (!txt || s.scene_type === 'lower_third') return;
  const t = el('div', 'ticker', ''); t.innerHTML = `<span>${txt}</span>`;
  gsap.fromTo(t.firstChild, { x: 1920 }, { x: -t.firstChild.offsetWidth - 100, duration: Math.max(12, txt.length * .22), ease: 'none', repeat: -1 });
}
// «механический барабан» для чисел
function odometer(node, to, render) { const o = { v: parseFloat(node.dataset.v || 0) }; gsap.to(o, { v: to, duration: .4, ease: EASE, onUpdate: () => { node.textContent = render(o.v); node.dataset.v = o.v; } }); }

// ---------- сцены ----------
function valuesFor(s, race) {
  if (!race && state.exitpoll?.groups?.length) return { src: 'Екзит-пол · ' + state.exitpoll.groups[0].name, v: state.exitpoll.groups[0].values };
  return { src: `Дані ЦВК · ${avgProcessed().toFixed(1)}% протоколів`, v: shares(state.national) };
}
function sceneBars(s, race = false, parent = stage) {
  const root = el('div', '', '', parent); head(s, root);
  const info = el('div', 'sub', '', root), bars = el('div', 'bars', '', root), rows = {};
  state.candidates.filter((c) => c.id !== 'O' || true).forEach((c) => {
    const r = el('div', 'row', `<div>${c.name}</div><div class="track"><div class="fill" style="background:${c.color}"></div>${race ? '<div class="mark50"></div>' : ''}</div><div class="num"></div>`, bars);
    rows[c.id] = { fill: r.querySelector('.fill'), num: r.querySelector('.num'), prev: 0 };
  });
  const ep = !race && !!state.exitpoll;
  if (!race && !state.exitpoll && s.scene_type === 'exit_poll_bars') info.textContent = 'Екзит-поли під ембарго — показано дані ЦВК';
  return { update() {
    const { src, v } = valuesFor(s, race); info.textContent = src;
    Object.entries(rows).forEach(([id, r]) => {
      const val = v[id] || 0;
      gsap.to(r.fill, { width: `${Math.min(100, val)}%`, duration: ep ? 1.4 : .5, ease: EASE });
      odometer(r.num, val, (x) => x.toFixed(2) + '%');
      if (val - r.prev > 0.3) gsap.fromTo(r.fill, { filter: 'brightness(2)' }, { filter: 'brightness(1)', duration: .4 }); // импульс
      r.prev = val;
    });
  } };
}
function sceneNeedle(s, parent = stage) {
  const root = el('div', '', '', parent); head(s, root);
  const W = 900;
  const box = el('div', '', `<svg viewBox="-450 -480 900 520" width="${W}">
    <path d="M-400 0 A400 400 0 0 1 0 -400" stroke="${color('A')}" stroke-width="60" fill="none"/>
    <path d="M0 -400 A400 400 0 0 1 400 0" stroke="${color('B')}" stroke-width="60" fill="none"/>
    <g id="needle"><polygon points="-14,0 14,0 0,-380" fill="#E30613"/><circle r="28" fill="#fff"/></g>
    <text id="pa" x="-400" y="-60" font-size="48" fill="#fff" font-weight="700" class="num"></text>
    <text id="pb" x="400" y="-60" font-size="48" fill="#fff" font-weight="700" text-anchor="end" class="num"></text>
    <text x="0" y="40" font-size="26" fill="#94A3B8" text-anchor="middle">Імовірність перемоги · модель Монте-Карло</text></svg>`, '', root);
  const needle = box.querySelector('#needle');
  return {
    update() {
      const p = state.prediction.pA, ang = 90 - 180 * p; // pA=1 → влево (кандидат А)
      gsap.to(needle, { rotation: ang, svgOrigin: '0 0', duration: 1.2, ease: 'elastic.out(1,.6)' });
      box.querySelector('#pa').textContent = `${cand('A').name} ${(p * 100).toFixed(0)}%`;
      box.querySelector('#pb').textContent = `${cand('B').name} ${((1 - p) * 100).toFixed(0)}%`;
    } };
}
function sceneLower(s) {
  const lt = el('div', 'lt', `<div class="tag">${(s.on_air_texts.subheadline || 'ДАНІ ЦВК').toUpperCase()}</div>
    <div class="main glass"><div class="title" style="font-size:44px">${s.on_air_texts.headline || ''}</div><div class="num lead" style="font-size:30px;margin-top:8px"></div></div>`);
  return { update() {
    const top = Object.entries(shares(state.national)).sort((a, b) => b[1] - a[1]).slice(0, 2);
    lt.querySelector('.lead').innerHTML = top.map(([id, v]) => `<span style="color:${color(id)}">■</span> ${cand(id).name} <b>${v.toFixed(2)}%</b>`).join(' &nbsp;&nbsp;|&nbsp;&nbsp; ');
  } };
}
function sceneMap(s, parent = stage) {
  const root = el('div', '', '', parent), T = 110;
  if (parent === stage) head(s, root);
  const svg = el('div', '', `<svg id="map" viewBox="-20 -20 ${8 * T + 40} ${4 * T + 40}" width="${parent === stage ? 1500 : 880}"></svg>`, root).firstChild;
  const NS = 'http://www.w3.org/2000/svg', tiles = {};
  state.regionMeta.forEach((m) => {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `translate(${m.col * T},${m.row * T})`);
    g.innerHTML = `<rect width="${T - 6}" height="${T - 6}" rx="4" fill="#141B29" stroke="#334155" stroke-width="1.5"/>
      <text x="${T / 2 - 3}" y="${T / 2 - 6}" fill="#fff" font-size="15" font-weight="700" text-anchor="middle">${m.name.length > 12 ? m.name.slice(0, 11) + '…' : m.name}</text>
      <text class="p" x="${T / 2 - 3}" y="${T / 2 + 18}" fill="#94A3B8" font-size="15" text-anchor="middle"></text>`;
    svg.appendChild(g); tiles[m.id] = g;
  });
  const focus = s.visual_config?.focus_region;
  return { update() {
    state.regionMeta.forEach((m) => {
      const r = state.regions[m.id], l = leaderOf(r), g = tiles[m.id], rect = g.querySelector('rect');
      const op = r.processed >= 100 ? 1 : r.processed > 50 ? .8 : r.processed > 0 ? .4 : 0;
      rect.setAttribute('fill', l ? color(l) : '#141B29'); rect.setAttribute('fill-opacity', l ? Math.max(.2, op * (.25 + .75 * r.processed / 100)) : 1);
      g.querySelector('.p').textContent = r.processed ? r.processed.toFixed(0) + '%' + (r.processed >= 100 ? ' ✓' : '') : '—';
      rect.setAttribute('stroke', m.id === focus ? '#fff' : '#334155'); rect.setAttribute('stroke-width', m.id === focus ? 4 : 1.5);
    });
    const f = state.regionMeta.find((m) => m.id === focus);
    const vb = f ? [f.col * T - 120, f.row * T - 120, T + 240, T + 240] : [-20, -20, 8 * T + 40, 4 * T + 40];
    const cur = { v: svg.getAttribute('viewBox').split(' ').map(Number) };
    gsap.to(cur.v, { 0: vb[0], 1: vb[1], 2: vb[2], 3: vb[3], duration: 1.2, ease: 'power3.inOut', onUpdate: () => svg.setAttribute('viewBox', cur.v.join(' ')) });
  } };
}
function sceneSplit(s) {
  const root = el('div', '', ''); head(s, root);
  const wrap = el('div', 'split', '', root), a = el('div', '', '', wrap), b = el('div', '', '', wrap);
  const m = sceneMap(s, a), bars = sceneBars({ ...s, on_air_texts: {} }, false, b);
  return { update() { m.update(); bars.update(); } };
}
function sceneCountdown(s) {
  const target = Date.parse(s.data_payload?.target);
  const box = el('div', 'title', '', stage); box.style.cssText = 'font-size:260px;text-align:center;margin-top:280px';
  let off = 0; fetch('/api/time').then((r) => r.json()).then((j) => (off = j.now - Date.now())).catch(() => {});
  const iv = setInterval(() => { const ms = Math.max(0, target - (Date.now() + off)); const sec = Math.ceil(ms / 1000);
    box.textContent = ms ? `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}` : '20:00'; }, 50);
  return { destroy() { clearInterval(iv); } };
}

if (state) mount();
