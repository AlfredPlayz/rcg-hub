"""Tournaments: read tournaments/*.json (only the repo owner can add these), collect signed comments from the
Dulst topic, check lineups, build the bracket, apply results and bans, and work out who gets the prizes.
Writes tournaments.json. Runs with tools/giveaways.py.

Comments, all signed by Dulst with the poster's real account:
  rcg-tour:<id>:<deck>.<deck>.<deck>   sign up (the latest one before signups close counts)
  rcg-ban:<id>:<match>:<champion nid>  ban one of the opponent's decks in that match
  rcg-loss:<id>:<match>                the loser reports the result, so a winner can't claim a fake win
  rcg-win:<id>:<match>:<name>          only from OWNER: sets or corrects a result
  rcg-given:<id>:<name>:<card>         only from OWNER: prizes given (written by the hub's Give prizes button)
"""
import glob, json, math, os, re
from giveaways import OWNER, NAME, comments, draw, ms

TOPIC = '76631305'        # the RCG Tournaments topic on Dulst (Etc section)
ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'tournaments.json')
B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
SIZE = 42


def short(i):
    n, s = int(i) % 64 ** 4, ''
    for _ in range(4): s, n = B64[n % 64] + s, n // 64
    return s


def lineup_problem(codes, cards, t):
    """None if the lineup follows the rules, else what is wrong. cards: short code -> card from cards.json."""
    if len(codes) != t.get('decks', 3): return f"needs {t.get('decks', 3)} decks"
    ban = {c for c in t.get('ban', [])}
    by = {c['i']: c for c in cards.values()}
    group = lambda c: c['v'] if c.get('v') in by else c['i']
    decks, champs = [], set()
    for k, code in enumerate(codes, 1):
        if not code or len(code) % 5: return f'deck {k} is not a deck code'
        d = {}
        for j in range(0, len(code), 5):
            c, n = cards.get(code[j:j + 4]), code[j + 4]
            if not c or c.get('hid') or not c.get('s') or not n.isdigit() or n == '0': return f'deck {k} has a card that is not allowed'
            if c['i'] in ban or group(c) in ban: return f"deck {k} has {c['n']}, which is banned in this tournament"
            d[c['i']] = d.get(c['i'], 0) + int(n)
        l = [(by[i], n) for i, n in d.items()]
        if sum(n for _, n in l) != SIZE: return f'deck {k} has {sum(n for _, n in l)} cards, not {SIZE}'
        hs = [c for c, _ in l if c['t'] == 'h']
        if len(hs) != 1: return f'deck {k} needs exactly 1 Champion'
        if sum(n for c, n in l if c['t'] == 'b') > 1: return f'deck {k} has more than 1 Battle Soul'
        g = {}
        for c, n in l:
            if c['t'] in 'hb': continue
            g[group(c)] = g.get(group(c), 0) + n
            if g[group(c)] > (by[group(c)].get('m') or 4): return f"deck {k} has too many copies of {c['n']}"
        if hs[0]['i'] in champs: return 'two decks use the same Champion'
        champs.add(hs[0]['i']); decks.append({'h': hs[0]['i'], 'g': g, 'c': d})
    lim = t.get('overlap', 10)
    for a in range(len(decks)):
        for b in range(a + 1, len(decks)):
            same = sum(min(n, decks[b]['g'].get(x, 0)) for x, n in decks[a]['g'].items())
            if same > lim: return f'decks {a + 1} and {b + 1} share {same} cards (most allowed: {lim})'
    return None


def seed_order(p):
    o = [1]
    while len(o) < p: o = [x for s in o for x in (s, 2 * len(o) + 1 - s)]
    return o


def elimination(players, stage, results):
    """Single elimination in seed order, byes to the top seeds. Returns matches and the places once the final is done.
    BYE is an empty slot; None is a winner not decided yet."""
    BYE = ''
    p = 1 << max(1, math.ceil(math.log2(max(2, len(players)))))
    slot = [players[s - 1] if s <= len(players) else BYE for s in seed_order(p)]
    matches, rnd, places = [], 1, []
    while len(slot) > 1:
        nxt, out = [], []
        for k in range(0, len(slot), 2):
            a, b = slot[k], slot[k + 1]
            if a == BYE or b == BYE: nxt.append(b if a == BYE else a); continue
            if a is None or b is None: nxt.append(None); out.append(None); continue
            mid = f'{stage}{rnd}-{k // 2 + 1}'
            w = results.get(mid) if results.get(mid) in (a, b) else None
            matches.append({'id': mid, 'p': [a, b], 'w': w})
            nxt.append(w); out.append(None if w is None else (b if w == a else a))
        places.insert(0, out); slot = nxt; rnd += 1
    return matches, ([[slot[0]]] + places if slot[0] else None)


def swiss(players, rounds, results):
    """Swiss rounds: pair players with the same record, no rematches, the lowest without a bye gets one."""
    wins, met, byes, matches = {p: 0 for p in players}, set(), set(), []
    for r in range(1, rounds + 1):
        order = sorted(players, key=lambda p: (-wins[p], players.index(p)))
        if len(order) % 2:
            b = next((p for p in reversed(order) if p not in byes), order[-1]); byes.add(b); order.remove(b); wins[b] += 1
            matches.append({'id': f's{r}-bye', 'p': [b], 'w': b})
        def pair(l):       # closest record first, backing up when the rest can't avoid a rematch
            if not l: return []
            for x in l[1:]:
                if frozenset((l[0], x)) not in met:
                    rest = pair([y for y in l[1:] if y != x])
                    if rest is not None: return [(l[0], x)] + rest
            return None
        pairs = pair(order) or list(zip(order[::2], order[1::2]))       # no way to avoid one: allow it
        for k, (a, o) in enumerate(pairs, 1):
            mid = f's{r}-{k}'; w = results.get(mid) if results.get(mid) in (a, o) else None
            met.add(frozenset((a, o))); matches.append({'id': mid, 'p': [a, o], 'w': w})
        k = len(pairs)
        if any(m['w'] is None for m in matches): return matches, None, wins
        for m in matches[-k:]: wins[m['w']] += 1
    return matches, sorted(players, key=lambda p: (-wins[p], players.index(p))), wins


def build(defs, posts, cards, old, now):
    by_short = {short(c['i']): c for c in cards}
    prev, out = {t['id']: t for t in old.get('list', [])}, []
    for t in defs:
        tid, close = t['id'], ms(t['signupEnds'])
        mine = [c for c in sorted(posts, key=lambda c: c.get('ct', 0)) if isinstance(c.get('user'), str) and NAME.match(c['user'])]
        signups = {}
        for c in mine:
            for codes in re.findall(r'rcg-tour:' + re.escape(tid) + r':([\w.-]+)', str(c.get('fieldBody', ''))):
                if c['ct'] < close: signups[c['user']] = codes.split('.')
        players, bad = {}, {}
        for u, codes in signups.items():
            why = lineup_problem(codes, by_short, t)
            if why: bad[u] = why
            else: players[u] = [by_short[x[:4]]['i'] for code in codes for x in [code[j:j + 5] for j in range(0, len(code), 5)] if by_short[x[:4]]['t'] == 'h']
        r = {k: v for k, v in t.items() if k in ('id', 'title', 'note', 'signupEnds', 'decks', 'overlap', 'ban', 'prizes')}
        r['players'] = {u: {'h': players[u], 'd': signups[u]} for u in sorted(players)}
        r['bad'] = bad
        if now >= close and len(players) >= 2:
            seeds = prev.get(tid, {}).get('seeds') or draw(tid, list(players), len(players))       # fixed once signups close
            r['seeds'] = seeds
            results, bans = {}, {}
            for c in mine:
                body = str(c.get('fieldBody', ''))
                for mid in re.findall(r'rcg-loss:' + re.escape(tid) + r':([\w-]+)', body): results.setdefault(mid, ('loss', c['user']))
                for mid, champ in re.findall(r'rcg-ban:' + re.escape(tid) + r':([\w-]+):(\d+)', body): bans.setdefault(mid, {}).setdefault(c['user'], champ)
                if c['user'] == OWNER:
                    for mid, w in re.findall(r'rcg-win:' + re.escape(tid) + r':([\w-]+):([\w.-]+)', body): results[mid] = ('win', w)
            def winners(ms_):       # a loss report names the loser, so the winner is the other player in that match
                w = {}
                for m in ms_:
                    x = results.get(m['id'])
                    if x and len(m['p']) == 2: w[m['id']] = x[1] if x[0] == 'win' else (m['p'][1] if x[1] == m['p'][0] else m['p'][0] if x[1] == m['p'][1] else None)
                return w
            def settle(fn):       # each pass can open the next round, so repeat until nothing changes
                res = {}
                for _ in range(64):
                    got = fn(res); new = winners(got[0])
                    if new == res: return got
                    res = new
                return got
            if len(seeds) <= 8:
                matches, places = settle(lambda res: elimination(seeds, 'r', res)); r['format'] = 'elimination'
            else:
                sm, table, wins = settle(lambda res: swiss(seeds, math.ceil(math.log2(len(seeds))), res))
                cut = table[:8 if len(seeds) >= 16 else 4] if table else None
                em, places = settle(lambda res: elimination(cut, 't', res)) if cut else ([], None)
                matches = sm + em; r['format'] = 'swiss'; r['record'] = wins
            for m in matches:
                b = bans.get(m['id'], {})
                if len(m['p']) == 2: m['b'] = {u: b[u] for u in m['p'] if u in b and b[u] in players[m['p'][1] if u == m['p'][0] else m['p'][0]]}
            r['matches'] = matches
            if places:
                r['places'] = places
                # a prize is a card ('i', given by the Give prizes button) or anything else ('x', given by hand); its key is the card id or 'x<index>'
                win = [[n, p.get('i') or f'x{k}'] for k, p in enumerate(t.get('prizes', [])) for n in (places[p['p'] - 1] if p['p'] - 1 < len(places) else []) if n]
                given = {(n, c) for c in mine if c['user'] == OWNER for _, n, c in re.findall(r'rcg-given:(' + re.escape(tid) + r'):([\w.-]+):(\d{4,20}|x\d{1,2})', str(c.get('fieldBody', '')))}
                r['w'], r['given'] = win, [f'{n}:{c}' for n, c in win if (n, c) in given]
        out.append(r)
    return {'topic': TOPIC, 'owner': OWNER, 'list': sorted(out, key=lambda t: t['signupEnds'], reverse=True)}


def check(cards):
    by = {short(c['i']): c for c in cards}
    ok = [c for c in cards if c.get('s') and not c.get('hid') and c['t'] == 'u' and not c.get('v') and not c.get('m')]
    hs = [c for c in cards if c.get('s') and not c.get('hid') and c['t'] == 'h']
    code = lambda h, us, last=1: short(h['i']) + '1' + ''.join(short(u['i']) + '4' for u in us[:10]) + short(us[10]['i']) + str(last)
    decks = [code(hs[k], ok[k * 11:k * 11 + 11]) for k in range(3)]
    t = {'id': 't1', 'decks': 3, 'overlap': 10}
    assert lineup_problem(decks, by, t) is None, lineup_problem(decks, by, t)
    assert 'same Champion' in lineup_problem([decks[0], decks[1], code(hs[0], ok[22:33])], by, t)
    assert 'share 12' in lineup_problem([decks[0], code(hs[1], ok[0:3] + ok[33:41]), decks[2]], by, t)       # 3 cards x4 shared
    assert 'share 10' not in str(lineup_problem([decks[0], code(hs[1], ok[0:2] + [ok[10]] + ok[33:41]), decks[2]], by, t))       # 2x4 + 1 = 9: allowed
    assert lineup_problem([decks[0], code(hs[1], ok[0:2] + [ok[10]] + ok[33:41]), decks[2]], by, t) is None
    assert 'not 42' in lineup_problem([short(hs[0]['i']) + '1' + ''.join(short(u['i']) + '4' for u in ok[:10]), decks[1], decks[2]], by, t)
    assert 'too many copies' in lineup_problem([decks[0][:-1] + '5', decks[1], decks[2]], by, {**t, 'overlap': 99}) or 'not 42' in lineup_problem([decks[0][:-1] + '5', decks[1], decks[2]], by, t)
    assert 'banned' in lineup_problem(decks, by, {**t, 'ban': [ok[0]['i']]})
    names = [f'p{k}' for k in range(10)]
    sign = lambda ns: [{'user': n, 'fieldBody': f'rcg-tour:t1:{".".join(decks)}', 'ct': 1} for n in ns]
    T = [{'id': 't1', 'title': 'T', 'signupEnds': '2026-01-01T00:00:00+00:00', 'decks': 3, 'overlap': 10, 'prizes': [{'p': 1, 'i': '1234'}, {'p': 3, 'i': '5678'}, {'p': 1, 'x': '500 coins'}]}]
    def play(ns, extra=[]):       # everyone reports a loss for the lower name until it ends
        posts = sign(ns) + extra
        for _ in range(20):
            r = build(T, posts, cards, {}, 2e12)['list'][0]
            todo = [m for m in r['matches'] if m['w'] is None]
            if not todo: return r
            posts += [{'user': max(m['p']), 'fieldBody': f"rcg-loss:t1:{m['id']}", 'ct': 3} for m in todo]
        raise AssertionError('never finished')
    r = play(names[:5])
    assert r['format'] == 'elimination' and len(r['matches']) == 4 and r['places'][0] == ['p0'], r['places']
    assert r['w'] == [['p0', '1234']] + [[n, '5678'] for n in r['places'][2]] + [['p0', 'x2']] and r['given'] == []
    note = [{'user': OWNER, 'fieldBody': 'rcg-given:t1:p0:x2 rcg-given:t1:p0:1234', 'ct': 9}, {'user': 'p0', 'fieldBody': 'rcg-given:t1:p0:x2', 'ct': 9}]
    assert sorted(play(names[:5], note)['given']) == ['p0:1234', 'p0:x2']       # the owner's note counts both prizes, p0's own note doesn't
    assert build(T, sign(names[:5]), cards, {}, 0)['list'][0].get('matches') is None       # nothing before signups close
    fake = [{'user': 'p9', 'fieldBody': 'rcg-loss:t1:r1-1', 'ct': 2}]       # not in that match: ignored
    assert all(m['w'] is None for m in build(T, sign(names[:5]) + fake, cards, {}, 2e12)['list'][0]['matches'])
    r = play(names)
    assert r['format'] == 'swiss' and len([m for m in r['matches'] if m['id'].startswith('s1')]) == 5 and len(r['places'][0]) == 1
    assert len({frozenset(m['p']) for m in r['matches'] if m['id'][0] == 's' and len(m['p']) == 2}) == len([m for m in r['matches'] if m['id'][0] == 's' and len(m['p']) == 2])       # no rematches in Swiss


def main():
    defs = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'tournaments', '*.json'))):
        t = json.load(open(f))
        assert re.match(r'^[a-z0-9-]{1,30}$', t.get('id', '')) and t['id'] == os.path.basename(f)[:-5], f + ': id must match the file name'
        assert t.get('title') and ms(t['signupEnds']) and all((re.match(r'^\d{4,20}$', str(p.get('i', ''))) or 0 < len(str(p.get('x', '')).strip()) <= 80) and 1 <= int(p['p']) <= 8 for p in t.get('prizes', [])), f
        defs.append(t)
    cards = json.load(open(os.path.join(ROOT, 'cards.json')))['cards']
    check(cards)
    old = json.load(open(OUT)) if os.path.exists(OUT) else {}
    import time
    data = build(defs, comments(TOPIC) if TOPIC and defs else [], cards, old, time.time() * 1000)
    if data != old: json.dump(data, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__': main()
