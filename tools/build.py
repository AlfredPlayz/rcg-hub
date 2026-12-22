"""Refresh the site from Dulst: cards.json, art sheets, meta.json (cards in top players' decks), packs.json, changes.json.
Runs daily from .github/workflows/update.yml. By hand: pip install pillow && python3 tools/build.py"""
import collections, concurrent.futures as cf, datetime, difflib, html, io, json, os, re, sys, time, urllib.request
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
GAME, API = '52013748', 'https://dulst.com/api/dulst/52013748'
HIDDEN = {100, 101, 102, None}     # tokens, bosses, placeholders: not playable
TYPES = {'unit': 'u', 'spell': 's', 'equip': 'e', 'hero': 'h', 'battleSoul': 'b'}
ATK_ICON, HP_ICON = 'f5ce58c4', 'a7e5470d'
read = lambda p, d: json.load(open(p)) if os.path.exists(p) else d
def write(p, o): json.dump(o, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
def get(url, tries=3):
    for k in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        except Exception:
            if k == tries - 1: raise
            time.sleep(3 * (k + 1))

everything = json.loads(get(API + '/game')); raw = [c for c in everything if c.get('type') in TYPES]
game = json.loads(get(API + '/gameSettings'))['game']; settings = game['properties']
if len(raw) < 700: sys.exit(f'Only {len(raw)} cards came back, so nothing was changed')
byname = {c['title'].strip().lower(): c for c in raw}


def text(c):
    h = c.get('effectsDescription') or ''
    h = re.sub(r'<img[^>]*' + ATK_ICON + r'[^>]*>', ' ATK', h)
    h = re.sub(r'<img[^>]*' + HP_ICON + r'[^>]*>', ' HP', h)
    h = re.sub(r'<br\s*/?>|</p>|</li>', '\n', h)
    h = html.unescape(re.sub(r'<[^>]+>', '', h))
    return re.sub(r'[ \t]+', ' ', re.sub(r'\n\s*\n+', '\n', h)).strip()


def num(v):
    try: return int(float(v))
    except (TypeError, ValueError): return None


def props(c):
    out = {}
    for p in c.get('customCardProperties') or []:
        if isinstance(p, dict): out.update(p)
    return out


def walk(o, fn):
    if isinstance(o, dict):
        fn(o)
        for v in o.values(): walk(v, fn)
    elif isinstance(o, list):
        for v in o: walk(v, fn)


def synergy(c):
    """Read the card's effect code. gives = what it supplies, cares = what it rewards."""
    gives, cares = set(), set()
    effects = [e for e in (c.get("effects") or []) if isinstance(e, dict)]
    for e in effects:
        trig = (e.get('effectTrigger') or {}).get('primary')
        trig = trig if isinstance(trig, list) else [trig]
        act = (e.get('action') or {}).get('primary')
        tgt = e.get('target') or {}
        crit = tgt.get('criteria') or {}
        mine = crit.get('player') in (None, 'owner')
        if 'cardDraw' in trig or 'postDraw' in trig: cares.add('draw')
        if 'damaged' in trig: cares.add('heal')
        if any(t and 'summonUnit' in t for t in trig): cares.add('wide')
        if act in ('create and summon', 'summon unit') : gives.add('wide')
        if act in ('add card to hand', 'draw card custom', 'conjure', 'send to hand'): gives.add('draw')
        if act in ('deal damage', 'target and deal damage'): gives.add('damage')
        if act in ('heal', 'give health'): gives.add('heal')
        if act == 'modify stats' and mine and crit.get('from') == 'board' and crit.get('passing') is None:
            cares.add('wide')  # buffs your board: rewards going wide
        if act == 'silence': gives.add('control')
    def crit_fn(d):
        cr = d.get('criteria')
        if not isinstance(cr, dict): return
        own = cr.get('player') in (None, 'owner')
        if cr.get('class') and own:
            for k in str(cr['class']).split('&&'):
                k = k.strip()
                if k and k not in ('Variant', 'Event'): cares.add('class:' + k)
        if cr.get('name'):
            n = str(cr['name']).strip()
            if n.lower() in byname and n.lower() != c['title'].strip().lower(): cares.add('name:' + byname[n.lower()]['nid'])
        ty = cr.get('type')
        if own and cr.get('from') in ('hand', 'deck', 'afterlife') and ty in ('spell', 'equip'):
            cares.add('type:' + ty)
    walk(effects, crit_fn)
    t = text(c).lower()
    if not effects:  # no code: fall back on keywords in the card text
        if re.search(r'summon', t): gives.add('wide')
        if re.search(r'\bdraw|add .* to your hand', t): gives.add('draw')
        if re.search(r'deal \d+ damage', t): gives.add('damage')
        if re.search(r'\bheal', t): gives.add('heal')
        if re.search(r'whenever you (cast|play) a spell|spells? cost', t): cares.add('type:spell')
        if re.search(r'friendly (units|minions)|your (other )?units have', t): cares.add('wide')
    # Legacy goes off when that unit itself is destroyed. So it fits cards that destroy your own units, bring units back, or repeat it
    bad = r'legacy: (destroy all allied|deal 1 damage to your champion|give your opponent|all allied [^.]* lose)'       # a Legacy nobody wants to set off
    if c['type'] == 'unit' and re.search(r'\blegacy\b[^:\n]*:', t) and not re.search(bad, t): gives.add('legacy')
    if re.search(r"(destroy|sacrifice) (a |an |target |another )*((friendly|allied) unit|ally\b)|destroy (all units|a random unit)", t): gives.add('sac'); cares.add('legacy:sac')
    if re.search(r'recur (a|an|a random)( allied)? (unit|card)\b|summon a random unit from your afterlife', t): cares.add('legacy:back')
    if re.search(r"allied unit's legacy", t): cares.add('legacy:twice')
    if re.search(r'whenever an? (?!enemy|opposing)(\w+ ){1,2}dies', t): cares.add('sac')
    if props(c).get('rank') or re.search(r'(how many|or more [\w ]*)cards (you have )?in your shadow realm|your rank\b|summon a unit from your shadow realm', t): cares.add('rank')
    if c['type'] == 'spell': gives.add('type:spell')
    if c['type'] == 'equip': gives.add('type:equip')
    return sorted(gives), sorted(cares)



def fills(t):
    """How many cards this puts in your own Shadow Realm (what Rank counts), and whether they are there from the start."""
    m = re.search(r'start with (\d+)[^.\n]* in your shadow realm|start of the match: shuffle (\d+)[^.\n]* into your shadow realm', t)
    if m: return int(m[1] or m[2]), 1
    m = re.search(r"\b(put|place|add|send|select|choose)\b[^\n]*\b(in|into) (your|the|their) shadow realm(?! instead)", t)
    if not m or 'destroy your shadow realm' in t: return 0, 0
    n = re.search(r'\b(\d+) (copies|cards|studs)', m[0]); n = 4 if 'of each color' in m[0] else int(n[1]) if n else 1
    return n * (2 if re.search(r"at the (start|end) of|power \(0\)", t[max(0, m.start() - 90):m.start() + 1]) else 1), 0


cards = []
for c in raw:
    p = props(c); g, k = synergy(c); mx = str(c.get('max') or '')
    r = {'i': str(c['nid']), 'n': c['title'].strip(), 't': TYPES[c['type']], 'c': num(c.get('cost')), 'a': num(c.get('atk')), 'h': num(c.get('dur') if c['type'] == 'equip' else c.get('health')),
         'r': num(c.get('rarity')), 'cl': [x for x in (c.get('class') or []) if x], 'x': text(c), 'g': g, 'k': k}
    if mx in ('1', '2', '3'): r['m'] = int(mx)
    n, first = fills(text(c).lower())
    if n: r['sr'] = n
    if first: r['sr0'] = 1
    base = p.get('countAs')
    if not base and 'Variant' in r['cl']:
        b = re.sub(r'\s*\(.*?\)\s*$', '', r['n'])
        if b != r['n']: base = b
    if base and base.lower() in byname: r['v'] = str(byname[base.lower()]['nid'])
    if r['r'] in HIDDEN: r['hid'] = 1
    if c.get('effects') and not r['x'] and 'hid' not in r: r['nt'] = 1      # has code but no text
    names = set(); walk(c.get('effects') or [], lambda d: names.add(d['name'].strip().lower()) if isinstance(d.get('name'), str) else None)
    r['tk'] = [str(byname[n]['nid']) for n in sorted(names) if n in byname and byname[n]['nid'] != c['nid']][:8]
    cards.append(r)
BY = {c['i']: c for c in cards}
for r in cards:     # variants with no effect code work like their base card
    b = BY.get(r.get('v'))
    if b and not r['g'] and not r['k']: r['g'], r['k'] = b['g'], b['k']; r['x'] = r['x'] or b['x']
RAW = {str(c['nid']): c for c in raw}
help_ = {k: v for k, v in settings.items() if isinstance(v, dict)}
# keywords a player should see even when the card text leaves them out
KEYS = ('vanguard combatant rush haste snipe cannotAttack overload immune piercing thorns elusive spellPower defense hidden '
        'frenzy splash shield poison lifesteal stealth regenerating duration undiscardable descent gemini disintegrating '
        'zombified advanceable drawFirst twist rank gladiator echo dust duality bleeding dedicated generate chaos sacrifice unsearchable field').split() + ['last life', 'knocked-back']
label = lambda k: (lambda n: n[:1].upper() + n[1:])(help_.get(k, {}).get('nameDisplay') or re.sub(r'([A-Z])', r' \1', k).capitalize())

named = {}
for c in sorted(cards, key=lambda c: 'hid' not in c): named[c['n'].lower()] = c   # playable card wins a name clash
def find(n):
    n = n.strip(' .,!').lower()
    for t in (n, n.rstrip('s'), re.sub(r'ies$', 'y', n)):
        if t in named: return named[t]
# unquoted mentions: only multi-word names, so "Hope" or "Water" in a sentence is not mistaken for a card
multi = sorted((c for c in named.values() if ' ' in c['n'] and len(c['n']) > 5), key=lambda c: -len(c['n']))

def related(c):
    t, out = c['x'], []
    add = lambda r: out.append(r['i']) if r and r is not c and r['i'] not in out else None
    for q in re.findall(r'["“]([^"”\n]{2,60})["”]', t): add(find(q))
    left = re.sub(r'["“][^"”\n]{2,60}["”]', ' ', t)
    for m in multi:
        if re.search(r'(?<!\w)' + re.escape(m['n']) + r's?(?!\w)', left):
            add(m); left = left.replace(m['n'], ' ')
    for i in c.get('tk', []): add(BY.get(i))          # named only in the effect code
    return out[:12]


out = []
for c in cards:
    p = props(RAW[c['i']])
    r = {k: c[k] for k in ('i', 'n', 't', 'c', 'a', 'h', 'r', 'cl', 'x', 'v', 'hid', 'g', 'k', 'm', 'nt', 'sr', 'sr0') if c.get(k) not in (None, '', [])}
    kw = [[k, str(p[k])] for k in KEYS if str(p.get(k, '0')) not in ('0', '', 'None')]
    if kw: r['p'] = kw
    rel = related(c)
    if rel: r['l'] = rel
    out.append(r)
OB = {r['i']: r for r in out}
for r in out:   # a reskin plays exactly like its base card
    b = OB.get(r.get('v'))
    if b and b is not r and all(r.get(k) == b.get(k) for k in ('t', 'c', 'a', 'h', 'x')) \
       and [k for k in r.get('p', []) if k[0] != 'gemini'] == [k for k in b.get('p', []) if k[0] != 'gemini']: r['rs'] = 1


playable = [r for r in out if 'hid' not in r and RAW[r['i']].get('imageGenerated')]
todo = list(playable); seen = {r['i'] for r in playable}
while todo:     # tokens reachable from a playable card
    for i in todo.pop().get('l', []):
        if i not in seen: seen.add(i); todo.append(OB[i])
keep = sorted((r for r in out if r['i'] in seen), key=lambda r: int(r['i']))
assert len({int(r['i']) % 64 ** 4 for r in keep}) == len(keep), 'two cards share a short id, so share links would break'

# Art. Every card keeps its slot forever, so an update only redraws the sheets that changed.
art = read('tools/art.json', {}); dirty = []
for r in keep:
    u = RAW[r['i']].get('imageGenerated'); a = art.get(r['i'])
    if u and not a: art[r['i']] = [len(art), u]; dirty.append(art[r['i']][0])
    elif u and a[1] != u: a[1] = u; dirty.append(a[0])
for r in keep:
    if r['i'] in art: s = art[r['i']][0]; r['s'] = [s // 100, s % 100]
slots = {a[0]: a[1] for a in art.values()}
def draw(name, per, cols, w, h, q, n):
    ids = [s for s in range(n * per, n * per + per) if s in slots]; sh = Image.new('RGB', (w * cols, h * ((ids[-1] - n * per) // cols + 1) if per == 100 else h * (per // cols)), (10, 13, 18))
    with cf.ThreadPoolExecutor(8) as ex: pics = list(ex.map(lambda s: get(slots[s]), ids))
    for s, b in zip(ids, pics):
        im = Image.open(io.BytesIO(b)).convert('RGBA'); k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        x, y = (im.width - w) // 2, (im.height - h) // 2; im = im.crop((x, y, x + w, y + h)); j = s - n * per; sh.paste(im, (j % cols * w, j // cols * h), im)
    sh.save(f'{name}{n}.webp', quality=q, method=5)
for n in sorted({s // 100 for s in dirty}): draw('cards', 100, 10, 200, 248, 70, n)
for n in sorted({s // 20 for s in dirty}): draw('big', 20, 5, 300, 372, 76, n)
if dirty: write('tools/art.json', art)

# What changed since last time
today, old = datetime.date.today().isoformat(), read('cards.json', {'cards': []}); log = []
if old['cards'] and 'g' in {k for c in old['cards'] for k in c}:
    was = {c['i']: c for c in old['cards'] if 'hid' not in c}; now = {c['i']: c for c in keep if 'hid' not in c}
    for i, c in now.items():
        if i not in was: log.append({'d': today, 'i': i, 'n': c['n'], 'k': 'new'}); continue
        f = {k: [was[i].get(k), c.get(k)] for k in ('n', 'c', 'a', 'h', 'x', 'r', 't', 'p') if was[i].get(k) != c.get(k)}
        if f: log.append({'d': today, 'i': i, 'n': c['n'], 'k': 'changed', 'f': f})
    log += [{'d': today, 'i': i, 'n': c['n'], 'k': 'removed'} for i, c in was.items() if i not in now]
if log or not os.path.exists('changes.json'): write('changes.json', (log + read('changes.json', []))[:3000])

gl = {k: [label(k), v['help']] for k, v in help_.items() if v.get('help')}
for k in KEYS: gl.setdefault(k, [label(k), ''])
rows = [(max(s for s in slots if s // 100 == n) % 100) // 10 + 1 for n in range(max(slots) // 100 + 1)]     # picture rows in each cards*.webp
extras = [{'i': str(c['nid']), 'n': c['title'].strip(), 't': 'c', 'r': num(c.get('rarity')), 'cl': [x for x in (c.get('class') or []) if x], 'x': text(c), 'img': c['imageGenerated']}       # collectibles: only for prizes, kept out of decks and tier lists
          for c in everything if c.get('type') == 'collectible' and str(c.get('imageGenerated', '')).startswith('https://')]
new = {'built': today, 'rows': rows, 'kw': gl, 'cards': keep, 'extras': extras}
if any(old.get(k) != new[k] for k in ('rows', 'kw', 'cards', 'extras')): write('cards.json', new)

# What each pack can give: themed packs have a card list, ready-made decks have exact contents. Also which cards are prizes for a boss or quest
try:
    lists = {x['title']: x.get('cards') or {} for x in json.loads(get(API + '/limitedLists'))}; clean = lambda s: re.sub(r'\[.*?\]\s*', '', s).strip(' !'); ok = {r['i'] for r in keep if 'hid' not in r}
    rewards = {clean(a['name']): a['cardReward'] for a in game['achievements'] if 'DeckPreset' in a['id'] or 'deckpreset' in a['id'] if a.get('cardReward')}; packs, ready = [], []; about = lambda s: re.sub(r'\[.*?\]\s*|\(Current Rotation:.*?\)|\(5 cards per pack\)|https?://\S+', '', s or '').strip(); titles = {str(c['nid']): c['title'] for c in everything if c.get('title')}
    sets = json.loads(get(API + '/sets')); from_ach = {c.lower(): 'reward for ' + a['name'].strip(' !') for a in reversed(game['achievements']) for c in a.get('cardReward') or []}; from_set = {c.lower(): 'from ' + s['title'].strip(' !') for s in sets for c in s.get('cardReward') or []}
    ids_of = lambda names: [str(byname[c.lower()]['nid']) for c in names if c.lower() in byname and str(byname[c.lower()]['nid']) in ok]
    for p in game['marketPacks']:
        n, d, held, k = clean(p['name']), about(p.get('description')), lists.get(p.get('listLimitation'), {}), re.search(r'contains (\d+) ', p.get('description') or '')
        k = int(k[1] if k else p.get('count') or 5); ids = sorted(ok & set(held)); twin = difflib.get_close_matches(n, rewards, 1, .9) if 'DECK' in p['name'] else []
        if twin: ready.append({'n': n, 'p': int(p['price']), 'd': d, 'c': dict(collections.Counter(ids_of(rewards[twin[0]])))} | next(({'s': s['cards'].count(titles[i])} for i in map(str, held) for s in sets if i in titles and titles[i] in (s.get('cards') or []) and 'Shard' in titles[i]), {}))       # s: sold one shard at a time, and this many make the deck
        elif ids: packs.append({'n': n, 'p': int(p['price']), 'k': k, 'd': d, 'c': ids})
        elif not p.get('listLimitation'): packs.append({'n': n, 'p': int(p['price']), 'k': k, 'd': d, 'all': 1})       # no list: any card that isn't Exclusive
    won = [{'n': a['name'], 'c': sorted(set(ids_of(a['cardReward'])))} for a in game['achievements'] if a.get('cardReward') and 'deckpreset' not in a['id'].lower()]
    crafts = []       # crafting sets that make a card. need: [card id or item name, how many, where an item comes from]
    for s in sets:
        need = [[*ids_of([n]), n][0:1] + [k] + ([] if ids_of([n]) else [from_ach.get(n.lower()) or from_set.get(n.lower()) or '']) for n, k in collections.Counter(s.get('cards') or []).items()]
        if (made := sorted(set(ids_of(s.get('cardReward') or [])))) and need: crafts.append({'n': s['title'].strip(), 'p': int(s.get('price') or 0), 'need': need, 'c': made})
    if packs: write('packs.json', {'packs': packs, 'decks': ready, 'rewards': [w for w in won if w['c']], 'crafts': crafts})
except Exception as e: print('Packs skipped:', e)

# Cards in top players' public decks. Only totals are stored, never who plays what.
use, decks, players = collections.Counter(), 0, 0
normal = {r['i']: r['v'] for r in keep if r.get('v') and 'Variant' in r.get('cl', [])}       # a variant counts as the card it is a version of
try:
    for p in json.loads(get(API + '/leaderboard/0')):
        got = [d for d in json.loads(get(f"{API}/deck/{urllib.request.quote(p['user'])}")) if sum((d.get('cards') or {}).values()) == 42]
        players += bool(got); decks += len(got); time.sleep(.5)
        for d in got: use.update({normal.get(i, i) for i in d['cards'] if i in seen})
    if decks: write('meta.json', {'players': players, 'decks': decks, 'use': dict(sorted(use.items()))})
except Exception as e: print('Top player decks skipped:', e)
print(len(playable), 'playable,', len(keep) - len(playable), 'tokens,', len(dirty), 'new pictures,', len(log), 'card changes,', decks, 'top decks from', players, 'players')
