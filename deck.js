// ---------- deck builder: rules ----------
const SIZE = 42, main = c => c.t !== 'h' && c.t !== 'b', costOf = c => c.c ?? 0, bucket = c => Math.min(costOf(c), 7);
const copies = c => main(c) ? c.m || 4 : 1, group = c => c.v && BY[c.v] ? c.v : c.i;      // variants share the base card's copies
const groupMax = c => copies(BY[group(c)] || c), owned = c => coll[c.i] || 0;
const DULST = 'https://dulst.com/api/dulst/52013748/';
let decks = {}, D = null, dhist = [], coll = {}, dopt = {rate: 'ai', own: false, sort: 'cost', ...ls.get('dopt', {})}, lastWiz = null;
const dflt = {q: '', t: '', c: '', m: ''};
const listOf = cards => Object.entries(cards).map(([i, n]) => ({c: BY[i], n}));
const sum = l => l.reduce((s, x) => s + x.n, 0);
const inGroup = (cards, c) => sum(listOf(cards).filter(x => group(x.c) === group(c)));
const deckSort = l => l.sort((a, b) => 'hbuse'.indexOf(a.c.t) - 'hbuse'.indexOf(b.c.t) || costOf(a.c) - costOf(b.c) || a.c.n.localeCompare(b.c.n));
function normDeck(o) {       // saved, shared or pasted data: keep only what is valid
  if (!o || typeof o.cards !== 'object' || !o.cards) return null;
  const cards = {};
  for (const [i, n] of Object.entries(o.cards)) {
    const c = BY[i]; if (!c || c.hid || !c.s || !(+n > 0) || !main(c) && listOf(cards).some(x => x.c.t === c.t)) continue;
    const k = Math.min(Math.floor(+n), groupMax(c) - inGroup(cards, c)); if (k > 0) cards[i] = k;
  }
  return {id: /^[a-z0-9]{4,24}$/.test(o.id ?? '') ? o.id : uid(), n: String(o.n || 'My deck').slice(0, 60), u: +o.u || Date.now(), cards};
}
const blank = () => ({id: uid(), n: 'New deck', u: Date.now(), cards: {}});
function loadDecks() {
  for (const d of Object.values(ls.get('decks', {}))) {const v = normDeck(d); if (v) decks[v.id] = v}
  for (const [i, n] of Object.entries(ls.get('coll', {}))) if (BY[i] && n > 0) coll[i] = +n;
  D = decks[ls.get('deck', '')] || blank();
}
function saveDeck() {D.u = Date.now(); decks[D.id] = D; ls.set('deck', D.id); if (!ls.set('decks', decks)) toast("Can't save in this browser. Use Share to keep a link.")}
function openDeck(d) {D = d; dhist = []; if (sum(listOf(d.cards))) saveDeck(); go('deck')}
function deckEdit(fn) {const b = JSON.stringify(D.cards); fn(); if (JSON.stringify(D.cards) === b) return; dhist.push(b); if (dhist.length > 100) dhist.shift(); saveDeck(); deckDraw()}
function deckUndo() {if (!dhist.length) return toast('Nothing to undo'); D.cards = JSON.parse(dhist.pop()); saveDeck(); deckDraw()}
function whyNot(c) {
  if (!main(c)) return '';      // a champion or soul replaces the current one
  if (inGroup(D.cards, c) >= groupMax(c)) return `Max ${groupMax(c)} cop${groupMax(c) > 1 ? 'ies' : 'y'}${c.v ? ', shared with its other versions' : ''}`;
  if (sum(listOf(D.cards)) >= SIZE) return 'The deck is full (42 cards)';
  return dopt.own && (D.cards[c.i] || 0) >= owned(c) ? `You own ${owned(c)}` : '';
}
function addCard(c) {
  const no = whyNot(c); if (no) return toast(no);
  deckEdit(() => {if (!main(c)) for (const x of listOf(D.cards)) if (x.c.t === c.t) delete D.cards[x.c.i]; D.cards[c.i] = (D.cards[c.i] || 0) + 1});
  if ($('v-deck').hidden) toast(`${c.n} added to ${D.n}`);
}
const cut = (i, n = 1) => deckEdit(() => {if ((D.cards[i] -= n) <= 0) delete D.cards[i]});
const popDeck = c => !$('v-deck').hidden && !c.hid ? `<div class="bar place"><button class="pri" data-dadd="${c.i}">Add to deck</button><span class="mute small">${D.cards[c.i] || 0} in the deck, max ${groupMax(c)}</span></div>` : '';

// ---------- synergy, read from each card's effect code (g: what it gives, k: what it rewards) ----------
const LEGACY = {'legacy:sac': 'destroys your own units, which sets off Legacy', 'legacy:back': 'brings units back, so Legacy can go off again', 'legacy:twice': 'makes Legacy go off twice'};
const prop = (c, k) => c.p?.find(p => p[0] === k)?.[1], rankOf = c => +(prop(c, 'rank') || 0);
const supply = l => l.reduce((s, x) => s + (x.c.sr || 0) * (x.c.sr0 ? 1 : x.n / 2), 0);       // Shadow Realm cards to expect: about half of a deck gets drawn
const gladOk = l => l.every(x => x.n === 1) && l.filter(x => prop(x.c, 'gladiator')).length <= 2;
const works = (c, l) => (rankOf(c) ? Math.min(1, supply(l) / rankOf(c)) : 1) * (prop(c, 'gladiator') && !gladOk(l) ? .3 : 1);       // 1: playable in this deck, 0: stuck in hand
const MECH = {rank: 'cards in your Shadow Realm', sac: 'your units dying', wide: 'summoning and board buffs', draw: 'card draw', heal: 'healing', damage: 'damage', 'type:spell': 'spells', 'type:equip': 'equips', control: 'silence'};
const GENERIC = new Set(['Variant', 'Event', 'Godly', 'Book 1', 'Book 2', 'Deck Preset']);
const realCls = c => (c.cl || []).filter(k => !GENERIC.has(k));
const pairs = new Map();
function pair(a, b) {
  const key = a.i < b.i ? a.i + b.i : b.i + a.i; let p = pairs.get(key); if (p) return p;
  p = {s: 0, why: []};
  for (const k of realCls(a)) if (b.cl?.includes(k)) p.s++;
  for (const [x, y] of [[a, b], [b, a]]) for (const k of x.k || []) {
    if (k.startsWith('class:') && y.cl?.includes(k.slice(6))) {p.s += 3; p.why.push([x, `rewards ${k.slice(6)} cards`])}
    else if (k.startsWith('name:') && (k.slice(5) === y.i || k.slice(5) === y.v)) {p.s += 6; p.why.push([x, `names ${y.n}`])}
    else if (LEGACY[k]) {if (y.g?.includes('legacy')) {p.s += 3; p.why.push([x, LEGACY[k]])}}
    else if (k === 'rank') {if (y.sr) {p.s += 3; p.why.push([x, rankOf(x) ? `has Rank ${rankOf(x)}, so it needs cards in your Shadow Realm` : 'uses cards in your Shadow Realm'])}}
    else if (MECH[k] && y.g?.includes(k)) {p.s += 2; p.why.push([x, `rewards ${MECH[k]}`])}
  }
  pairs.set(key, p); return p;
}
function why(c, l) {       // one short reason this card suits the deck
  const n = {}; for (const x of l) if (x.c !== c) for (const [who, w] of pair(c, x.c).why) {const k = who === c ? 'It ' + w : `${who.n} ${w}`; n[k] = (n[k] || 0) + x.n}
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0], cls = realCls(c).find(k => l.filter(x => x.c !== c && x.c.cl?.includes(k)).length > 3);
  return best ? best[0] : cls ? `One of your ${cls} cards` : 'A strong card by itself';
}

// ---------- ratings and deck score ----------
let RATE = new Map();
const rateOf = c => RATE.get(c.i) ?? .5;       // 1 is the top tier, 0 the bottom, unrated sits in the middle
function loadRates() {
  const m = new Map(), put = t => t.forEach((a, k) => a.forEach(i => m.set(i, t.length > 1 ? 1 - k / (t.length - 1) : .5)));
  Object.values(PICKS).forEach(put);
  if (dopt.rate === 'mine') Object.values(lists).sort((a, b) => a.u - b.u).forEach(l => put(l.tiers.map(t => t.cards)));
  for (const c of CARDS) if (!m.has(c.i) && m.has(c.v)) m.set(c.i, m.get(c.v));
  RATE = m;
}
const STYLE = {aggro: {n: 'Aggro', curve: [3, 8, 9, 7, 5, 3, 2, 1], spells: .25, stat: 1.4}, mid: {n: 'Midrange', curve: [1, 5, 7, 7, 6, 5, 4, 3], spells: .3, stat: 1}, control: {n: 'Control', curve: [1, 4, 5, 6, 5, 6, 5, 6], spells: .4, stat: .7}};
for (const s of Object.values(STYLE)) {const t = s.curve.reduce((a, b) => a + b); s.share = s.curve.map(v => v / t)}
const curveOf = l => l.reduce((a, x) => (main(x.c) && (a[bucket(x.c)] += x.n), a), Array(8).fill(0));
const SYN_MAX = 3;       // average pull towards the rest of the deck that counts as full synergy
const pull = (c, l, N) => Math.min(1, l.reduce((s, x) => s + (x.c === c ? 0 : x.n * pair(c, x.c).s), 0) / N / SYN_MAX);
function score(cards) {
  const all = listOf(cards), l = all.filter(x => main(x.c)), N = sum(l); if (N < 10) return null;
  const power = all.reduce((s, x) => s + x.n * rateOf(x.c) * works(x.c, all), 0) / sum(all), syn = l.reduce((s, x) => s + x.n * pull(x.c, all, N), 0) / N, cv = curveOf(l);
  const [style, curve] = Object.entries(STYLE).map(([k, s]) => [k, 1 - s.share.reduce((d, v, i) => d + Math.abs(v - cv[i] / N), 0) / 2]).sort((a, b) => b[1] - a[1])[0];
  return {total: 100 * (.5 * power + .3 * syn + .2 * curve), power, syn, curve, style};
}
function ideas() {       // cards to add while there is room, then swaps that raise the score
  const all = listOf(D.cards), l = all.filter(x => main(x.c)), N = Math.max(1, sum(l)), full = sum(all) >= SIZE, cv = curveOf(l), want = STYLE[score(D.cards)?.style || 'mid'].share;
  const val = c => .5 * rateOf(c) * works(c, all) + .3 * pull(c, all, N), free = (cards, c) => Math.min(groupMax(c) - inGroup(cards, c), dopt.own ? owned(c) - (cards[c.i] || 0) : 4);
  const pool = CARDS.filter(c => main(c) && !c.rs && !D.cards[c.i] && free(D.cards, c) > 0).map(c => ({c, v: val(c)})).sort((a, b) => b.v - a.v);
  if (!full) return pool.slice(0, 60).map(x => ({add: x.c, v: x.v + (want[bucket(x.c)] - cv[bucket(x.c)] / N)})).sort((a, b) => b.v - a.v).slice(0, 8);
  const now = score(D.cards).total, out = [], used = new Set();
  for (const x of l.map(x => ({...x, v: val(x.c)})).sort((a, b) => a.v - b.v).slice(0, 8)) {
    let best = null;
    for (const p of pool.filter(p => !used.has(p.c) && Math.abs(bucket(p.c) - bucket(x.c)) <= 1 && group(p.c) !== group(x.c)).slice(0, 12)) {
      const cards = {...D.cards}, k = Math.min(x.n, free(cards, p.c)); if ((cards[x.c.i] -= k) <= 0) delete cards[x.c.i]; cards[p.c.i] = k;
      const gain = score(cards).total - now; if (gain > (best?.gain || .4)) best = {out: x.c, add: p.c, n: k, gain};
    }
    if (best) {out.push(best); used.add(best.add)}
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, 5);
}

// ---------- wizard ----------
const classSizes = pool => {const s = {}; for (const c of pool) if (main(c)) for (const k of realCls(c)) s[k] = (s[k] || 0) + 1; return s};
const any = a => a[Math.floor(Math.random() * a.length)];
function generate({tribe, champ, style, keep = {}}) {       // keep: cards that must stay
  style ||= any(Object.keys(STYLE)); const S = STYLE[style], pool = CARDS.filter(c => !c.rs && (!dopt.own || owned(c))), sizes = classSizes(pool), tribeW = tribe ? 10 : 4;
  const kept = listOf(keep), picked = new Map(kept.filter(x => main(x.c)).map(x => [x.c, x.n])), used = {}, r = c => rateOf(c) - .5;
  champ ||= kept.find(x => x.c.t === 'h')?.c; let soul = kept.find(x => x.c.t === 'b')?.c;
  for (const [c, n] of picked) used[group(c)] = (used[group(c)] || 0) + n;
  const room = c => Math.min(groupMax(c), dopt.own ? owned(c) : 4) - (used[group(c)] || 0), avg = (c, l) => l.length ? l.reduce((s, d) => s + (d === c ? 0 : pair(c, d).s), 0) / l.length : 0;
  if (!champ) {
    const all = pool.filter(c => c.t === 'h'), fit = all.filter(c => c.cl?.includes(tribe)), near = picked.size ? [...picked.keys()] : pool.filter(c => tribe && main(c) && c.cl?.includes(tribe));
    champ = (tribe && fit.length ? fit : all).map(c => ({c, s: avg(c, near) * 4 + (tribe ? 0 : realCls(c).reduce((s, k) => s + (sizes[k] || 0), 0) / 20) + r(c) * 3 + Math.random() * 3})).sort((a, b) => b.s - a.s)[0]?.c;
  }
  if (!tribe) tribe = champ && realCls(champ).filter(k => sizes[k] >= 8).sort((a, b) => sizes[b] - sizes[a])[0] || any(Object.keys(sizes).filter(k => sizes[k] >= 10)) || '';
  const anchor = () => champ && (!tribe || champ.cl?.includes(tribe)) ? [...picked.keys(), champ] : [...picked.keys()];      // an off-class champion would drag the deck to its own class
  const cv = curveOf([...picked].map(([c, n]) => ({c, n}))), target = S.share.map(v => v * 40), cands = pool.filter(main);
  let count = cv.reduce((a, b) => a + b), other = 0; for (const [c, n] of picked) if (c.t !== 'u') other += n;
  const body = c => c.t === 'u' && costOf(c) > 0 ? Math.min(2, ((c.a || 0) + (c.h || 0)) / (2 * costOf(c) + 1)) : .8;
  while (count < 40) {
    const l = anchor(), now = [...[...picked].map(([c, n]) => ({c, n})), ...[champ, soul].filter(Boolean).map(c => ({c, n: 1}))]; let best = null, bs = -1e9;
    for (const c of cands) {
      if (picked.has(c) || room(c) <= 0) continue; const b = bucket(c);
      let s = (tribe && c.cl?.includes(tribe) ? tribeW : 0) + avg(c, l) * 2.5 + (target[b] - cv[b]) / Math.max(1, target[b]) * 3 + body(c) * S.stat + r(c) * 8 - (rankOf(c) || prop(c, 'gladiator') ? 14 * (1 - works(c, now)) : 0) + Math.random() * 1.5;
      if (c.t !== 'u') {const q = other / Math.max(1, count); if (q > S.spells) s -= 2; else if (count > 8 && q < S.spells / 2) s += tribeW} if (c.k?.includes('class:' + tribe)) s += 2;
      if (s > bs) {bs = s; best = c}
    }
    if (!best) break;
    const n = Math.min(costOf(best) >= 7 ? 2 : bs > 9 ? 4 : bs > 5 ? 3 : 2, room(best), 40 - count);
    picked.set(best, n); used[group(best)] = (used[group(best)] || 0) + n; count += n; cv[bucket(best)] += n; if (best.t !== 'u') other += n;
  }
  for (const [c, n] of picked) {const k = Math.min(room(c), 40 - count); if (k > 0) {picked.set(c, n + k); used[group(c)] += k; count += k}}      // small pools: more copies
  soul ||= pool.filter(c => c.t === 'b').map(c => ({c, s: avg(c, anchor()) + (c.cl?.includes(tribe) ? 6 : 0) + r(c) * 4 + Math.random()})).sort((a, b) => b.s - a.s)[0]?.c;
  const cards = {}; for (const c of [champ, soul]) if (c) cards[c.i] = 1; for (const [c, n] of picked) cards[c.i] = n;
  return {cards, n: `${tribe || 'Mixed'} ${S.n}`};
}
function build(o) {       // the best of a few tries
  const g = [1, 2, 3, 4, 5, 6].map(() => generate(o)).map(g => [score(g.cards)?.total || 0, g]).sort((a, b) => b[0] - a[0])[0][1]; lastWiz = {o, id: D.id}; return g}
const rateSel = `<label class="fld">Card ratings from<select id="w-r"><option value="ai">AI Analysis</option><option value="mine">My tier lists, then AI Analysis for the rest</option></select></label>`;
const setRate = v => {dopt.rate = v; ls.set('dopt', dopt); loadRates()};
function wizard() {
  const sz = classSizes(CARDS), o = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  dialog(`<h2>Deck wizard</h2><p class="mute">Builds a full deck of cards that work together. Anything left on "Surprise me" is picked for you.</p>
    <label class="fld">Class<select id="w-c">${o('', 'Surprise me')}${Object.keys(sz).filter(k => sz[k] >= 8).sort().map(k => o(k, `${k} (${sz[k]} cards)`)).join('')}</select></label>
    <label class="fld">Champion<select id="w-h">${o('', 'Surprise me')}${CARDS.filter(c => c.t === 'h' && (!dopt.own || owned(c))).sort((a, b) => a.n.localeCompare(b.n)).map(c => o(c.i, c.n)).join('')}</select></label>
    <label class="fld">Playstyle<select id="w-s">${o('', 'Surprise me')}${Object.entries(STYLE).map(([k, s]) => o(k, s.n)).join('')}</select></label>${rateSel}
    ${dopt.own ? '<p class="mute small" style="margin-top:10px">Using only cards you own.</p>' : ''}<div class="bar"><button class="pri" id="w-go">Build deck</button><button data-close>Cancel</button></div>`);
  $('w-r').value = dopt.rate; $('w-r').onchange = e => setRate(e.target.value);
  $('w-go').onclick = () => {
    const opt = {tribe: $('w-c').value, champ: BY[$('w-h').value], style: $('w-s').value}; if (sum(listOf(D.cards))) D = blank();      // the deck you had stays saved
    const g = build(opt); dlg.close(); D.n = g.n; dhist = []; D.cards = g.cards; saveDeck(); deckDraw();
    const n = sum(listOf(g.cards)); if (n < SIZE) toast(`Only ${n} cards fit those choices`);
  };
}

// ---------- drawing ----------
const curveBars = cv => {const m = Math.max(1, ...cv); return `<div class="curve">${cv.map((v, k) => `<div title="${v} card${v === 1 ? '' : 's'} at ${k === 7 ? '7 or more' : k} mana">${v || ''}<i style="height:${v / m * 54}px"></i><span>${k === 7 ? '7+' : k}</span></div>`).join('')}</div>`};
function deckView() {
  loadRates(); const o = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  if (!$('dt').options.length) {
    $('dt').innerHTML = o('', 'All types') + [...'hbuse'].map(t => o(t, PLURAL[t])).join(''); $('dc').innerHTML = o('', 'All classes') + [...new Set(CARDS.flatMap(c => c.cl || []))].sort().map(k => o(k, k)).join('');
    $('dm').innerHTML = o('', 'Any cost') + [0, 1, 2, 3, 4, 5, 6, 7].map(m => o(m, m === 7 ? '7+ mana' : m + ' mana')).join(''); $('ds').value = dopt.sort;
  }
  deckDraw();
}
function poolDraw() {
  hideHov(); $('ownbox').hidden = !Object.keys(coll).length; if ($('ownbox').hidden) dopt.own = false; $('down').checked = dopt.own;
  const q = dflt.q.toLowerCase(), all = listOf(D.cards), N = Math.max(1, sum(all));
  const l = CARDS.filter(c => (!dflt.t || c.t === dflt.t) && (!dflt.c || c.cl?.includes(dflt.c)) && (dflt.m === '' || hasCost(c) && bucket(c) === +dflt.m) && (!dopt.own || owned(c)) && (!q || textOf(c).includes(q)));
  const f = {cost: c => hasCost(c) ? c.c : -1, fit: c => -(.5 * rateOf(c) * works(c, all) + .3 * pull(c, all, N)), rate: c => -rateOf(c), atk: c => -(c.a ?? -1), hp: c => -(c.h ?? -1), name: () => 0}[dopt.sort], v = new Map(l.map(c => [c, f(c)]));
  l.sort((a, b) => v.get(a) - v.get(b) || a.n.localeCompare(b.n)); $('dph').textContent = `${l.length} cards`;
  $('dpool').innerHTML = l.map(c => tile(c, D.cards[c.i] ? `<span class="ct">${D.cards[c.i]}</span>` : '').replace('class="t', main(c) && inGroup(D.cards, c) >= groupMax(c) ? 'class="t max' : 'class="t')).join('') || '<p class="mute">No cards match.</p>';
}
function deckDraw() {
  if ($('v-deck').hidden) return; poolDraw();
  const l = deckSort(listOf(D.cards)), n = sum(l), s = score(D.cards), cv = curveOf(l), need = [n < SIZE && `${SIZE - n} more card${SIZE - n > 1 ? 's' : ''} to add`, !l.some(x => x.c.t === 'h') && 'no champion yet', dopt.own && l.some(x => x.n > owned(x.c)) && "uses cards you don't own"].filter(Boolean).join(', ');
  const at = $('deck').scrollTop, bar = (t, v) => `<span class="mb">${t}<i><i style="width:${v * 100}%"></i></i></span>`;
  $('deck').innerHTML = `<div class="top"><input type="text" id="dn2" maxlength="60" aria-label="Deck name"><span class="num">${n}/${SIZE}</span></div>
    <div class="acts"><button class="pri" data-d="wizard">Deck wizard</button><button data-d="ideas" ${n ? '' : 'disabled'}>${n < SIZE ? 'Suggest cards' : 'Suggest swaps'}</button><button data-d="decks">My decks</button><button data-d="more">More</button></div>
    ${lastWiz?.id === D.id || n && n < SIZE ? `<div class="bar" style="margin-bottom:10px">${lastWiz?.id === D.id ? '<button data-d="reroll">Try another version</button>' : ''}${n && n < SIZE ? '<button data-d="fill">Fill the rest for me</button>' : ''}</div>` : ''}
    ${s ? `<div class="score"><b>${Math.round(s.total)}<small>out of 100</small></b><div>${bar('Cards', s.power)}${bar('Synergy', s.syn)}${bar('Curve', s.curve)}</div></div>` : ''}
    ${reportLine(n)}<p class="small mute" style="margin-top:8px">${need ? need[0].toUpperCase() + need.slice(1) + '.' : `Ready to play. The curve looks like ${STYLE[s.style].n}.`}</p>
    ${[...'hbuse'].map(t => {const g = l.filter(x => x.c.t === t); return g.length ? `<h3>${main(g[0].c) ? `${PLURAL[t]} (${sum(g)})` : TYPE[t]}</h3>${g.map(x => `<div class="dr" data-hov="${x.c.i}"><span class="co">${hasCost(x.c) ? x.c.c : ''}</span>${art(x.c)}<span class="nm2">${esc(x.c.n)}</span><b>${main(x.c) ? x.n : ''}</b><span class="pm"><button data-cut="${x.c.i}" aria-label="Remove one ${esc(x.c.n)}">−</button>${main(x.c) ? `<button data-plus="${x.c.i}" aria-label="Add one ${esc(x.c.n)}">+</button>` : ''}</span></div>`).join('')}` : ''}).join('')}
    ${n ? `<h3>Mana curve</h3>${curveBars(cv)}` : '<p class="mute" style="margin-top:14px">Click cards to add them, or let the wizard build a deck for you.</p>'}`;
  $('dn2').value = D.n; $('deck').scrollTop = at; reportDraw();
}
function showIdeas() {
  const l = listOf(D.cards), r = ideas(), full = sum(l) >= SIZE;
  dialog(`<h2>${full ? 'Suggested swaps' : 'Suggested cards'}</h2><p class="mute">${full ? 'Each swap keeps about the same cost and raises the deck score.' : 'Highly rated cards that fit what you already have.'}</p>
    ${r.map((x, k) => full ? `<div class="idea sw2"><span data-hov="${x.out.i}">${art(x.out)}</span><span data-hov="${x.add.i}">${art(x.add)}</span><span class="small">Out: <b>${x.n} ${esc(x.out.n)}</b><br>In: <b>${x.n} ${esc(x.add.n)}</b><br><span class="mute">${esc(why(x.add, l))}</span></span><button class="pri" data-k="${k}">Swap, +${x.gain.toFixed(1)}</button></div>`
      : `<div class="idea"><span data-hov="${x.add.i}">${art(x.add)}</span><span class="small"><b>${esc(x.add.n)}</b>, ${costOf(x.add)} mana<br><span class="mute">${esc(why(x.add, l))}</span></span><button class="pri" data-k="${k}">Add</button></div>`).join('') || '<p style="margin-top:10px">No swap would raise the score by much. This deck is in good shape.</p>'}
    ${rateSel}<div class="bar"><button data-close>Done</button></div>`);
  $('w-r').value = dopt.rate; $('w-r').onchange = e => {setRate(e.target.value); deckDraw(); showIdeas()};
  dlg.onclick = e => {const x = r[e.target.closest('[data-k]')?.dataset.k]; if (!x) return; full ? deckEdit(() => {if ((D.cards[x.out.i] -= x.n) <= 0) delete D.cards[x.out.i]; D.cards[x.add.i] = (D.cards[x.add.i] || 0) + x.n}) : addCard(x.add); showIdeas()};
}
function myDecks() {
  const a = Object.values(decks).sort((x, y) => y.u - x.u);
  dialog(`<h2>My decks</h2>${a.map(d => `<div class="idea dk">${art(listOf(d.cards).find(x => x.c.t === 'h')?.c || listOf(d.cards)[0]?.c)}<span><b>${esc(d.n)}</b><br><span class="mute small">${sum(listOf(d.cards))}/${SIZE} cards${d.id === D.id ? ', open now' : ''}</span></span><span class="bar"><button class="pri" data-o="${d.id}">Open</button><button data-dup="${d.id}">Copy</button><button data-x2="${d.id}">Delete</button></span></div>`).join('') || '<p class="mute">Decks save by themselves as you build them.</p>'}<div class="bar"><button data-new>New deck</button><button data-close>Close</button></div>`);
  let sure = '';
  dlg.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('new' in d) {dlg.close(); openDeck(blank()); deckDraw()} if (d.o) {dlg.close(); openDeck(decks[d.o])}
    if (d.dup) {const s = decks[d.dup], c = {...s, id: uid(), n: (s.n + ' copy').slice(0, 60), u: Date.now(), cards: {...s.cards}}; decks[c.id] = c; if (!ls.set('decks', decks)) toast("Can't save in this browser. Use Share to keep a link."); myDecks()}
    if (d.x2) {if (sure !== d.x2) {sure = d.x2; b.textContent = 'Really delete?'; return} delete decks[d.x2]; ls.set('decks', decks); if (D.id === d.x2) {D = blank(); dhist = []; deckDraw()} myDecks()}
  };
}
function testHand(p, k = 4) {
  p ||= listOf(D.cards).filter(x => main(x.c)).flatMap(x => Array(x.n).fill(x.c)).map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  dialog(`<h2>Test hand</h2><p class="mute">${Math.min(k, p.length)} of ${p.length} cards drawn</p><div class="hand">${p.slice(0, k).map(c => tile(c)).join('')}</div><div class="bar"><button class="pri" data-h="1" ${k < p.length ? '' : 'disabled'}>Draw a card</button><button data-h="0">New hand</button><button data-close>Close</button></div>`, 1);
  dlg.onclick = e => {const h = e.target.closest('[data-h]')?.dataset.h; if (h) h === '1' ? testHand(p, k + 1) : testHand()};
}
const deckText = () => deckSort(listOf(D.cards)).map(x => `${x.n}x ${x.c.n}`).join('\n');
function deckMore() {
  const n = sum(listOf(D.cards)), off = n ? '' : 'disabled';
  dialog(`<h2>More</h2><div class="bar"><button class="pri" data-m="share" ${off}>Share link</button><button data-m="text" ${off}>Copy as text</button></div>
    <div class="bar"><button data-m="import">Import from Dulst</button><button data-m="export" ${off}>Export to Dulst</button></div>
    <div class="bar"><button data-m="hand" ${off}>Test hand</button><button data-m="why" ${off}>Why these cards?</button></div>
    <div class="bar"><button data-m="undo" ${dhist.length ? '' : 'disabled'}>Undo</button><button data-m="clear" ${off}>Empty the deck</button></div>${rateSel}<div class="bar"><button data-close>Done</button></div>`);
  $('w-r').value = dopt.rate; $('w-r').onchange = e => {setRate(e.target.value); deckDraw()};
  dlg.onclick = e => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return; dlg.close();
    ({share: () => shareDialog('deck', D.n, x => deckCode(D, x)), text: () => copyText(deckText(), 'Deck list'), import: importDialog, export: exportDialog, hand: () => testHand(), undo: deckUndo, clear: () => {deckEdit(() => {D.cards = {}}); toast('Deck emptied. Undo brings it back.')},
      why: () => {const l = deckSort(listOf(D.cards)); dialog(`<h2>Why these cards?</h2>${l.map(x => `<div class="idea" style="grid-template-columns:56px minmax(0,1fr)"><span data-hov="${x.c.i}">${art(x.c)}</span><span class="small"><b>${esc(x.c.n)}</b><br><span class="mute">${esc(why(x.c, l))}</span></span></div>`).join('')}<div class="bar"><button data-close>Close</button></div>`)}})[m]();
  };
}

// ---------- import. Dulst blocks other sites from reading it, so the player copies the page across ----------
function readImport(s) {       // returns {decks: [...]} or {owned: {...}}
  const r = readCode(s); if (r?.locked) return {decks: [], locked: true}; if (r?.deck) return {decks: [{...r.deck, id: uid()}]};
  let j; try {j = JSON.parse(s)} catch {}
  if (j) {
    const a = [j].flat().filter(d => d && d.cards && typeof d.cards === 'object');
    if (a[0]?.ntype === 'library') {const o = {}; for (const [i, n] of Object.entries(a[0].cards)) if (BY[i] && !BY[i].hid && +n > 0) o[i] = +n; return {owned: o}}
    return {decks: a.map(d => normDeck({n: d.title, cards: d.cards})).filter(d => d && sum(listOf(d.cards)))};
  }
  const by = new Map(CARDS.map(c => [c.n.toLowerCase(), c])), cards = {};
  for (const line of s.split('\n')) {const m = /^\s*(\d+)\s*x?\s+(.+?)\s*$/i.exec(line), c = m && by.get(m[2].toLowerCase()); if (c) cards[c.i] = +m[1]}
  const d = normDeck({n: 'Imported deck', cards}); return {decks: sum(listOf(d.cards)) ? [d] : []};
}
async function readDulst(name, hub) {       // a bookmark button: runs on dulst.com, so it can't use anything else from this site
  if (!/(^|\.)dulst\.com$/.test(location.hostname)) return alert('Click this while you are on dulst.com');
  const me = name || (/^anon$/i.test(window.user || 'anon') ? prompt('Your Dulst username') : window.user); if (!me) return;
  try {
    const get = async p => {const r = await fetch('/api/dulst/52013748/' + p + '/' + encodeURIComponent(me)); if (!r.ok) throw Error('Dulst answered ' + r.status); return r.json()};
    const [d, l] = await Promise.all([get('deck'), get('cardlibrary')]), own = Object.entries((l && l.cards) || {}).map(([i, n]) => [i, Math.min(n, 4)]);
    if (!own.length && !(d && d.length)) return alert('No cards or decks found for ' + me + '. Check the spelling, and that your cards are not private.');
    const data = {u: me, o: own, d: (Array.isArray(d) ? d : []).map(x => ({i: String(x.nid), n: x.title, c: x.cards}))};
    location.href = hub + '#i=' + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  } catch (e) {alert('That did not work: ' + e.message)}
}
const syncLink = () => 'javascript:' + encodeURIComponent(`void (${readDulst})(${JSON.stringify(ls.get('user', ''))}, ${JSON.stringify(site())})`);
const cardKey = cards => Object.entries(cards).sort().join();
function syncDialog(raw) {       // ask first, because anyone could send a link like this
  let x; try {x = JSON.parse(decodeURIComponent(escape(atob(raw))))} catch {return toast("That didn't come through. Try the sync button again.")}
  const own = {}; for (const e of Array.isArray(x?.o) ? x.o : []) if (Array.isArray(e) && BY[e[0]] && !BY[e[0]].hid && +e[1] > 0) own[e[0]] = +e[1];
  const ds = (Array.isArray(x?.d) ? x.d : []).filter(d => /^\d{4,20}$/.test(d?.i)).map(d => normDeck({id: 'du' + d.i, n: d.n, cards: d.c})).filter(d => d && sum(listOf(d.cards))), n = Object.keys(own).length;
  dialog(`<h2>Sync from Dulst</h2><p>Found <b>${n} cards</b> and <b>${ds.length} deck${ds.length === 1 ? '' : 's'}</b> for <b>${esc(String(x?.u || 'someone').slice(0, 40))}</b>.</p><p class="mute small" style="margin-top:8px">This replaces the list of cards you own. Decks you've changed here are kept as they are.</p><div class="bar"><button class="pri" id="sg">Import</button><button data-close>Cancel</button></div>`);
  $('sg').onclick = () => {
    const last = ls.get('dsync', {}), first = !Object.keys(coll).length; let add = 0, kept = 0;       // last: each deck as it was at the last sync
    for (const d of ds) {
      const k = cardKey(d.cards), here = decks[d.id], was = last[d.id]; last[d.id] = k;
      if (!here) {if (was !== k) {decks[d.id] = d; add++}}       // deleted here and unchanged on Dulst: stays deleted
      else if (cardKey(here.cards) === was) {if (was !== k) add++; here.cards = d.cards; here.n = d.n} else if (cardKey(here.cards) !== k) {kept++; last[d.id] = was}
    }
    if (n) {coll = own; ls.set('coll', coll); if (first) {dopt.own = true; ls.set('dopt', dopt)}}
    ls.set('user', String(x.u || '').slice(0, 40)); ls.set('decks', decks); ls.set('dsync', last); dlg.close(); D = decks[D.id] || D; dhist = []; deckDraw(); myDecks();
    toast(`${add} deck${add === 1 ? '' : 's'} added or updated${kept ? `, ${kept} kept with your changes` : ''}`);
  };
}
function importDialog() {
  dialog(`<h2>Import from Dulst</h2><label class="fld">1. Your Dulst username<input type="text" id="iu" maxlength="40" autocomplete="off" spellcheck="false"></label>
    <p style="margin-top:14px">2. Drag this button up to your bookmarks bar. You only do this once.</p><div class="bar" style="margin-top:6px"><a class="btn pri" id="ib" draggable="true">Sync RCG</a><span class="mute small">Can't see the bar? Press ${/Mac/.test(navigator.platform) ? 'Cmd' : 'Ctrl'} + Shift + B</span></div>
    <p style="margin-top:14px">3. <a href="https://dulst.com/randomcg" target="_blank" rel="noopener" style="color:var(--acc)">Open Dulst</a> and click <b>Sync RCG</b> in your bookmarks. It brings you back here with your decks and the cards you own.</p><p class="mute small" style="margin-top:6px">Click it again any time to update. It only reads, and never changes your Dulst account.</p>
    <details style="margin-top:14px"><summary style="cursor:pointer">On a phone, or have a deck link or card list?</summary><p style="margin-top:8px">Open one of these, select everything on the page and copy it.</p><div class="bar" style="margin-top:6px"><a class="btn" target="_blank" rel="noopener" data-l="deck/">My decks</a><a class="btn" target="_blank" rel="noopener" data-l="cardlibrary/">Cards I own</a></div>
    <label class="fld">Paste it here<textarea id="it" spellcheck="false"></textarea></label><p class="mute small">A deck link from this site or a list like "3x Card name" works here too.</p><div class="bar"><button class="pri" id="ig">Import</button></div></details><div class="bar"><button data-close>Done</button></div>`);
  $('iu').value = ls.get('user', '');
  const links = () => {const u = $('iu').value.trim(); ls.set('user', u); $('ib').href = syncLink(); for (const a of dlg.querySelectorAll('[data-l]')) u ? a.href = DULST + a.dataset.l + encodeURIComponent(u) : a.removeAttribute('href')};
  links(); $('iu').oninput = links;
  $('ib').onclick = e => {e.preventDefault(); $('ib').nextElementSibling.textContent = 'Drag it to your bookmarks bar, then click it on Dulst'};
  for (const a of dlg.querySelectorAll('[data-l]')) a.onclick = () => {if (!a.href) {$('iu').focus(); toast('Type your Dulst username first')}};
  $('ig').onclick = () => {
    const r = readImport($('it').value.trim());
    if (r.owned) {coll = r.owned; ls.set('coll', coll); dopt.own = true; ls.set('dopt', dopt); dlg.close(); deckDraw(); if (!$('v-packs').hidden) packsView(); return toast(`${Object.keys(coll).filter(i => BY[i].s).length} cards you own imported`)}
    if (r.locked) return toast('The owner turned off copying for this deck');
    if (!r.decks.length) return toast('No deck found in that. Check that you copied the whole page.');
    const take = d => {dlg.close(); openDeck(d); toast(`${d.n} imported`)}; if (r.decks.length === 1) return take(r.decks[0]);
    dialog(`<h2>Pick a deck</h2>${r.decks.map((d, k) => `<div class="idea">${art(listOf(d.cards).find(x => x.c.t === 'h')?.c || listOf(d.cards)[0].c)}<span><b>${esc(d.n)}</b><br><span class="mute small">${sum(listOf(d.cards))}/${SIZE} cards</span></span><button class="pri" data-k="${k}">Import</button></div>`).join('')}<div class="bar"><button data-close>Cancel</button></div>`);
    dlg.onclick = e => {const d = r.decks[e.target.closest('[data-k]')?.dataset.k]; if (d) take(d)};
  };
}

// ---------- export: a script the player pastes into Dulst's own console, where they are logged in ----------
async function sendToDulst(deck) {       // runs on dulst.com, so it can't use anything else from this site
  if (!/(^|\.)dulst\.com$/.test(location.hostname)) return alert('Paste this in the console on dulst.com');
  const me = window.user; if (!me || me.toLowerCase() === 'anon') return alert('Log in to Dulst first, then paste this again');
  const url = '/api/dulst/52013748/deck/', send = async (method, id, body) => {
    const r = await fetch(url + id, {method, credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    if (!r.ok) throw Error('Dulst answered ' + r.status); return r.json().catch(() => ({}));
  };
  let made;
  try {       // the same two steps as Dulst's own page: make an empty deck, then save its cards
    made = await send('POST', 'undefined', {title: deck.title, ntype: 'deck', gameID: '52013748', user: me});
    if (!made.nid) throw Error('Dulst did not make a deck');
    await send('PUT', made.nid, {...made, title: deck.title, cards: deck.cards});
    const saved = (await (await fetch(url + encodeURIComponent(me))).json()).find(d => String(d.nid) === String(made.nid));
    if (JSON.stringify(Object.entries(saved?.cards || {}).sort()) !== JSON.stringify(Object.entries(deck.cards).sort())) throw Error('the saved cards do not match');
    alert('"' + deck.title + '" is now in your Dulst decks'); location.href = '/randomcg/' + encodeURIComponent(me) + '/decks/' + made.nid + '/deck';
  } catch (e) {alert('That did not work: ' + e.message + (made?.nid ? '. Check your Dulst decks for a new one that is empty or incomplete.' : '. Nothing was added.'))}
}
const dulstScript = d => `(${sendToDulst})(${JSON.stringify({title: d.n.replace(/[<>&"'`]/g, '').trim() || 'New deck', cards: d.cards})})`;
function exportDialog() {
  const n = sum(listOf(D.cards)), mac = /Mac/.test(navigator.platform), short = listOf(D.cards).filter(x => Object.keys(coll).length && x.n > owned(x.c));
  dialog(`<h2>Export to Dulst</h2><p class="mute">Adds this as a new deck in your Dulst account. Your other decks aren't changed. Needs a computer.</p>
    ${n !== SIZE ? `<p style="margin-top:10px">This deck has ${n} of ${SIZE} cards.</p>` : ''}${short.length ? `<p style="margin-top:10px">You don't own enough of ${esc(short.slice(0, 4).map(x => x.c.n).join(', '))}${short.length > 4 ? ` and ${short.length - 4} more` : ''}. Dulst will leave those out.</p>` : ''}
    <ol style="padding-left:22px;line-height:1.8"><li><button class="pri" id="xs">Copy script</button></li><li><a href="https://dulst.com/randomcg" target="_blank" rel="noopener" style="color:var(--acc)">Open Dulst</a> and log in</li><li>Press <b>${mac ? 'Cmd + Option + J' : 'Ctrl + Shift + J'}</b> to open the console</li><li>Paste, then press Enter. If Chrome stops you, type <b>allow pasting</b> first.</li></ol>
    <p class="mute small">Only paste scripts from places you trust, because a script can act as you on that site. This one only adds this deck.</p><div class="bar"><button data-close>Done</button></div>`);
  const text = dulstScript(D); $('xs').onclick = () => {$('xs').textContent = 'Script copied'; copyText(text, 'Script')};
}

// ---------- controls ----------
$('dpool').addEventListener('click', e => {const t = e.target.closest('.t'); if (t) addCard(BY[t.dataset.i])});
$('dpool').addEventListener('keydown', e => {const t = e.target.closest('.t'); if (!t || !['Enter', ' '].includes(e.key)) return; e.preventDefault(); const i = t.dataset.i; addCard(BY[i]); $('dpool').querySelector(`[data-i="${i}"]`)?.focus({preventScroll: true})});
$('dq').oninput = e => {dflt.q = e.target.value; poolDraw()};
for (const [id, k] of [['dt', 't'], ['dc', 'c'], ['dm', 'm']]) $(id).onchange = e => {dflt[k] = e.target.value; poolDraw()};
$('ds').onchange = e => {dopt.sort = e.target.value; ls.set('dopt', dopt); poolDraw()};
$('down').onchange = e => {dopt.own = e.target.checked; ls.set('dopt', dopt); deckDraw()};
$('deck').addEventListener('change', e => {if (e.target.id === 'dn2') {D.n = e.target.value.trim() || 'New deck'; if (sum(listOf(D.cards))) saveDeck()}});
$('deck').addEventListener('click', e => {
  const b = e.target.closest('button'), row = e.target.closest('.dr'); if (!b) return row && setTimeout(() => showPop(row.dataset.hov, e.clientX, e.clientY)); const d = b.dataset;
  if (d.cut) return cut(d.cut); if (d.plus) return addCard(BY[d.plus]);
  ({report: () => $('report').scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}), wizard, ideas: showIdeas, decks: myDecks, more: deckMore, reroll: () => {const g = build(lastWiz.o); deckEdit(() => {D.cards = g.cards})}, fill: () => {const g = generate({keep: D.cards}); deckEdit(() => {D.cards = g.cards}); toast('Filled. Undo is under More.')}})[d.d]?.();
});
