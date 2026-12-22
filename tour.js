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
const roundName = r => r[0] === 's' ? 'Swiss ' + r.slice(1) : r[0] === 't' ? 'Top cut ' + r.slice(1) : 'Round ' + r.slice(1);
const prizeKey = (t, p) => p.i || 'x' + t.prizes.indexOf(p);
const prizeCard = p => {const c = BY[p.i]; return c ? `<button class="pz" data-rel="${c.i}" data-hov="${c.i}" style="--rc:${rar(c)[2]}" aria-label="${esc(c.n)}, ${rar(c)[1]}"><span class="pza r${RAR.indexOf(rar(c))}">${art(c)}</span><span class="pzn">${esc(c.n)}</span><small>${c.t === 'c' ? 'Collectible' : rar(c)[1]}</small></button>` : ''};
const prizeChip = p => `<span class="pzc">${esc(p.x || 'Prize')}</span>`;

function podium(t) {       // the prizes on podium steps, 2nd · 1st · 3rd (then 5th-8th), with the winners once it's over
  const at = p => t.prizes.filter(x => +x.p === p), places = [2, 1, 3, 4].filter(p => at(p).length || p < 4 && t.places?.[p - 1]);
  if (!places.length) return '';
  return `<div class="pod">${places.map(p => {
    const cards = at(p).filter(x => x.i && BY[x.i]), other = at(p).filter(x => !(x.i && BY[x.i])), won = t.places?.[p - 1] || [];
    return `<div class="podc m${p}"><div class="pzs">${cards.map(prizeCard).join('')}</div>${other.length ? `<div class="pzo">${other.map(prizeChip).join('')}</div>` : ''}${!at(p).length ? '<span class="mute small">No prize</span>' : ''}
      ${won.length ? `<b class="podw">${won.map(n => esc(n) + (at(p).length && at(p).every(x => t.given.includes(n + ':' + prizeKey(t, x))) ? ' <span class="gvok" title="Prize given">✓</span>' : '')).join('<br>')}</b>` : ''}
      <div class="step"><b>${p < 4 ? p : '5+'}</b><span>${placeName(p)}</span></div></div>`;
  }).join('')}</div>`;
}

function matchBox(t, m, me) {
  const mine = m.p.includes(me), side = n => `<div class="cms${m.w === n ? ' won' : m.w ? ' lost' : ''}"><span>${esc(n)}</span>${m.b?.[n] ? `<small class="mute" title="The opponent deck this player banned">banned ${esc(BY[m.b[n]]?.n || '')}</small>` : ''}${m.w === n ? '<i>W</i>' : ''}</div>`;
  return `<div class="cmb${mine ? ' me' : ''}${m.w ? '' : ' open'}"${m.p.length > 1 ? ` data-mc="${esc(t.id)}|${esc(m.id)}" role="button" tabindex="0" title="Open match centre"` : ''}>${m.p.map(side).join('')}${m.p.length < 2 ? '<div class="cms bye"><span>bye</span></div>' : ''}
    ${!m.w && m.p.length > 1 ? `<div class="mwatch">${m.p.map(n => `<a target="_blank" rel="noopener" href="https://dulst.com/randomcg/user/${encodeURIComponent(n)}" title="Open ${esc(n)}'s Dulst profile and press Spectate">Watch ${esc(n)}</a>`).join('')}</div>` : ''}</div>`;
}

function tourView() {
  const me = ls.get('user', ''), L = CUPS.list || [];
  const champs = L.filter(t => t.places?.[0]?.length).map(t => `<span class="chp"><b>${esc(t.places[0][0])}</b> won ${esc(t.title)}</span>`).join('');
  $('tobody').innerHTML = (champs ? `<div class="chps"><span class="mute small">Champions</span>${champs}</div>` : '') + (L.length ? L.map(t => {
    const open = Date.now() < Date.parse(t.signupEnds), ps = Object.keys(t.players), mine = t.players[me], ms = t.matches || [];
    const state = open ? ['open', 'Signups open'] : t.places ? ['done', 'Finished'] : ms.length ? ['live', 'Live'] : ['wait', 'Starting soon'];
    const rounds = [...new Set(ms.map(m => m.id.split('-')[0]))], live = ms.find(m => !m.w && m.p.includes(me)), foe = live?.p.find(x => x !== me);
    const myBan = live?.b?.[me];       // b[name] is the Champion that player banned; the first ban counts
    const stand = t.record && ps.slice().sort((a, b) => (t.record[b] ?? 0) - (t.record[a] ?? 0));
    return `<article class="cup ${state[0]}">
      <div class="cuphd"><div style="min-width:0"><span class="pill">${state[1]}</span><h3>${esc(t.title)}</h3>${t.note ? `<p class="mute">${esc(t.note)}</p>` : ''}</div>
        <div class="cupst"><div><b>${ps.length}</b><span>player${ps.length === 1 ? '' : 's'}</span></div>${open ? `<div><b data-end="${esc(t.signupEnds)}">${left(Date.parse(t.signupEnds) - Date.now())}</b><span>to sign up</span></div>` : rounds.length ? `<div><b>${esc(roundName(rounds.at(-1)))}</b><span>${t.places ? 'final round' : 'now playing'}</span></div>` : ''}</div></div>
      ${podium(t)}
      <div class="cupact">${open ? `<button class="pri cta" data-sign="${esc(t.id)}">${mine ? 'Change my lineup' : 'Sign up'}</button>` : ''}${mine && !t.places ? `<span class="gvok">You're in ✓</span>` : ''}${t.bad?.[me] ? `<span class="bad small">Your signup was refused: ${esc(t.bad[me])}</span>` : ''}${t.w && t.given.length < t.w.length ? `<button data-tgive="${esc(t.id)}">Give prizes</button>` : ''}</div>
      ${live ? `<div class="yours"><div class="mute small">Your match against <b style="color:var(--ink)">${esc(foe)}</b></div><ol class="steps">
        <li class="${myBan ? 'did' : ''}"><b>Ban one of their decks</b><span class="bar" style="gap:6px">${t.players[foe].h.map(h => `<button class="${String(myBan) === String(h) ? 'on' : ''}" data-ban="${esc(t.id)}:${esc(live.id)}:${h}" title="Copy the ban code">${champIcon(h) ? art(BY[h]) : ''}${esc(BY[h]?.n || h)}</button>`).join('')}</span><small class="mute">${myBan ? 'Ban placed. Your first ban counts.' : 'Copies a code: post it on the tournaments topic.'}</small></li>
        <li><b>Play</b><span class="bar"><a class="btn pri" target="_blank" rel="noopener" href="${playUrl(t, live)}">Play match</a></span><small class="mute">Your most recently edited Dulst deck is used, and the game checks it's one of your registered decks.</small></li>
        <li><b>Report</b><span class="bar"><button data-loss="${esc(t.id)}:${esc(live.id)}">I lost</button></span><small class="mute">Only the loser reports. The winner moves on.</small></li></ol></div>` : ''}
      ${rounds.length ? `<div class="sec"><div class="mute small">Bracket</div><div class="brk">${rounds.map(r => `<div class="rnd"><div class="rndh">${esc(roundName(r))}</div>${ms.filter(m => m.id.split('-')[0] === r).map(m => matchBox(t, m, me)).join('')}</div>`).join('')}</div></div>` : ''}
      ${stand ? `<div class="sec"><div class="mute small">Standings</div><ol class="stand">${stand.map(u => `<li class="${u === me ? 'me' : ''}"><span>${esc(u)}</span><b>${t.record[u] ?? 0} W</b></li>`).join('')}</ol></div>` : ''}
      <details class="sec"><summary>Rules</summary><p class="small">Conquest: bring ${t.decks || 3} decks with different Champions and win once with each. Any two decks may share at most ${t.overlap ?? 10} cards. Before each match, each player bans one of the other's decks. ${ps.length > 8 ? 'Swiss rounds, then a top cut.' : 'Single elimination.'} Tournament games count toward ranked ELO.${t.ban?.length ? ` Banned cards: ${t.ban.map(i => esc(BY[i]?.n || i)).join(', ')}.` : ''}</p></details>
      ${ps.length ? `<details class="sec"><summary>Lineups (${ps.length})</summary><div class="tms">${ps.map(u => `<div class="tm"><b>${esc(u)}</b><span class="bar" style="gap:4px">${t.players[u].d.map((c, k) => `<a href="#d=${esc(c)}.${pack({n: u + ' deck ' + (k + 1)})}" title="Open this deck">${champIcon(t.players[u].h[k])}</a>`).join('')}</span></div>`).join('')}</div></details>` : ''}
    </article>`;
  }).join('') : '<p class="mute" style="margin-top:14px">No tournaments right now. Check back soon!</p>');
  if (/^\d{4,20}$/.test(CUPS.topic || '')) $('totopic').href = tTopic(); else $('totopic').removeAttribute('href');
  clearInterval(tourView.t); tourView.t = setInterval(() => {
    if ($('v-tour').hidden) return clearInterval(tourView.t);
    for (const b of document.querySelectorAll('#tobody [data-end]')) {const ms = Date.parse(b.dataset.end) - Date.now(); if (ms <= 0) return tourView(); b.textContent = left(ms)}
  }, 3e4);
  $('tobody').onkeydown = e => {if (e.key === 'Enter' && e.target.matches('[data-mc]')) e.target.click()};
  $('tobody').onclick = e => {
    const s = e.target.closest('[data-sign]'), b = e.target.closest('[data-ban]'), l = e.target.closest('[data-loss]'), g = e.target.closest('[data-tgive]'), find = id => L.find(t => t.id === id);
    if (s) signDialog(find(s.dataset.sign));
    if (b) copyCode('rcg-ban:' + b.dataset.ban, 'Ban code');
    if (l && confirm('Report that you lost this match? Only post it if you really lost.')) copyCode('rcg-loss:' + l.dataset.loss, 'Result code');
    if (g) prizeDialog(find(g.dataset.tgive), CUPS.topic);
    const mc = !e.target.closest('a') && e.target.closest('[data-mc]'); if (mc) {const [tid, mid] = mc.dataset.mc.split('|'), t = find(tid); matchCentre(t, t.matches.find(m => m.id === mid))}
  };
}

function matchCentre(t, m) {       // the public view of one match: both lineups, who banned what, and where to watch
  const foe = n => m.p.find(x => x !== n), side = n => {
    const P = t.players[n], banned = String(m.b?.[foe(n)] ?? '');       // b[name] is what that player banned
    return `<div class="mcs${m.w === n ? ' won' : m.w ? ' lost' : ''}"><div class="bar"><h3 style="margin:0">${esc(n)}</h3>${m.w === n ? '<span class="pill">Winner</span>' : ''}</div>
      <div class="mcd">${P.d.map((c, k) => {const h = P.h[k], out = String(h) === banned; return `<a class="mck${out ? ' out' : ''}" href="#d=${esc(c)}.${pack({n: n + ': ' + (BY[h]?.n || 'deck')})}" title="View this deck">${BY[h] ? art(BY[h]) : ''}<b>${esc(BY[h]?.n || 'Deck ' + (k + 1))}</b>${out ? `<span class="stamp">Banned by ${esc(foe(n))}</span>` : ''}</a>`}).join('')}</div>
      <small class="mute">${m.b?.[n] ? `Banned ${esc(BY[m.b[n]]?.n || '')}.` : 'Hasn\'t banned yet.'}</small></div>`;
  };
  dialog(`<div class="bar"><span class="pill">${m.w ? 'Finished' : 'Live'}</span><span class="mute small">${esc(t.title)} · ${esc(roundName(m.id.split('-')[0]))}</span></div>
    <h2 style="margin:6px 0 12px">${m.p.map(esc).join(' <span class="mute">vs</span> ')}</h2><div class="mcw">${m.p.map(side).join('')}</div>
    ${m.w ? '' : `<div class="bar" style="margin-top:12px"><span class="small mute">Watch live:</span>${m.p.map(n => `<a class="btn" target="_blank" rel="noopener" href="https://dulst.com/randomcg/user/${encodeURIComponent(n)}">${esc(n)}'s view</a>`).join('')}</div><p class="mute small">Opens the player's Dulst profile. Press Spectate there, and the player is asked to allow it.</p>`}
    <p class="mute small">Each deck opens in the deck builder. Bans show up here within 15 minutes of being posted.</p><div class="bar"><button data-close>Close</button></div>`);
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
  const by = prizeBy(), banBy = new Map(CARDS.map(c => [c.n.toLowerCase(), c]));
  const row = () => `<div class="bar tzp" style="margin-top:6px"><select aria-label="Prize type"><option value="i">Card or collectible</option><option value="x">Other</option></select><input type="text" list="tocards" maxlength="80" placeholder="Card or collectible name" aria-label="Prize" style="flex:1"><button class="tzx" aria-label="Remove prize" title="Remove">×</button></div>`;
  const place = p => `<div class="tzpl" data-place="${p}"><div class="bar"><b style="width:70px">${placeName(p)}</b><button data-addp>Add a prize</button></div><div class="tzrows">${p === 1 ? row() : ''}</div></div>`;
  dialog(`<h2>Host a tournament</h2><datalist id="tocards">${prizeOpts()}</datalist>
    <label class="fld">Title<input type="text" id="tot" maxlength="60" placeholder="RCG Winter Cup"></label>
    <label class="fld">Short note (optional)<input type="text" id="ton" maxlength="200" placeholder="Matches start Saturday 8pm"></label>
    <label class="fld">Signups close<input type="datetime-local" id="toe" style="width:100%;margin-top:4px"></label>
    <label class="fld">Most cards two decks may share<input type="number" id="too" min="0" max="41" value="10" style="width:90px;margin-top:4px"></label>
    <label class="fld">Banned cards (optional, separate with commas)<input type="text" id="tob" list="tocards" placeholder="Potato, Outplay"></label>
    <div class="fld">Prizes <span class="mute small">Add as many as you like to each place, or none at all. Cards and collectibles (collectibles and Exclusives are at the top of the list) are given with the Give prizes button. "Other" is anything you hand out yourself, like coins or a role.</span><div id="tozp">${[1, 2, 3, 4].map(place).join('')}</div></div>
    <p id="toerr" class="bad" role="alert" style="margin:10px 0 0"></p><div class="bar"><a class="btn pri" id="togo" href="https://github.com/${ISSUES}" target="_blank" rel="noopener">Create on GitHub</a><button data-close>Cancel</button></div>
    <p class="mute small" style="margin-top:10px">This opens GitHub with the tournament filled in. Press Commit there. Only you can save it; anyone else's reaches you as a request to approve. With 8 players or fewer it's single elimination; with more, Swiss rounds then a top 4 or top 8.</p>`);
  $('tozp').onclick = e => {e.target.closest('.tzx')?.parentElement.remove(); if (e.target.closest('[data-addp]')) e.target.closest('.tzpl').querySelector('.tzrows').insertAdjacentHTML('beforeend', row())};
  $('tozp').onchange = e => {const r = e.target.closest('.tzp'), [k, i] = r.children; if (e.target === k) {i.placeholder = k.value === 'i' ? 'Card or collectible name' : '500 coins'; k.value === 'i' ? i.setAttribute('list', 'tocards') : i.removeAttribute('list')}};
  $('togo').onclick = e => {       // a real link, so no popup blocker stops it: a problem cancels the click and says why
    const err = m => {e.preventDefault(); $('toerr').textContent = m};
    const title = $('tot').value.trim(), end = new Date($('toe').value), ban = [], prizes = [];
    for (const n of $('tob').value.split(',').map(x => x.trim()).filter(Boolean)) {const c = banBy.get(n.toLowerCase()); if (!c) return err(`No card called "${n}"`); ban.push(c.i)}
    for (const r of dlg.querySelectorAll('.tzp')) {
      const [k, i] = r.children, p = {value: r.closest('.tzpl').dataset.place}, v = i.value.trim(); if (!v) continue;
      if (k.value === 'x') {prizes.push({p: +p.value, x: v}); continue}
      const c = by.get(v.toLowerCase()); if (!c) return err(`No card called "${v}". Pick "Other" for prizes that aren't cards`); prizes.push({p: +p.value, i: c.i});
    }
    if (prizes.length > 20) return err('20 prizes at most');
    if (!title) return err('Give it a title'); if (!(end > Date.now())) return err('Pick a signup close time in the future');
    const id = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 22) || 'cup') + '-' + Date.now().toString(36).slice(-4);
    const file = {id, title, ...$('ton').value.trim() && {note: $('ton').value.trim()}, signupEnds: end.toISOString(), decks: 3, overlap: Math.max(0, Math.min(41, +$('too').value || 0)), ban, prizes};
    $('toerr').textContent = ''; $('togo').href = `https://github.com/${ISSUES}/new/main?filename=tournaments/${id}.json&value=${encodeURIComponent(JSON.stringify(file, null, 1))}`;
  };
}
$('tohost').onclick = hostTour;
