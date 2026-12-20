// ---------- guided tour: a small panel that walks through the tabs ----------
const TOUR = [       // [tab, part to outline, title, text, [button, action, when it shows]]
  ['start', '#tpls', 'Tier lists: pick what to rank', 'Choose a template, like Champions or one class. Your lists save by themselves and show up at the top of this tab.'],
  ['start', '#tpls', 'Tier lists: ranking', 'Drag cards into tiers, or press <b>Quick rate</b> to go through them one at a time. Point at a card to read it, and right-click to keep it open. Click a tier\'s letter to rename or recolor it. When you\'re done, use <b>Save as PNG</b> or <b>Share</b>.'],
  ['deck', '.dpool', 'Deck builder: add cards', 'Click a card to add it. Use the filters to narrow things down, or sort by <b>Best for this deck</b>. A deck is 42 cards with one champion and one battle soul.'],
  ['deck', '#deck', 'Deck builder: let it help', '<b>Deck wizard</b> builds a whole deck for you. <b>Suggest</b> finds cards to add, or swaps once the deck is full. The score goes up with stronger cards, better synergy and a smoother mana curve. All your decks are under <b>My decks</b>.'],
  ['deck', '[data-d=more]', 'Import from Dulst', 'Go to <b>More</b>, then <b>Import from Dulst</b>. Type your username and drag the <b>Sync RCG</b> button to your bookmarks bar. After that, clicking it on Dulst brings over your decks and the cards you own. Then you can tick <b>Only cards I own</b>.', ['Set up import', () => importDialog()]],
  ['deck', '[data-d=more]', 'Export to Dulst', 'Open your deck, then go to <b>More</b> and <b>Export to Dulst</b>. Copy the script, open Dulst while logged in, open the console, paste it and press Enter. It\'s added as a new deck.', ['Show the steps', () => exportDialog(), () => sum(listOf(D.cards))]],
  ['analysis', '#abody', 'Analysis', 'See the cost curve, which units have the most or fewest stats for their cost, what top players use, and what each class is missing. Pick a class at the top to look at just that one.'],
  ['map', '#mapbox', 'Connections map', 'Every dot is a card or a class, and lines show what works together. Click a dot to zoom in on its links, and click empty space to go back. Scroll to zoom and drag to move.'],
  ['public', '#v-public', 'Public and sharing', 'Look through the AI\'s rankings and lists from other players. <b>View</b> just looks, and <b>Make a copy</b> saves your own. To add yours, open a list or deck, press <b>Share</b>, then <b>Submit to Public</b>. You choose if people can copy it.'],
];
let tourAt = -1;
function tour(k) {
  for (const e of document.querySelectorAll('.spot')) e.classList.remove('spot');
  const p = $('tour'), s = TOUR[k]; tourAt = s ? k : -1; p.hidden = !s; ls.set('toured', 1); if (!s) return;
  if (location.hash !== '#' + s[0]) {history.pushState(null, '', '#' + s[0]); route()}
  const more = s[4] && (!s[4][2] || s[4][2]());
  p.innerHTML = `<p class="mute small">${k + 1} of ${TOUR.length}</p><h2>${s[2]}</h2><p>${s[3]}</p><div class="bar"><button class="pri" data-go="${k + 1}">${k < TOUR.length - 1 ? 'Next' : 'Finish'}</button>${k ? `<button data-go="${k - 1}">Back</button>` : ''}${more ? `<button data-act>${s[4][0]}</button>` : ''}${k < TOUR.length - 1 ? '<button data-go="-1">Close</button>' : ''}</div>`;
  const t = document.querySelector(s[1]); t?.classList.add('spot'); t?.scrollIntoView({block: t.offsetHeight > innerHeight / 2 ? 'start' : 'center'}); p.querySelector('.pri').focus({preventScroll: true});
}
$('tour').addEventListener('click', e => {const b = e.target.closest('button'); if (b) b.dataset.go ? tour(+b.dataset.go) : TOUR[tourAt][4][1]()});
$('help').onclick = () => tour(0);
addEventListener('keydown', e => {if (e.key === 'Escape' && tourAt >= 0 && !dlg.open) tour(-1)});
function tourHello() {       // offered once, and never on top of a shared link
  if (ls.get('toured', 0) || Object.keys(lists).length || Object.keys(decks).length || dlg.open || !$('v-view').hidden) return;
  $('tour').innerHTML = '<h2>New here?</h2><p>Take a quick tour of the tabs. You can open it later with the Help button.</p><div class="bar"><button class="pri" data-go="0">Show me around</button><button data-go="-1">No thanks</button></div>'; $('tour').hidden = false;
}
