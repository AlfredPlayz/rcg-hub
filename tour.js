// ---------- tournaments: Conquest. Signups, bans and results are signed comments on a Dulst topic ----------
// tools/tournaments.py checks lineups, builds the bracket and applies results every 15 minutes. The checks here are only for a quick answer
const tTopic = () => `https://dulst.com/randomcg/forums/topic/${CUPS.topic}/tournaments`;
const cardCode = cards => Object.entries(cards).map(([i, n]) => short(i) + n).join('');
const champOf = d => listOf(d.cards).find(x => x.c.t === 'h')?.c;
function lineupProblem(ds, t) {       // same rules as lineup_problem in tools/tournaments.py
  const n = t.decks || 3, ban = new Set(t.ban || []); if (ds.length !== n || ds.some(d => !d)) return `Pick ${n} decks`;
  const gs = [];
  for (const [k, d] of ds.entries()) {
    const l = listOf(d.cards), name = `${d.n} (deck ${k + 1})`;
    if (sum(l) !== SIZE) return `${name} has ${sum(l)} cards, not ${SIZE}`;
    if (l.filter(x => x.c.t === 'h').length !== 1) return `${name} needs exactly 1 Champion`;
    const b = l.find(x => ban.has(x.c.i) || ban.has(group(x.c))); if (b) return `${name} has ${b.c.n}, which is banned in this tournament`;
    const g = {}; for (const x of l) if (main(x.c)) g[group(x.c)] = (g[group(x.c)] || 0) + x.n; gs.push(g);
  }
  const hs = ds.map(d => champOf(d).i); if (new Set(hs).size < hs.length) return 'Two decks use the same Champion';
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const same = Object.entries(gs[a]).reduce((s, [x, k]) => s + Math.min(k, gs[b][x] || 0), 0);
    if (same > (t.overlap ?? 10)) return `Decks ${a + 1} and ${b + 1} share ${same} cards (most allowed: ${t.overlap ?? 10})`;
  }
  return '';
}
const copyCode = (s, what) => navigator.clipboard.writeText(s).then(() => toast(`${what} copied. Paste it as a comment on the Dulst topic.`), () => toast('Copy it by hand: ' + s));
const champIcon = i => BY[i] ? `<button class="gc" data-rel="${i}" title="${esc(BY[i].n)}" aria-label="${esc(BY[i].n)}">${art(BY[i])}</button>` : '';
const playUrl = (t, m) => `https://dulst.com/randomcg/play/tournament/${encodeURIComponent(t.id + '-' + m.id)}`;       // both players open the same named match
const placeName = p => ['1st', '2nd', '3rd-4th', '5th-8th'][p - 1] || p + 'th';

function tourView() {
  const me = ls.get('user', ''), L = CUPS.list || [];
  $('tobody').innerHTML = L.length ? L.map(t => {
    const open = Date.now() < Date.parse(t.signupEnds), ps = Object.keys(t.players), mine = t.players[me], ms = t.matches || [];
    const status = open ? `Signups close in <b data-end="${esc(t.signupEnds)}">${left(Date.parse(t.signupEnds) - Date.now())}</b>` : t.places ? 'Finished' : ms.length ? 'In progress' : 'Signups closed';
    const rounds = [...new Set(ms.map(m => m.id.split('-')[0]))];
    const live = ms.find(m => !m.w && m.p.includes(me));
    return `<div class="tour"><div class="bar"><h3 style="margin-right:auto">${esc(t.title)}</h3><span class="mute small">${status} · ${ps.length} player${ps.length === 1 ? '' : 's'}</span></div>
      ${t.note ? `<p class="small">${esc(t.note)}</p>` : ''}
      <p class="small mute">Conquest: bring ${t.decks || 3} decks with different Champions, and win once with each. Any two decks may share at most ${t.overlap ?? 10} cards. Before each match, each player bans one of the other's decks.${t.ban?.length ? ` Banned: ${t.ban.map(i => esc(BY[i]?.n || i)).join(', ')}.` : ''}</p>
      ${t.prizes?.length ? `<div class="bar" style="gap:6px"><span class="small mute">Prizes</span>${t.prizes.map(p => `<span class="small">${placeName(p.p)}</span>${champIcon(p.i)}`).join('')}</div>` : ''}
      <div class="bar">${open ? `<button class="pri" data-sign="${esc(t.id)}">${mine ? 'Change my lineup' : 'Sign up'}</button>` : ''}${mine ? '<span class="gvok">You\'re in ✓</span>' : ''}${t.bad?.[me] ? `<span class="bad small">Your signup was refused: ${esc(t.bad[me])}</span>` : ''}${t.w && t.given.length < t.w.length ? `<button data-tgive="${esc(t.id)}">Give prizes</button>` : ''}</div>
      ${live ? `<div class="tip"><i>!</i><span>Your match <b>${esc(live.id)}</b> against <b>${esc(live.p.find(x => x !== me))}</b>. Ban one of their decks first, then both press Play match. Make the deck you want to use your most recently edited deck on Dulst: the game checks it is one of your registered decks. <span class="bar" style="margin-top:6px"><a class="btn pri" target="_blank" rel="noopener" href="${playUrl(t, live)}">Play match</a>${t.players[live.p.find(x => x !== me)].h.map(h => `<button data-ban="${esc(t.id)}:${esc(live.id)}:${h}">Ban ${esc(BY[h]?.n || h)}</button>`).join('')}<button data-loss="${esc(t.id)}:${esc(live.id)}">I lost</button></span></span></div>` : ''}
      ${t.places ? `<div class="small mute" style="margin-top:8px">Results</div><ol class="gvw">${t.places.slice(0, 4).map((p, k) => `<li><span class="mute">${placeName(k + 1)}</span> ${p.map(n => `<b>${esc(n)}</b>${(t.w || []).filter(w => w[0] === n).map(w => ` <span class="mute">wins ${esc(BY[w[1]]?.n || w[1])}</span>${t.given.includes(n) ? ' <span class="gvok">Given ✓</span>' : ''}`).join('')}`).join(', ')}</li>`).join('')}</ol>` : ''}
      ${rounds.map(r => `<div class="small mute" style="margin-top:8px">${r[0] === 's' ? 'Swiss round ' + r.slice(1) : r[0] === 't' ? 'Top cut round ' + r.slice(1) : 'Round ' + r.slice(1)}</div><div class="tms">${ms.filter(m => m.id.split('-')[0] === r).map(m => `<div class="tm">${m.p.map(n => `<span class="${m.w === n ? 'gvok' : m.w ? 'mute' : ''}">${esc(n)}${m.b?.[n] ? ` <span class="mute small">banned ${esc(BY[m.b[n]]?.n || '')}</span>` : ''}</span>`).join(m.p.length > 1 ? '<i>vs</i>' : '<i>bye</i>')}${!m.w && m.p.length > 1 ? `<span class="small">Watch: ${m.p.map(n => `<a target="_blank" rel="noopener" href="https://dulst.com/randomcg/user/${encodeURIComponent(n)}" style="color:var(--acc)">${esc(n)}</a>`).join(' or ')}</span>` : ''}<small class="mute">${esc(m.id)}</small></div>`).join('')}</div>`).join('')}
      ${ps.length ? `<details style="margin-top:8px"><summary style="cursor:pointer" class="small">Lineups</summary><div class="tms">${ps.map(u => `<div class="tm"><b>${esc(u)}</b><span class="bar" style="gap:4px">${t.players[u].d.map((c, k) => `<a href="#d=${esc(c)}.${pack({n: u + ' deck ' + (k + 1)})}">${champIcon(t.players[u].h[k])}</a>`).join('')}</span>${t.record ? `<small class="mute">${t.record[u] ?? 0} wins</small>` : ''}</div>`).join('')}</div></details>` : ''}
    </div>`;
  }).join('') : '<p class="mute" style="margin-top:14px">No tournaments right now. Check back soon!</p>';
  if (/^\d{4,20}$/.test(CUPS.topic || '')) $('totopic').href = tTopic(); else $('totopic').removeAttribute('href');
  clearInterval(tourView.t); tourView.t = setInterval(() => {
    if ($('v-tour').hidden) return clearInterval(tourView.t);
    for (const b of document.querySelectorAll('#tobody [data-end]')) {const ms = Date.parse(b.dataset.end) - Date.now(); if (ms <= 0) return tourView(); b.textContent = left(ms)}
  }, 3e4);
  $('tobody').onclick = e => {
    const s = e.target.closest('[data-sign]'), b = e.target.closest('[data-ban]'), l = e.target.closest('[data-loss]'), g = e.target.closest('[data-tgive]'), find = id => L.find(t => t.id === id);
    if (s) signDialog(find(s.dataset.sign));
    if (b) copyCode('rcg-ban:' + b.dataset.ban, 'Ban code');
    if (l && confirm('Report that you lost this match? Only post it if you really lost.')) copyCode('rcg-loss:' + l.dataset.loss, 'Result code');
    if (g) prizeDialog(find(g.dataset.tgive), CUPS.topic);
  };
}

function signDialog(t) {
  const all = Object.values(decks).filter(d => sum(listOf(d.cards)) === SIZE && champOf(d)).sort((a, b) => b.u - a.u), n = t.decks || 3;
  const pick = k => `<label class="fld">Deck ${k + 1}<select data-k="${k}"><option value="">Pick a deck</option>${all.map(d => `<option value="${d.id}">${esc(d.n)} (${esc(champOf(d).n)})</option>`).join('')}</select></label>`;
  dialog(`<h2>Sign up: ${esc(t.title)}</h2><p class="mute small">Pick ${n} full decks from the deck builder. Each needs a different Champion.${all.length < n ? ` You have ${all.length} full deck${all.length === 1 ? '' : 's'} with a Champion: build more in the Deck builder, or use Import from Dulst there.` : ''}</p>
    ${[...Array(n).keys()].map(pick).join('')}<p id="tsw" class="small" style="margin-top:10px"></p>
    <label class="fld">Your Dulst username<input type="text" id="tsu" maxlength="40" autocomplete="off" spellcheck="false"></label>
    <p style="margin-top:14px">Then copy your signup code and post it as a comment on the <a target="_blank" rel="noopener" href="${tTopic()}" style="color:var(--acc)">tournaments topic</a> on Dulst. Dulst signs it with your account, so nobody can sign up as you. Posting again before signups close replaces your lineup.</p>
    <div class="bar"><button class="pri" id="tsc" disabled>Copy signup code</button><button data-close>Close</button></div>`);
  const sel = [...dlg.querySelectorAll('select')], chk = () => {const ds = sel.map(s => decks[s.value]), why = lineupProblem(ds, t); $('tsw').textContent = why || 'Lineup is legal ✓'; $('tsw').className = 'small ' + (why ? 'bad' : 'gvok'); $('tsc').disabled = !!why; return ds};
  for (const s of sel) s.onchange = chk; chk();
  $('tsu').value = ls.get('user', ''); $('tsu').oninput = () => ls.set('user', $('tsu').value.trim());
  $('tsc').onclick = () => copyCode(`rcg-tour:${t.id}:${chk().map(d => cardCode(d.cards)).join('.')}`, 'Signup code');
  dlg.addEventListener('close', tourView, {once: true});
}

function hostTour() {       // makes the tournament's file. Only the repo owner can save it; anyone else's goes to them as a request
  const opts = CARDS.filter(c => !isVariant(c)).map(c => `<option value="${esc(c.n)}">`).join(''), by = new Map(CARDS.map(c => [c.n.toLowerCase(), c]));
  dialog(`<h2>Host a tournament</h2><datalist id="tocards">${opts}</datalist>
    <label class="fld">Title<input type="text" id="tot" maxlength="60" placeholder="RCG Winter Cup"></label>
    <label class="fld">Short note (optional)<input type="text" id="ton" maxlength="200" placeholder="Matches start Saturday 8pm"></label>
    <label class="fld">Signups close<input type="datetime-local" id="toe" style="width:100%;margin-top:4px"></label>
    <label class="fld">Most cards two decks may share<input type="number" id="too" min="0" max="41" value="10" style="width:90px;margin-top:4px"></label>
    <label class="fld">Banned cards (optional, separate with commas)<input type="text" id="tob" list="tocards" placeholder="Potato, Outplay"></label>
    <div class="fld">Prizes<div class="bar"><span style="width:60px">1st</span><input type="text" list="tocards" data-p="1" style="flex:1"></div><div class="bar"><span style="width:60px">2nd</span><input type="text" list="tocards" data-p="2" style="flex:1"></div><div class="bar"><span style="width:60px">3rd-4th</span><input type="text" list="tocards" data-p="3" style="flex:1"></div></div>
    <div class="bar"><button class="pri" id="togo">Create on GitHub</button><button data-close>Cancel</button></div>
    <p class="mute small" style="margin-top:10px">This opens GitHub with the tournament filled in. Press Commit there. Only you can save it; anyone else's reaches you as a request to approve. With 8 players or fewer it's single elimination; with more, Swiss rounds then a top 4 or top 8.</p>`);
  $('togo').onclick = () => {
    const title = $('tot').value.trim(), end = new Date($('toe').value), ban = [], prizes = [];
    for (const n of $('tob').value.split(',').map(x => x.trim()).filter(Boolean)) {const c = by.get(n.toLowerCase()); if (!c) return toast(`No card called "${n}"`); ban.push(c.i)}
    for (const i of dlg.querySelectorAll('[data-p]')) {const n = i.value.trim(), c = by.get(n.toLowerCase()); if (n && !c) return toast(`No card called "${n}"`); if (c) prizes.push({p: +i.dataset.p, i: c.i})}
    if (!title) return toast('Give it a title'); if (!(end > Date.now())) return toast('Pick a signup close time in the future');
    const id = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 22) || 'cup') + '-' + Date.now().toString(36).slice(-4);
    const file = {id, title, ...$('ton').value.trim() && {note: $('ton').value.trim()}, signupEnds: end.toISOString(), decks: 3, overlap: Math.max(0, Math.min(41, +$('too').value || 0)), ban, prizes};
    window.open(`https://github.com/${ISSUES}/new/main?filename=tournaments/${id}.json&value=${encodeURIComponent(JSON.stringify(file, null, 1))}`, '_blank', 'noopener');
  };
}
$('tohost').onclick = hostTour;
