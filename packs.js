// ---------- packs tab: what is in each pack, how much of it you own, and which one to open ----------
const coins = n => (+n).toLocaleString('en') + ' coins', worthOf = c => .25 + rateOf(c), topFirst = c => c.r === 0 ? 100 : c.r ?? 0;
function fillPacks() {       // Basic, Super and Elite list no cards on Dulst: they hold everything that can drop. Only the cheapest gets ranked, since the odds are secret
  const drops = c => c && c.r !== 0;       // rarity 0 never drops on Dulst, even when a pack lists the card
  const every = CARDS.filter(drops).map(c => c.i), all = PACKS.packs.filter(p => p.all).sort((a, b) => a.p - b.p);
  all.forEach((p, k) => {p.c = every; p.dup = k > 0}); for (const p of PACKS.packs) p.c = p.c.filter(i => drops(BY[i]));
}
// shortcut: Dulst only says a higher rarity number drops less, so this guesses the chance falls evenly to almost nothing at 99. Use the real odds if they ever come out
const dropWeight = i => 100 - (BY[i].r ?? 0);
const pullChance = (p, i) => 1 - (1 - dropWeight(i) / (p.w ||= p.c.reduce((s, x) => s + dropWeight(x), 0))) ** p.k;       // at least one in a single pack
const shardNote = d => d.s ? `Each purchase gives 1 shard. You need ${d.s}, so ${coins(d.p * d.s)} in total.` : '';
const packList = () => [...PACKS.packs.map(p => ({...p, l: p.c.filter(i => BY[i]?.s).map(i => ({c: BY[i], n: 0}))})), ...PACKS.decks.map(d => ({...d, deck: 1, l: Object.entries(d.c).filter(([i]) => BY[i]?.s).map(([i, n]) => ({c: BY[i], n}))}))];
function getIt(c, full) {       // where a card comes from, as tags and small card pictures. full: also say where crafting items come from
  if (c.hid) return '';
  const rows = [], tag = (x, k = '') => `<span class="gi ${k}">${esc(x)}</span>`, row = (t, a, note = '') => a.length && rows.push(`<div class="gw"><b>${t}</b><div>${[...new Set(a)].join('')}${note}</div></div>`);
  row('Packs', c.r === 0 ? [] : [...PACKS.packs.some(p => p.all) ? [tag('Basic, Super, Elite')] : [], ...PACKS.packs.filter(p => !p.all && p.c.includes(c.i)).map(p => tag(p.n.replace(/ Pack$/, '')))]);
  row('Deck', PACKS.decks.filter(d => d.c[c.i]).map(d => tag(d.n)));
  for (const s of (PACKS.crafts || []).filter(s => s.c.includes(c.i))) row('Craft', [...s.need.map(([x, n]) => BY[x]?.s ? `<button class="gc" data-rel="${x}" title="${esc(BY[x].n)}" aria-label="${n} ${esc(BY[x].n)}">${art(BY[x])}${n > 1 ? `<i>${n}x</i>` : ''}</button>` : tag((n > 1 ? n + 'x ' : '') + (BY[x]?.n || x))), ...s.p ? [tag(coins(s.p), 'co')] : []],
    `${s.c.length > 1 ? `<small>Random, 1 of ${s.c.length} cards</small>` : ''}${full ? s.need.filter(x => x[2]).map(x => `<small>${esc(x[0])} is from ${esc(x[2].replace(/^(reward for|from) /, '').replace(/ \(Quest Completed\)/, ''))}</small>`).join('') : ''}`);
  row('Reward', (PACKS.rewards || []).filter(r => r.c.includes(c.i)).map(r => tag(r.n.replace(/ ?!$/, ''))));
  return `<div class="got"><h3>How to get it</h3><div class="kw">${rows.join('') || '<div class="gw"><b>Event</b><div><small>Not in packs. Comes from bosses, events or tournaments.</small></div></div>'}</div></div>`;
}
const mixBar = l => {const k = RAR.slice(0, 6).map(r => [r, l.filter(x => rar(x.c) === r).length]).filter(x => x[1]); return [`<div class="mix">${k.map(([r, n]) => `<span style="flex:${n};background:${r[2]}" title="${r[1]}: ${n}"></span>`).join('')}</div>`, `<p class="small" style="margin-top:6px">${k.map(([r, n]) => `<span style="color:${r[2]}">${n} ${r[1]}</span>`).join(', ')}</p>`]};
const gotOf = l => l.filter(x => owned(x.c)).length, synced = () => Object.keys(coll).length > 0;
const gotBar = l => `<div class="gb"><i style="width:${gotOf(l) / l.length * 100}%"></i></div><span class="mute small">You own ${gotOf(l)} of ${l.length}</span>`;
function rankPacks(a) {
  return a.filter(p => !p.deck && !p.dup).map(p => {const need = p.l.filter(x => !owned(x.c)); return {p, need, v: need.reduce((s, x) => s + worthOf(x.c) * pullChance(p, x.c.i), 0) / p.p}}).filter(x => x.need.length).sort((x, y) => y.v - x.v);
}
function packsView() {
  loadRates(); const a = packList(), best = synced() ? rankPacks(a).slice(0, 3) : [], top = l => [...l].sort((x, y) => rateOf(y.c) - rateOf(x.c) || topFirst(y.c) - topFirst(x.c));
  const box = p => `<a class="pk" href="#pack" data-pk="${esc(p.n)}"><span class="fan">${top(p.l).slice(0, 3).map(x => art(x.c)).join('')}</span><b>${esc(p.n)}</b><span class="mute small">${coins(p.p)}, ${p.l.length} ${p.deck ? 'different ' : ''}cards</span>${mixBar(p.l)[0]}${synced() ? gotBar(p.l) : ''}</a>`;
  $('pkbody').innerHTML = !a.length ? '<p class="mute">Couldn\'t load the packs. Reload the page to try again.</p>' : `<div class="stats" id="pkbest"><h2>Best packs for you</h2>${!synced() ? '<p class="mute">Link your Dulst account to see what you own and which pack to open next.</p><div class="bar" style="margin-top:10px"><button class="pri" data-sync>Import from Dulst</button></div>'
    : best.length ? `${best.map(({p, need}, k) => `<div class="tip${k ? '' : ' ok'}"><i>${k + 1}</i><span><b>${esc(p.n)}</b>, ${coins(p.p)}<br><span class="mute small">${need.length} of ${p.l.length} cards are new to you. Strongest: ${esc(top(need).slice(0, 3).map(x => x.c.n).join(', '))}.</span></span><a class="btn" href="#pack" data-pk="${esc(p.n)}">View</a></div>`).join('')}<p class="mute small" style="margin-top:10px">Based on price, how many cards are new to you, how highly they're rated and how rare they are. Dulst keeps its exact odds secret, so the rarity part is a guess. Cards can also drop at the end of a match.</p>`
    : '<p>You own every card you can get from packs.</p>'}</div>
    <h3 class="ph">Packs</h3><div class="pks">${a.filter(p => !p.deck).map(box).join('')}</div>
    <h3 class="ph">Ready-made decks</h3><div class="pks">${a.filter(p => p.deck).map(box).join('')}</div>`;
}
function packView() {
  const a = packList(), p = a.find(x => x.n === ls.get('pack', '')) || a[0], el = $('v-pack'); if (!p) return go('packs');
  let want = '', q = ''; const num = p.deck ? sum(p.l) : p.k;
  const grid = () => {
    const l = p.l.filter(x => (!want || (want === 'own') === !!owned(x.c)) && (!q || textOf(x.c).includes(q))).sort((x, y) => topFirst(y.c) - topFirst(x.c) || x.c.n.localeCompare(y.c.n));
    $('pkgrid').innerHTML = l.map(({c, n}) => `<div class="${synced() && !owned(c) ? 'no' : ''}">${tile(c)}<small>${n ? `<b>${n}x</b>` : ''}${synced() ? owned(c) ? `You own ${owned(c)}` : 'Not owned' : rar(c)[1]}</small></div>`).join('') || '<p class="mute">Nothing matches.</p>';
  };
  el.innerHTML = `<div class="bar"><a class="btn" href="#packs">All packs</a><h2 style="font-size:32px;margin-right:auto">${esc(p.n)}</h2>${synced() ? '<select id="pkw" aria-label="Show"><option value="">All cards</option><option value="need">Cards I don\'t own</option><option value="own">Cards I own</option></select>' : ''}<input type="search" id="pkq" placeholder="Search name or effect" aria-label="Search this pack"></div>
    ${p.d ? `<p class="mute" style="margin-top:8px">${esc(p.d)}</p>` : ''}
    <div class="kp"><div><b>${(+p.p).toLocaleString('en')}</b>coins</div><div><b>${num}</b>${p.deck ? 'cards in the deck' : num === 1 ? 'card per pack' : 'cards per pack'}</div><div><b>${p.l.length}</b>different cards</div>${synced() ? `<div><b>${gotOf(p.l)}</b>you own</div>` : ''}</div>
    ${p.s ? `<p class="small" style="margin-top:10px">${shardNote(p)}</p>` : ''}<div style="margin:14px 0">${mixBar(p.l).join('')}</div><div class="cards" id="pkgrid"></div>`;
  if ($('pkw')) $('pkw').onchange = e => {want = e.target.value; grid()};
  $('pkq').oninput = e => {q = e.target.value.trim().toLowerCase(); grid()};
  grid();
}
$('v-packs').addEventListener('click', e => {const b = e.target.closest('[data-pk]'); if (b) {ls.set('pack', b.dataset.pk); scrollTo(0, 0)} if (e.target.closest('[data-sync]')) importDialog()});
const openTile = (t, x, y) => t && showPop(t.dataset.i, x, y);
$('v-pack').addEventListener('click', e => openTile(e.target.closest('.t'), e.clientX, e.clientY));
$('v-pack').addEventListener('keydown', e => {const t = e.target.closest('.t'); if (!t || !['Enter', ' '].includes(e.key)) return; e.preventDefault(); const r = t.getBoundingClientRect(); openTile(t, r.right, r.top)});
