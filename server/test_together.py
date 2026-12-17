"""The relay: a post reaches every ear in its room and no other, the newest is what a newcomer hears first."""
import json
import socket
import threading
import time
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

import together


def free_port():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    port = s.getsockname()[1]
    s.close()
    return port


class Stream:
    """An ear on a room: reads the SSE stream in a thread, keeps each post."""

    def __init__(self, base, room):
        self.posts = []
        self.r = urllib.request.urlopen(base + '/together/' + room + '/events', timeout=10)
        threading.Thread(target=self.read, daemon=True).start()

    def read(self):
        try:
            for line in self.r:
                if line.startswith(b'data: '):
                    self.posts.append(json.loads(line[6:]))
        except Exception:
            pass

    def wait(self, n, t=5):
        end = time.time() + t
        while len(self.posts) < n and time.time() < end:
            time.sleep(0.02)
        return self.posts


class TestTogether(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        together.ROOMS = together.Rooms()
        port = free_port()
        cls.httpd = ThreadingHTTPServer(('127.0.0.1', port), together.Handler)
        cls.httpd.daemon_threads = True
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.base = 'http://127.0.0.1:%d' % port

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()

    def post(self, room, body):
        data = json.dumps(body).encode() if not isinstance(body, bytes) else body
        req = urllib.request.Request(self.base + '/together/' + room, data=data, headers={'Content-Type': 'application/json'})
        try:
            return urllib.request.urlopen(req, timeout=5).status
        except urllib.error.HTTPError as e:
            return e.code

    def test_every_ear_hears_and_other_rooms_do_not(self):
        a, b, other = Stream(self.base, 'roomone1'), Stream(self.base, 'roomone1'), Stream(self.base, 'roomtwo2')
        time.sleep(0.2)
        self.assertEqual(self.post('roomone1', {'seq': 1, 'by': 'x', 'now': {'cid': 'Qa'}}), 204)
        self.assertEqual(a.wait(1)[0]['now']['cid'], 'Qa')
        self.assertEqual(b.wait(1)[0]['now']['cid'], 'Qa')
        time.sleep(0.2)
        self.assertEqual(other.posts, [])

    def test_a_newcomer_hears_the_newest_first(self):
        self.post('roomnew3', {'seq': 2, 'by': 'b', 'now': {'cid': 'Qb'}})
        self.post('roomnew3', {'seq': 1, 'by': 'z', 'now': {'cid': 'Qz'}})   # older, though later
        self.post('roomnew3', {'seq': 2, 'by': 'a', 'now': {'cid': 'Qtie'}})  # a tie: the higher by stands
        late = Stream(self.base, 'roomnew3')
        self.assertEqual(late.wait(1)[0]['now']['cid'], 'Qb')

    def test_refuses_what_is_not_a_post(self):
        self.assertEqual(self.post('roomrefu4', b'not json'), 400)
        self.assertEqual(self.post('roomrefu4', {'seq': 'one', 'by': 'x'}), 400)
        self.assertEqual(self.post('NO', {'seq': 1, 'by': 'x'}), 404)
        self.assertEqual(self.post('roomrefu4', {'seq': 1, 'by': 'x', 'pad': 'x' * (70 * 1024)}), 413)

    def test_newer(self):
        self.assertTrue(together.newer({'seq': 3, 'by': 'a'}, {'seq': 2, 'by': 'z'}))
        self.assertTrue(together.newer({'seq': 2, 'by': 'b'}, {'seq': 2, 'by': 'a'}))
        self.assertFalse(together.newer({'seq': 2, 'by': 'a'}, {'seq': 2, 'by': 'b'}))


if __name__ == '__main__':
    unittest.main()
