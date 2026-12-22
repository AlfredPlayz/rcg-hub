const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const TYPE = {h: 'Champion', b: 'Battle Soul', u: 'Unit', s: 'Spell', e: 'Equip', c: 'Collectible'};
const PLURAL = {h: 'Champions', b: 'Battle Souls', u: 'Units', s: 'Spells', e: 'Equips'};
const COLORS = ['#ff7f7f', '#ffbf7f', '#ffdf80', '#bfff7f', '#7fe0a0', '#7fd4ff', '#9fa8ff', '#e09fff', '#ff9fd0', '#c9ccd8'];
const DEF = [['S', 0], ['A', 1], ['B', 2], ['C', 3], ['D', 5], ['F', 9]];
let practice = false;       // true during a tour: nothing the player does is saved
const ls = {get(k, d) {try {return JSON.parse(localStorage.getItem('rcgtl.' + k)) ?? d} catch {return d}}, set(k, v) {if (practice && ['lists', 'cur', 'decks', 'deck'].includes(k)) return true; try {localStorage.setItem('rcgtl.' + k, JSON.stringify(v)); return true} catch {return false}}};
let PICKS = {}, META = null, CHANGES = [], TIERS = [], GIVES = {list: []}, CUPS = {list: []}, BUILT = '', BY = {}, SHORT = {}, CARDS = [], EXTRAS = [], KW = {}, KWRE, ROWS = [], TPL = [];
let L = null, lists = {}, hist = [], sel = new Set(), hov = null, drag = null, justDragged = 0;
let view = {sort: 'cost', dir: 1, names: true, size: 92, ...ls.get('view', {})};
const flt = {q: '', t: '', c: '', m: ''};

const toast = m => {const t = $('toast'); (dlg.open ? dlg : document.body).append(t);       // inside an open dialog, or the backdrop hides it
  t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200)};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- cards ----------
const art = c => {
  if (c?.img) return `<div class="art" style="background-image:url('${esc(c.img)}');background-size:cover;background-position:center"></div>`;
  if (!c?.s) return `<div class="art">${esc(c?.n)}</div>`;
  const [s, j] = c.s, r = ROWS[s];
  return `<div class="art" style="background-image:url(cards${s}.webp);background-size:1000% ${r * 100}%;background-position:${j % 10 / 9 * 100}% ${r > 1 ? Math.floor(j / 10) / (r - 1) * 100 : 0}%"></div>`;
};
const hasCost = c => c.c != null && c.t !== 'h' && c.t !== 'b';
const RAR = [[0, 'Exclusive', '#1f6bff'], [20, 'Common', '#ffffff'], [60, 'Rare', '#15ff00'], [80, 'Epic', '#a45cff'], [90, 'Legendary', '#ff7300'], [99, 'Mythical', '#ff3333'], [1e9, 'Token', '#9a9a9a']];   // same cut-offs as Dulst
const rar = c => RAR.find(x => (c.r ?? 0) <= x[0]);
const statLine = c => [TYPE[c.t], hasCost(c) && c.c + ' mana', c.a != null && 'ueh'.includes(c.t) && c.a + ' ATK', c.h != null && 'uhe'.includes(c.t) && c.h + (c.t === 'e' ? ' durability' : ' HP')].filter(Boolean).join(', ');
const tile = (c, extra = '') => `<div class="t${sel.has(c.i) ? ' sel' : ''}" data-i="${c.i}" style="--rc:${rar(c)[2]}" tabindex="0" role="button" aria-pressed="${sel.has(c.i)}" aria-label="${esc(c.n)}">${art(c)}${hasCost(c) ? `<span class="mn">${c.c}</span>` : ''}<span class="nm${hasCost(c) ? '' : ' z'}">${esc(c.n)}</span>${extra}</div>`;
const keyOf = {cost: c => hasCost(c) ? c.c : -1, atk: c => c.a ?? -1, hp: c => c.h ?? -1, rar: c => c.r ?? 0, cls: c => (c.cl?.[0] || '\uffff').toLowerCase(), name: c => c.n.toLowerCase()};
function sortCards(a) {
  const k = keyOf[view.sort] || keyOf.cost, cmp = (x, y) => typeof x === 'string' ? x.localeCompare(y) : x - y;
  return a.sort((x, y) => cmp(k(x), k(y)) * view.dir || x.n.localeCompare(y.n));
}
function words(c) {       // keywords the card has, then keywords its text mentions
  const out = (c.p || []).map(([k, v]) => [KW[k]?.[0] + (v !== '1' ? ' ' + v : ''), KW[k]?.[1], 1]), seen = new Set((c.p || []).map(p => KW[p[0]]?.[0]));
  for (const m of (c.x || '').matchAll(KWRE)) {const w = Object.values(KW).find(k => k[0].toLowerCase() === m[1].toLowerCase()); if (w && !seen.has(w[0])) {seen.add(w[0]); out.push([w[0], w[1], 0])}}
  return out;
}
const textOf = c => [c.n, c.x, ...(c.cl || []), ...(c.p || []).map(withVal)].join(' ').toLowerCase();       // what search looks through
const withVal = ([k, v]) => KW[k]?.[0] + (v !== '1' ? ' ' + v : '');
function bigArt(c) {       // sharp sheet on top, small sheet underneath while it loads
  if (c.img) return `<div class="big" style="background-image:url('${esc(c.img)}');background-size:cover;background-position:center"></div>`;
  if (!c.s) return '';
  const [s, j] = c.s, g = s * 100 + j, b = Math.floor(g / 20), q = g % 20, r = ROWS[s];
  return `<div class="big" style="background-image:url(big${b}.webp),url(cards${s}.webp);background-size:500% 400%,1000% ${r * 100}%;background-position:${q % 5 * 25}% ${Math.floor(q / 5) / 3 * 100}%,${j % 10 / 9 * 100}% ${r > 1 ? Math.floor(j / 10) / (r - 1) * 100 : 0}%"></div>`;
}
function dcard(c) {
  const own = (c.p || []).map(withVal), tx = esc(c.x || '').replace(/^([^:\n]{2,60}:)/gm, '<b>$1</b>');
  return `<div class="dc" style="--rc:${rar(c)[2]}">${bigArt(c)}${hasCost(c) ? `<span class="mn">${c.c}</span>` : ''}<h2>${esc(c.n)}</h2><span class="ty">${TYPE[c.t]}</span>
    <div class="cl">${esc((c.cl || []).join(', '))}</div>${own.length || tx ? `<div class="tx${tx.length > 190 ? ' long' : ''}">${own.length ? `<b>${esc(own.join('. '))}.</b>${tx ? '\n' : ''}` : ''}${tx}</div>` : ''}
    <div class="ft"><span>${rar(c)[1]}</span></div>${'ue'.includes(c.t) || c.a ? `<span class="st atk">${c.a ?? 0}</span>` : ''}${'uh'.includes(c.t) ? `<span class="st hp">${c.h ?? 0}</span>` : c.t === 'e' && c.h != null ? `<span class="st dur" title="Durability">${c.h}</span>` : ''}</div>`;
}
function face(c, max = 99) {
  const w = words(c).filter(x => x[1]), rel = (c.l || []).map(i => BY[i]).filter(Boolean), kw = w.slice(0, max);
  const side = (kw.length ? `<div class="kw">${kw.map(x => `<p><b>${esc(x[0])}</b>${esc(x[1])}</p>`).join('')}</div>` : '') + (rel.length ? `<h3>Related cards</h3><div class="list">${rel.slice(0, max).map(r => `<button class="rl" data-rel="${r.i}" style="--rc:${rar(r)[2]}">${art(r)}<span><b>${esc(r.n)}</b><span class="mute">${statLine(r)}</span><span class="fx">${esc([...(r.p || []).map(withVal), r.x].filter(Boolean).join('. ').replace(/\n/g, ' '))}</span></span></button>`).join('')}</div>${rel.length > max ? `<p class="small">${rel.length - max} more: right-click to see all</p>` : ''}` : '') + getIt(c, max > 4);
  return `<div class="face">${dcard(c)}${side ? `<div class="side">${side}</div>` : ''}</div>`;
}

// ---------- lists ----------
const tplOf = id => TPL.find(t => t.id === id) || TPL[0];
const isVariant = c => !!c.cl?.includes('Variant');       // alternate versions of a card: fine in decks, left out of tier lists and Cardle
const base = l => tplOf(l.tpl).cards.filter(c => !l.skip || !c.rs);
function norm(o) {       // saved, synced or pasted data: keep only what is valid
  if (!o || !Array.isArray(o.tiers)) return null;
  const tpl = tplOf(o.tpl), ok = new Set(tpl.cards.map(c => c.i)), seen = new Set(), ids = a => (Array.isArray(a) ? a : []).map(String).filter(i => ok.has(i) && !seen.has(i) && seen.add(i));
  return {id: /^[a-z0-9]{4,24}$/.test(o.id ?? '') ? o.id : uid(), n: String(o.n || tpl.n).slice(0, 60), tpl: tpl.id, skip: !!o.skip, u: +o.u || Date.now(),
    tiers: o.tiers.slice(0, 20).map((t, k) => ({n: String(t?.n ?? '').slice(0, 24), c: /^#[0-9a-f]{6}$/i.test(t?.c) ? t.c : COLORS[k % 10], cards: ids(t?.cards)})), out: ids(o.out)};
}
const newList = (tpl, skip) => ({id: uid(), n: tplOf(tpl).n + ' tier list', tpl, skip, u: Date.now(), tiers: DEF.map(([n, c]) => ({n, c: COLORS[c], cards: []})), out: []});
const ranked = l => l.tiers.reduce((s, t) => s + t.cards.length, 0);
const poolOf = l => {const used = new Set([...l.out, ...l.tiers.flatMap(t => t.cards)]); return base(l).filter(c => !used.has(c.i))};
const poolShown = () => {const q = flt.q.toLowerCase(); return sortCards(poolOf(L).filter(c => (!flt.t || c.t === flt.t) && (!flt.c || c.cl?.includes(flt.c)) && (flt.m === '' || hasCost(c) && Math.min(c.c, 10) === +flt.m) && (!q || textOf(c).includes(q))))};
const state = () => JSON.stringify({n: L.n, tiers: L.tiers, out: L.out});
function edit(fn) {const b = state(); fn(); if (state() === b) return render(); hist.push(b); if (hist.length > 100) hist.shift(); save(); render()}
function undo() {if (!hist.length) return toast('Nothing to undo'); Object.assign(L, JSON.parse(hist.pop())); save(); render()}
function save() {L.u = Date.now(); lists[L.id] = L; store()}
function store() {const ok = ls.set('lists', lists); ls.set('cur', L?.id || null); $('status').textContent = ok ? 'Saved in this browser' : "Can't save in this browser. Use Share to keep a link."}
function move(ids, z, before) {
  edit(() => {
    const set = new Set(ids);
    for (const t of L.tiers) t.cards = t.cards.filter(i => !set.has(i));
    L.out = L.out.filter(i => !set.has(i));
    if (z === 'out') L.out.push(...ids);
    else if (z !== 'pool') {const a = L.tiers[z].cards, k = before ? a.indexOf(before) : -1; a.splice(k < 0 ? a.length : k, 0, ...ids)}
    sel.clear();
  });
}
function open(l) {L = l; lists[l.id] = l; hist = []; sel.clear(); Object.assign(flt, {q: '', t: '', c: '', m: ''}); $('q').value = ''; filters(); store(); go('list')}

// ---------- views ----------
const go = v => {if (location.hash === '#' + v) route(); else location.hash = v};
const VIEWS = {start: 'start', list: 'start', rate: 'start', deck: 'deck', packs: 'packs', pack: 'packs', analysis: 'analysis', map: 'analysis', public: 'start', view: 'start', changelog: 'changelog', cardle: 'cardle', give: 'give', tour: 'tour'};   // view: its tab
function route() {
  let v = location.hash.slice(1);
  if (v.startsWith('i=')) {history.replaceState(null, '', '#deck'); route(); return syncDialog(v.slice(2))}
  const isLink = /^[td]=/.test(v), shared = isLink && readCode(v);
  if (isLink && !shared) {history.replaceState(null, '', '#public'); toast("That link didn't work. Check that you copied all of it.")}
  if (isLink) v = shared ? 'view' : 'public'; else if (!VIEWS[v] || v === 'view') v = L ? 'list' : 'start'; if (['list', 'rate'].includes(v) && !L) v = 'start';
  for (const k of Object.keys(VIEWS)) $('v-' + k).hidden = k !== v;
  for (const a of document.querySelectorAll('header a')) a.toggleAttribute('aria-current', a.hash === '#' + VIEWS[v]);
  closePop(); sel.clear(); selbar(); hov = null;
  ({start, list: render, rate: rateStart, deck: deckView, packs: packsView, pack: packView, analysis: analysisView, map: mapView, public: publicView, view: () => viewShared(shared), changelog: changelogView, cardle: cardleView, give: giveView, tour: tourView})[v]();
}

// ---------- share links: 4 characters per card, everything inside the link itself ----------
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const short = i => {let n = +i % 64 ** 4, s = ''; for (let k = 0; k < 4; k++) {s = B64[n % 64] + s; n = Math.floor(n / 64)} return s};
const pack = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unpack = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
const site = () => location.origin + location.pathname;
const chunks = (s, n) => s.match(RegExp(`.{${n}}`, 'g')) || [];
const listCode = (l, locked) => 't=' + [...l.tiers.map(t => t.cards), l.out].map(a => a.map(short).join('')).join('.') + '.' + pack({n: l.n, tpl: l.tpl, skip: l.skip, t: l.tiers.map(t => [t.n, t.c]), x: locked ? 1 : undefined});
const deckCode = (d, locked) => 'd=' + Object.entries(d.cards).map(([i, n]) => short(i) + n).join('') + '.' + pack({n: d.n, x: locked ? 1 : undefined});       // x: the owner turned copying off
function readCode(s) {       // a link, or text holding one. Returns {list} or {deck} with its code and whether it is locked, or null
  const m = /(?:^|[#\s"(<])([td])=([\w.-]+)/.exec(s || ''); if (!m) return null;
  try {
    const p = m[2].split('.'), o = unpack(p.pop()), about = {code: m[1] + '=' + m[2], locked: !!o.x}, id = 's' + [...m[2]].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) >>> 0, 7).toString(36).padStart(7, '0');
    if (m[1] === 'd') {const d = normDeck({id, n: o.n, u: Date.now(), cards: Object.fromEntries(chunks(p[0], 5).map(x => [SHORT[x.slice(0, 4)], +x[4]]))}); return d && {deck: d, ...about}}
    const ids = p.map(x => chunks(x, 4).map(k => SHORT[k])), l = norm({id, n: o.n, tpl: o.tpl, skip: o.skip, out: ids[o.t.length], tiers: o.t.map(([n, c], k) => ({n, c, cards: ids[k]}))});
    return l && {list: l, ...about};
  } catch {return null}
}
const ISSUES = 'AlfredPlayz/rcg-hub';
function shareDialog(what, name, code) {       // code(locked) makes the link
  dialog(`<h2>Share this ${what}</h2><input type="text" readonly id="su" aria-label="Share link" style="width:100%">
    <label class="bar" style="margin-top:12px"><input type="checkbox" id="sl" checked> Let people make their own copy</label><p class="mute small" id="sn" style="margin-top:4px"></p>
    <div class="bar"><button class="pri" id="sc">Copy link</button><a class="btn" target="_blank" rel="noopener" id="sp">Submit to Public</a><button data-close>Close</button></div><p class="mute small" style="margin-top:10px">Submitting opens GitHub and needs a free account there. Your GitHub name is shown next to it. It appears on the Public tab once it's approved.</p>`);
  const draw = () => {
    const open = $('sl').checked, url = site() + '#' + code(!open); $('su').value = url;
    $('sn').textContent = open ? `People can view it and make a copy to edit. Yours never changes.` : `People can only view it. This hides the copy button, but someone could still rebuild the ${what} by hand.`;
    $('sp').href = `https://github.com/${ISSUES}/issues/new?title=${encodeURIComponent((what === 'deck' ? 'Deck: ' : 'Tier list: ') + name)}&body=${encodeURIComponent(`Please add this to the public lists.\n\n${url}`)}`;
  };
  $('sl').onchange = draw; $('sc').onclick = () => copyText($('su').value, 'Link'); draw();
}
function start() {
  const all = Object.values(lists).sort((a, b) => b.u - a.u);
  $('savedbox').hidden = !all.length;
  $('saved').innerHTML = all.map(l => {const n = ranked(l), tot = n + poolOf(l).length; return `<div class="sv"><h3>${esc(l.n)}</h3><p class="mute small">${n} of ${tot} ranked, edited ${new Date(l.u).toLocaleDateString()}</p><div class="mix">${l.tiers.map(t => `<i style="background:${t.c};width:${tot ? t.cards.length / tot * 100 : 0}%"></i>`).join('')}</div>
    <div class="bar"><button class="pri" data-open="${l.id}">Open</button><button data-dup="${l.id}">Duplicate</button><button data-del="${l.id}">Delete</button></div></div>`}).join('');
  const skip = $('skip').checked, box = t => {const a = t.cards.filter(c => !skip || !c.rs), top = [...a].sort((x, y) => (y.r || 0) - (x.r || 0)).slice(0, 3);
    return a.length ? `<button class="tpl" data-tpl="${esc(t.id)}"><div class="fan">${top.map(art).join('')}</div><b>${esc(t.n)}</b><span class="mute small">${a.length} cards</span></button>` : ''};
  $('tpls').innerHTML = `<div class="tpls">${TPL.filter(t => t.id[0] !== 'c').map(box).join('')}</div><h2 style="font-size:24px">By class</h2><div class="tpls">${TPL.filter(t => t.id[0] === 'c' && t.cards.length >= 8).map(box).join('')}</div>`;
}
function filters() {
  const a = base(L), uniq = f => [...new Set(a.flatMap(f))], o = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  $('ft').innerHTML = o('', 'All types') + [...'hbuse'].filter(t => a.some(c => c.t === t)).map(t => o(t, PLURAL[t])).join('');
  $('fc').innerHTML = o('', 'All classes') + uniq(c => c.cl || []).sort().map(k => o(k, k)).join('');
  $('fm').innerHTML = o('', 'Any cost') + uniq(c => hasCost(c) ? [Math.min(c.c, 10)] : []).sort((x, y) => x - y).map(m => o(m, m === 10 ? '10+ mana' : m + ' mana')).join('');
}
function render() {
  hideHov();
  const foc = document.activeElement?.closest?.('.t')?.dataset.i;
  document.body.style.setProperty('--tw', view.size + 'px'); document.body.classList.toggle('nonames', !view.names); document.body.classList.toggle('picking', sel.size > 0);
  if (document.activeElement !== $('lname')) $('lname').value = L.n;
  $('undo').disabled = !hist.length; $('sort').value = view.sort;
  $('dir').textContent = ['cls', 'name'].includes(view.sort) ? (view.dir > 0 ? 'A to Z' : 'Z to A') : (view.dir > 0 ? 'Low first' : 'High first');
  $('tiers').innerHTML = L.tiers.map((t, k) => `<div class="tier"><button class="lab" data-tier="${k}" style="background:${t.c}" aria-label="Tier ${esc(t.n)}, edit">${esc(t.n)}<small>${t.cards.length}</small></button><div class="zone" data-zone="${k}">${t.cards.map(i => tile(BY[i])).join('')}</div></div>`).join('');
  const all = poolOf(L).length, sh = poolShown();
  $('poolh').textContent = sh.length === all ? `Unranked (${all})` : `Unranked (${sh.length} of ${all})`;
  $('pool').innerHTML = sh.map(c => tile(c)).join('') || `<p class="mute">${all ? 'No unranked cards match.' : 'Every card is ranked. Save it as a PNG!'}</p>`;
  $('go-rate').disabled = !sh.length;
  stats(); selbar();
  if (foc) document.querySelector(`#v-list .t[data-i="${foc}"]`)?.focus({preventScroll: true});
}
function tierBtns(attr, small) {return L.tiers.map((t, k) => `<button class="tb" ${attr}="${k}" style="background:${t.c}">${esc(t.n) || '&nbsp;'}${small && k < 9 ? `<small>${k + 1}</small>` : ''}</button>`).join('')}
function selbar() {
  const b = $('selbar'); b.hidden = !sel.size || $('v-list').hidden; document.body.classList.toggle('picking', !b.hidden); if (b.hidden) return;
  b.innerHTML = `<span>${sel.size} selected</span>${tierBtns('data-put')}<button data-put="pool">Unrank</button>${sel.size === 1 ? '<button data-info>Details</button>' : ''}<button data-clear>Clear</button>`;
}
function stats() {
  const tot = ranked(L), avg = (a, f) => {const v = a.map(f).filter(x => x != null); return v.length ? (v.reduce((s, x) => s + x, 0) / v.length).toFixed(1) : null};
  if (!tot) return $('stats').innerHTML = '<h2>Tier stats</h2><p class="mute">Rank some cards to see which classes end up on top and what each tier costs.</p>';
  const N = L.tiers.length, cls = {};
  L.tiers.forEach((t, k) => t.cards.forEach(i => (BY[i].cl || []).forEach(c => (cls[c] ||= []).push(k))));
  const rank = Object.entries(cls).filter(x => x[1].length >= 3).map(([c, v]) => [c, v.reduce((a, b) => a + b, 0) / v.length, v.length]).sort((a, b) => a[1] - b[1] || b[2] - a[2]).slice(0, 12);
  $('stats').innerHTML = `<h2>Tier stats</h2>` + L.tiers.map(t => {
    const a = t.cards.map(i => BY[i]), u = a.filter(c => c.t === 'u'), n = {}; a.forEach(c => (c.cl || []).forEach(k => n[k] = (n[k] || 0) + 1));
    const cost = avg(a, c => hasCost(c) ? c.c : null), top = Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 4);
    return `<div class="sr"><b style="background:${t.c}">${esc(t.n) || '&nbsp;'}</b><div>${a.length ? `${a.length} card${a.length > 1 ? 's' : ''} (${Math.round(a.length / tot * 100)}%)${cost ? `, average cost ${cost}` : ''}${u.length ? `, average unit ${avg(u, c => c.a ?? 0)}/${avg(u, c => c.h ?? 0)}` : ''}<div class="tags">${top.map(([k, v]) => `<span class="tag">${esc(k)} ${v}</span>`).join('')}</div>` : '<span class="mute">Empty</span>'}</div></div>`}).join('') +
    (rank.length ? `<h3>Strongest classes, by average tier</h3>` + rank.map(([c, v, n]) => {const t = L.tiers[Math.round(v)]; return `<div class="cr"><span>${esc(c)}</span><div><i style="width:${(N - v) / N * 100}%;background:${t.c}"></i></div><span class="mute">about ${esc(t.n)}, ${n} cards</span></div>`}).join('') : '<p class="mute small" style="margin-top:10px">Classes show up here once 3 of their cards are ranked.</p>');
}

// ---------- card details popup ----------
let trail = [], popAt = [0, 0], hovT;
function hideHov() {clearTimeout(hovT); $('hov').hidden = true}
function showHov(el, i) {
  const h = $('hov'); (dlg.open ? dlg : document.body).append(h); h.innerHTML = face(BY[i], 4); h.hidden = false;
  const t = el.getBoundingClientRect(), w = h.offsetWidth, H = h.offsetHeight, f = h.firstChild;
  const right = t.right + w <= innerWidth, left = t.left - w >= 0; f.style.flexDirection = right || !left ? '' : 'row-reverse';
  h.style.left = (right ? t.right : left ? t.left - w : t.left + t.width / 2 < innerWidth / 2 ? innerWidth - w : 0) + 'px';
  h.style.top = Math.max(0, Math.min(t.top + t.height / 2 - H / 2, innerHeight - H)) + 'px';
}
document.addEventListener('pointerover', e => {
  const el = e.target.closest?.('.t,#v-rate .rl,[data-hov]'); hideHov();
  if (el && e.pointerType === 'mouse' && Date.now() - justDragged > 300 && !drag && $('pop').hidden) hovT = setTimeout(() => el.isConnected && !drag && $('pop').hidden && showHov(el, el.dataset.i || el.dataset.rel || el.dataset.hov), 70);
});
addEventListener('pointerdown', hideHov, true); addEventListener('scroll', hideHov, true); document.documentElement.addEventListener('pointerleave', hideHov);
function showPop(i, x, y, keep) {
  hideHov(); if (!keep) {trail = []; popAt = [x, y]} trail.push(i);
  const c = BY[i], p = $('pop'); (dlg.open ? dlg : document.body).append(p); const inList = L && !$('v-list').hidden && base(L).some(d => d.i === i);
  p.innerHTML = `<button class="x" data-x aria-label="Close">✕</button>${trail.length > 1 ? `<button data-back style="margin-bottom:10px">Back to ${esc(BY[trail.at(-2)].n)}</button>` : ''}${face(c)}
    ${inList ? `<div class="bar place">${tierBtns('data-pput')}<button data-pput="pool">Unrank</button><button data-pput="out">Remove from list</button></div>` : ''}${popDeck(c)}`;
  p.hidden = false; p.scrollTop = 0;
  const r = p.getBoundingClientRect(), [px, py] = popAt;
  p.style.left = Math.max(8, Math.min(px + 12 + r.width > innerWidth - 8 ? px - 12 - r.width : px + 12, innerWidth - r.width - 8)) + 'px';
  p.style.top = Math.max(8, Math.min(py - 60, innerHeight - r.height - 8)) + 'px';
  p.querySelector('.x').focus({preventScroll: true});
}
function closePop() {hideHov(); $('pop').hidden = true}
$('pop').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, i = trail.at(-1);
  if ('x' in d) closePop(); else if ('back' in d) {trail.pop(); showPop(trail.pop(), 0, 0, 1)} else if (d.rel) showPop(d.rel, 0, 0, 1); else if (d.dadd) {closePop(); addCard(BY[d.dadd])}
  else if (d.pput) {closePop(); move([i], isNaN(d.pput) ? d.pput : +d.pput); if (d.pput === 'out') toast(`${BY[i].n} removed. Undo brings it back.`)}
});
addEventListener('contextmenu', e => {
  const t = e.target.closest('[data-i],[data-rel],[data-hov]'); if (!t) return; e.preventDefault(); if (drag || e.pointerType === 'touch' && !$('v-list').hidden) return;
  const b = t.getBoundingClientRect(), key = !e.clientX && !e.clientY; showPop(t.dataset.i || t.dataset.rel || t.dataset.hov, key ? b.right : e.clientX, key ? b.top + 60 : e.clientY, !!t.dataset.rel && !$('pop').hidden);
});
addEventListener('pointerdown', e => {if (!$('pop').hidden && !$('pop').contains(e.target)) closePop()}, true);

// ---------- dragging (mouse, pen and touch) ----------
addEventListener('pointerdown', e => {
  const t = e.target.closest('#v-list .t'); if (!t || e.button || drag) return;
  drag = {i: t.dataset.i, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch'};
  if (drag.touch) drag.timer = setTimeout(lift, 280);
});
function lift() {
  if (!drag || drag.on) return; drag.on = true; drag.ids = sel.has(drag.i) ? [...sel] : [drag.i];
  const g = document.createElement('div'); g.id = 'ghost'; g.innerHTML = tile(BY[drag.i]) + (drag.ids.length > 1 ? `<i>${drag.ids.length}</i>` : ''); document.body.append(g); drag.g = g;
  document.body.classList.add('dragging'); for (const i of drag.ids) document.querySelector(`#v-list .t[data-i="${i}"]`)?.classList.add('drag');
  aim(drag.x, drag.y); drag.raf = requestAnimationFrame(scroll);
}
function unmark() {for (const n of document.querySelectorAll('.zone.over,.t.before,.t.after')) n.classList.remove('over', 'before', 'after')}
function aim(x, y) {
  drag.x = x; drag.y = y; drag.g.style.transform = `translate(${x - view.size / 2}px,${y - view.size * .6}px)`; unmark();
  const at = document.elementFromPoint(x, y), z = at?.closest('.zone') || at?.closest('.tier')?.querySelector('.zone') || at?.closest('.pool')?.querySelector('.zone');
  drag.z = z?.dataset.zone; drag.before = null; if (!z) return; z.classList.add('over'); if (drag.z === 'pool') return;
  let t = at.closest('.t'), right = false;
  if (t) {const r = t.getBoundingClientRect(); right = x > r.left + r.width / 2}
  else t = [...z.querySelectorAll('.t')].find(n => {const r = n.getBoundingClientRect(); return y < r.bottom && x < r.left});   // pointer in a gap
  if (!t) return;
  let b = right ? t.nextElementSibling : t; while (b && drag.ids.includes(b.dataset.i)) b = b.nextElementSibling;
  drag.before = b?.dataset.i; t.classList.add(right ? 'after' : 'before');
}
function scroll() {
  if (!drag?.on) return; const {x, y} = drag, p = $('pool'), r = p.getBoundingClientRect(), v = d => Math.ceil((60 - d) / 4);
  if (x > r.left && x < r.right && y > r.top && y < r.bottom) {if (y - r.top < 60) p.scrollTop -= v(y - r.top); else if (r.bottom - y < 60) p.scrollTop += v(r.bottom - y)}
  else {const low = innerWidth <= 900 ? Math.min(innerHeight, r.top - 60) : innerHeight; if (y < 60) scrollBy(0, -v(Math.max(0, y))); else if (low - y < 60) scrollBy(0, v(Math.max(0, low - y)))}
  aim(x, y); drag.raf = requestAnimationFrame(scroll);
}
function drop(ok) {
  if (!drag) return; const d = drag; clearTimeout(d.timer); drag = null; if (!d.on) return;
  cancelAnimationFrame(d.raf); d.g.remove(); document.body.classList.remove('dragging'); unmark(); justDragged = Date.now();
  if (ok && d.z != null) move(d.ids, isNaN(d.z) ? d.z : +d.z, d.before); else render();
}
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return; const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  if (drag.on) return aim(e.clientX, e.clientY);
  if (drag.touch) {if (far > 10) {clearTimeout(drag.timer); drag = null}} else if (far > 5) {lift(); aim(e.clientX, e.clientY)}
});
addEventListener('pointerup', e => {if (drag && e.pointerId === drag.id) drop(true)});
addEventListener('pointercancel', e => {if (drag && e.pointerId === drag.id) drop(false)});
addEventListener('touchmove', e => {if (drag?.on) e.preventDefault()}, {passive: false});
addEventListener('dragstart', e => {if (e.target.closest?.('.t')) e.preventDefault()});
document.addEventListener('pointerover', e => {hov = e.target.closest?.('#v-list .t')?.dataset.i || null});

$('v-list').addEventListener('click', e => {
  if (Date.now() - justDragged < 80) return;
  const t = e.target.closest('.t'), lab = e.target.closest('[data-tier]'), z = e.target.closest('.zone');
  if (t) {const i = t.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); t.classList.toggle('sel', sel.has(i)); t.setAttribute('aria-pressed', sel.has(i)); return selbar()}
  if (sel.size && (lab || z)) {const k = lab ? lab.dataset.tier : z.dataset.zone; return move([...sel], isNaN(k) ? k : +k)}
  if (lab) editTier(+lab.dataset.tier);
});
$('selbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.put) move([...sel], isNaN(d.put) ? d.put : +d.put); else if ('clear' in d) {sel.clear(); render()} else showPop([...sel][0], innerWidth / 2 - 340, 80);
});
addEventListener('keydown', e => {
  if (e.key === 'Escape') {if (drag) drop(false); else if (!$('pop').hidden) closePop(); else if (sel.size) {sel.clear(); render()} return}
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('dlg').open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {e.preventDefault(); return !$('v-deck').hidden ? deckUndo() : !$('v-rate').hidden ? rateUndo() : !$('v-list').hidden ? undo() : 0}
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const n = /^[0-9]$/.test(e.key) ? +e.key : null;
  if (!$('v-rate').hidden) {if (n && n <= L.tiers.length) rate(n - 1); else if (e.key === 's' || e.key === 'S') rate(null); return}
  if ($('v-list').hidden) return;
  const f = e.target.closest?.('.t')?.dataset.i;
  if (f && (e.key === 'Enter' || e.key === ' ')) {e.preventDefault(); e.target.click(); return}
  const pop = !$('pop').hidden && trail.at(-1), ids = pop ? [pop] : sel.size ? [...sel] : hov ? [hov] : f ? [f] : [];
  if (n != null && n <= L.tiers.length && ids.length && base(L).some(c => c.i === ids[0])) {closePop(); move(ids, n ? n - 1 : 'pool')}
});

// ---------- quick rate ----------
let Q = [], qi = 0, qh = [];
function rateStart() {Q = poolShown().map(c => c.i); qi = 0; qh = []; rateDraw()}
function rateDraw() {
  const v = $('v-rate'), done = qi >= Q.length;
  v.innerHTML = `<div class="bar"><h2 style="font-size:28px;margin-right:auto">${esc(L.n)}</h2><button data-rund ${qh.length ? '' : 'disabled'}>Undo</button><button data-done>${done ? 'See the list' : 'Back to list'}</button></div>
    <div class="prog"><i style="width:${Q.length ? qi / Q.length * 100 : 100}%"></i></div><p class="mute small">${done ? `${Q.length} of ${Q.length}` : `Card ${qi + 1} of ${Q.length}`}</p>
    ${done ? `<div class="box" style="margin-top:12px"><h2>${Q.length ? "That's every card." : 'Nothing left to rate.'}</h2><p class="mute">Skipped cards are still unranked.</p></div>`
      : `<div class="rb">${tierBtns('data-rate', 1)}<button data-rate="skip" style="flex:1 1 80px">Skip<small class="mute" style="display:block;font-size:13px">S key</small></button></div><div class="box">${face(BY[Q[qi]])}</div>`}`;
}
function rate(k) {if (qi >= Q.length) return; const i = Q[qi]; qh.push(k != null); if (k != null) {hist.push(state()); L.tiers[k].cards.push(i); save()} qi++; rateDraw()}
function rateUndo() {if (!qh.length) return; qi--; if (qh.pop()) {Object.assign(L, JSON.parse(hist.pop())); save()} rateDraw()}
$('v-rate').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.rate) rate(d.rate === 'skip' ? null : +d.rate); else if ('rund' in d) rateUndo(); else if ('done' in d) go('list'); else if (d.rel) {const r = b.getBoundingClientRect(); setTimeout(() => showPop(d.rel, r.left, r.top))}
});

// ---------- dialogs ----------
const dlg = $('dlg');
function dialog(html, wide) {document.body.append($('hov'), $('pop'), $('shade'), $('tip')); dlg.onclick = null; dlg.className = wide ? 'wide' : ''; dlg.innerHTML = html; if (!dlg.open) dlg.showModal()}
dlg.addEventListener('click', e => {if (e.target === dlg || e.target.closest('[data-close]')) dlg.close()});
function editTier(k) {
  const t = L.tiers[k];
  dialog(`<h2>Edit tier</h2><label>Name<br><input type="text" id="tn" maxlength="24" style="width:100%"></label>
    <div class="bar" role="group" aria-label="Color">${COLORS.map(c => `<button class="sw" data-c="${c}" style="background:${c}" aria-label="Color ${c}" aria-pressed="${c === t.c}"></button>`).join('')}</div>
    <div class="bar"><button data-up ${k ? '' : 'disabled'}>Move up</button><button data-down ${k < L.tiers.length - 1 ? '' : 'disabled'}>Move down</button><button data-empty ${t.cards.length ? '' : 'disabled'}>Unrank its cards</button><button data-kill ${L.tiers.length > 1 ? '' : 'disabled'}>Delete tier</button></div>
    <div class="bar"><button class="pri" data-ok>Done</button></div>`);
  const i = $('tn'); i.value = t.n; i.select(); i.onchange = () => edit(() => {L.tiers[k].n = i.value.trim()}); i.onkeydown = e => {if (e.key === 'Enter') {i.blur(); dlg.close()}};
  dlg.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, T = L.tiers;
    if (d.c) {edit(() => {L.tiers[k].c = d.c}); for (const s of dlg.querySelectorAll('.sw')) s.setAttribute('aria-pressed', s === b); return}
    if ('up' in d) edit(() => {T.splice(k - 1, 0, T.splice(k, 1)[0])}); if ('down' in d) edit(() => {T.splice(k + 1, 0, T.splice(k, 1)[0])});
    if ('empty' in d) edit(() => {T[k].cards = []}); if ('kill' in d) {edit(() => {T.splice(k, 1)}); toast('Tier deleted. Undo brings it back.')}
    dlg.close();
  };
}
dlg.addEventListener('close', () => {if (dlg.open) return; dlg.onclick = null;       // this event comes late: another window may already be open
  if (shot) {URL.revokeObjectURL(shot); shot = null}});
async function copyText(s, what) {try {await navigator.clipboard.writeText(s); toast(what + ' copied')} catch {dialog(`<h2>${what}</h2><p class="mute">Select it all and copy.</p><textarea readonly id="ct"></textarea><div class="bar"><button data-close>Close</button></div>`); $('ct').value = s; $('ct').select()}}
$('more').onclick = () => {
  dialog(`<h2>More</h2><label>Card size<br><select id="m-size"><option value="72">Small</option><option value="92">Medium</option><option value="124">Large</option></select></label>
    <div class="bar"><label class="bar"><input type="checkbox" id="m-names" ${view.names ? 'checked' : ''}> Show card names (also in the PNG)</label></div>
    <div class="bar"><button data-m="sort">Sort cards inside every tier</button><button data-m="back" ${L.out.length ? '' : 'disabled'}>Bring back ${L.out.length} removed</button></div>
    <div class="bar"><button data-m="reset" ${ranked(L) ? '' : 'disabled'}>Unrank everything</button></div><p class="mute small" style="margin-top:8px">Sorting uses the order picked above the unranked cards.</p><div class="bar"><button class="pri" data-close>Done</button></div>`);
  $('m-size').value = view.size; $('m-size').onchange = e => {view.size = +e.target.value; ls.set('view', view); render()};
  $('m-names').onchange = e => {view.names = e.target.checked; ls.set('view', view); render()};
  dlg.onclick = e => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return; dlg.close();
    if (m === 'sort') edit(() => {for (const t of L.tiers) t.cards = sortCards(t.cards.map(i => BY[i])).map(c => c.i)});
    if (m === 'back') edit(() => {L.out = []}); if (m === 'reset') {edit(() => {for (const t of L.tiers) t.cards = []}); toast('All cards unranked. Undo brings them back.')}
  };
};
$('share').onclick = () => shareDialog('tier list', L.n, x => listCode(L, x));

// ---------- PNG ----------
let shot = null; const sheets = {};
const sheet = s => sheets[s] ||= fetch(`cards${s}.webp`).then(r => {if (!r.ok) throw Error('Card art did not load'); return r.blob()}).then(createImageBitmap).catch(e => {delete sheets[s]; throw e});
function fit(g, s, w) {if (g.measureText(s).width <= w) return s; while (s && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'}
function wrap(g, s, w) {const out = ['']; for (const p of s.split(/\s+/)) {const l = out.at(-1); if (l && g.measureText(l + ' ' + p).width > w) out.push(p); else out[out.length - 1] = l ? l + ' ' + p : p} return out.slice(0, 4).map(x => fit(g, x, w))}
async function png() {
  const W = 1400, LW = 140, CW = 108, CH = 134, G = 6, P = 24, per = Math.floor((W - P * 2 - LW - G) / (CW + G)), top = 96;
  const hs = L.tiers.map(t => Math.max(1, Math.ceil(t.cards.length / per)) * (CH + G) + G), H = top + hs.reduce((a, b) => a + b + 6, 0) + 44, k = Math.min(2, Math.sqrt(16e6 / (W * H)));
  const im = {}; await Promise.all([...new Set(L.tiers.flatMap(t => t.cards.map(i => BY[i].s[0])))].map(async s => im[s] = await sheet(s)));
  await Promise.all([document.fonts.load('700 40px Oxanium'), document.fonts.load('600 15px Oxanium'), document.fonts.load('500 14px Oxanium')]).catch(() => {});
  const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k); const g = cv.getContext('2d'); g.scale(k, k); g.imageSmoothingQuality = 'high';
  g.fillStyle = '#07090c'; g.fillRect(0, 0, W, H); g.fillStyle = '#0b1016'; g.fillRect(0, 0, W, 76); g.fillStyle = '#ff3333'; g.fillRect(0, 76, W, 4);
  g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '700 40px Oxanium,system-ui,sans-serif'; g.fillText(fit(g, L.n, W - P * 2), P, 40);
  let y = top;
  L.tiers.forEach((t, n) => {
    const h = hs[n]; g.fillStyle = '#10161d'; g.fillRect(P, y, W - P * 2, h); g.fillStyle = t.c; g.fillRect(P, y, LW, h);
    g.fillStyle = '#12131a'; g.textAlign = 'center'; g.font = `700 ${t.n.length > 3 ? 26 : 46}px Oxanium,system-ui,sans-serif`; const ln = wrap(g, t.n, LW - 14), lh = t.n.length > 3 ? 30 : 50; ln.forEach((s, j) => g.fillText(s, P + LW / 2, y + h / 2 + (j - (ln.length - 1) / 2) * lh));
    t.cards.forEach((i, j) => {
      const c = BY[i], [s, q] = c.s, x = P + LW + G + j % per * (CW + G), cy = y + G + Math.floor(j / per) * (CH + G); g.drawImage(im[s], q % 10 * 200, Math.floor(q / 10) * 248, 200, 248, x, cy, CW, CH); g.fillStyle = rar(c)[2]; g.fillRect(x, cy + CH - 3, CW, 3);
      if (view.names) {g.fillStyle = '#16222eeb'; g.fillRect(x, cy, CW, 22); g.fillStyle = '#fff'; g.font = '600 13px Oxanium,sans-serif'; g.textAlign = 'right'; g.fillText(fit(g, c.n, CW - 10), x + CW - 5, cy + 12); g.textAlign = 'center'}
    }); g.textAlign = 'left'; y += h + 6;
  });
  g.fillStyle = '#9aa0b8'; g.font = '500 16px Oxanium,sans-serif'; g.fillText('Random Card Game tier list', P, H - 22);
  return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(Error('The image was too big')), 'image/png'));
}
$('png').onclick = async () => {
  if (!ranked(L)) return toast('Rank at least one card first'); const b = $('png'); b.disabled = true; b.textContent = 'Drawing…';
  try {
    const blob = await png(); shot = URL.createObjectURL(blob);
    dialog(`<h2>Your tier list image</h2><img src="${shot}" alt="Tier list image"><div class="bar"><button class="pri" id="ps">Save PNG</button><button data-close>Close</button></div>`, 1);
    $('ps').onclick = () => {const l = document.createElement('a'); l.href = shot; l.download = (L.n.replace(/[^\w -]+/g, '').trim() || 'tier list') + '.png'; l.click(); toast('PNG saved')};
  } catch (e) {toast(`Couldn't make the image: ${e.message}`)} finally {b.disabled = false; b.textContent = 'Save as PNG'}
};

// ---------- controls ----------
$('go-rate').onclick = () => go('rate'); $('undo').onclick = undo;
$('lname').onchange = e => edit(() => {L.n = e.target.value.trim() || 'Untitled tier list'});
$('addtier').onclick = () => {if (L.tiers.length >= 20) return toast('20 tiers is the limit'); edit(() => {L.tiers.push({n: 'New', c: COLORS[L.tiers.length % 10], cards: []})}); editTier(L.tiers.length - 1)};
for (const [id, k] of [['ft', 't'], ['fc', 'c'], ['fm', 'm']]) $(id).onchange = e => {flt[k] = e.target.value; render()};
$('q').oninput = e => {flt.q = e.target.value; render()};
$('sort').onchange = e => {view.sort = e.target.value; ls.set('view', view); render()};
$('dir').onclick = () => {view.dir *= -1; ls.set('view', view); render()};
$('skip').onchange = start;
$('v-start').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tpl) {open(newList(d.tpl, $('skip').checked)); save()}
  if (d.open) open(lists[d.open]);
  if (d.dup) {const l = norm({...JSON.parse(JSON.stringify(lists[d.dup])), id: uid()}); l.n = (l.n + ' copy').slice(0, 60); l.u = Date.now(); lists[l.id] = l; store(); start()}
  if (d.del) {const gone = lists[d.del]; dialog(`<h2>Delete this tier list?</h2><p id="dn"></p><div class="bar"><button class="pri" id="dy">Delete</button><button data-close>Keep it</button></div>`); $('dn').textContent = `"${gone.n}" can't be brought back.`;
    $('dy').onclick = () => {delete lists[gone.id]; if (L?.id === gone.id) L = null; store(); dlg.close(); start()}}
});
addEventListener('hashchange', route);

async function load() {
  const d = await fetch('cards.json', {cache: 'no-cache'}).then(r => {if (!r.ok) throw Error('HTTP ' + r.status); return r.json()});
  const side = (f, d) => fetch(f, {cache: 'no-cache'}).then(r => r.ok ? r.json() : d).catch(() => d);
  [PICKS, META, CHANGES, PACKS, TIERS, GIVES, CUPS] = await Promise.all([side('picks.json', {}), side('meta.json', null), side('changes.json', []), side('packs.json', {packs: [], decks: []}), side('tiers.json', []), side('giveaways.json', {list: []}), side('tournaments.json', {list: []})]);
  BUILT = d.built; ROWS = d.rows; for (const c of d.cards) {BY[c.i] = c; SHORT[short(c.i)] = c.i} EXTRAS = d.extras || []; for (const c of EXTRAS) BY[c.i] = c;
  CARDS = d.cards.filter(c => !c.hid && c.s); KW = d.kw; fillPacks();
  const no = new Set(['source', 'reqsource', 'power', 'class', 'type', 'title', 'cost', 'health', 'atk', 'rarity', 'count', 'counter', 'name']), names = Object.entries(KW).filter(([k, v]) => v[1] && !no.has(k.toLowerCase())).map(x => x[1][0].replace(/[^\w -]/g, '')).sort((a, b) => b.length - a.length);
  KWRE = new RegExp('\\b(' + names.join('|') + ')\\b', 'g');
  const n = {}; for (const c of CARDS) for (const k of c.cl || []) n[k] = (n[k] || 0) + 1;
  const R = CARDS.filter(c => !isVariant(c));
  TPL = [...'hbuse'].map(t => ({id: 't:' + t, n: PLURAL[t], cards: R.filter(c => c.t === t)}));
  TPL.push({id: 'x', n: 'Exclusives', cards: R.filter(c => c.r === 0)}, {id: 'all', n: 'Every card', cards: R});
  for (const k of Object.keys(n).filter(k => n[k] >= 8 && k !== 'Variant').sort((a, b) => n[b] - n[a])) TPL.push({id: 'c:' + k, n: k, cards: R.filter(c => c.cl?.includes(k))});
  for (const [id, l] of Object.entries(ls.get('lists', {}))) {const v = norm(l); if (v) lists[v.id] = v}
  L = lists[ls.get('cur', '')] || null; if (L) {lists[L.id] = L; filters(); store()}
  $('loadmsg').remove(); loadDecks(); newDot(); route(); tourHello();
}
const boot = () => load().catch(e => {$('loadmsg').textContent = `Couldn't load the cards (${e.message}). Reload the page to try again.`});
