"""Giveaways: read giveaways/*.json (only the repo owner can add these), collect entries from the Dulst
topic, draw winners once a giveaway ends, and note which prizes the owner has given. Writes giveaways.json.

Entries are comments on one Dulst forum topic. Dulst sets each comment's user from the sign-in, so
nobody can join under someone else's name. A comment holding "rcg-give:<id>" joins giveaway <id>.
Deliveries are comments by OWNER holding "rcg-given:<id>:<name>:<card>", posted by the give-prizes script.
"""
import glob, hashlib, json, os, re, sys, time, urllib.request

TOPIC = '76631302'        # the RCG Giveaways topic on Dulst (Etc section)
OWNER = 'alfredplayz'
ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'giveaways.json')
ID, NAME = re.compile(r'^[a-z0-9-]{1,30}$'), re.compile(r'^[\w.-]{1,40}$')


def comments(topic):
    seen, out = set(), []
    for page in range(1, 200):
        req = urllib.request.Request('https://beta.dulst.com/api/comments/page', json.dumps({'r': topic, 'page': page}).encode(), {'Content-Type': 'application/json', 'User-Agent': 'rcg-hub'})
        got = [c for c in json.load(urllib.request.urlopen(req, timeout=30)) if c.get('nid') not in seen]
        if not got: return out
        seen |= {c.get('nid') for c in got}; out += got; time.sleep(.3)
    sys.exit('Too many comment pages')


def draw(gid, names, k):
    """Fair and checkable: the order only depends on the giveaway id and who joined."""
    pool, out = sorted(names), []
    seed = hashlib.sha256((gid + '|' + '\n'.join(pool)).encode()).hexdigest()
    while pool and len(out) < k:
        seed = hashlib.sha256(seed.encode()).hexdigest()
        out.append(pool.pop(int(seed, 16) % len(pool)))
    return out


def ms(s):
    from datetime import datetime
    return int(datetime.fromisoformat(s).timestamp() * 1000)


def build(defs, posts, old, now):
    joined, given = {}, {}
    for c in sorted(posts, key=lambda c: c.get('ct', 0)):
        u, body, ct = c.get('user'), str(c.get('fieldBody', '')), c.get('ct', 0)
        if not isinstance(u, str) or not NAME.match(u): continue
        for gid in re.findall(r'rcg-give:([a-z0-9-]{1,30})', body): joined.setdefault(gid, {}).setdefault(u, ct)
        if u == OWNER:
            for gid, name, card in re.findall(r'rcg-given:([a-z0-9-]{1,30}):([\w.-]{1,40}):(\d{4,20})', body): given.setdefault(gid, set()).add((name, card))
    prev, out = {g['id']: g for g in old.get('list', [])}, []
    for d in defs:
        gid, start, end = d['id'], ms(d['starts']) if d.get('starts') else 0, ms(d['ends'])
        names = sorted(u for u, ct in joined.get(gid, {}).items() if start <= ct < end)
        g = {k: d[k] for k in ('id', 'title', 'note', 'starts', 'ends', 'prizes') if k in d}
        g['e'] = names
        win = prev.get(gid, {}).get('w')       # drawn once, then kept even if someone deletes their comment
        if not win and now >= end:
            cards = [p['i'] for p in d['prizes'] for _ in range(p['w'])]
            win = [[n, c] for n, c in zip(draw(gid, names, len(cards)), cards)]
        if win: g['w'], g['given'] = win, [n for n, c in win if (n, c) in given.get(gid, set())]
        out.append(g)
    return {'topic': TOPIC, 'owner': OWNER, 'list': sorted(out, key=lambda g: g['ends'], reverse=True)}


def check():
    a = draw('x', ['b', 'a', 'c'], 2)
    assert a == draw('x', ['c', 'b', 'a'], 2) and len(set(a)) == 2 and draw('x', ['a'], 3) == ['a']
    d = [{'id': 'g1', 'title': 'T', 'ends': '2026-01-02T00:00:00+00:00', 'prizes': [{'i': '1234', 'w': 1}]}]
    p = [{'user': 'ann', 'fieldBody': 'rcg-give:g1', 'ct': 1}, {'user': 'bob', 'fieldBody': 'rcg-give:g1', 'ct': 2e12},
         {'user': 'x y<', 'fieldBody': 'rcg-give:g1', 'ct': 1}, {'user': 'ann', 'fieldBody': 'rcg-given:g1:ann:1234', 'ct': 3}]
    r = build(d, p, {}, 0)['list'][0]
    assert r['e'] == ['ann'] and 'w' not in r       # bob joined after the end, the odd name is ignored, not drawn yet
    r = build(d, p, {}, 2e12)['list'][0]
    assert r['w'] == [['ann', '1234']] and r['given'] == []       # only OWNER's notes count as given
    p[3]['user'] = OWNER; assert build(d, p, {}, 2e12)['list'][0]['given'] == ['ann']
    assert build(d, [], {'list': [r]}, 2e12)['list'][0]['w'] == [['ann', '1234']]


def main():
    check()
    defs = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'giveaways', '*.json'))):
        d = json.load(open(f))
        assert ID.match(d.get('id', '')) and d['id'] == os.path.basename(f)[:-5], f + ': id must match the file name'
        assert d.get('title') and ms(d['ends']) and d['prizes'] and all(re.match(r'^\d{4,20}$', str(p['i'])) and 0 < int(p['w']) <= 100 for p in d['prizes']), f
        defs.append(d)
    old = json.load(open(OUT)) if os.path.exists(OUT) else {}
    data = build(defs, comments(TOPIC) if TOPIC and defs else [], old, time.time() * 1000)
    if data != old: json.dump(data, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__': main()
