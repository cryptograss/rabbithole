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

    def here(self, said=None, code=False, **headers):
        data = None if said is None else said if isinstance(said, bytes) else json.dumps(said).encode()
        req = urllib.request.Request(self.base + '/together/here', data=data, headers=headers)
        try:
            r = urllib.request.urlopen(req, timeout=5)
            return r.status if code else json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code

    def test_who_is_listening_is_counted_and_told_by_song_and_nobody_is_named(self):
        together.LISTENERS = together.Here()
        self.assertEqual(self.here(), {'listening': 0, 'now': []})
        self.here({'by': 'listener1', 'cid': 'archive.org/tape/one', 'song': 'One'})
        self.here({'by': 'listener2', 'cid': 'QmTwo', 'song': 'Two'})
        told = self.here({'by': 'listener3', 'cid': 'archive.org/tape/one', 'song': 'One'})
        self.assertEqual(told, {'listening': 3, 'now': [{'cid': 'archive.org/tape/one', 'song': 'One', 'n': 2},
                                                        {'cid': 'QmTwo', 'song': 'Two', 'n': 1}]})
        self.assertNotIn('listener', json.dumps(told))
        # saying it again is the same listener; another song is a move; nothing on is gone, at once
        self.here({'by': 'listener3', 'cid': 'archive.org/tape/one', 'song': 'One'})
        self.assertEqual(self.here({'by': 'listener1', 'cid': 'QmTwo', 'song': 'Two'})['now'][0], {'cid': 'QmTwo', 'song': 'Two', 'n': 2})
        self.assertEqual(self.here({'by': 'listener2', 'cid': None})['listening'], 2)

    def test_a_listener_who_stops_saying_so_is_forgotten(self):
        h = together.Here()
        h.hear('listener1', 'QmA', 'A', 'x', now=1000)
        h.hear('listener2', 'QmB', 'B', 'x', now=1050)
        self.assertEqual(h.tell(now=1000 + together.STAYS)['listening'], 2)
        self.assertEqual(h.tell(now=1001 + together.STAYS), {'listening': 1, 'now': [{'cid': 'QmB', 'song': 'B', 'n': 1}]})
        self.assertEqual(list(h.on), ['listener2'])

    def test_one_address_is_no_crowd_of_its_own_making(self):
        h = together.Here()
        said = [h.hear('listener%d' % i, 'QmA', 'A', 'one') for i in range(together.MOST_FROM_ONE + 1)]
        self.assertEqual(said.count(False), 1)
        self.assertTrue(h.hear('another1', 'QmA', 'A', 'two'))
        self.assertTrue(h.hear('listener0', 'QmB', 'B', 'one'))         # one already here may still change songs
        self.assertEqual(h.tell()['listening'], together.MOST_FROM_ONE + 1)

    def test_refuses_what_is_no_listener(self):
        for said in (b'not json', b'[1]', {'by': 'NO', 'cid': 'QmA'}, {'by': 'listener1', 'cid': 7}, {'by': 'listener1', 'cid': 'a\nb'},
                     {'by': 'listener1', 'cid': 'Q' * 401}):
            self.assertEqual(self.here(said, code=True), 400, said)
        self.assertEqual(self.here({'by': 'listener1', 'cid': 'QmA', 'song': 'x' * 3000}, code=True), 413)
        together.LISTENERS = together.Here()
        self.assertIsNone(self.here({'by': 'listener1', 'cid': 'QmA', 'song': 'x' * 301})['now'][0]['song'])


if __name__ == '__main__':
    unittest.main()
