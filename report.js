// ---------- deck report: tips, strengths, weakest and key cards, and how easy the deck is to get for free ----------
let PACKS = {packs: [], decks: []};
const says = re => c => re.test(c.x || ''), gives = k => c => !!c.g?.includes(k), unit = c => c.t === 'u';
const HITS = /destroy (?!.*\ball(y|ied)\b|a friendly|your)|silence (?!all friendly)|deal (\d+|spell|damage)/i;
const ROLE = {
  draw: gives('draw'), heal: c => /\b(heal|restore)\b(?!ed)/i.test(c.x || '') || (c.p || []).some(p => p[0] === 'lifesteal'),
  kill: c => gives('damage')(c) || gives('control')(c) || says(HITS)(c), wipe: c => says(/(destroy|damage|silence)[^.\n]*\b(all|every|each)\b[^.\n]*(unit|enem|character)/i)(c) && !/all friendly/i.test(c.x),
  early: c => unit(c) && hasCost(c) && costOf(c) <= 2, late: c => costOf(c) >= 6, cheap: c => costOf(c) <= 4, unit, fill: c => !!c.sr, h: c => c.t === 'h', b: c => c.t === 'b',
};
// [role, fewer copies than this is a problem, how serious, title, why it matters]
const CHECKS = [
  ['h', 1, 'Fix', 'No champion', 'Every deck needs one.'], ['b', 1, 'Fix', 'No battle soul', 'You can have one, so it is worth a slot.'],
  ['unit', 16, 'Fix', 'Not enough units', 'You may have nothing to attack or defend with.'], ['early', 6, 'Fix', 'Slow start', 'Few units cost 2 or less, so fast decks can run you over.'],
  ['kill', 5, 'Fix', 'Hard to remove enemy units', 'Few cards deal damage, destroy or silence.'], ['draw', 4, 'Fix', 'Not much card draw', 'You can run out of cards to play.'],
  ['wipe', 1, 'Info', 'Nothing hits a whole board', 'A big enemy board will be hard to clear.'], ['heal', 1, 'Info', 'No healing', 'It is hard to come back once you are low.'], ['late', 3, 'Info', 'Weak late game', 'Few cards cost 6 or more, so long games get harder.'],
];
const GOOD = [['draw', 19, 'Lots of card draw keeps your hand full'], ['kill', 12, 'Plenty of ways to deal with enemy units'], ['early', 14, 'Cheap units let you attack early'], ['heal', 5, 'Good healing for long games'], ['wipe', 4, 'Can clear a whole enemy board'], ['late', 11, 'Strong late game']];
const has = (cards, role) => sum(listOf(cards).filter(x => ROLE[role](x.c)));
function tips(cards) {
  const l = listOf(cards), s = score(cards), out = CHECKS.filter(([r, min]) => has(cards, r) < min && !(r === 'late' && s?.style === 'aggro')).map(([role, min, level, title, text]) => ({role, level, title, text, need: min - has(cards, role)}));
  const big = sum(l.filter(x => costOf(x.c) >= 7)); if (big > 8) out.push({role: 'cheap', out: c => costOf(c) >= 7, level: 'Fix', title: 'Too many expensive cards', text: `${big} cards cost 7 or more, so your first turns may be empty.`, need: big - 8});
  if (s && s.syn < .08) out.push({ideas: 1, level: 'Info', title: "Cards don't work together much", text: 'Most of them are just good by themselves.'});
  const stuck = l.filter(x => rankOf(x.c) && works(x.c, l) < 1 && supply(l) < rankOf(x.c)).sort((a, b) => rankOf(b.c) - rankOf(a.c)), glad = !gladOk(l) && l.find(x => prop(x.c, 'gladiator'));
  if (stuck.length) {const c = stuck[0].c, low = rankOf(c) > 5; out.push({role: low ? null : 'fill', only: low ? c : null, level: 'Fix', title: 'Rank cards can get stuck in your hand', text: `${c.n} needs ${rankOf(c)} cards in your Shadow Realm. This deck puts in ${Math.round(supply(l)) ? 'about ' + Math.round(supply(l)) : 'none'}. ${CARDS.filter(x => x.sr0 && x.sr >= rankOf(c)).map(x => x.n).join(' or ')} fills it from the start.`, need: 2})}
  if (glad) out.push({only: glad.c, level: 'Fix', title: "Gladiator effects won't work", text: `${glad.c.n} only works with 2 or fewer Gladiators and no duplicate cards in the deck.`, need: 1});
  return out.sort((a, b) => (a.level === 'Info') - (b.level === 'Info'));
}
function strengths(cards, t = tips(cards)) {
  const l = listOf(cards), s = score(cards), cls = Object.entries(l.reduce((o, x) => (realCls(x.c).forEach(k => o[k] = (o[k] || 0) + x.n), o), {})).sort((a, b) => b[1] - a[1])[0];
  return [s.syn >= .7 && `Cards work well together${cls?.[1] >= 14 ? `, with ${cls[1]} ${cls[0]} cards` : ''}`, s.power >= .68 && 'Most cards are highly rated', ...GOOD.filter(([r, n]) => has(cards, r) >= n && !(r === 'late' && t.some(x => x.role === 'cheap'))).map(x => x[2]), s.curve >= .85 && 'Smooth mana curve'].filter(Boolean).slice(0, 4);
}
const worth = (c, all, N) => .5 * rateOf(c) * works(c, all) + .3 * pull(c, all, N);
function weakest(cards) {
  const all = listOf(cards), l = all.filter(x => main(x.c)), N = Math.max(1, sum(l));
  return l.map(x => ({...x, v: worth(x.c, all, N)})).sort((a, b) => a.v - b.v).slice(0, 3).map(x => {
    const want = (x.c.k || []).filter(k => k.startsWith('class:')).map(k => k.slice(6)).map(k => [k, sum(all.filter(y => y.c !== x.c && y.c.cl?.includes(k)))]).sort((a, b) => a[1] - b[1])[0];
    return {...x, why: rankOf(x.c) > supply(all) ? `Rank ${rankOf(x.c)}: too few cards go to your Shadow Realm` : prop(x.c, 'gladiator') && !gladOk(all) ? "Gladiator effects won't work in this deck" : want && want[1] < 4 ? `Rewards ${want[0]} cards, but you have ${want[1] || 'none'}` : rateOf(x.c) <= .4 ? 'Low rating' : pull(x.c, all, N) < .15 ? "Doesn't work with your other cards" : 'Adds less than the rest'};
  });
}
function keyCards(cards) {       // the ones the rest of the deck feeds
  const all = listOf(cards), N = Math.max(1, sum(all));
  return all.filter(x => main(x.c)).map(x => ({...x, v: all.reduce((s, y) => s + (y.c === x.c ? 0 : y.n * pair(x.c, y.c).why.filter(w => w[0] === x.c).length), 0) / N + .6 * rateOf(x.c)})).sort((a, b) => b.v - a.v).slice(0, 4);
}

// ---------- swaps ----------
const room = (cards, c) => Math.min(groupMax(c) - inGroup(cards, c), dopt.own ? owned(c) - (cards[c.i] || 0) : 4);
function swapped(cards, out, add, n) {const o = {...cards}; if (out && (o[out.i] -= n) <= 0) delete o[out.i]; o[add.i] = (o[add.i] || 0) + n; return o}
function fixes({role, out, need = 2, only}) {       // the best few cards for the job, each with the card it would replace
  const cards = D.cards, all = listOf(cards), N = Math.max(1, sum(all.filter(x => main(x.c)))), now = score(cards)?.total || 0, solo = role === 'h' || role === 'b', full = sum(all) >= SIZE, was = tips(cards).length;
  const pool = CARDS.filter(c => !c.rs && (solo || main(c)) && (!role || ROLE[role](c)) && c !== only && !(out && out(c)) && room(cards, c) > 0).map(c => ({c, v: worth(c, all, N)})).sort((a, b) => b.v - a.v).slice(0, 14);
  const drop = only ? all.filter(x => x.c === only) : all.filter(x => main(x.c) && (out ? out(x.c) : !role || !ROLE[role](x.c))).map(x => ({...x, v: worth(x.c, all, N)})).sort((a, b) => a.v - b.v).slice(0, 7);
  const r = []; for (const p of pool) {
    if (!full && !only) {const n = Math.min(solo ? 1 : need, room(cards, p.c), SIZE - sum(all)); r.push({add: p.c, n, gain: (score(swapped(cards, null, p.c, n))?.total || now) - now}); continue}
    let best = null; for (const x of drop) {const n = Math.min(x.n, solo ? 1 : only ? 4 : Math.max(need, 1), room(cards, p.c)), next = swapped(cards, x.c, p.c, n), t = tips(next).length, gain = score(next).total - now; if (t <= was && (!best || gain > best.gain)) best = {out: x.c, add: p.c, n, gain}}
    if (best) r.push(best);
  }
  return r.sort((a, b) => b.gain - a.gain).slice(0, 5);
}
const RANK = c => RAR.indexOf(rar(c)) || 6;       // 1 Common to 5 Mythical, 6 Exclusive: boss drops and prizes are the hardest to get
function cheaper() {       // easier cards that do a similar job to the rarest ones
  const cards = D.cards, all = listOf(cards), N = Math.max(1, sum(all)), now = score(cards).total, out = [], used = new Set();
  for (const x of all.filter(x => RANK(x.c) >= 4).sort((a, b) => RANK(b.c) - RANK(a.c) || worth(a.c, all, N) - worth(b.c, all, N)).slice(0, 10)) {
    const jobs = ['draw', 'heal', 'kill', 'wipe'].filter(r => ROLE[r](x.c)), same = c => jobs.filter(r => ROLE[r](c)).length + realCls(c).filter(k => x.c.cl?.includes(k)).length;
    const top = CARDS.filter(c => !c.rs && c.t === x.c.t && !used.has(c) && !cards[c.i] && RANK(c) <= RANK(x.c) - 2 && Math.abs(costOf(c) - costOf(x.c)) <= 1 && group(c) !== group(x.c) && same(c) && (main(c) ? room(cards, c) > 0 : !dopt.own || owned(c))).map(c => ({c, v: worth(c, all, N) + .15 * same(c)})).sort((a, b) => b.v - a.v)[0];
    if (!top) continue; const n = main(x.c) ? Math.min(x.n, room(cards, top.c)) : 1, gain = score(swapped(cards, x.c, top.c, n)).total - now;
    if (gain > -4) {out.push({out: x.c, add: top.c, n, gain}); used.add(top.c)} if (out.length === 4) break;
  }
  return out;
}

// ---------- free to play ----------
const EASE = [0, 100, 80, 55, 35, 15, 0];       // by RANK
// cut-offs spread 20 real Dulst decks evenly
const F2P = [[76, 'Easy', '#5ce08a'], [70, 'Good', '#a8e05c'], [64, 'Mediocre', '#ffc53d'], [57, 'Hard', '#ff944d'], [0, 'Very hard', '#ff6b6b']];
function f2p(cards) {const l = listOf(cards), v = l.reduce((s, x) => s + x.n * EASE[RANK(x.c)], 0) / sum(l); return {v, label: F2P.find(f => v >= f[0])}}
const missing = cards => listOf(cards).map(x => ({c: x.c, n: x.n - owned(x.c)})).filter(x => x.n > 0).sort((a, b) => RANK(b.c) - RANK(a.c));
function bestPacks(miss) {       // shortcut: Dulst does not publish odds, so every card in a pack counts as equally likely
  const m = new Map(miss.map(x => [x.c.i, x.n])), hit = PACKS.packs.filter(p => !p.dup).map(p => ({...p, hits: p.c.filter(i => m.has(i))})).filter(p => p.hits.length).sort((a, b) => b.hits.length / b.c.length * b.k / b.p - a.hits.length / a.c.length * a.k / a.p);
  const sets = PACKS.decks.map(d => ({...d, hits: Object.keys(d.c).filter(i => m.has(i)), n2: Object.entries(d.c).reduce((s, [i, n]) => s + Math.min(n, m.get(i) || 0), 0)})).filter(d => d.n2 >= 5).sort((a, b) => b.n2 - a.n2);
  return {packs: hit.slice(0, 3), sets: sets.slice(0, 1), none: miss.filter(x => !PACKS.packs.some(p => p.c.includes(x.c.i)) && !PACKS.decks.some(d => d.c[x.c.i]))};
}

// ---------- drawing ----------
let shown = {};       // what each button in the report acts on
const face2 = (c, n, note) => `<div class="rc" data-hov="${c.i}">${art(c)}<b>${n ? n + 'x ' : ''}${esc(c.n)}</b>${note ? `<span class="mute">${esc(note)}</span>` : ''}</div>`;
const swapRow = (x, k, kind) => `<div class="idea ${x.out ? 'sw2' : ''}">${x.out ? `<span data-hov="${x.out.i}">${art(x.out)}</span>` : ''}<span data-hov="${x.add.i}">${art(x.add)}</span><span class="small">${x.out ? `Out: <b>${x.n} ${esc(x.out.n)}</b><br>In: ` : ''}<b>${x.n} ${esc(x.add.n)}</b> (${rar(x.add)[1]})<br><span class="mute">Score ${x.gain >= 0 ? '+' : '−'}${Math.abs(x.gain).toFixed(1)}</span></span><button class="pri" data-${kind}="${k}">${x.out ? 'Swap' : 'Add'}</button></div>`;
function reportLine(n) {       // the short version beside the deck
  if (n < 30) return n ? '<p class="small mute" style="margin-top:8px">Deck tips show up at 30 cards.</p>' : '';
  const t = tips(D.cards).length, f = f2p(D.cards).label; return `<button class="repl" data-d="report"><span><b>${t || 'No'}</b> deck tip${t === 1 ? '' : 's'}</span><span>Free to play: <b style="color:${f[2]}">${f[1]}</b></span></button>`;
}
function reportDraw() {
  const cards = D.cards, l = listOf(cards), el = $('report'); el.hidden = sum(l) < 30 || !score(cards); if (el.hidden) return el.innerHTML = '';
  const t = tips(cards), w = weakest(cards), f = f2p(cards), sw = cheaper(), synced = Object.keys(coll).length, miss = synced ? missing(cards) : [], bp = bestPacks(miss); shown = {t, w, sw};
  const kinds = RAR.slice(0, 6).map(r => [r, sum(l.filter(x => rar(x.c) === r))]).filter(x => x[1]), num = sum(miss.map(x => ({n: x.n})));
  el.innerHTML = `<div class="stats tips"><h2>Deck tips</h2><p class="mute small">Only guidelines. The deck may work fine as it is.</p>
      ${strengths(cards, t).map(s => `<div class="tip ok"><i>Good</i><span>${esc(s)}</span></div>`).join('')}
      ${t.map((x, k) => `<div class="tip ${x.level === 'Fix' ? 'bad' : ''}"><i>${x.level === 'Fix' ? 'Weak' : 'Info'}</i><span><b>${esc(x.title)}</b><br><span class="mute small">${esc(x.text)}</span></span><button data-fix="${k}">Fix it</button></div>`).join('') || '<p style="margin-top:10px">Nothing important is missing.</p>'}
      <h3>Key cards</h3><p class="mute small">Look for these in your hand.</p><div class="rcs">${keyCards(cards).map(x => face2(x.c, x.n)).join('')}</div>
      <h3>Weakest cards</h3>${w.map((x, k) => `<div class="idea"><span data-hov="${x.c.i}">${art(x.c)}</span><span class="small"><b>${x.n}x ${esc(x.c.n)}</b><br><span class="mute">${esc(x.why)}</span></span><button data-weak="${k}">Replace</button></div>`).join('')}</div>
    <div class="stats free"><h2>Free to play</h2><p class="fs" style="color:${f.label[2]}">${f.label[1]} <small>${Math.round(f.v)} out of 100</small></p><p class="mute small">How easy the cards are to get. The more rare cards, the lower the score.</p>
      <div class="mix">${kinds.map(([r, n]) => `<span style="flex:${n};background:${r[2]}" title="${r[1]}: ${n}"></span>`).join('')}</div><p class="small" style="margin-top:6px">${kinds.map(([r, n]) => `<span style="color:${r[2]}">${n} ${r[1]}</span>`).join(', ')}</p>
      ${sw.length ? `<h3>Easier cards to use instead</h3>${sw.map((x, k) => swapRow(x, k, 'cheap')).join('')}` : ''}
      <h3>Cards you still need</h3>${!synced ? '<p class="mute small">Link your Dulst account to see this, and which packs to open.</p><div class="bar"><button data-sync>Import from Dulst</button></div>' : !miss.length ? '<p>You own every card in this deck.</p>' : `<p class="mute small">${num} card${num > 1 ? 's' : ''} missing.</p><div class="rcs">${miss.slice(0, 12).map(x => face2(x.c, x.n, rar(x.c)[1])).join('')}</div>${miss.length > 12 ? `<p class="mute small">And ${miss.length - 12} more.</p>` : ''}
        <h3>Packs to open</h3>${bp.sets.map(d => `<div class="tip ok"><i>${d.s ? 'Shard' : 'Sure'}</i><span><b>${esc(d.n)}</b>, ${d.p} coins<br><span class="mute small">A ready-made deck with ${d.n2} of the cards you need.${d.s ? ' Each purchase gives 1 shard, not the whole deck.' : ''}</span></span></div>`).join('')}${bp.packs.map(p => `<div class="tip"><i>Pack</i><span><b>${esc(p.n)}</b>, ${p.p} coins<br><span class="mute small">${p.hits.length} of its ${p.c.length} cards are ones you need: ${esc(p.hits.slice(0, 4).map(i => BY[i].n).join(', '))}${p.hits.length > 4 ? ' and more' : ''}.</span></span></div>`).join('')}${bp.none.length ? `<p class="mute small" style="margin-top:8px">Exclusives, so not in any pack: ${esc(bp.none.slice(0, 6).map(x => x.c.n).join(', '))}${bp.none.length > 6 ? ` and ${bp.none.length - 6} more` : ''}.</p>` : ''}`}</div>`;
}
const apply = x => {deckEdit(() => {if (!main(x.add)) for (const y of listOf(D.cards)) if (y.c.t === x.add.t) delete D.cards[y.c.i]; D.cards = main(x.add) ? swapped(D.cards, x.out, x.add, x.n) : swapped(D.cards, D.cards[x.out?.i] ? x.out : null, x.add, 1)}); toast(`${x.n}x ${x.add.n} added. Undo is under More.`)};
function fixDialog(title, text, r) {
  dialog(`<h2>${esc(title)}</h2><p class="mute">${esc(text)}</p>${r.map((x, k) => swapRow(x, k, 'k')).join('') || `<p style="margin-top:10px">No ${dopt.own ? 'card you own' : 'card'} fixes this without making something else worse.</p>`}<div class="bar"><button data-close>Cancel</button></div>`);
  dlg.onclick = e => {const x = r[e.target.closest('[data-k]')?.dataset.k]; if (x) {dlg.close(); apply(x)}};
}
$('report').addEventListener('click', e => {
  const b = e.target.closest('button'), c = e.target.closest('.rc'); if (c) return setTimeout(() => showPop(c.dataset.hov, e.clientX, e.clientY)); if (!b) return; const d = b.dataset;
  if (d.fix) {const t = shown.t[d.fix]; return t.ideas ? showIdeas() : fixDialog(t.title, 'Pick a card to put in.', fixes(t))}
  if (d.weak) {const w = shown.w[d.weak]; return fixDialog(`Replace ${w.c.n}`, w.why + '.', fixes({only: w.c}))}
  if (d.cheap) return apply(shown.sw[d.cheap]); if ('sync' in d) importDialog();
});
