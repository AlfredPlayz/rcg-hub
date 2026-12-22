// Changelog tab: every card change the daily update found, newest first, with buff and nerf arrows.
const ICON = {
  buff: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#2bd42b" stroke="#000" stroke-width="4"/><path d="M20 8 31 20h-6v11h-10V20H9z" fill="#fff"/></svg>',
  nerf: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#f2231a" stroke="#000" stroke-width="4"/><path d="M20 32 31 20h-6V9h-10v11H9z" fill="#fff"/></svg>',
  rework: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#1f6bff" stroke="#000" stroke-width="4"/><path d="M12 21a8 8 0 1 0 3-7" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M10 9v8h8z" fill="#fff"/></svg>',
  new: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#ffc21a" stroke="#000" stroke-width="4"/><path d="m20 8 3.5 7.6 8.3.9-6.2 5.6 1.8 8.2L20 26l-7.3 4.3 1.8-8.2-6.2-5.6 8.3-.9z" fill="#fff"/></svg>',
  removed: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#777" stroke="#000" stroke-width="4"/><path d="M12 18h16v4H12z" fill="#fff"/></svg>',
};
const KIND = {buff: 'Buff', nerf: 'Nerf', mixed: 'Buff and nerf', rework: 'Effect change', renamed: 'Renamed', new: 'New card', removed: 'Removed', retier: 'AI tier re-rated'};
const STAT = {c: ['Cost', -1], a: ['ATK', 1], h: ['HP', 1]};       // -1: lower is better
const RARN = r => r == null ? 'none' : rar({r})[1];

function verdict(x) {       // buff, nerf, mixed, rework, renamed, new or removed
  if (x.k !== 'changed') return x.k;
  let up = 0, down = 0;
  for (const [q, [s, b]] of Object.entries(x.f)) {
    if (STAT[q]) {const d = ((b ?? 0) - (s ?? 0)) * STAT[q][1]; if (d > 0) up++; if (d < 0) down++}
    if (q === 'r') {const d = RAR.indexOf(rar({r: b ?? 0})) - RAR.indexOf(rar({r: s ?? 0})); if (d) d > 0 ? up++ : down++}
  }
  const text = ['x', 'p', 't'].some(q => x.f[q]);
  return up && down ? 'mixed' : up ? 'buff' : down ? 'nerf' : text ? 'rework' : 'renamed';
}

function wordDiff(a, b) {       // old text with removed words struck out, new words highlighted
  const A = String(a ?? '').split(/(\s+)/), B = String(b ?? '').split(/(\s+)/), n = A.length, m = B.length;
  if (n * m > 4e5) return `<del>${esc(a)}</del> <ins>${esc(b)}</ins>`;
  const L = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0, j = 0, out = '', del = '', ins = '';
  const flush = () => {if (del.trim()) out += `<del>${esc(del.trim())}</del> `; if (ins.trim()) out += `<ins>${esc(ins.trim())}</ins> `; del = ins = ''};
  while (i < n || j < m) {       // changed stretches come out as one struck-out run, then one new run
    if (i < n && j < m && A[i] === B[j] && (/\S/.test(A[i]) || !(del + ins))) {flush(); out += esc(A[i++]); j++}
    else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) ins += B[j++];
    else del += A[i++];
  }
  flush();
  return out.replace(/\n/g, '<br>');
}

function changeLines(x) {
  const kwName = p => KW[p[0]]?.[0] ? withVal(p) : p[0];
  return Object.entries(x.f || {}).map(([q, [a, b]]) => {
    if (STAT[q]) {const better = ((b ?? 0) - (a ?? 0)) * STAT[q][1] > 0; return `<span class="cs ${better ? 'up' : 'dn'}">${STAT[q][0]} ${esc(a ?? 'none')} → <b>${esc(b ?? 'none')}</b></span>`}
    if (q === 'n') return `<span class="cs">Name: ${esc(a)} → <b>${esc(b)}</b></span>`;
    if (q === 'r') return `<span class="cs">Rarity: ${RARN(a)} → <b>${RARN(b)}</b></span>`;
    if (q === 't') return `<span class="cs">Type: ${TYPE[a] || a} → <b>${TYPE[b] || b}</b></span>`;
    if (q === 'p') {
      const s = new Set((a || []).map(kwName)), t = new Set((b || []).map(kwName));
      return [...t].filter(k => !s.has(k)).map(k => `<span class="cs up">+ ${esc(k)}</span>`).join('') + [...s].filter(k => !t.has(k)).map(k => `<span class="cs dn">− ${esc(k)}</span>`).join('');
    }
    if (q === 'x') return `<p class="fxd">${wordDiff(a, b)}</p>`;
    return '';
  }).join('');
}

// AI tier moves (tiers.json, written by hand with each balance pass): a badge on the card's change from the same few days,
// or a row of its own when the card itself didn't change (a re-rating).
const DAYMS = 864e5, gap = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAYMS;
const tierOf = L => DEF.findIndex(d => d[0] === L);
function tierBadge(m) {
  const up = tierOf(m.t) < tierOf(m.f), col = L => COLORS[DEF[tierOf(L)][1]];
  return `<span class="tmv ${up ? 'up' : 'dn'}" title="${esc(m.w || '')}">AI tier <b style="color:${col(m.f)}">${m.f}</b> → <b style="color:${col(m.t)}">${m.t}</b> ${up ? '▲' : '▼'}</span>`;
}
function withTiers(list) {
  const used = new Set(), out = list.map(x => {
    const m = TIERS.filter(m => m.i === x.i && !used.has(m) && gap(m.d, x.d) <= 3).sort((a, b) => gap(a.d, x.d) - gap(b.d, x.d))[0];
    if (m) used.add(m);
    return m ? {...x, tm: m} : x;
  });
  TIERS.filter(m => !used.has(m)).forEach(m => out.push({d: m.d, i: m.i, n: BY[m.i]?.n || m.i, k: 'retier', tm: m}));
  return out.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
}
const logKey = () => CHANGES.length ? CHANGES[0].d + ':' + CHANGES.length : '';
function newDot() {       // dot on the tab when cards changed since the last visit to it
  if (ls.get('seen', null) == null) ls.set('seen', logKey());       // first visit ever: nothing is new to them yet
  const a = document.querySelector('header a[href="#changelog"]'), on = !!CHANGES.length && ls.get('seen', '') !== logKey();
  a.classList.toggle('newdot', on); on ? a.setAttribute('aria-label', 'Changelog, new card changes') : a.removeAttribute('aria-label');
}
const day = d => new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
function changelogView() {
  if (!practice) {ls.set('seen', logKey()); newDot()}
  const want = $('lgk').value, q = $('lgq').value.trim().toLowerCase();
  const all = withTiers(CHANGES).map(x => ({...x, v: verdict(x)})), l = all.filter(x => (!want || x.v === want || want === 'buff' && x.v === 'mixed' || want === 'nerf' && x.v === 'mixed') && (!q || x.n.toLowerCase().includes(q)));
  const count = k => all.filter(x => x.v === k).length;
  const days = [...new Set(l.map(x => x.d))];
  $('lgsum').innerHTML = ['buff', 'nerf', 'rework', 'new'].map(k => `<div><span class="ico">${ICON[k]}</span><b>${count(k) + (k !== 'rework' && k !== 'new' ? count('mixed') : 0)}</b>${KIND[k]}s</div>`).join('');
  $('lgbody').innerHTML = !all.length ? `<p class="mute">No card changes yet. The site checks Dulst once a day, and every buff, nerf, rework and new card will show up here.</p>`
    : !l.length ? '<p class="mute">Nothing matches.</p>'
    : days.map((d, k) => `<details class="lgd"${k && !q && !want ? '' : ' open'}><summary><h3 class="ph">${day(d)}</h3><span class="mute small">${l.filter(x => x.d === d).length} changes</span></summary>${l.filter(x => x.d === d).map(x => {
      const c = BY[x.i], icon = x.v === 'mixed' ? `<span class="two">${ICON.buff}${ICON.nerf}</span>` : ICON[x.v] || ICON.rework;
      return `<div class="chg"${c ? ` data-hov="${c.i}"` : ''}>${c ? art(c) : '<div class="art"></div>'}<div><b>${esc(x.n)}</b> <span class="kd ${x.v}">${KIND[x.v]}</span>${x.tm ? tierBadge(x.tm) : ''}<div>${x.tm?.w && x.k === 'retier' ? `<span class="mute small">${esc(x.tm.w)}</span>` : ''}${x.k === 'changed' ? changeLines(x) : x.k === 'new' && c ? `<span class="mute small">${esc(statLine(c))}</span>` : ''}</div></div><span class="ico big">${icon}</span></div>`;
    }).join('')}</details>`).join('');
}
$('lgk').onchange = $('lgq').oninput = () => changelogView();
