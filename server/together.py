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


class Ear(list):
    def __init__(self):
        super().__init__()
        self.event = threading.Event()


ROOMS = Rooms()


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

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_POST(self):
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
