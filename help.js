// ---------- hands-on tours: a spotlight and an arrow show what to click, and the real click moves on ----------
// Step: at (what to point at), say, and one of: nothing (press Got it), click (click it), done (true once the player has done it).
// Optional: allow (extra part that stays usable), skip (what Skip does instead), start (runs before the step), off (leave this step out).
const touch = matchMedia('(hover:none)').matches;
const TOURS = {
  home: {tab: null, steps: [
    {at: 'header a[href="#start"]', say: 'Rank cards here.'}, {at: 'header a[href="#deck"]', say: 'Build decks here.'},
    {at: 'header a[href="#packs"]', say: 'See what is in every pack.'},
    {at: 'header a[href="#analysis"]', say: 'Stats and the card map.'}, {at: 'header a[href="#changelog"]', say: 'Buffs, nerfs and new cards.'},
    {at: 'header a[href="#cardle"]', say: 'Guess the daily card.'}, {at: 'header a[href="#public"]', say: "See other people's lists."}],
    next: ['start', 'deck', 'import', 'export', 'packs', 'analysis', 'map', 'changelog', 'cardle', 'public']},
  start: {tab: 'start', name: 'Tier lists', steps: [
    {at: '#tpls .tpl', say: 'Pick what to rank. Click this one.', click: 1},
    {at: () => document.body.classList.contains('dragging') ? $('tiers') : document.querySelector('#pool .t'), say: touch ? 'Hold this card, then drag it into a tier.' : 'Drag this card into a tier.', done: () => ranked(L) > 0, skip: () => move([poolShown()[0].i], 0)},
    {at: '#tiers .t', say: 'Point at it to read it.', done: () => !$('hov').hidden, wait: 1500, off: touch},
    {at: '#go-rate', say: 'Faster way: click Quick rate.', click: 1},
    {at: '#v-rate [data-rate]', say: 'Click a tier to place this card.', click: 1},
    {at: '#v-rate [data-done]', say: 'Now go back to your list.', click: 1},
    {at: '#tiers .lab', say: 'Click a letter to rename it or change its color.'},
    {at: '#png', say: 'Save it as a picture.'}, {at: '#share', say: 'Or share it with a link.'}], next: ['deck']},
  deck: {tab: 'deck', name: 'Deck builder', start: () => {D = blank(); dopt.own = false; Object.assign(dflt, {q: '', t: '', c: '', m: ''}); for (const i of ['dq', 'dt', 'dc', 'dm']) $(i).value = ''}, steps: [
    {at: '#dpool .t', say: 'Click a card to add it.', click: 1},
    {at: '[data-d=wizard]', say: 'Or get a full deck made. Click here.', click: 1},
    {at: '#w-go', say: 'Pick a class if you want. Then click Build deck.', click: 1, allow: '#dlg select'},
    {at: '.score', say: "Your deck's score. Higher is better."},
    {at: '[data-d=report]', say: 'Tips for this deck are further down. Click here.', click: 1},
    {at: '#report .tips .tip', say: "What's good and what's missing. Fix it finds cards for you."},
    {at: '#report .fs', say: 'How easy the deck is to get for free.'},
    {at: '[data-d=ideas]', say: 'Finds better cards for your deck.'},
    {at: '[data-d=decks]', say: 'Your decks are saved in here.'},
    {at: '[data-d=more]', say: 'Share, import and export are in here.'}], next: ['import', 'export']},
  import: {tab: 'deck', name: 'Import from Dulst', steps: [
    {at: '[data-d=more]', say: 'Click More.', click: 1}, {at: '#dlg [data-m=import]', say: 'Click Import from Dulst.', click: 1},
    {at: '#iu', say: 'Type your Dulst username.', free: 1},
    {at: '#ib', say: 'Drag this up to your bookmarks bar. Only needed once.', free: 1},
    {at: '#dlg a[href*="randomcg"]', say: 'Then open Dulst and click Sync RCG in your bookmarks.'}], next: ['export']},
  export: {tab: 'deck', name: 'Export to Dulst', start: () => {if (!sum(listOf(D.cards))) {D = blank(); D.cards = generate({}).cards}}, steps: [
    {at: '[data-d=more]', say: 'Click More.', click: 1}, {at: '#dlg [data-m=export]', say: 'Click Export to Dulst.', click: 1},
    {at: '#xs', say: 'This copies a script with your deck in it.'}, {at: '#dlg li:nth-child(2)', say: 'Open Dulst and log in.'},
    {at: '#dlg li:nth-child(3)', say: 'Press these keys on Dulst.'}, {at: '#dlg li:nth-child(4)', say: 'Paste, press Enter, done!'}], next: ['packs']},
  packs: {tab: 'packs', name: 'Packs', steps: [
    {at: '#pkbest', say: 'Which pack to open next. Link Dulst to see yours.', off: () => !PACKS.packs.length},
    {at: '#pkbody .pk', say: 'Click a pack to see its cards.', click: 1},
    {at: '#pkgrid .t', say: touch ? 'Tap a card to see how to get it.' : 'Click a card to see how to get it.', done: () => !$('pop').hidden, wait: 1500, skip: () => {}},
    {at: '#v-pack a[href="#packs"]', say: 'Go back to all packs.', start: () => closePop(), click: 1}], next: ['analysis']},
  analysis: {tab: 'analysis', name: 'Analysis', start: () => {$('ac').value = ''; analysisView()}, steps: [
    {at: '#ac', say: 'Pick any class.', done: () => $('ac').value, skip: () => {$('ac').value = 'Pokemon'; analysisView()}},
    {at: '.kp', say: 'Quick numbers, and what the class is missing.'}, {at: '#abody .curve', say: 'How many cards at each cost.'},
    {at: '#abody .wide .cards', say: 'Units with the most stats for their cost.'}], next: ['map']},
  map: {tab: 'map', name: 'Connections map', start: () => {if ($('mc').value || !$('mh').checked || !G) {$('mc').value = ''; $('mh').checked = true; makeGraph()} else {pick = fly = before = null; fitMap(); info()}}, steps: [
    {at: '#mapbox', top: 1, say: 'Every dot is a card or class. Click one!', done: () => pick, skip: () => focusOn(G.n.find(v => v.hub)), wait: 900},
    {at: '#mapbox', top: 1, say: 'Scroll to zoom. Drag to move.', free: 1},
    {at: '#mapbox', top: 1, say: 'Click empty space to go back.', start: () => pick || focusOn(G.n.find(v => v.hub)), done: () => !pick, skip: () => focusOn(null)},
    {at: '#mq', say: 'Find any card by name.'}], next: ['changelog']},
  changelog: {tab: 'changelog', name: 'Changelog', start: () => {$('lgk').value = $('lgq').value = ''}, steps: [
    {at: '#lgsum', say: 'Green arrow is a buff. Red arrow is a nerf.'},
    {at: '#lgbody .chg', say: 'Each change shows the old and new numbers or words.', off: () => !CHANGES.length},
    {at: '#lgbody details:not([open]) summary', say: 'Older days are folded. Click one to open it.', off: () => new Set(CHANGES.map(x => x.d)).size < 2},
    {at: '#lgk', say: 'Show only buffs, nerfs or new cards.'}], next: ['cardle']},
  cardle: {tab: 'cardle', name: 'Cardle', start: () => {cg = null}, steps: [
    {at: '#cgform', say: 'Type any card name, then press Enter.', done: () => cg?.g.length, skip: () => guess(guessable()[0].n), allow: '#cgform *'},
    {at: '#cgrows .cgr:nth-child(2)', say: 'Green is right. Yellow is close. Arrows: higher or lower.'},
    {at: '#cgclue', say: 'More guesses unlock a picture and the effect.'},
    {at: '#cgprac', say: 'Play extra rounds here. The daily card is the same for everyone.'}], next: ['public']},
  public: {tab: 'public', name: 'Public', steps: [
    {at: '#picks a', say: 'Click View to look at a list.', click: 1}, {at: '#v-view [data-copy]', say: 'This saves your own copy to change.'},
    {at: '#v-view a[href="#public"]', say: 'Go back.', click: 1}, {at: '#comm', say: "Players' lists show up here. Add yours with Share, then Submit to Public."}], next: ['home']},
};
let T = null;       // the running tour: {key, steps, k, keep, timer, since, moving}
const shade = $('shade'), tip = $('tip'), findAt = s => typeof s.at === 'string' ? document.querySelector(s.at) : s.at();
const ARROW = '<svg class="arr" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 36 20H26v17H14V20H4z"/></svg>';
function tour(key) {
  if (T) endTour(true); dlg.close(); closePop();
  T = {key, steps: TOURS[key].steps.filter(s => !(typeof s.off === 'function' ? s.off() : s.off)), k: -1, keep: {lists: {...lists}, L, hist, decks: {...decks}, D, dhist, lastWiz, own: dopt.own}}; practice = true; ls.set('toured', 1);
  if (TOURS[key].tab) go(TOURS[key].tab); TOURS[key].start?.(); if (TOURS[key].tab) route();
  T.timer = setInterval(place, 80); stepTo(0);
}
function stepTo(k) {
  if (!T) return; const s = T.steps[k]; T.k = k; T.moving = false; T.since = Date.now(); if (!s) return finish();
  s.start?.(); tip.className = '';
  tip.innerHTML = `${ARROW}<p aria-live="polite">${s.say}</p><div class="bar"><span class="dots" aria-label="Step ${k + 1} of ${T.steps.length}">${T.steps.map((_, i) => `<i${i === k ? ' class="on"' : ''}></i>`).join('')}</span>${s.click || s.done ? '<button data-t="skip">Skip</button>' : '<button class="pri" data-t="next">Got it</button>'}<button data-t="end" aria-label="Close the tour">✕</button></div>`;
  const e = findAt(s); if (e) {const r = e.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 70) e.scrollIntoView({block: r.height > innerHeight * .7 ? 'start' : 'center'})}
  place(); if (!s.free) tip.querySelector('[data-t]')?.focus({preventScroll: true});
}
function onward(ms = 60) {if (!T || T.moving) return; T.moving = true; const t = T, k = T.k; setTimeout(() => T === t && T.k === k && stepTo(k + 1), ms)}
function place() {       // runs all the time, so it follows scrolling, redraws and windows opening
  if (!T) return; const home = dlg.open ? dlg : document.body; for (const n of [shade, tip]) if (n.parentNode !== home) home.append(n);
  const s = T.steps[T.k]; if (!s) {shade.hidden = false; tip.hidden = false; Object.assign(shade.style, {left: '50%', top: '50%', width: 0, height: 0}); tip.style.left = (innerWidth - tip.offsetWidth) / 2 + 'px'; tip.style.top = (innerHeight - tip.offsetHeight) / 2 + 'px'; return}
  if (s.done && !T.moving && s.done()) onward(s.wait || 350);
  const e = findAt(s), r = e?.getBoundingClientRect();
  if (!r?.width) {       // the player closed a window: go back to the last step that still works
    shade.hidden = tip.hidden = true; if (Date.now() - T.since > 1500 && !T.moving) {let k = T.k - 1; while (k >= 0 && !findAt(T.steps[k])?.getBoundingClientRect().width) k--; k < 0 ? endTour() : stepTo(k)} return;
  }
  T.since = Date.now(); shade.hidden = tip.hidden = false;
  const L0 = Math.max(4, r.left - 6), T0 = Math.max(4, r.top - 6), R0 = Math.min(innerWidth - 4, r.right + 6), B0 = Math.min(innerHeight - 4, r.bottom + 6), w = tip.offsetWidth, h = tip.offsetHeight, gap = 52, cx = (L0 + R0) / 2;
  Object.assign(shade.style, {left: L0 + 'px', top: T0 + 'px', width: R0 - L0 + 'px', height: B0 - T0 + 'px'});
  let side = B0 + gap + h < innerHeight ? 'below' : T0 - gap - h > 0 ? 'above' : L0 - gap - w > 0 ? 'left' : R0 + gap + w < innerWidth ? 'right' : 'in', x = Math.max(8, Math.min(cx - w / 2, innerWidth - w - 8)), y = side === 'below' ? B0 + gap : T0 - gap - h;
  if (side === 'left' || side === 'right') {x = side === 'left' ? L0 - gap - w : R0 + gap; y = Math.max(8, Math.min((T0 + B0) / 2 - h / 2, innerHeight - h - 8))}
  if (side === 'in') {y = s.top ? T0 + 12 : B0 - h - 12; if (s.top) x = L0 + 12}
  if (tip.className !== side) tip.className = side;
  tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.style.setProperty('--ax', Math.max(24, Math.min(cx - x, w - 24)) + 'px'); tip.style.setProperty('--ay', Math.max(20, Math.min((T0 + B0) / 2 - y, h - 20)) + 'px');
}
function finish() {
  tip.className = 'in'; const n = TOURS[T.key].next;
  tip.innerHTML = `<p>${T.key === 'home' ? 'What do you want to learn?' : 'Nice, you got it!'}</p><div class="bar">${n.map(k => `<button class="${n.length < 3 ? 'pri' : ''}" data-t="go" data-k="${k}">${TOURS[k].name ? (n.length < 3 ? 'Next: ' : '') + TOURS[k].name : 'All tours'}</button>`).join('')}<button data-t="end">Done</button></div>`;
  dlg.close(); place(); tip.querySelector('button').focus({preventScroll: true});
}
function endTour(quiet) {       // practice lists and decks go away, the player's own come back
  if (!T) return; clearInterval(T.timer); const k = T.keep, tab = TOURS[T.key].tab; T = null; practice = false; shade.hidden = tip.hidden = true; dlg.close(); document.body.append(shade, tip);
  ({lists, L, hist, decks, D, dhist, lastWiz} = k); dopt.own = k.own; if (tab === 'map') focusOn(null); if (tab === 'analysis') $('ac').value = ''; if (tab === 'cardle') cg = null; if (L) filters(); if (quiet) return;
  const v = tab || location.hash.slice(1); location.hash === '#' + v ? route() : go(v || 'start');
}
const usable = t => T && (tip.contains(t) || T.steps[T.k] && (findAt(T.steps[T.k])?.contains(t) || T.steps[T.k].allow && t.closest?.(T.steps[T.k].allow)));
for (const type of ['pointerdown', 'click', 'contextmenu', 'dblclick']) addEventListener(type, e => {
  if (!T) return; const s = T.steps[T.k], stop = () => {e.preventDefault(); e.stopImmediatePropagation()};
  if (tip.contains(e.target)) {       // handled here, so a window behind the bubble never sees it
    if (type !== 'click') return e.stopImmediatePropagation(); stop(); const b = e.target.closest('button'), d = b?.dataset; if (!d) return;
    if (d.t === 'end') endTour(); if (d.t === 'go') tour(d.k); if (d.t === 'next') onward(0); if (d.t === 'skip' && !T.moving) {s.click ? findAt(s)?.click() : (s.skip?.(), onward(s.wait || 200))} return;
  }
  if (!usable(e.target) || T.moving) {stop(); if (type === 'click' && !T.moving) {shade.classList.remove('nudge'); void shade.offsetWidth; shade.classList.add('nudge')} return}
  if (type !== 'click' || s.free || s.done || s.allow && !findAt(s).contains(e.target)) return;
  if (!s.click) stop(); onward(s.click ? 120 : 0);
}, true);
addEventListener('keydown', e => {if (T && e.key === 'Escape') {e.preventDefault(); e.stopImmediatePropagation(); endTour()}}, true);
addEventListener('scroll', place, true); addEventListener('resize', place);
$('help').onclick = () => tour('home');
for (const b of document.querySelectorAll('[data-tour]')) b.onclick = () => tour(b.dataset.tour);
function tourHello() {       // offered once, and never on top of a shared link
  if (ls.get('toured', 0) || Object.keys(lists).length || Object.keys(decks).length || dlg.open || !$('v-view').hidden) return; ls.set('toured', 1);
  dialog('<h2>New here?</h2><p>Want a quick tour? You can find it later under Help.</p><div class="bar"><button class="pri" id="hy">Show me around</button><button data-close>No thanks</button></div>'); $('hy').onclick = () => tour('home');
}
