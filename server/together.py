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
on, by song (class Here). It is asked and answered, not a stream: a stream holds a thread, and every page open would
have had one. A listener is a random name the answer never gives out.

And two things a listener may add to that (Justin, 01:46Z the same night: "let's definitely give people the option to
show their names, and to listening along"). Their name: the one they are signed in to the wiki as, and only as the wiki
itself says it (class Wiki), so nobody is shown as anybody else. And their rabbithole, to be listened along with: where
it stands is said with the song, and heard by whoever follows on /together/along/<key>/events. The key is given out in
the answer and is good for hearing alone: nothing is posted there, so whoever listens along moves nobody's music.

Python's standard library only. python3 together.py [port] [host] [the wiki's host:port on this box]
"""
import hashlib
import http.client
import json
import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOM = re.compile(r'^/together/([a-z0-9]{6,40})(/events)?/?$')
MOST_BODY = 64 * 1024          # a post: a song, a queue of at most a few dozen, a few words on each
MOST_ROOMS = 2000
MOST_EARS = 64                 # listeners in one room
IDLE = 24 * 3600               # a room forgotten after a day of nothing
BEAT = 20                      # a comment down every stream this often, so no proxy shuts a quiet one

HERE = re.compile(r'^/together/here/?$')     # four letters: no room's name, which has six at least
WHO = re.compile(r'^[a-z0-9]{6,40}$')
STAYS = 75                     # a listener is here this long after saying so: three of the player's beats, and some
MOST_HERE = 5000
MOST_FROM_ONE = 60             # listeners at one address: a house, or a room full of people on one wifi; and rabbitholes
                               # to be dug along with, played or paused, and streams held open
MOST_SAID = 40                 # songs in an answer; the count is of everybody
MOST_SAYING = 8 * 1024
MOST_NAMED = 12                # people told of on one song, by name or to listen along with; the count is of everybody

ALONG = re.compile(r'^/together/along/([a-z0-9]{6,40})/events/?$')     # no room's address: a room has no third part
RESTS = 600                    # a rabbithole paused is still there to be listened along with for ten minutes
STARTING = 60                  # a relay just started doesn't know yet who is on: nobody is called gone until then
MOST_AHEAD = 3                 # songs said to be coming, to whoever listens along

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


def song_of(value):
    """A song as it is passed on, out of what somebody said: {'cid', 'song', 'mark'}, or None where it is none."""
    cid = words(value.get('cid'), 400) if isinstance(value, dict) else None
    if cid is None:
        return None
    mark = value.get('mark') if isinstance(value.get('mark'), dict) else {}
    mark = {k: words(mark.get(k), 200) for k in ('name', 'why') if words(mark.get(k), 200)}
    return {'cid': cid, 'song': words(value.get('song'), 300), 'mark': mark or None}


def stands_of(value):
    """Where a rabbithole stands, out of what its listener said, and nothing else they put in; None where it is no such
    thing. {'seq', 'now': {'cid', 'song', 'mark', 't', 'playing'}, 'queue': [the next few]}"""
    now = song_of(value.get('now')) if isinstance(value, dict) else None
    t = value['now'].get('t') if now else None
    seq = value.get('seq') if now else None
    if not now or type(seq) is not int or type(t) not in (int, float) or not 0 <= t < 1e6:
        return None
    queue = value.get('queue') if isinstance(value.get('queue'), list) else []
    return {'seq': seq, 'now': {**now, 't': t, 'playing': value['now'].get('playing') is True},
            'queue': [q for q in map(song_of, queue[:MOST_AHEAD]) if q]}


class Here:
    """Who is listening, and to what: kept in memory for as long as each goes on saying so, and nowhere else."""

    def __init__(self, now=None):
        self.lock = threading.Lock()
        self.on = {}               # who -> {'cid', 'song', 'from': address, 'since', 'seen': times, 'name', 'with'}
        self.along = {}            # key -> {'from': address, 'last': stands, 'heard': time, 'until': time, 'ears': [Ear]}
        self.began = time.time() if now is None else now

    def hear(self, who, cid, song, address, now=None, name=None, stands=None, along=None):
        """A listener says what is on; cid None: nothing, they have stopped, or paused where they say how they stand.
        name: as the wiki has it. stands: theirs to be listened along with. along: the key of whoever they listen along
        with themselves. False where there is no room for them."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            was = self.on.get(who)
            if cid is None:
                self.on.pop(who, None)
                if key_of(who) in self.along:
                    self.stand(key_of(who), stands, now, RESTS, address)
                return True
            if was is None and (len(self.on) >= MOST_HERE
                                or sum(1 for x in self.on.values() if x['from'] == address) >= MOST_FROM_ONE):
                return False
            since = was['since'] if was and was['cid'] == cid else now
            self.on[who] = {'cid': cid, 'song': song, 'from': address, 'since': since, 'seen': now, 'name': name, 'with': along}
            self.stand(key_of(who), stands if stands and stands['now']['cid'] == cid else None, now, STAYS, address)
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
        for who in [w for w, x in self.on.items() if now - x['seen'] > STAYS]:
            del self.on[who]
        for key in [k for k, a in self.along.items() if now > a['until']]:
            self.gone(key)

    def follow(self, key, now=None):
        """An ear on somebody's rabbithole, which has where it stands in it already. None: there is no such rabbithole;
        False: not that is known yet, or no room."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            a = self.along.get(key)
            if a is None:
                return False if now - self.began < STARTING else None
            if len(a['ears']) >= MOST_EARS:
                return False
            ear = Ear()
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
        """How many are listening, and what is on: the song most are on first, then the one that came on last. On each,
        whoever shows their name or can be listened along with, but the asker, who knows; somebody listening along is
        listened along with by going to whoever they do. To a listener, too: which key is theirs, and how many are
        along with them. Where there are more songs than an answer holds, every address has its first in before any has
        its second: forty made up at one address hid everybody else's (found 29 Dec 2026)."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            songs, theirs = {}, {}
            for w, x in sorted(self.on.items(), key=lambda kv: kv[1]['since']):
                row = songs.setdefault(x['cid'], {'cid': x['cid'], 'song': x['song'], 'n': 0, 'since': 0, 'who': [], 'turn': MOST_HERE})
                row['n'] += 1
                told = theirs.setdefault(x['from'], [])               # the songs of one address, in the order they came on
                if x['cid'] not in told:
                    told.append(x['cid'])
                row['turn'] = min(row['turn'], told.index(x['cid']))
                row['since'] = max(row['since'], x['since'])
                key = x['with'] if x['with'] in self.along else key_of(w) if key_of(w) in self.along else None
                if w != who and (x['name'] or key):
                    row['who'].append({'name': x['name'], 'along': key})
            for r in songs.values():
                r['who'] = sorted(r['who'], key=lambda p: p['name'] is None)[:MOST_NAMED]
            rows = sorted(songs.values(), key=lambda r: (r['turn'], -r['n'], -r['since'], r['cid']))[:MOST_SAID]
            rows.sort(key=lambda r: (-r['n'], -r['since'], r['cid']))
            told = {'listening': len(self.on), 'now': [{k: r[k] for k in ('cid', 'song', 'n', 'who')} for r in rows]}
            if who is not None:
                told['you'] = key_of(who)
                told['along'] = len(self.along.get(key_of(who), {'ears': []})['ears'])
            return told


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


ROOMS = Rooms()
LISTENERS = Here()
THE_WIKI = Wiki()
STREAMS = {}                   # address -> streams it holds open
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
        body = json.dumps(LISTENERS.tell(who=who), separators=(',', ':')).encode()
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
        if not LISTENERS.hear(who, cid, words(said.get('song'), 300), self.address(), along=key,
                              name=self.signed_in() if cid is not None and said.get('named') is True else None,
                              stands=stands_of(said.get('stands'))):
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
        m = ALONG.match(self.path)
        if m:
            return self.along(m.group(1))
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

    def along(self, key):
        """Somebody's rabbithole as it stands, for whoever listens along: heard, and never said to. One that has gone
        says so and ends."""
        ear = LISTENERS.follow(key)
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

    def stream(self, ear, news, ends=False):
        """Server-Sent Events: whatever news() has each time the ear is rung, and a beat where it hasn't, until the
        listener has gone; or, where it ends, the news is that there will be no more. Each is a thread held, so one
        address has only so many; the browser asks again (together-link.js)."""
        at = self.address()
        with STREAMS_LOCK:
            full = STREAMS.get(at, 0) >= MOST_FROM_ONE
            if not full:
                STREAMS[at] = STREAMS.get(at, 0) + 1
        if full:
            return self.plain(503, 'too many from here')
        try:
            self.streaming(ear, news, ends)
        finally:
            with STREAMS_LOCK:
                STREAMS[at] -= 1
                if not STREAMS[at]:
                    del STREAMS[at]

    def streaming(self, ear, news, ends):
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Accel-Buffering', 'no')
        self.end_headers()
        try:
            self.wfile.write(b': here\n\n')
            self.wfile.flush()
            while True:
                if ear is not None:
                    ear.event.wait(BEAT)
                posts = news()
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
