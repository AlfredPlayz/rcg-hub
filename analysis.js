// ---------- analysis ----------
const LET = DEF.map(d => d[0]), mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const aiTier = new Map(), loadTiers = () => {if (!aiTier.size) for (const t of Object.values(PICKS)) t.forEach((a, k) => a.forEach(i => aiTier.set(i, k)))};
const hbars = (rows, max = Math.max(1, ...rows.map(r => r[1]))) => rows.map(([n, v, note]) => `<div class="cr" title="${esc(n)}: ${v}"><span>${esc(n)}</span><div><i style="width:${v / max * 100}%;background:var(--acc)"></i></div><span class="mute">${esc(note ?? v)}</span></div>`).join('');
const cardGrid = (a, note) => `<div class="cards">${a.map(x => `<div>${tile(x.c)}<small>${note(x)}</small></div>`).join('')}</div>`;
let bodyAvg;       // cost: [average attack + health of units at that cost, how many units]
function statGap(c) {
  if (!bodyAvg) {bodyAvg = {}; for (const u of CARDS) if (u.t === 'u' && !u.rs) (bodyAvg[Math.min(costOf(u), 10)] ||= []).push((u.a || 0) + (u.h || 0)); for (const k in bodyAvg) bodyAvg[k] = mean(bodyAvg[k])}
  return (c.a || 0) + (c.h || 0) - bodyAvg[Math.min(costOf(c), 10)];
}
const gapsOf = a => [!a.some(c => c.t === 'h') && 'champion', !a.some(c => c.t === 'b') && 'battle soul', !a.some(c => c.t === 'u' && costOf(c) <= 2) && 'cheap units', !a.some(c => c.t === 'u' && costOf(c) >= 7) && 'big units', !a.some(c => c.t === 's') && 'spells', !a.some(c => c.t === 'e') && 'equips'].filter(Boolean);
function classPicker(el, all, min) {
  if (el.options.length) return; const n = {}; for (const c of CARDS) for (const k of c.cl || []) n[k] = (n[k] || 0) + 1;
  el.innerHTML = `<option value="">${all}</option>` + Object.keys(n).filter(k => n[k] >= min).sort().map(k => `<option value="${esc(k)}">${esc(k)} (${n[k]})</option>`).join('');
}
function analysisView() {
  loadTiers(); classPicker($('ac'), 'All classes', 5);
  const cls = $('ac').value, P = CARDS.filter(c => !c.rs && (!cls || c.cl?.includes(cls))), M = P.filter(main), U = P.filter(c => c.t === 'u'), costs = Array(8).fill(0); for (const c of M) costs[bucket(c)]++;
  const n = f => {const o = {}; for (const c of P) for (const k of f(c)) o[k] = (o[k] || 0) + 1; return Object.entries(o).sort((a, b) => b[1] - a[1])};
  const gap = U.filter(c => costOf(c) < 11).map(c => ({c, g: statGap(c)})).sort((a, b) => b.g - a.g), k = cls ? 6 : 12, half = Math.min(k, Math.floor(gap.length / 2));
  const gapNote = x => `<b>${x.g > 0 ? '+' : '−'}${Math.abs(x.g).toFixed(1)} stats</b>${x.c.a ?? 0}/${x.c.h ?? 0} for ${costOf(x.c)}. ${aiTier.has(x.c.i) ? 'AI tier ' + LET[aiTier.get(x.c.i)] : 'Not rated yet'}`;
  const top = META ? Object.entries(META.use).map(([i, v]) => ({c: BY[i], v})).filter(x => x.c && !x.c.hid && main(x.c) && (!cls || x.c.cl?.includes(cls))).sort((a, b) => b.v - a.v).slice(0, k) : [];
  loadRates(); const mine = new Map(); for (const l of Object.values(lists).sort((a, b) => a.u - b.u)) if (l.tiers.length > 1) l.tiers.forEach((t, j) => t.cards.forEach(i => mine.set(i, [j / (l.tiers.length - 1), t.n])));
  const differ = P.filter(c => mine.has(c.i) && aiTier.has(c.i)).map(c => ({c, d: Math.abs(mine.get(c.i)[0] - aiTier.get(c.i) / 5)})).filter(x => x.d >= .4).sort((a, b) => b.d - a.d).slice(0, k);
  const C = {}; for (const c of CARDS) if (!c.rs) for (const q of realCls(c)) (C[q] ||= []).push(c);
  const news = CHANGES.filter(x => BY[x.i] || x.k === 'removed').slice(0, 12), F = {n: 'name', c: 'cost', a: 'attack', h: 'health', x: 'text'};
  $('abody').innerHTML = `
    <div class="kp"><div><b>${P.length}</b>cards</div><div><b>${mean(M.map(costOf)).toFixed(1)}</b>average cost</div><div><b>${U.length ? mean(U.map(c => c.a || 0)).toFixed(1) + ' / ' + mean(U.map(c => c.h || 0)).toFixed(1) : 'None'}</b>average unit</div><div><b>${cls ? gapsOf(P).length || 'None' : Object.keys(C).length}</b>${cls ? 'gaps' + (gapsOf(P).length ? ': no ' + gapsOf(P).join(', ') : '') : 'classes'}</div></div>
    <div class="ag">
      <div class="stats"><h2>Cards at each cost</h2>${curveBars(costs)}<h3>Card types</h3>${hbars([...'usehb'].map(t => [PLURAL[t], P.filter(c => c.t === t).length]).filter(x => x[1]))}</div>
      <div class="stats"><h2>Keywords</h2>${hbars(n(c => (c.p || []).map(p => KW[p[0]]?.[0]).filter(Boolean)).slice(0, 16)) || '<p class="mute">None here.</p>'}<h3>Rarity</h3>${hbars(RAR.slice(0, 6).map(r => [r[1], P.filter(c => rar(c) === r).length]).filter(x => x[1]))}</div>
      <div class="stats"><h2>What cards reward</h2>${hbars(n(c => [...new Set((c.k || []).map(q => q.startsWith('class:') ? q.slice(6) + ' cards' : LEGACY[q] ? 'Legacy' : MECH[q]).filter(Boolean))]).slice(0, 14)) || '<p class="mute">None here.</p>'}</div>
      ${half ? `<div class="stats wide"><h2>Most stats for their cost</h2><p class="mute small" style="margin-bottom:10px">Attack plus health against the average unit at the same cost. It ignores effects, so some of these pay for it with a drawback.</p>${cardGrid(gap.slice(0, half), gapNote)}</div>
      <div class="stats wide"><h2>Fewest stats for their cost</h2><p class="mute small" style="margin-bottom:10px">A low number is fine when the effect is strong. The ones with a low tier too are the likely buffs.</p>${cardGrid(gap.slice(-half).reverse(), gapNote)}</div>` : ''}
      ${top.length ? `<div class="stats wide"><h2>Most used by top players</h2><p class="mute small" style="margin-bottom:10px">From ${META.decks} public decks by ${META.players} players on the Dulst leaderboard, so treat it as a hint.</p>${cardGrid(top, x => `<b>${x.v} of ${META.decks} decks</b>${aiTier.has(x.c.i) ? 'AI tier ' + LET[aiTier.get(x.c.i)] : 'Not rated yet'}`)}</div>` : ''}
      ${differ.length ? `<div class="stats wide"><h2>Where you and the AI disagree</h2>${cardGrid(differ, x => `<b>You: ${esc(mine.get(x.c.i)[1])}</b>AI: ${LET[aiTier.get(x.c.i)]}`)}</div>` : ''}
      ${cls ? '' : `<div class="stats wide"><h2>Classes</h2><p class="mute small">Classes with 8 or more cards. Average tier is from AI Analysis.</p><div class="tw"><table><thead><tr><th>Class</th><th>Cards</th><th>Units</th><th>Spells</th><th>Equips</th><th>Average cost</th><th>Average tier</th><th>Missing</th></tr></thead><tbody>${Object.entries(C).filter(x => x[1].length >= 8).sort((a, b) => b[1].length - a[1].length).map(([q, a]) => {const r = a.filter(c => aiTier.has(c.i)).map(c => aiTier.get(c.i)); return `<tr><td><button data-cls="${esc(q)}">${esc(q)}</button></td><td>${a.length}</td>${[...'use'].map(t => `<td>${a.filter(c => c.t === t).length}</td>`).join('')}<td>${mean(a.filter(main).map(costOf)).toFixed(1)}</td><td>${r.length ? LET[Math.round(mean(r))] : ''}</td><td class="mute">${gapsOf(a).join(', ') || 'Nothing'}</td></tr>`}).join('')}</tbody></table></div></div>`}
      ${news.length ? `<div class="stats wide"><h2>Latest card changes</h2>${news.map(x => `<p class="small" style="padding:6px 0;border-top:1px solid var(--line)"><b>${esc(x.n)}</b> ${x.k === 'changed' ? Object.entries(x.f).map(([q, [a, b]]) => q === 'x' ? 'new text' : `${F[q]} ${esc(a ?? 'none')} to ${esc(b ?? 'none')}`).join(', ') : x.k} <span class="mute">${esc(x.d)}</span></p>`).join('')}</div>` : ''}
    </div><p class="mute small" style="margin-top:14px">Cards last changed here on ${esc(BUILT)}. The site checks Dulst once a day.</p>`;
}
$('ac').onchange = analysisView;
$('abody').addEventListener('click', e => {
  const b = e.target.closest('[data-cls]'), t = e.target.closest('.t');
  if (b) {$('ac').value = b.dataset.cls; analysisView(); scrollTo(0, 0)} else if (t) {const r = t.getBoundingClientRect(); setTimeout(() => showPop(t.dataset.i, r.right, r.top + 60))}
});

// ---------- connections map: a force layout drawn on a canvas ----------
let G = null, cam = {x: 0, y: 0, k: .5}, pick = null, over = null, heat = 0, mraf = 0;
const cvs = $('map'), pics = [];
function makeGraph() {
  const cls = $('mc').value, hubs = $('mh').checked, ns = new Map(), es = [], seen = new Set();
  const add = (id, o) => ns.get(id) || (ns.set(id, {id, x: 0, y: 0, vx: 0, vy: 0, d: 0, to: new Set(), ...o}), ns.get(id));
  const join = (a, b, w) => {const k = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id; if (a === b || seen.has(k)) return; seen.add(k); es.push({a, b, w}); a.d++; b.d++; a.to.add(b); b.to.add(a)};
  const inC = c => !cls || c.cl?.includes(cls);
  for (const c of CARDS) for (const i of c.l || []) if (BY[i]?.s && (inC(c) || inC(BY[i]))) join(add(c.i, {c}), add(i, {c: BY[i]}), 1);
  const size = classSizes(CARDS);
  if (hubs || cls) for (const c of CARDS) if (!c.rs) for (const q of realCls(c)) if (cls ? q === cls && inC(c) : size[q] >= 5) join(add(c.i, {c}), add('#' + q, {hub: q}), 0);
  G = {n: [...ns.values()], e: es};
  G.n.forEach((v, k) => {const r = 16 * Math.sqrt(k), t = k * 2.4; v.x = r * Math.cos(t); v.y = r * Math.sin(t); v.r = v.hub ? 10 + Math.sqrt(v.d) * 1.6 : Math.min(16, 5 + Math.sqrt(v.d) * 1.8)});
  pick = over = fly = before = null; heat = 1; for (let k = 0; k < 60; k++) step(); fitMap(); info();
}
function step() {       // push every pair apart, pull linked ones together, drift to the middle
  const N = G.n, f = heat;
  for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
    const a = N[i], b = N[j], dx = a.x - b.x || .1, dy = a.y - b.y || .1, d2 = dx * dx + dy * dy; if (d2 > 160000) continue;
    const p = Math.min(6, (a.hub && b.hub ? 9000 : 900) / d2) * f; a.vx += dx * p * .1; a.vy += dy * p * .1; b.vx -= dx * p * .1; b.vy -= dy * p * .1;
  }
  for (const {a, b, w} of G.e) {const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, p = (d - (w ? 34 : 80)) / d * (w ? .12 : .05) * f; const A = 1 / Math.sqrt(a.d), B = 1 / Math.sqrt(b.d); a.vx += dx * p * A * 2; a.vy += dy * p * A * 2; b.vx -= dx * p * B * 2; b.vy -= dy * p * B * 2}
  for (const v of N) {v.vx -= v.x * .004 * f; v.vy -= v.y * .004 * f; if (v !== grab?.v) {v.x += Math.max(-30, Math.min(30, v.vx)); v.y += Math.max(-30, Math.min(30, v.vy))} v.vx *= .6; v.vy *= .6}
  heat *= .985;
}
function fitMap() {
  const r = cvs.getBoundingClientRect(), xs = G.n.map(v => v.x), ys = G.n.map(v => v.y), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
  cam = {k: Math.min(2, r.width / (b - a + 120), r.height / (d - c + 120)), x: (a + b) / 2, y: (c + d) / 2};
}
let fly = null, before = null;       // fly: a function giving the view to glide to. before: the view to go back to
function around(v) {       // the dot and everything it links to, with the dot in the middle
  const r = cvs.getBoundingClientRect(), near = [...v.to], w = Math.max(60, ...near.map(n => Math.abs(n.x - v.x) + n.r)), h = Math.max(60, ...near.map(n => Math.abs(n.y - v.y) + n.r));
  return {x: v.x, y: v.y, k: Math.max(.5, Math.min(2.4, r.width / 2 / (w + 40), r.height / 2 / (h + 40)))};
}
function focusOn(v) {       // null goes back to the view from before
  if (v) {if (!pick) before = {...cam}; pick = v; fly = () => around(v)} else {pick = null; const b = before; before = null; fly = b && (() => b)}
  hideHov(); info(); wake();
}
function glide() {
  const t = fly(), e = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : .16;
  cam.x += (t.x - cam.x) * e; cam.y += (t.y - cam.y) * e; cam.k *= (t.k / cam.k) ** e;
  if (Math.hypot(t.x - cam.x, t.y - cam.y) * cam.k < .5 && Math.abs(t.k / cam.k - 1) < .004) fly = null;
}
async function mapArt(s) {       // unpacked in the background at half size, so zooming never waits for it
  try {pics[s] = await createImageBitmap(await (await fetch(`cards${s}.webp`)).blob(), {resizeWidth: 1000, resizeQuality: 'medium'}); wake()} catch {}       // without it the map shows plain dots
}
function drawMap() {
  mraf = 0; if ($('v-map').hidden || !G) return;
  const r = cvs.getBoundingClientRect(), q = Math.min(2, devicePixelRatio || 1), g = cvs.getContext('2d'), W = Math.round(r.width * q), H = Math.round(r.height * q);
  if (cvs.width !== W || cvs.height !== H) {cvs.width = W; cvs.height = H}
  const t0 = performance.now(); do if (heat > .03) step(); while (!grab && heat > .03 && performance.now() - t0 < 6);       // settle quickly instead of drifting for seconds
  if (fly) glide();
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); const k = cam.k * q; g.setTransform(k, 0, 0, k, W / 2 - cam.x * k, H / 2 - cam.y * k);
  const f = over || pick, lit = v => !f || v === f || f.to.has(v);
  const hw = r.width / cam.k / 2, hh = r.height / cam.k / 2, seen = v => Math.abs(v.x - cam.x) < hw + v.r && Math.abs(v.y - cam.y) < hh + v.r;
  const lines = (want, alpha, color, px) => {g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = px / cam.k; g.beginPath(); for (const e of G.e) if (want(e)) {g.moveTo(e.a.x, e.a.y); g.lineTo(e.b.x, e.b.y)} g.stroke()};
  const on = e => f && (e.a === f || e.b === f);
  lines(e => !e.w && !on(e), f ? .05 : .13, '#a0afbc', 1); lines(e => e.w && !on(e), f ? .05 : .55, '#63cbe8', 1); if (f) lines(on, .95, '#63cbe8', 2);
  for (const v of G.n) if (seen(v)) {
    g.globalAlpha = lit(v) ? 1 : .12; g.beginPath(); g.arc(v.x, v.y, v.r, 0, 7);
    if (v.hub) {g.fillStyle = '#ff4d4d'; g.fill(); continue}
    g.fillStyle = v.c.hid ? '#4b5966' : '#a9bac7'; g.fill();
    const [s, j] = v.c.s;
    if (v.r * cam.k > 9) {       // close enough to show the card's art
      const p = pics[s]; if (p?.width) {g.save(); g.clip(); g.drawImage(p, j % 10 * 100, Math.floor(j / 10) * 124 + 12, 100, 100, v.x - v.r, v.y - v.r, v.r * 2, v.r * 2); g.restore()}
    }
    if (v === f || v.r * cam.k > 9) {g.strokeStyle = v === f ? '#fff' : rar(v.c)[2]; g.lineWidth = 1.5 / cam.k; g.stroke()}
  }
  g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
  const text = (v, t, px) => {g.font = `600 ${px / cam.k}px Oxanium,sans-serif`; g.lineWidth = 3.5 / cam.k; g.strokeStyle = '#07090c'; g.strokeText(t, v.x, v.y + v.r + 3 / cam.k); g.fillStyle = '#f1f5f8'; g.fillText(t, v.x, v.y + v.r + 3 / cam.k)};
  for (const v of G.n) if (lit(v) && seen(v)) {g.globalAlpha = 1; if (v.hub) {if (f || v.d > 12 || cam.k > .6) text(v, v.hub, 13)} else if (f ? v === f || f.to.size < 40 || cam.k > 1 : cam.k > 1.5 || G.n.length < 60) text(v, v.c.n, 12)}
  g.globalAlpha = 1; if (heat > .03 || fly) wake();
}
const wake = () => {mraf ||= requestAnimationFrame(drawMap)};
const nameOf = v => v.hub || v.c.n;
function info() {
  const t = pick; if (!t) return $('mapinfo').innerHTML = '';
  const near = [...t.to].sort((a, b) => !!b.hub - !!a.hub || nameOf(a).localeCompare(nameOf(b)));
  $('mapinfo').innerHTML = `<b>${esc(nameOf(t))}</b>${t.hub ? ' class' : ''}, linked to ${near.length}<br><span class="mute">${esc(near.slice(0, 8).map(nameOf).join(', '))}${near.length > 8 ? ` and ${near.length - 8} more` : ''}</span>`;
}
const at = (x, y) => {const r = cvs.getBoundingClientRect(); return [(x - r.left - r.width / 2) / cam.k + cam.x, (y - r.top - r.height / 2) / cam.k + cam.y]};
const hit = (x, y) => {const [a, b] = at(x, y); let m = null, md = 1e9; for (const v of G.n) {const d = Math.hypot(v.x - a, v.y - b) - v.r; if (d < 14 / cam.k && d < md) {m = v; md = d}} return m};
function zoom(x, y, f) {fly = null; const [a, b] = at(x, y); cam.k = Math.max(.08, Math.min(6, cam.k * f)); const [c, d] = at(x, y); cam.x += a - c; cam.y += b - d; wake()}
function mapView() {
  classPicker($('mc'), 'Every class', 2); if (!$('mqs').children.length) $('mqs').innerHTML = [...new Set(CARDS.map(c => c.n))].sort().map(n => `<option value="${esc(n)}">`).join('');
  if (!pics.length) for (const s of new Set(Object.values(BY).map(c => c.s?.[0]))) if (s != null) {pics[s] = 1; mapArt(s)}
  if (!G) makeGraph(); wake();
}
let grab = null, fingers = new Map();
cvs.addEventListener('pointerdown', e => {
  if (e.button) return; cvs.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
  grab = fingers.size > 1 ? null : {x: e.clientX, y: e.clientY, v: hit(e.clientX, e.clientY), moved: false};
});
cvs.addEventListener('pointermove', e => {
  if (fingers.size > 1 && fingers.has(e.pointerId)) {       // pinch
    const gap = () => {const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1}, was = gap(); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const [a, b] = [...fingers.values()]; return zoom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, gap() / was);
  }
  if (grab) {
    const dx = e.clientX - grab.x, dy = e.clientY - grab.y; if (!grab.moved && Math.hypot(dx, dy) < 5) return; grab.moved = true; fly = null; hideHov();
    if (grab.v) {[grab.v.x, grab.v.y] = at(e.clientX, e.clientY); heat = Math.max(heat, .25)} else {cam.x -= dx / cam.k; cam.y -= dy / cam.k} grab.x = e.clientX; grab.y = e.clientY; return wake();
  }
  const v = hit(e.clientX, e.clientY); if (v === over) return; over = v; cvs.style.cursor = v ? 'pointer' : ''; wake(); hideHov();
  if (v?.c && e.pointerType === 'mouse' && $('pop').hidden) {const x = e.clientX, y = e.clientY; hovT = setTimeout(() => over === v && !grab && showHov({getBoundingClientRect: () => ({left: x - 14, right: x + 14, top: y - 14, width: 28, height: 28})}, v.c.i), 250)}
});
const letGo = e => {fingers.delete(e.pointerId); if (grab && !grab.moved && e.type === 'pointerup') {if (grab.v && grab.v !== pick) focusOn(grab.v); else if (pick) focusOn(null)} grab = null; wake()};
cvs.addEventListener('pointerup', letGo); cvs.addEventListener('pointercancel', letGo);
cvs.addEventListener('pointerleave', () => {over = null; hideHov(); wake()});
cvs.addEventListener('wheel', e => {e.preventDefault(); hideHov(); zoom(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)))}, {passive: false});
cvs.addEventListener('contextmenu', e => {e.preventDefault(); const v = hit(e.clientX, e.clientY); if (v?.c) showPop(v.c.i, e.clientX, e.clientY)});
cvs.addEventListener('keydown', e => {
  const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key], r = cvs.getBoundingClientRect();
  if (d) {e.preventDefault(); fly = null; cam.x += d[0] * 60 / cam.k; cam.y += d[1] * 60 / cam.k; wake()} else if ('+=-'.includes(e.key)) zoom(r.left + r.width / 2, r.top + r.height / 2, e.key === '-' ? .8 : 1.25);
});
$('mc').onchange = $('mh').onchange = () => {makeGraph(); wake()};
$('mq').onchange = e => {
  const s = e.target.value.trim().toLowerCase(); if (!s) return; const v = G.n.find(v => nameOf(v).toLowerCase() === s) || G.n.find(v => nameOf(v).toLowerCase().includes(s));
  if (!v) return toast('That card has no links on this map'); focusOn(v);
};
addEventListener('resize', () => {if (!$('v-map').hidden) wake()});
