#!/usr/bin/env python3
"""A shared rabbithole's relay: what each listener in it does, told to all of them.

Justin, #connectome, 17 Dec 2026, 01:23Z: "We need multiplayer capabilities. I want "Share this rabbithole", and
then it will sync with another listener - the procession of songs will stay consistent, and any change that any of
them makes (chase to here, etc) will reflect on everyone else's."

The listeners agree; this only carries. A room is a name of letters and digits. A listener posts where the
rabbithole stands (the song on now, how far in, whether it plays, what is queued after it) to /together/<room>,
and hears every post to the room on /together/<room>/events (Server-Sent Events), the room's newest first. The
newest is the one with the higher `seq`, a tie going to the higher `by`: every listener decides the same way, so
they come to the same rabbithole whatever order the posts arrive in. Nothing is kept on disk; a room nobody has
posted to or listened in for a day is forgotten.

And who is listening at all, shared rabbithole or not (Justin, #connectome, 29 Dec 2026, 01:12Z: "I'd like for
rabbithole to be a little more multiplayer-by-default. For example, if others are listening, I'd like to see what
they're listening to. And I'd like to show how many total people are listening."). Each player with a song on says
which to /together/here, again every so often while it plays, and is answered with how many are listening and what is
on, by song (class Here). It is asked and answered, not a stream: a stream holds a thread, and every page open would
have had one. A listener is a random name the answer never gives out; nobody's own name is asked for or kept.

Python's standard library only. python3 together.py [port] [host]
"""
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
MOST_FROM_ONE = 60             # listeners at one address: a house, or a room full of people on one wifi
MOST_SAID = 40                 # songs in an answer; the count is of everybody
MOST_SAYING = 2048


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
            for ear in r['ears']:
                ear.append(post)
                ear.event.set()
        return True


def words(value, most):
    """A string fit to pass on: printable, and no longer than most; None for anything else."""
    return value if isinstance(value, str) and 0 < len(value) <= most and value.isprintable() else None


class Here:
    """Who is listening, and to what: kept in memory for as long as each goes on saying so, and nowhere else."""

    def __init__(self):
        self.lock = threading.Lock()
        self.on = {}               # who -> {'cid', 'song', 'from': address, 'since': time, 'seen': time}

    def hear(self, who, cid, song, address, now=None):
        """A listener says what is on; cid None: nothing, they have stopped. False where there is no room for them."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            was = self.on.get(who)
            if cid is None:
                self.on.pop(who, None)
                return True
            if was is None and (len(self.on) >= MOST_HERE
                                or sum(1 for x in self.on.values() if x['from'] == address) >= MOST_FROM_ONE):
                return False
            since = was['since'] if was and was['cid'] == cid else now
            self.on[who] = {'cid': cid, 'song': song, 'from': address, 'since': since, 'seen': now}
            return True

    def forget(self, now):
        for who in [w for w, x in self.on.items() if now - x['seen'] > STAYS]:
            del self.on[who]

    def tell(self, now=None):
        """How many are listening, and what is on: the song most are on first, then the one that came on last."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            songs = {}
            for x in self.on.values():
                row = songs.setdefault(x['cid'], {'cid': x['cid'], 'song': x['song'], 'n': 0, 'since': 0})
                row['n'] += 1
                row['since'] = max(row['since'], x['since'])
            rows = sorted(songs.values(), key=lambda r: (-r['n'], -r['since'], r['cid']))[:MOST_SAID]
            return {'listening': len(self.on), 'now': [{k: r[k] for k in ('cid', 'song', 'n')} for r in rows]}


class Ear(list):
    def __init__(self):
        super().__init__()
        self.event = threading.Event()


ROOMS = Rooms()
LISTENERS = Here()


class Handler(BaseHTTPRequestHandler):
    server_version = 'together/1'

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

    def say_here(self):
        body = json.dumps(LISTENERS.tell(), separators=(',', ':')).encode()
        self.send_response(200)
        self.cors()
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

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
        # Caddy writes the address it was asked from, and drops any the asker wrote; the last is Caddy's in any case.
        address = (self.headers.get('X-Forwarded-For') or self.client_address[0]).split(',')[-1].strip()
        if not LISTENERS.hear(who, cid, words(said.get('song'), 300), address):
            return self.plain(503, 'too many listeners')
        self.say_here()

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
        m = ROOM.match(self.path)
        if not m or not m.group(2):
            return self.plain(404, 'no such room')
        r = ROOMS.room(m.group(1))
        if r is None:
            return self.plain(503, 'too many rooms')
        ear = Ear()
        with ROOMS.lock:
            if len(r['ears']) >= MOST_EARS:
                return self.plain(503, 'the room is full')
            r['ears'].append(ear)
            if r['last'] is not None:
                ear.append(r['last'])               # the room as it stands, first
                ear.event.set()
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
                ear.event.wait(BEAT)
                with ROOMS.lock:
                    posts, ear[:] = list(ear), []
                    ear.event.clear()
                if not posts:
                    self.wfile.write(b': beat\n\n')
                for post in posts:
                    self.wfile.write(b'data: ' + json.dumps(post, separators=(',', ':')).encode() + b'\n\n')
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with ROOMS.lock:
                r['ears'] = [e for e in r['ears'] if e is not ear]   # by itself: two empty ears are equal lists


def serve(port=8765, host='127.0.0.1'):
    httpd = ThreadingHTTPServer((host, port), Handler)
    httpd.daemon_threads = True
    httpd.serve_forever()


if __name__ == '__main__':
    serve(int(sys.argv[1]) if len(sys.argv) > 1 else 8765, sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1')
