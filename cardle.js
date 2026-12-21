// Cardle: guess the daily card. Each guess shows what matches: green right, yellow close, arrows say higher or lower.
const CDAY0 = Date.UTC(2026, 11, 21) / 864e5;       // puzzle #1
const today0 = () => Math.floor(Date.now() / 864e5);
const hash = s => {let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0};
const guessable = () => CARDS.filter(c => !c.hid && c.s && !isVariant(c));
const dailyCard = d => guessable().reduce((b, c) => hash(d + ':2:' + c.i) < hash(d + ':2:' + b.i) ? c : b);       // same card for everyone that day
let cg = null;       // this round: {ans, g: [ids], daily, done, gaveUp}

const COLS = [
  ['Type', c => TYPE[c.t], 'eq'], ['Cost', c => hasCost(c) ? c.c : null, 'num'], ['ATK', c => 'ueh'.includes(c.t) ? c.a ?? 0 : null, 'num'],
  ['HP', c => 'uh'.includes(c.t) ? c.h ?? 0 : null, 'num'], ['Rarity', c => RAR.indexOf(rar(c)), 'rar']       /* right or wrong only: Exclusive has no place in a higher-lower order */,
  ['Class', c => c.cl || [], 'set'], ['Keywords', c => (c.p || []).map(p => KW[p[0]]?.[0] || p[0]), 'set'],
];
function judge(c, a) {       // [{show, mark: g|y|r, dir: ↑|↓|''}]
  return COLS.map(([, get, how]) => {
    const x = get(c), y = get(a);
    if (how === 'set') {const hit = x.filter(v => y.includes(v)).length; return {show: x.join(', ') || 'None', mark: hit === x.length && x.length === y.length ? 'g' : hit ? 'y' : 'r'}}
    const show = how === 'rar' ? RAR[x][1] : x ?? '—';
    if (x === y) return {show, mark: 'g'};
    if (x == null || y == null || how !== 'num') return {show, mark: 'r'};
    return {show, mark: 'r', dir: y > x ? '↑' : '↓'};
  });
}

// to reset everyone: raise the 2 here, in saveRound and in dailyCard
function cstate() {return ls.get('cardle2', {day: 0, g: [], streak: 0, last: 0, plays: 0, total: 0, best: 0})}
function startRound(daily) {
  const s = cstate(), d = today0();
  if (daily) cg = {ans: dailyCard(d), g: s.day === d ? s.g.filter(i => BY[i]) : [], daily: true, done: s.day === d && s.done, gaveUp: s.day === d && s.gaveUp};
  else {const p = guessable(); cg = {ans: p[Math.floor(Math.random() * p.length)], g: [], daily: false}}
}
function saveRound() {
  if (!cg.daily || practice) return; const s = cstate(), d = today0(), first = cg.done && !(s.day === d && s.done);
  if (first && !cg.gaveUp) {s.streak = s.last === d - 1 ? s.streak + 1 : 1; s.last = d; s.plays++; s.total += cg.g.length; s.best = s.best ? Math.min(s.best, cg.g.length) : cg.g.length}
  if (first && cg.gaveUp) s.streak = 0;
  Object.assign(s, {day: d, g: cg.g, done: cg.done, gaveUp: cg.gaveUp}); ls.set('cardle2', s);
}

function guess(name) {
  if (!cg || cg.done) return; const q = name.trim().toLowerCase(); if (!q) return;
  const p = guessable().filter(c => !cg.g.includes(c.i)), c = p.find(c => c.n.toLowerCase() === q) || p.find(c => c.n.toLowerCase().startsWith(q));
  if (!c) return toast(guessable().some(c => c.n.toLowerCase() === q) ? 'You already guessed that' : 'No card called that');
  cg.g.push(c.i); cg.fresh = 1; if (c === cg.ans) cg.done = true; saveRound(); $('cgq').value = ''; cardleDraw();
}

function shareText() {
  const n = today0() - CDAY0 + 1, sq = {g: '🟩', y: '🟨', r: '🟥'};
  return `RCG Cardle${cg.daily ? ' #' + n : ''}: ${cg.gaveUp ? 'gave up after ' + cg.g.length : cg.g.length + (cg.g.length === 1 ? ' guess' : ' guesses')}\n` +
    cg.g.map(i => judge(BY[i], cg.ans).map(r => sq[r.mark]).join('')).join('\n') + '\n' + site() + '#cardle';
}
const untilNext = () => {const m = Math.ceil(((today0() + 1) * 864e5 - Date.now()) / 6e4); return `${Math.floor(m / 60)}h ${m % 60}m`};

function cardleDraw() {
  const a = cg.ans, n = cg.g.length, blur = Math.max(0, 30 - (n - 3) * 5), s = cstate();
  $('cgmode').innerHTML = cg.daily ? `Daily card #${today0() - CDAY0 + 1}` : 'Practice round';
  $('cgform').hidden = cg.done;
  $('cgq').placeholder = n ? 'Guess another card' : 'Type a card name';
  $('cgrows').innerHTML = `<div class="cgr head"><span>Card</span>${COLS.map(c => `<span>${c[0]}</span>`).join('')}</div>` + [...cg.g].reverse().map((i, k) => {
    const c = BY[i]; return `<div class="cgr${!k && cg.fresh ? ' new' : ''}"><span data-hov="${i}" title="${esc(c.n)}">${art(c)}<b>${esc(c.n)}</b></span>${judge(c, a).map(r => `<span class="${r.mark}">${esc(r.show)}${r.dir ? `<i aria-label="${r.dir === '↑' ? 'higher' : 'lower'}">${r.dir}</i>` : ''}</span>`).join('')}</div>`;
  }).join('');
  const just = cg.fresh; cg.fresh = 0;       // only the guess just made animates
  const txt = (a.x || '').replace(new RegExp(a.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '???');
  $('cgclue').innerHTML = cg.done ? '' : `<div class="cgc"><h3>Picture clue</h3>${n < 3 ? `<p class="mute small">Unlocks after ${3 - n} more ${3 - n === 1 ? 'guess' : 'guesses'}.</p>` : `<div class="cgpic" style="filter:blur(${blur}px) grayscale(${blur ? .6 : 0})">${bigArt(a)}</div>`}</div>
    <div class="cgc"><h3>Effect clue</h3>${n < 6 ? `<p class="mute small">Unlocks after ${6 - n} more ${6 - n === 1 ? 'guess' : 'guesses'}.</p>` : `<p>${esc(txt) || 'This card has no effect text.'}</p>`}</div>`;
  $('cgwin').innerHTML = !cg.done ? '' : `<div class="cgend${just ? ' late' : ''}">${dcard(a)}<div><h2>${cg.gaveUp ? 'It was ' + esc(a.n) : `You got it in ${n}!`}</h2>
    ${cg.daily ? `<p class="mute">New card in ${untilNext()}.</p><div class="kp"><div><b>${s.streak}</b>day streak</div><div><b>${s.plays ? (s.total / s.plays).toFixed(1) : '—'}</b>average guesses</div><div><b>${s.best || '—'}</b>best</div></div>` : ''}
    <div class="bar"><button class="pri" id="cgshare">Share result</button><button id="cgmore">Play a practice round</button>${cg.daily ? '' : '<button id="cgday">Back to the daily card</button>'}</div></div></div>`;
  $('cggive').hidden = cg.done || !n;
  if ($('cgshare')) $('cgshare').onclick = () => copyText(shareText(), 'Result');
  if ($('cgmore')) $('cgmore').onclick = () => {startRound(false); cardleDraw()};
  if ($('cgday')) $('cgday').onclick = () => {startRound(true); cardleDraw()};
}
// Guess box: card rows with pictures while typing, or every card from the arrow button
let sugAt = -1;
function suggest(all) {
  const q = $('cgq').value.trim().toLowerCase(), left = guessable().filter(c => !cg.g.includes(c.i));
  const l = all ? left.sort((a, b) => a.n.localeCompare(b.n)) : !q ? [] : [...left.filter(c => c.n.toLowerCase().startsWith(q)), ...left.filter(c => !c.n.toLowerCase().startsWith(q) && c.n.toLowerCase().includes(q))].slice(0, 40);
  const box = $('cgsug'); sugAt = -1;
  box.hidden = !all && !q; $('cgq').setAttribute('aria-expanded', !box.hidden);
  box.innerHTML = l.length ? l.map(c => `<div class="cgo" role="option" data-n="${esc(c.n)}">${art(c)}<div><b>${esc(c.n)}</b><span>${esc(statLine(c))}</span></div></div>`).join('') : '<p class="mute">No card called that.</p>';
}
const closeSug = () => {$('cgsug').hidden = true; $('cgq').setAttribute('aria-expanded', false)};
function moveSug(d) {
  const o = [...$('cgsug').querySelectorAll('.cgo')]; if ($('cgsug').hidden || !o.length) return;
  sugAt = (sugAt + d + o.length) % o.length; o.forEach((e, k) => e.classList.toggle('on', k === sugAt)); o[sugAt].scrollIntoView({block: 'nearest'});
}
$('cgq').oninput = () => suggest(false);
$('cgq').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {e.preventDefault(); if ($('cgsug').hidden) suggest(true); moveSug(e.key === 'ArrowDown' ? 1 : -1)}
  else if (e.key === 'Escape') closeSug();
  else if (e.key === 'Enter' && sugAt >= 0) {e.preventDefault(); const o = $('cgsug').querySelectorAll('.cgo')[sugAt]; closeSug(); guess(o.dataset.n)}
};
$('cgall').onclick = () => {$('cgsug').hidden ? suggest(true) : closeSug(); $('cgq').focus()};
$('cgsug').onclick = e => {const o = e.target.closest('.cgo'); if (o) {closeSug(); guess(o.dataset.n)}};
addEventListener('pointerdown', e => {if (!e.target.closest?.('.cgbox')) closeSug()});

function cardleView() {if (!cg || cg.daily && cg.ans !== dailyCard(today0())) startRound(!practice); cardleDraw()}
$('cgform').onsubmit = e => {e.preventDefault(); closeSug(); guess($('cgq').value)};
$('cgprac').onclick = () => {startRound(false); cardleDraw()};
$('cggive').onclick = () => {if (!confirm(cg.daily ? 'Give up today’s card? This ends your streak.' : 'Show the answer?')) return; cg.done = cg.gaveUp = true; saveRound(); cardleDraw()};
