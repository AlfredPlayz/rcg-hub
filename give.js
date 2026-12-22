// ---------- giveaways: entries are comments on a Dulst topic, so only the signed-in player can join as themselves ----------
// tools/giveaways.py collects them every 15 minutes, draws the winners and writes giveaways.json
const GID = /^[a-z0-9-]{1,30}$/, GNAME = /^[\w.-]{1,40}$/;
const gOpen = g => Date.now() < Date.parse(g.ends), gStarted = g => !g.starts || Date.now() >= Date.parse(g.starts);
const prizeOpts = () => [...EXTRAS, ...[...CARDS].sort((a, b) => !!a.r - !!b.r)].map(c => `<option value="${esc(c.n)}">${c.t === 'c' ? 'Collectible' : c.r ? '' : 'Exclusive'}</option>`).join('');       // collectibles, then every card with Exclusives first
const prizeBy = () => new Map([...CARDS, ...EXTRAS].map(c => [c.n.toLowerCase(), c]));       // a card name clash goes to the collectible
const left = ms => {const m = Math.max(0, Math.floor(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m % 60}m`};
const topicUrl = () => `https://dulst.com/randomcg/forums/topic/${GIVES.topic}/giveaways`;
const prizeIcons = g => g.prizes.filter(p => BY[p.i]).map(p => `<button class="gc" data-rel="${p.i}" title="${esc(BY[p.i].n)}" aria-label="${p.w} ${esc(BY[p.i].n)}">${art(BY[p.i])}${p.w > 1 ? `<i>${p.w}x</i>` : ''}</button>`).join('');

function giveView() {
  const me = ls.get('user', ''), L = GIVES.list || [];
  if (/^\d{4,20}$/.test(GIVES.topic || '')) $('gvtopic').href = topicUrl(); else $('gvtopic').removeAttribute('href');
  $('gvbody').innerHTML = L.length ? `<div class="pks">${L.map(g => {
    const top = BY[g.prizes[0]?.i], open = gOpen(g), inIt = me && g.e.includes(me), won = (g.w || []).filter(w => w[0] === me);
    const status = !gStarted(g) ? `Opens in <b data-end="${esc(g.starts)}">${left(Date.parse(g.starts) - Date.now())}</b>` : open ? `Ends in <b data-end="${esc(g.ends)}">${left(Date.parse(g.ends) - Date.now())}</b>` : g.w ? 'Winners drawn' : 'Ended, drawing soon';
    return `<div class="pk gv${open ? '' : ' done'}">${top ? `<div class="gvart" style="--rc:${rar(top)[2]}">${bigArt(top)}</div>` : ''}<b>${esc(g.title)}</b>
      <span class="mute small">${status} · ${g.e.length} joined</span>${g.note ? `<p class="small">${esc(g.note)}</p>` : ''}
      <div class="small mute">Prizes</div><div class="bar" style="gap:6px">${prizeIcons(g)}</div>
      ${g.w ? `<div class="small mute">Winners</div><ul class="gvw">${g.w.map(([n, c]) => `<li><b>${esc(n)}</b> <span class="mute">${esc(BY[c]?.n || c)}</span>${g.given.includes(n) ? ' <span class="gvok">Given ✓</span>' : ''}</li>`).join('') || '<li class="mute">Nobody joined</li>'}</ul>` : ''}
      ${won.length ? `<p class="gvok">You won ${won.map(w => esc(BY[w[1]]?.n || w[1])).join(', ')}!</p>` : inIt ? '<p class="gvok">You\'re in ✓</p>' : ''}
      <div class="bar" style="margin-top:auto">${open && gStarted(g) && !inIt ? `<button class="pri" data-join="${esc(g.id)}">Join</button>` : ''}${g.w && g.given.length < g.w.length ? `<button data-give="${esc(g.id)}">Give prizes</button>` : ''}</div></div>`;
  }).join('')}</div>` : '<p class="mute" style="margin-top:14px">No giveaways right now. Check back soon!</p>';
  clearInterval(giveView.t); giveView.t = setInterval(() => {
    if ($('v-give').hidden) return clearInterval(giveView.t);
    for (const b of document.querySelectorAll('#gvbody [data-end]')) {const ms = Date.parse(b.dataset.end) - Date.now(); if (ms <= 0) return giveView(); b.textContent = left(ms)}
  }, 3e4);
  $('gvbody').onclick = e => {const j = e.target.closest('[data-join]'), g = e.target.closest('[data-give]'); if (j) joinDialog(); if (g) prizeDialog(L.find(x => x.id === g.dataset.give))};
}

async function joinGive(hub) {       // a bookmark button: runs on dulst.com, so it can't use anything else from this site
  if (!/(^|\.)dulst\.com$/.test(location.hostname)) return alert('Click this while you are on dulst.com');
  const me = window.user; if (!me || /^anon$/i.test(me)) return alert('Sign in to Dulst first, then click this again');
  try {
    const g = await fetch(hub + 'giveaways.json?x=' + Date.now()).then(r => r.json()), now = Date.now();
    if (!/^\d{4,20}$/.test(g.topic || '')) return alert('Giveaways are not open yet');
    const open = g.list.filter(x => /^[a-z0-9-]{1,30}$/.test(x.id) && now < Date.parse(x.ends) && !(x.starts && now < Date.parse(x.starts)) && !x.e.includes(me));
    if (!open.length) return alert('No giveaways to join right now. You may already be in all of them.');
    if (!confirm(`Join as ${me}?\n\n${open.map(x => '• ' + x.title).join('\n')}\n\nThis posts a short comment on the RCG giveaways topic.`)) return;
    await new Promise((ok, no) => {ty.post('node', {fieldBody: 'Joined! ' + open.map(x => 'rcg-give:' + x.id).join(' '), fieldReference: [g.topic], title: 'Joined a giveaway'}, ok); setTimeout(() => no(Error('Dulst did not answer')), 15000)});
    location.href = hub + '#give';
  } catch (e) {alert('That did not work: ' + e.message)}
}
function joinDialog() {
  const a = 'javascript:' + encodeURIComponent(`void (${joinGive})(${JSON.stringify(site())})`);
  dialog(`<h2>Join a giveaway</h2><p>Joining happens on Dulst, so nobody can enter under your name.</p>
    <p style="margin-top:14px">1. Drag this button up to your bookmarks bar. You only do this once.</p><div class="bar" style="margin-top:6px"><a class="btn pri" id="gjb" draggable="true" href="${esc(a)}">Join RCG giveaways</a><span class="mute small">Can't see the bar? Press ${/Mac/.test(navigator.platform) ? 'Cmd' : 'Ctrl'} + Shift + B</span></div>
    <p style="margin-top:14px">2. <a href="https://dulst.com/randomcg" target="_blank" rel="noopener" style="color:var(--acc)">Open Dulst</a>, sign in, and click <b>Join RCG giveaways</b>. It joins every open giveaway and brings you back here.</p>
    <p class="mute small" style="margin-top:10px">It shows "You're in" here within about 15 minutes. Type your Dulst name below so this page knows which one is you.</p>
    <label class="fld">Your Dulst username<input type="text" id="gju" maxlength="40" autocomplete="off" spellcheck="false"></label>
    <details style="margin-top:14px"><summary style="cursor:pointer">On a phone?</summary><p style="margin-top:8px">Open the <a target="_blank" rel="noopener" href="${topicUrl()}" style="color:var(--acc)">giveaways topic</a> on Dulst and post a comment with these words in it:</p><input type="text" readonly style="width:100%;margin-top:6px" value="${esc((GIVES.list || []).filter(g => gOpen(g) && gStarted(g)).map(g => 'rcg-give:' + g.id).join(' '))}"></details>
    <div class="bar"><button data-close>Done</button></div>`);
  $('gju').value = ls.get('user', ''); $('gju').oninput = () => ls.set('user', $('gju').value.trim());
  $('gjb').onclick = e => {e.preventDefault(); $('gjb').nextElementSibling.textContent = 'Drag it to your bookmarks bar, then click it on Dulst'};
  dlg.addEventListener('close', giveView, {once: true});
}

async function givePrizes(gid, topic, list) {       // runs on dulst.com as the game owner. Dulst refuses giveCard from anyone else
  if (!/(^|\.)dulst\.com$/.test(location.hostname)) return alert('Click this while you are on dulst.com');
  const me = window.user, api = (u, b) => fetch('/api/' + u, b && {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)}).then(r => r.json());
  const count = async (n, c) => +((await api('dulst/52013748/cardlibrary/' + encodeURIComponent(n) + '?x=' + Date.now())).cards || {})[c] || 0;
  try {
    const done = new Set(), seen = new Set();       // already given, from this account's notes on the topic, so a second click gives nothing twice
    for (let p = 1; p < 200; p++) {
      const c = (await api('comments/page', {r: topic, page: p})).filter(x => !seen.has(x.nid)); if (!c.length) break;
      for (const x of c) {seen.add(x.nid); if (x.user === me) for (const m of String(x.fieldBody).matchAll(/rcg-given:([a-z0-9-]+):([\w.-]+):(\d+|x\d+)/g)) if (m[1] === gid) done.add(m[2] + ':' + m[3])}
    }
    const todo = list.filter(([n, c]) => !done.has(n + ':' + c));
    if (!todo.length) return alert('Every prize for this giveaway is already given');
    if (!confirm(`Give these as ${me}?\n\n${todo.map(([n, c, t]) => `• ${t} to ${n}`).join('\n')}`)) return;
    const ok = [], bad = [];
    for (const [n, c, t] of todo) {
      if (c[0] === 'x') {(confirm(`${t} is given by hand. Have you already given it to ${n}? OK marks it given.`) ? ok : bad).push([n, c, t]); continue}
      const was = await count(n, c), r = await new Promise(res => {ty.get('dulst/52013748/giveCard/' + c + '/' + encodeURIComponent(n), res); setTimeout(() => res({}), 15000)});
      (r.status === 'success' && await count(n, c) > was ? ok : bad).push([n, c, t]);
    }
    if (ok.length) await new Promise(res => {ty.post('node', {fieldBody: 'Prizes given! ' + ok.map(([n, c]) => `rcg-given:${gid}:${n}:${c}`).join(' '), fieldReference: [topic], title: 'Prizes given'}, res); setTimeout(res, 15000)});
    alert(`Given: ${ok.length}${bad.length ? `\nNot given (Dulst said no, or the card count didn't go up): ${bad.map(x => x[0]).join(', ')}. Are you signed in as the game owner?` : ''}`);
  } catch (e) {alert('That did not work: ' + e.message)}
}
const prizeName = (g, c) => c[0] === 'x' ? g.prizes?.[+c.slice(1)]?.x || 'Prize' : BY[c]?.n || c;
function prizeDialog(g, topic = GIVES.topic) {
  const list = g.w.filter(([n, c]) => GNAME.test(n) && /^(\d{4,20}|x\d{1,2})$/.test(c) && !g.given.includes(n) && !g.given.includes(n + ':' + c)).map(([n, c]) => [n, c, prizeName(g, c)]);
  const a = 'javascript:' + encodeURIComponent(`void (${givePrizes})(${JSON.stringify(g.id)}, ${JSON.stringify(topic)}, ${JSON.stringify(list)})`);
  dialog(`<h2>Give prizes: ${esc(g.title)}</h2><p class="mute small">For the game owner. Only Dulst admins can give cards, so this does nothing for anyone else.</p>
    <ul class="gvw" style="margin-top:10px">${list.map(([n, , t]) => `<li><b>${esc(n)}</b> gets ${esc(t)}</li>`).join('')}</ul>
    <p style="margin-top:14px">1. Drag this button to your bookmarks bar.</p><div class="bar" style="margin-top:6px"><a class="btn pri" id="gpb" draggable="true" href="${esc(a)}">Give ${esc(g.id)} prizes</a></div>
    <p style="margin-top:14px">2. On dulst.com, signed in as the owner, click it. It asks before giving, checks each card arrived, asks you to confirm prizes you give by hand, and notes what it gave on the topic so nothing is given twice.</p>
    <div class="bar"><button data-close>Done</button></div>`);
  $('gpb').onclick = e => {e.preventDefault(); toast('Drag it to your bookmarks bar, then click it on Dulst')};
}

function hostDialog() {       // makes the giveaway's file. Only the repo owner can save it; anyone else's goes to them as a request
  const opts = prizeOpts(), by = prizeBy();
  const row = () => `<div class="bar gvp" style="margin-top:6px"><input type="text" list="gvcards" placeholder="Card or collectible name" aria-label="Prize card" style="flex:1"><input type="number" min="1" max="100" value="1" aria-label="Winners" style="width:70px"><span class="mute small">winners</span></div>`;
  dialog(`<h2>Host a giveaway</h2><datalist id="gvcards">${opts}</datalist>
    <label class="fld">Title<input type="text" id="gvt" maxlength="60" placeholder="Christmas Giveaway"></label>
    <label class="fld">Short note (optional)<input type="text" id="gvn" maxlength="200"></label>
    <label class="fld">Ends<input type="datetime-local" id="gve" style="width:100%;margin-top:4px"></label>
    <div class="fld">Prizes. Each winner gets one card.<div id="gvps">${row()}</div><button id="gvadd" style="margin-top:6px">Add a prize</button></div>
    <p id="gverr" class="bad" role="alert" style="margin:10px 0 0"></p><div class="bar"><a class="btn pri" id="gvgo" href="https://github.com/${ISSUES}" target="_blank" rel="noopener">Create on GitHub</a><button data-close>Cancel</button></div>
    <p class="mute small" style="margin-top:10px">This opens GitHub with the giveaway filled in. Press Commit there and it goes live within a few minutes. Only you can save it; if someone else does this, it reaches you as a request to approve.</p>`);
  $('gvadd').onclick = () => $('gvps').insertAdjacentHTML('beforeend', row());
  $('gvgo').onclick = e => {       // a real link, so no popup blocker stops it: a problem cancels the click and says why
    const err = m => {e.preventDefault(); $('gverr').textContent = m};
    const title = $('gvt').value.trim(), end = new Date($('gve').value), prizes = [];
    for (const r of dlg.querySelectorAll('.gvp')) {const [n, w] = r.querySelectorAll('input'), c = by.get(n.value.trim().toLowerCase()); if (n.value.trim() && !c) return err(`No card called "${n.value.trim()}"`); if (c) prizes.push({i: c.i, w: Math.min(100, Math.max(1, +w.value || 1))})}
    if (!title) return err('Give it a title'); if (!(end > Date.now())) return err('Pick an end time in the future'); if (!prizes.length) return err('Add at least one prize');
    const id = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 22) || 'giveaway') + '-' + Date.now().toString(36).slice(-4);
    const file = {id, title, ...$('gvn').value.trim() && {note: $('gvn').value.trim()}, ends: end.toISOString(), prizes};
    $('gverr').textContent = ''; $('gvgo').href = `https://github.com/${ISSUES}/new/main?filename=giveaways/${id}.json&value=${encodeURIComponent(JSON.stringify(file, null, 1))}`;
  };
}
$('gvhost').onclick = hostDialog;
