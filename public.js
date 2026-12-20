// ---------- public tab: AI lists, plus GitHub issues the owner has labelled "approved" ----------
let comm = null;
const mix = (l, tot) => `<div class="mix">${l.tiers.map(t => `<i style="background:${t.c};width:${tot ? t.cards.length / tot * 100 : 0}%"></i>`).join('')}</div>`;
function publicView() {
  $('picks').innerHTML = Object.entries(PICKS).map(([t, a]) => {const tot = a.flat().length; return `<div class="sv"><h3>${PLURAL[t]}</h3><p class="mute small">${tot} cards. S tier: ${esc(a[0].slice(0, 3).map(i => BY[i]?.n).join(', '))}${a[0].length > 3 ? ` and ${a[0].length - 3} more` : ''}</p>${mix({tiers: a.map((cards, k) => ({c: COLORS[DEF[k][1]], cards}))}, tot)}<div class="bar"><button class="pri" data-pick="${t}">Open a copy</button></div></div>`}).join('');
  if (!comm) loadPublic();
}
async function loadPublic() {
  $('comm').innerHTML = '<p class="mute" style="margin-top:10px">Loading…</p>';
  try {
    const r = await fetch(`https://api.github.com/repos/${ISSUES}/issues?labels=approved&state=all&per_page=100`); if (!r.ok) throw Error(r.status);
    comm = (await r.json()).filter(x => !x.pull_request).map(x => ({by: x.user?.login, ...readCode(x.body)})).filter(x => x.list || x.deck);
    $('comm').innerHTML = comm.length ? `<div class="saved">${comm.map((x, k) => {const l = x.list, n = l ? ranked(l) : sum(listOf(x.deck.cards)), h = x.deck && listOf(x.deck.cards).find(y => y.c.t === 'h')?.c.n;
      return `<div class="sv"><h3>${esc((l || x.deck).n)}</h3><p class="mute small">${l ? `Tier list, ${n} cards` : `Deck, ${n}/${SIZE} cards${h ? ', ' + esc(h) : ''}`}. By ${esc(x.by)}</p>${l ? mix(l, n) : ''}<div class="bar"><button class="pri" data-comm="${k}">Open a copy</button></div></div>`}).join('')}</div>` : '<p style="margin-top:10px">Nothing here yet. Yours could be the first.</p>';
  } catch {comm = null; $('comm').innerHTML = `<p style="margin-top:10px">Couldn't load these right now. Try again in a few minutes.</p>`}
}
$('v-public').addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.pick) {const l = newList('t:' + d.pick, true); l.n = `AI Analysis: ${PLURAL[d.pick]}`; l.tiers.forEach((t, k) => t.cards = [...PICKS[d.pick][k]]); open(norm(l)); save()}
  const x = comm?.[d.comm]; if (x?.list) {open(lists[x.list.id] || x.list); save()} else if (x?.deck) openDeck(decks[x.deck.id] || x.deck);
});
