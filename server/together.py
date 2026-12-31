#!/usr/bin/env python3
"""A shared rabbithole's relay: what each listener in it does, told to all of them.

Justin, #connectome, 17 Dec 2026, 01:23Z: "We need multiplayer capabilities. I want "Share this rabbithole", and
then it will sync with another listener - the procession of songs will stay consistent, and any change that any of
them makes (chase to here, etc) will reflect on everyone else's."

The listeners agree; this only carries. A room is a name of letters and digits. A listener posts where the
rabbithole stands (the song on now, how far in, whether it plays, what is queued after it) to /together/<room>,
and hears every post to the room on /together/<room>/events (Server-Sent Events), the room's newest first. The
newest is the one with the higher `seq`, a tie going to the higher `by`: every listener decides the same way, so
they come to the same rabbithole whatever order the posts arrive in. How many are in the room is told to all of them
each time it changes ({"here": 2}, which has no seq and so is no post): whoever sent the link sees that somebody came.
Nothing is kept on disk; a room nobody has posted to or listened in for a day is forgotten.

And who is listening at all, shared rabbithole or not (Justin, #connectome, 29 Dec 2026, 01:12Z: "I'd like for
rabbithole to be a little more multiplayer-by-default. For example, if others are listening, I'd like to see what
they're listening to. And I'd like to show how many total people are listening."). Each player with a song on says
which to /together/here, again every so often while it plays, and is answered with how many are listening and what is
on, by dig and by song (class Here). A dig is what Justin calls one or more people, or devices, playing the same
rabbithole (#connectome, 30 Dec 2026, 02:39Z: "a playlist is a rabbithole, and a dig is the activity of one or more
people / devices playing that rabbithole"): everybody in a room is one, and somebody with whoever listens along with
them, and one listening alone. Two who happen on the same song by themselves are two. One nobody in it is playing is
still a dig, and is told as paused (02:56Z the same night: "Why paused digs not listed? Why don't we just list them as
paused?"). It is asked and answered, not a stream. A listener is a random name the answer never gives out.

Beside it whoever is counted holds a line open, /together/here/<name>/events, which says nothing: it is there to fall when
their page is shut, however it is shut. The goodbye a page says as it goes is lost now and then, and one paused then stood
listed for ten minutes (Justin, 30 Dec, 16:19Z: "I closed the tab like 10 minutes ago and it's still showing").

And two things a listener may add to that (Justin, 01:46Z the same night: "let's definitely give people the option to
show their names, and to listening along"). Their name: the one they are signed in to the wiki as, and only as the wiki
itself says it (class Wiki), so nobody is shown as anybody else. And their rabbithole, to be listened along with: where
it stands is said with the song, and heard by whoever follows on /together/along/<key>/events. The key is given out in
the answer and is good for hearing alone: nothing is posted there, so whoever listens along moves nobody's music.
What is heard is the whole rabbithole: the songs it came by, who was followed from each to the next and why, and all
that is lined up (30 Dec, 02:56Z: "Why only see what's next? Isn't the whole point to share the rabbithole, including
the experience of digging it?"). One who only looks at it hears the same, and is not counted as along (?look=1).

Python's standard library only. python3 together.py [port] [host] [the wiki's host:port on this box]
"""
import hashlib
import http.client
import json
import re
import select
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOM = re.compile(r'^/together/([a-z0-9]{6,40})(/events)?/?$')
MOST_BODY = 128 * 1024         # a post: a song, the hundred before it and the few dozen after it, a few words on each
MOST_ROOMS = 2000
MOST_EARS = 64                 # listeners in one room
IDLE = 24 * 3600               # a room forgotten after a day of nothing
BEAT = 20                      # a comment down every stream this often, so no proxy shuts a quiet one
LOOKS = 1                      # and this often it is looked at whether anybody still holds the other end

CARD = re.compile(r'^/together/([a-z0-9]{6,40})/card/?$')          # what the room's link says of it, to whoever is sent it
HERE = re.compile(r'^/together/here/?$')     # four letters: no room's name, which has six at least
WHO = re.compile(r'^[a-z0-9]{6,40}$')
LINE = re.compile(r'^/together/here/([a-z0-9]{6,40})/events/?$')   # a listener's own; no room's address: a third part
STAYS = 75                     # a listener is here this long after saying so: three of the player's beats, and some
RESTS = 150                    # and one paused, this long: they say so every minute, out of sight (here-line.js)
FALLEN = 5                     # and one whose line has fallen, this long: a browser opens another in one (streaming)
MOST_HERE = 5000
MOST_FROM_ONE = 60             # listeners at one address: a house, or a room full of people on one wifi; and rabbitholes
                               # to be dug along with, played or paused, and streams held open
MOST_SAID = 40                 # digs in an answer, and songs; the counts are of everybody
MOST_SAYING = 128 * 1024       # as a room's post: it says the same
MOST_NAMED = 12                # names told in one dig, and on one song; the count is of everybody

ALONG = re.compile(r'^/together/along/([a-z0-9]{6,40})/events/?(\?look=1)?$')     # no room's address: a room has no third part
STARTING = 60                  # a relay just started doesn't know yet who is on: nobody is called gone until then
MOST_AHEAD = 40                # songs said to be coming, as many as a player says to a room (src/together.js)
MOST_BEHIND = 100              # and songs it came by
NEXT = 3                       # those named in the list of digs, which everybody is sent

WIKI = '127.0.0.1:8080'        # the wiki, on the box this runs on (maybelle-config: pickipedia-vps, docker-wiki)
VOUCHED = 600                  # the wiki's word on who somebody is, good for this long
UNANSWERED = 60                # and its silence, for this


def newer(a, b):
    """Is post a newer than post b (None: anything is)? By seq, then by who sent it, as every listener decides."""
    if b is None:
        return True
    return (a.get('seq', 0), str(a.get('by', ''))) > (b.get('seq', 0), str(b.get('by', '')))


class Rooms:
    def __init__(self):
        self.lock = threading.Lock()
        self.rooms = {}            # name -> {'last': post | None, 'ears': [queue-like lists], 'touched': time}

    def room(self, name):
        now = time.time()
        with self.lock:
            for k in [k for k, r in self.rooms.items() if now - r['touched'] > IDLE and not r['ears']]:
                del self.rooms[k]
            if name not in self.rooms:
                if len(self.rooms) >= MOST_ROOMS:
                    return None
                self.rooms[name] = {'last': None, 'ears': [], 'touched': now}
            self.rooms[name]['touched'] = now
            return self.rooms[name]

    def stands(self, name):
        """Where a room stands, as its newest post has it, passed on as only that (stands_of); None where there is no
        such room, or nothing is on in it. Asking makes no room, and keeps none."""
        with self.lock:
            r = self.rooms.get(name)
            return stands_of(r['last']) if r and r['last'] else None

    def post(self, name, post):
        r = self.room(name)
        if r is None:
            return False
        with self.lock:
            if newer(post, r['last']):
                r['last'] = post
            self.tell(r, post)
        return True

    def tell(self, r, what):
        """To every ear in a room, the lock held."""
        for ear in r['ears']:
            ear.append(what)
            ear.event.set()

    def enter(self, r, ear):
        """An ear in a room, which has the room as it stands in it first. False where the room is full."""
        with self.lock:
            if len(r['ears']) >= MOST_EARS:
                return False
            r['ears'].append(ear)
            if r['last'] is not None:
                ear.append(r['last'])
                ear.event.set()
            self.tell(r, {'here': len(r['ears'])})
            return True

    def leave(self, r, ear):
        with self.lock:
            r['ears'] = [e for e in r['ears'] if e is not ear]       # by itself: two empty ears are equal lists
            self.tell(r, {'here': len(r['ears'])})


def words(value, most):
    """A string fit to pass on: printable, and no longer than most; None for anything else."""
    return value if isinstance(value, str) and 0 < len(value) <= most and value.isprintable() else None


def key_of(who):
    """The key a listener's rabbithole is followed by: theirs for as long as their page is open, whichever relay is
    asked, and no way back to who, which is what posts are made as."""
    return 'a' + hashlib.sha256(('along ' + who).encode()).hexdigest()[:19]


def dig_of(room):
    """What a room's dig is called in the answers, which anybody may read: the room's own name is the way into it."""
    return 'd' + hashlib.sha256(('dig ' + room).encode()).hexdigest()[:19]


def song_of(value):
    """A song as it is passed on, out of what somebody said: {'cid', 'song', 'mark'}, or None where it is none."""
    cid = words(value.get('cid'), 400) if isinstance(value, dict) else None
    if cid is None:
        return None
    mark = value.get('mark') if isinstance(value.get('mark'), dict) else {}
    mark = {k: words(mark.get(k), 200) for k in ('name', 'why') if words(mark.get(k), 200)}
    return {'cid': cid, 'song': words(value.get('song'), 300), 'mark': mark or None}


def walk_of(value):
    """The way a rabbithole came, out of what its listener said: {'hops': [songs, oldest first], 'at': which of them it
    stands on, 'chasing': the picker chased or None, 'mode'}; None where it is no such thing. A hop no song is in is no
    hop, and where one is dropped there is no telling which the others follow: the whole is none."""
    hops = value.get('hops') if isinstance(value, dict) else None
    if not isinstance(hops, list) or not 0 < len(hops) <= MOST_BEHIND:
        return None
    hops, at = [song_of(h) for h in hops], value.get('at')
    if None in hops or type(at) is not int or not 0 <= at < len(hops):
        return None
    return {'hops': hops, 'at': at, 'chasing': words(value.get('chasing'), 200), 'mode': words(value.get('mode'), 20)}


def stands_of(value):
    """Where a rabbithole stands, out of what its listener said, and nothing else they put in; None where it is no such
    thing. {'seq', 'now': {'cid', 'song', 'mark', 't', 'playing'}, 'queue': [what comes next], 'walk': walk_of's, if any}"""
    now = song_of(value.get('now')) if isinstance(value, dict) else None
    t = value['now'].get('t') if now else None
    seq = value.get('seq') if now else None
    if not now or type(seq) is not int or type(t) not in (int, float) or not 0 <= t < 1e6:
        return None
    queue = value.get('queue') if isinstance(value.get('queue'), list) else []
    walk = walk_of(value.get('walk'))
    return {'seq': seq, 'now': {**now, 't': t, 'playing': value['now'].get('playing') is True},
            'queue': [q for q in map(song_of, queue[:MOST_AHEAD]) if q], **({'walk': walk} if walk else {})}


def card_of(room, stands, dig=None):
    """What a room's link says of it (Justin, #connectome, 31 Dec 2026, 20:53Z: "the social card for a Dig Together link
    needs to be much better"), for the card's words (public/rabbithole.html) and its picture (pickipedia's
    tools/dig_picture.py): the songs, the few before the one on, that one and the next, each with who was followed to
    it; which is on ('at'), and how many songs in that is ('in'); whether it plays; and of the dig (Here.dig), who picks,
    where they show their name, and how many are listening. 'state' tells one state from the next, so a picture of it
    is of this one. A room with nothing on has no songs. The room's name is in the asker's hand already."""
    if stands is None:
        return {'songs': []}

    def step(s):
        return {'cid': s['cid'], 'song': s['song'], 'via': (s['mark'] or {}).get('name')}
    walk, on = stands.get('walk') or {'hops': [], 'at': 0}, stands['now']
    so_far = walk['hops'][:walk['at'] + 1]
    if so_far and so_far[-1]['cid'] == on['cid']:
        on = so_far.pop()                                       # the step it is of the walk says who led to it, too
    songs, at = [step(s) for s in so_far[-3:] + [on] + stands['queue'][:1]], len(so_far[-3:])        # not heard yet, it is no step so far
    return {'by': dig['by'] if dig else None, 'n': dig['n'] if dig else 0, 'in': len(so_far) + 1, 'at': at, 'songs': songs,
            'playing': stands['now']['playing'], 'state': hashlib.sha256(json.dumps([songs, at, len(so_far)]).encode()).hexdigest()[:10]}


class Here:
    """Who is listening, and to what: kept in memory for as long as each goes on saying so, and nowhere else."""

    def __init__(self, now=None):
        self.lock = threading.Lock()
        self.on = {}               # who -> {'cid', 'song', 'plays', 'from': address, 'since', 'seen': times, 'name', 'with', 'dig'}
        self.along = {}            # key -> {'from': address, 'last': stands, 'heard': time, 'until': time, 'ears': [Ear]}
        self.lines = {}            # who -> how many lines they hold open: one, or two for a moment as one takes over
        self.fell = {}             # who -> when the last of theirs fell, for those still down as here
        self.began = time.time() if now is None else now

    def opens(self, who):
        """A listener's line is open: here for as long as it is, if they say so."""
        with self.lock:
            self.lines[who] = self.lines.get(who, 0) + 1
            self.fell.pop(who, None)

    def falls(self, who, now=None, was_held=True):
        """It has fallen. Their last: gone in a moment (FALLEN), unless they open another or say something first. One
        there was no room to hold tells nothing."""
        now = time.time() if now is None else now
        with self.lock:
            self.lines[who] -= 1
            if not self.lines[who]:
                del self.lines[who]
                if was_held and (who in self.on or key_of(who) in self.along):
                    self.fell[who] = now

    def sweep(self, now=None):
        """Whoever has gone, gone: whoever is along with them is told now, and not at the next thing anybody asks."""
        with self.lock:
            self.forget(time.time() if now is None else now)

    def hear(self, who, cid, song, address, now=None, name=None, stands=None, along=None, room=None, paused=False):
        """A listener says what is on, playing or paused; cid None: nothing, they have gone (or, a player from before 30
        Dec 2026, paused, where they say how they stand). name: as the wiki has it. stands: theirs to be listened along with. along: the key of whoever they listen along
        with themselves. room: the one they are in, if any. False where there is no room for them."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            self.fell.pop(who, None)
            was = self.on.get(who)
            if cid is None:
                self.on.pop(who, None)
                if key_of(who) in self.along:
                    self.stand(key_of(who), stands, now, RESTS, address)
                return True
            if was is None and (len(self.on) >= MOST_HERE
                                or sum(1 for x in self.on.values() if x['from'] == address) >= MOST_FROM_ONE):
                return False
            since = was['since'] if was and was['cid'] == cid and was['plays'] != paused else now
            self.on[who] = {'cid': cid, 'song': song, 'plays': not paused, 'from': address, 'since': since, 'seen': now,
                            'name': name, 'with': along, 'dig': dig_of(room) if room else None}
            self.stand(key_of(who), stands if stands and stands['now']['cid'] == cid else None, now, RESTS if paused else STAYS, address)
            return True

    def stand(self, key, stands, now, stays, address=''):
        """Where a rabbithole stands, told to whoever listens along; None: it is there no longer, and they are told that.
        One address has room for as many as it has for listeners, those paused with them: a paused one is counted nowhere
        else, and ten thousand of them from one shut the door on everybody (found 29 Dec 2026)."""
        a = self.along.get(key)
        if stands is None:
            if a:
                self.gone(key)
            return
        if a is None:
            if len(self.along) >= 2 * MOST_HERE or sum(1 for x in self.along.values() if x['from'] == address) >= MOST_FROM_ONE:
                return
            a = self.along[key] = {'from': address, 'ears': []}
        a.update(last=stands, heard=now, until=now + stays)
        for ear in a['ears']:
            ear.append('stands')
            ear.event.set()

    def gone(self, key):
        for ear in self.along.pop(key)['ears']:
            ear.append('gone')
            ear.event.set()

    def forget(self, now):
        for who in [w for w, fell in self.fell.items() if now - fell > FALLEN]:
            del self.fell[who]
            self.on.pop(who, None)
            if key_of(who) in self.along:
                self.gone(key_of(who))
        for who in [w for w, x in self.on.items() if now - x['seen'] > (STAYS if x['plays'] else RESTS)]:
            del self.on[who]
            self.fell.pop(who, None)
        for key in [k for k, a in self.along.items() if now > a['until']]:
            self.gone(key)

    def follow(self, key, now=None, look=False):
        """An ear on somebody's rabbithole, which has where it stands in it already; look: it is only looked at. None:
        there is no such rabbithole; False: not that is known yet, or no room."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            a = self.along.get(key)
            if a is None:
                return False if now - self.began < STARTING else None
            if len(a['ears']) >= MOST_EARS:
                return False
            ear = Ear()
            ear.looks = look
            ear.append('stands')
            ear.event.set()
            a['ears'].append(ear)
            return ear

    def unfollow(self, key, ear):
        with self.lock:
            if key in self.along:
                self.along[key]['ears'] = [e for e in self.along[key]['ears'] if e is not ear]

    def heard(self, key, ear, now=None):
        """What an ear has not been told: where the rabbithole stands, with how many seconds ago that was said (no two
        listeners' clocks agree, and this one is asked by both); {'gone': True}; or None, nothing."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            news, ear[:] = list(ear), []
            ear.event.clear()
            a = self.along.get(key)
            if 'gone' in news or a is None:
                return {'gone': True}
            return {**a['last'], 'by': key, 'ago': round(now - a['heard'], 2)} if news else None

    def tell(self, now=None, who=None):
        """How many are listening, the digs there are (digs), going and paused, and the songs that are on, with who shows
        their name on each (songs), which is what the graphs draw. To a listener, too: which dig is theirs, and how many are along with
        them. Where there are more than an answer holds, every address has its first in before any has its second: forty
        made up at one address hid everybody else's (found 29 Dec 2026)."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            on = sorted(self.on.items(), key=lambda kv: kv[1]['since'])
            digs, plays = self.digs(on, who), [(w, x) for w, x in on if x['plays']]
            going = sum(1 for d in digs if d['n'])
            told = {'listening': len(plays), 'going': going, 'resting': len(digs) - going, 'digs': some(digs),
                    'now': some(self.songs(plays, who))}
            if who is not None:
                told['dig'] = next((d['id'] for d in digs if who in d['in']), None)
                told['along'] = sum(1 for e in self.along.get(key_of(who), {'ears': []})['ears'] if not e.looks)
            for d in told['digs']:
                del d['in']
            return told

    def dig(self, room):
        """The dig a room is, as the list has it, or None where nobody in it says they are here."""
        with self.lock:
            return next((d for d in self.digs(list(self.on.items()), None) if d['id'] == dig_of(room)), None)

    def digs(self, on, who):
        """Each dig: how many in it are listening (n), and how many have it paused (rest); who shows their name, but the
        asker; by whoever picks (the last to have picked, in a room), the song on, the one it came by and how (came), how
        many songs in it is, and those lined up next; the key to listen along by, and whose it is."""
        def leads(x):
            return x['with'] not in self.along
        theirs = {key_of(w): x['dig'] or key_of(w) for w, x in on if leads(x)}
        digs = {}
        for w, x in on:
            name = theirs[key_of(w)] if leads(x) else theirs.get(x['with'], x['with'])
            digs.setdefault(name, []).append((w, x))
        out = []
        for name, them in digs.items():
            w, x = max(them, key=lambda m: (leads(m[1]), key_of(m[0]) in self.along, m[1]['plays'], m[1]['since']))
            key = key_of(w) if leads(x) and key_of(w) in self.along else x['with'] if not leads(x) else None
            stands, n = self.along[key]['last'] if key else {'queue': []}, sum(1 for _, m in them if m['plays'])
            walk = stands.get('walk')
            before = walk['hops'][walk['at'] - 1] if walk and walk['at'] else None
            out.append({'id': name, 'cid': x['cid'], 'song': x['song'], 'n': n, 'rest': len(them) - n, 'since': max(m['since'] for _, m in them),
                        'together': any(m['dig'] for _, m in them), 'along': key, 'by': x['name'] if leads(x) else None,
                        'songs': walk['at'] + 1 if walk else None,
                        'came': {'cid': before['cid'], 'song': before['song'], 'mark': walk['hops'][walk['at']]['mark']} if before else None,
                        'next': [{'cid': q['cid'], 'song': q['song']} for q in stands['queue'][:NEXT]],
                        'who': names([(w, x)] + [m for m in them if m[0] != w], who), 'in': [m for m, _ in them],
                        'from': [m['from'] for _, m in them]})
        return out

    @staticmethod
    def songs(on, who):
        songs = {}
        for w, x in on:
            songs.setdefault(x['cid'], []).append((w, x))
        return [{'cid': cid, 'song': them[0][1]['song'], 'n': len(them), 'since': them[-1][1]['since'],
                 'who': names(them, who), 'from': [x['from'] for _, x in them]} for cid, them in songs.items()]


def names(them, who):
    """Those of them who show their name, but the asker, who knows: each once, with how many devices they are on."""
    out = {}
    for w, x in them:
        if w != who and x['name']:
            out[x['name']] = out.get(x['name'], 0) + 1
    return [{'name': k, 'on': n} for k, n in out.items()][:MOST_NAMED]


def some(rows):
    """As many as an answer holds, the most listened to first (so the paused last), then the one that came on last; and
    where there are more, each address's first before any address's second."""
    firsts = {}
    for r in sorted(rows, key=lambda r: r['since']):
        r['turn'] = min(firsts.get(a, 0) for a in r['from'])
        for a in set(r['from']):
            firsts[a] = firsts.get(a, 0) + 1

    def rank(r):
        return (-r['n'], -r['since'], r['cid'])
    kept = sorted(sorted(rows, key=lambda r: (r['turn'],) + rank(r))[:MOST_SAID], key=rank)
    return [{k: v for k, v in r.items() if k not in ('turn', 'since', 'from')} for r in kept]


class Wiki:
    """Who somebody is, by the wiki they are signed in to: asked with the cookies they came with, on this box, and
    kept only as long as they listen."""

    def __init__(self, at=WIKI):
        self.at = at
        self.lock = threading.Lock()
        self.known = {}            # sha256 of the cookies -> (name | None, good until)

    def name(self, cookie, host, now=None):
        now = time.time() if now is None else now
        if not cookie:
            return None
        k = hashlib.sha256(cookie.encode()).digest()
        with self.lock:
            for old in [x for x, (_, until) in self.known.items() if until < now]:
                del self.known[old]
            if k in self.known:
                return self.known[k][0]
        try:
            name, good = self.ask(cookie, host), VOUCHED
        except (OSError, ValueError, http.client.HTTPException):
            name, good = None, UNANSWERED
        with self.lock:
            if len(self.known) < MOST_HERE:
                self.known[k] = (name, now + good)
        return name

    def ask(self, cookie, host):
        """The wiki's own answer. Nobody signed in has no name here, nor has anybody the wiki has blocked."""
        c = http.client.HTTPConnection(self.at, timeout=4)
        try:
            c.request('GET', '/api.php?action=query&meta=userinfo&uiprop=blockinfo&format=json&formatversion=2',
                      headers={'Cookie': cookie, 'Host': host, 'X-Forwarded-Proto': 'https', 'User-Agent': 'together/1'})
            r = c.getresponse()
            if r.status != 200:
                raise ValueError('the wiki answered %d' % r.status)
            info = json.loads(r.read(64 * 1024))['query']['userinfo']
        except (KeyError, TypeError) as e:
            raise ValueError('no answer about anybody') from e
        finally:
            c.close()
        if not isinstance(info, dict) or info.get('anon') or info.get('temp') or not info.get('id') or 'blockid' in info:
            return None
        return words(info.get('name'), 255)


class Ear(list):
    def __init__(self):
        super().__init__()
        self.event = threading.Event()
        self.looks = False         # only looking at a rabbithole, not along with it


ROOMS = Rooms()
LISTENERS = Here()
THE_WIKI = Wiki()
STREAMS = {}                   # (address, kind) -> streams it holds open
STREAMS_LOCK = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    server_version = 'together/1'
    timeout = 60                  # an asker who says nothing, or takes nothing in, for so long is let go

    def log_message(self, *args):
        pass

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')

    def plain(self, code, text=''):
        body = text.encode()
        self.send_response(code)
        self.cors()
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def say_here(self, who=None):
        self.say(LISTENERS.tell(who=who))

    def say(self, what):
        # Caddy runs what an httpInclude brings back as a template of its own, and a room's songs are anybody's words:
        # {{ is written so it is none. JSON has two together nowhere but in a string.
        body = json.dumps(what, separators=(',', ':')).replace('{{', '{\\u007b').encode()
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def address(self):
        """Where the asker is. Caddy writes it, and drops any the asker wrote; the last is Caddy's in any case."""
        return (self.headers.get('X-Forwarded-For') or self.client_address[0]).split(',')[-1].strip()

    def hear_here(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MOST_SAYING:
            return self.plain(413, 'too big')
        try:
            said = json.loads(self.rfile.read(n))
        except ValueError:
            return self.plain(400, 'not JSON')
        who = said.get('by') if isinstance(said, dict) else None
        cid = said.get('cid') if isinstance(said, dict) else None
        if not isinstance(who, str) or not WHO.match(who) or (cid is not None and words(cid, 400) is None):
            return self.plain(400, 'a listener has a by, and a cid or none')
        key = said.get('with') if isinstance(said.get('with'), str) and WHO.match(said['with']) else None
        room = said.get('in') if isinstance(said.get('in'), str) and WHO.match(said['in']) else None
        if not LISTENERS.hear(who, cid, words(said.get('song'), 300), self.address(), along=key, room=room,
                              name=self.signed_in() if cid is not None and said.get('named') is True else None,
                              stands=stands_of(said.get('stands')), paused=said.get('paused') is True):
            return self.plain(503, 'too many listeners')
        self.say_here(who)

    def signed_in(self):
        """The name the asker is signed in to the wiki by, or None. Only for a page of the wiki's own: another site's
        page can have a browser post here with its cookies, and would read in the answer who had come to it."""
        host, origin = self.headers.get('Host') or '', self.headers.get('Origin') or ''
        if not re.fullmatch(r'[A-Za-z0-9.:-]{1,255}', host) or origin.lower() not in ('https://' + host.lower(), 'http://' + host.lower()):
            return None
        return THE_WIKI.name(self.headers.get('Cookie'), host)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_POST(self):
        if HERE.match(self.path):
            return self.hear_here()
        m = ROOM.match(self.path)
        if not m or m.group(2):
            return self.plain(404, 'no such room')
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MOST_BODY:
            return self.plain(413, 'too big')
        try:
            post = json.loads(self.rfile.read(n))
        except ValueError:
            return self.plain(400, 'not JSON')
        if not isinstance(post, dict) or not isinstance(post.get('seq'), int) or not isinstance(post.get('by'), str):
            return self.plain(400, 'a post has a seq and a by')
        if not ROOMS.post(m.group(1), post):
            return self.plain(503, 'too many rooms')
        self.plain(204)

    def do_GET(self):
        if HERE.match(self.path):
            return self.say_here()
        m = LINE.match(self.path)
        if m:
            return self.hold(m.group(1))
        m = ALONG.match(self.path)
        if m:
            return self.along(m.group(1), look=bool(m.group(2)))
        m = CARD.match(self.path)
        if m:
            return self.say(card_of(m.group(1), ROOMS.stands(m.group(1)), LISTENERS.dig(m.group(1))))
        m = ROOM.match(self.path)
        if not m or not m.group(2):
            return self.plain(404, 'no such room')
        r = ROOMS.room(m.group(1))
        if r is None:
            return self.plain(503, 'too many rooms')
        ear = Ear()
        if not ROOMS.enter(r, ear):
            return self.plain(503, 'the room is full')

        def posts():
            with ROOMS.lock:
                said, ear[:] = list(ear), []
                ear.event.clear()
                return said
        try:
            self.stream(ear, posts)
        finally:
            ROOMS.leave(r, ear)

    def along(self, key, look=False):
        """Somebody's rabbithole as it stands, for whoever listens along, or looks: heard, and never said to. One that has
        gone says so and ends."""
        ear = LISTENERS.follow(key, look=look)
        if ear is False:
            return self.plain(503, 'not now')                       # the browser asks again (together-link.js)
        if ear is None:
            return self.stream(None, lambda: [{'gone': True}], ends=True)

        def news():
            said = LISTENERS.heard(key, ear)
            return [said] if said else []
        try:
            self.stream(ear, news, ends=True)
        finally:
            LISTENERS.unfollow(key, ear)

    def hold(self, who):
        """A listener's own line, with nothing on it, held for as long as their page is there."""
        here = LISTENERS
        here.opens(who)
        held = True
        try:
            held = self.stream(Ear(), lambda: [], kind='line')
        finally:
            here.falls(who, was_held=held)
        if held:
            time.sleep(FALLEN + 0.1)
            here.sweep()

    def hung_up(self):
        """Has the other end gone? It has said all it will (a stream is asked for once), so there is something to read
        only when it has shut."""
        waits = select.poll()
        waits.register(self.connection, select.POLLIN | select.POLLHUP | select.POLLERR)
        return bool(waits.poll(0))

    def stream(self, ear, news, ends=False, kind='ear'):
        """Server-Sent Events: whatever news() has each time the ear is rung, and a beat where it hasn't, until the
        listener has gone; or, where it ends, the news is that there will be no more. Each is a thread held, so one
        address has only so many, and as many lines of listeners' own; the browser asks again (together-link.js). False
        where it has no room for this one."""
        at = (self.address(), kind)
        with STREAMS_LOCK:
            full = STREAMS.get(at, 0) >= MOST_FROM_ONE
            if not full:
                STREAMS[at] = STREAMS.get(at, 0) + 1
        if full:
            self.plain(503, 'too many from here')
            return False
        try:
            self.streaming(ear, news, ends, kind)
        finally:
            with STREAMS_LOCK:
                STREAMS[at] -= 1
                if not STREAMS[at]:
                    del STREAMS[at]
        return True

    def streaming(self, ear, news, ends, kind):
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Accel-Buffering', 'no')
        self.end_headers()
        try:
            self.wfile.write(b'retry: 1000\n\n' if kind == 'line' else b': here\n\n')
            self.wfile.flush()
            quiet = 0
            while True:
                if ear is not None and not ear.event.wait(LOOKS):
                    quiet += LOOKS                          # nothing to say: is anybody there to hear it?
                    if self.hung_up():
                        break
                    if quiet < BEAT:
                        continue
                posts, quiet = news(), 0
                if not posts:
                    self.wfile.write(b': beat\n\n')
                for post in posts:
                    self.wfile.write(b'data: ' + json.dumps(post, separators=(',', ':')).encode() + b'\n\n')
                self.wfile.flush()
                if ends and any(post.get('gone') is True for post in posts):
                    break
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass


def serve(port=8765, host='127.0.0.1', wiki=WIKI):
    THE_WIKI.at = wiki
    httpd = ThreadingHTTPServer((host, port), Handler)
    httpd.daemon_threads = True
    httpd.serve_forever()


if __name__ == '__main__':
    serve(int(sys.argv[1]) if len(sys.argv) > 1 else 8765, *sys.argv[2:4])
