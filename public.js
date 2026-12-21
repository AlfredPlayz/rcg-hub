// ---------- public tab: AI lists, plus GitHub issues the owner has labelled "approved" ----------
let comm = null;
const aiLists = () => Object.entries(PICKS).map(([t, a]) => {const l = newList('t:' + t, true); l.n = `AI Analysis: ${PLURAL[t]}`; l.tiers.forEach((x, k) => x.cards = a[k].filter(i => BY[i] && !isVariant(BY[i]))); return {...readCode(listCode(l)), title: PLURAL[t]}});
const mine = x => x.list ? lists[x.list.id] : decks[x.deck.id];       // the copy already made from this link, if any
const copyBtn = x => x.locked ? '<span class="mute small">View only</span>' : `<button data-copy="${esc(x.code)}">${mine(x) ? 'Open my copy' : 'Make a copy'}</button>`;
function takeCopy(code) {const x = readCode(code); if (!x || x.locked) return; if (x.deck) openDeck(mine(x) || x.deck); else if (mine(x)) open(mine(x)); else {open(x.list); save()}}
function pubCard(x) {
  const l = x.list, n = l ? ranked(l) : sum(listOf(x.deck.cards)), champ = x.deck && listOf(x.deck.cards).find(y => y.c.t === 'h')?.c.n, top = l?.tiers[0], names = top?.cards.slice(0, 3).map(i => BY[i].n).join(', ');
  return `<div class="sv"><h3>${esc(x.title || (l || x.deck).n)}</h3><p class="mute small">${x.by ? `By ${esc(x.by)}. ` : ''}${l ? `${n} cards${names ? `. ${esc(top.n)} tier: ${esc(names)}${top.cards.length > 3 ? ` and ${top.cards.length - 3} more` : ''}` : ''}` : `Deck, ${n}/${SIZE} cards${champ ? ', ' + esc(champ) : ''}`}</p>
    ${l ? `<div class="mix">${l.tiers.map(t => `<i style="background:${t.c};width:${n ? t.cards.length / n * 100 : 0}%"></i>`).join('')}</div>` : ''}<div class="bar"><a class="btn pri" href="#${esc(x.code)}">View</a>${copyBtn(x)}</div></div>`;
}
function publicView() {
  $('picks').innerHTML = aiLists().map(pubCard).join('');
  if (comm) commDraw(); else loadPublic();
}
const commDraw = () => {$('comm').innerHTML = comm.length ? `<div class="saved">${comm.map(pubCard).join('')}</div>` : '<p style="margin-top:10px">Nothing here yet. Yours could be the first.</p>'};
async function loadPublic() {
  $('comm').innerHTML = '<p class="mute" style="margin-top:10px">Loading…</p>';
  try {
    const r = await fetch(`https://api.github.com/repos/${ISSUES}/issues?labels=approved&state=all&per_page=100`); if (!r.ok) throw Error(r.status);
    comm = (await r.json()).filter(x => !x.pull_request).map(x => ({by: x.user?.login, ...readCode(x.body)})).filter(x => x.list || x.deck); commDraw();
  } catch {comm = null; $('comm').innerHTML = `<p style="margin-top:10px">Couldn't load these right now. Try again in a few minutes.</p>`}
}

// ---------- looking at a shared list or deck. Nothing is saved ----------
function viewShared(x) {
  const l = x.list; let body;
  if (l) body = l.tiers.map(t => `<div class="tier"><div class="lab" style="background:${t.c}">${esc(t.n)}<small>${t.cards.length}</small></div><div class="zone">${t.cards.map(i => tile(BY[i])).join('')}</div></div>`).join('');
  else {
    loadRates(); const a = deckSort(listOf(x.deck.cards)), s = score(x.deck.cards);
    body = `<div class="stats" style="margin:0"><p class="mute">${sum(a)}/${SIZE} cards${s ? `, deck score ${Math.round(s.total)} out of 100` : ''}</p>${[...'hbuse'].map(t => {const g = a.filter(y => y.c.t === t); return g.length ? `<h3>${main(g[0].c) ? `${PLURAL[t]} (${sum(g)})` : TYPE[t]}</h3><div class="hand">${g.map(y => tile(y.c, main(y.c) ? `<span class="ct">${y.n}</span>` : '')).join('')}</div>` : ''}).join('')}<h3>Mana curve</h3><div style="max-width:420px">${curveBars(curveOf(a))}</div></div>`;
  }
  $('v-view').innerHTML = `<div class="bar tools"><a class="btn" href="#public">Public</a><h2 style="font-size:24px;margin-right:auto;overflow-wrap:anywhere">${esc((l || x.deck).n)}</h2>${copyBtn(x)}</div>${body}<p class="mute small" style="margin-top:10px">Point at a card to read it, or click it to keep it open.</p>`;
  scrollTo(0, 0);
}
for (const v of ['v-public', 'v-view']) $(v).addEventListener('click', e => {
  const b = e.target.closest('[data-copy]'), t = e.target.closest('.t');
  if (b) takeCopy(b.dataset.copy); else if (t) {const r = t.getBoundingClientRect(); setTimeout(() => showPop(t.dataset.i, r.right, r.top + 60))}
});
