"""The relay: a post reaches every ear in its room and no other, the newest is what a newcomer hears first."""
import http.server
import json
import socket
import threading
import time
import unittest
import urllib.error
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
    """An ear on a room: reads the SSE stream in a thread, keeps each post, and each count of who is in it."""

    def __init__(self, base, room, more=''):
        self.posts, self.counts = [], []
        self.r = urllib.request.urlopen(base + '/together/' + room + '/events' + more, timeout=10)
        threading.Thread(target=self.read, daemon=True).start()

    def read(self):
        try:
            for line in self.r:
                if line.startswith(b'data: '):
                    said = json.loads(line[6:])
                    self.counts.append(said['here']) if 'here' in said else self.posts.append(said)
        except Exception:
            pass

    def shut(self):
        """As a browser's tab is: no word, only the end of the line."""
        self.r.fp.raw._sock.shutdown(socket.SHUT_RDWR)

    def wait(self, n, t=5, of=None):
        of = self.posts if of is None else of
        end = time.time() + t
        while len(of) < n and time.time() < end:
            time.sleep(0.02)
        return of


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

    def wait_for(self, is_so, t=5):
        end = time.time() + t
        while not is_so() and time.time() < end:
            time.sleep(0.02)
        self.assertTrue(is_so())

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

    def test_all_in_a_room_are_told_how_many_they_are_as_it_changes(self):
        a = Stream(self.base, 'roomfour4')
        self.assertEqual(a.wait(1, of=a.counts), [1])
        b = Stream(self.base, 'roomfour4')
        self.assertEqual(a.wait(2, of=a.counts), [1, 2])
        self.assertEqual(b.wait(1, of=b.counts), [2])
        ear = together.ROOMS.room('roomfour4')['ears'][1]
        together.ROOMS.leave(together.ROOMS.room('roomfour4'), ear)
        self.assertEqual(a.wait(3, of=a.counts), [1, 2, 1])

    def test_refuses_what_is_not_a_post(self):
        self.assertEqual(self.post('roomrefu4', b'not json'), 400)
        self.assertEqual(self.post('roomrefu4', {'seq': 'one', 'by': 'x'}), 400)
        self.assertEqual(self.post('NO', {'seq': 1, 'by': 'x'}), 404)
        self.assertEqual(self.post('roomrefu4', {'seq': 1, 'by': 'x', 'pad': 'x' * (130 * 1024)}), 413)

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
        self.assertEqual(self.here(), {'listening': 0, 'going': 0, 'resting': 0, 'digs': [], 'now': []})
        self.here({'by': 'listener1', 'cid': 'archive.org/tape/one', 'song': 'One'})
        self.here({'by': 'listener2', 'cid': 'QmTwo', 'song': 'Two'})
        told = self.here({'by': 'listener3', 'cid': 'archive.org/tape/one', 'song': 'One'})
        self.assertEqual([told.pop('going'), len(told.pop('digs'))], [3, 3])       # two on one song by themselves are two digs
        self.assertEqual(told, {'listening': 3, 'now': [{'cid': 'archive.org/tape/one', 'song': 'One', 'n': 2, 'who': []},
                                                        {'cid': 'QmTwo', 'song': 'Two', 'n': 1, 'who': []}],
                                'resting': 0, 'dig': together.key_of('listener3'), 'along': 0})
        self.assertNotIn('listener', json.dumps(told))
        # saying it again is the same listener; another song is a move; nothing on is gone, at once
        self.here({'by': 'listener3', 'cid': 'archive.org/tape/one', 'song': 'One'})
        self.assertEqual(self.here({'by': 'listener1', 'cid': 'QmTwo', 'song': 'Two'})['now'][0], {'cid': 'QmTwo', 'song': 'Two', 'n': 2, 'who': []})
        self.assertEqual(self.here({'by': 'listener2', 'cid': None})['listening'], 2)

    def test_a_listener_who_stops_saying_so_is_forgotten(self):
        h = together.Here()
        h.hear('listener1', 'QmA', 'A', 'x', now=1000)
        h.hear('listener2', 'QmB', 'B', 'x', now=1050)
        self.assertEqual(h.tell(now=1000 + together.STAYS)['listening'], 2)
        told = h.tell(now=1001 + together.STAYS)
        self.assertEqual(told['now'], [{'cid': 'QmB', 'song': 'B', 'n': 1, 'who': []}])
        self.assertEqual([told['listening'], told['going'], [d['cid'] for d in told['digs']]], [1, 1, ['QmB']])
        self.assertEqual(list(h.on), ['listener2'])

    def test_one_address_is_no_crowd_of_its_own_making(self):
        h = together.Here()
        said = [h.hear('listener%d' % i, 'QmA', 'A', 'one') for i in range(together.MOST_FROM_ONE + 1)]
        self.assertEqual(said.count(False), 1)
        self.assertTrue(h.hear('another1', 'QmA', 'A', 'two'))
        self.assertTrue(h.hear('listener0', 'QmB', 'B', 'one'))         # one already here may still change songs
        self.assertEqual(h.tell()['listening'], together.MOST_FROM_ONE + 1)

    def test_one_address_does_not_shut_the_door_nor_hide_the_rest(self):
        h = together.Here(now=0)
        for i in range(3 * together.MOST_FROM_ONE):                     # paused ones: counted among no listeners
            h.hear('paused%d' % i, 'QmA', 'A', 'one', now=1, stands=self.stands())
            h.hear('paused%d' % i, None, None, 'one', now=1, stands=self.stands(playing=False))
        self.assertEqual(len(h.along), together.MOST_FROM_ONE)
        h.hear('another1', 'QmA', 'A', 'two', now=2, stands=self.stands())
        self.assertIn(together.key_of('another1'), h.along)
        h = together.Here(now=0)
        for i in range(5):
            h.hear('listener%d' % i, 'QmReal%d' % i, 'A', 'home%d' % i, now=1)
        for i in range(together.MOST_SAID + 10):
            h.hear('madeup%d' % i, 'QmMade%d' % i, 'A', 'one', now=2)
        for told in ([r['cid'] for r in h.tell(now=3)[k]] for k in ('now', 'digs')):
            self.assertEqual(len(told), together.MOST_SAID)
            self.assertEqual(len([c for c in told if c.startswith('QmReal')]), 5)
        self.assertEqual(h.tell(now=3)['going'], together.MOST_SAID + 15)

    def test_one_address_holds_only_so_many_streams(self):
        def open_from(address, room):
            return urllib.request.urlopen(urllib.request.Request(
                self.base + '/together/' + room + '/events', headers={'X-Forwarded-For': address}), timeout=10)
        most, together.MOST_FROM_ONE = together.MOST_FROM_ONE, 2
        try:
            held = [open_from('10.9.9.9', 'streams%d' % i) for i in range(2)]
            with self.assertRaises(urllib.error.HTTPError) as no:
                open_from('10.9.9.9', 'streams9')
            self.assertEqual(no.exception.code, 503)
            held.append(open_from('10.9.9.8', 'streams9'))                # somebody else's are their own
            self.assertEqual(together.STREAMS[('10.9.9.9', 'ear')], 2)
        finally:
            together.MOST_FROM_ONE = most

    # Justin, #connectome, 30 Dec 2026, 16:19Z: "I closed the tab like 10 minutes ago and it's still showing."
    def test_a_page_shut_with_no_goodbye_is_gone_when_its_line_falls(self):
        together.LISTENERS = h = together.Here(now=0)
        fallen, together.FALLEN = together.FALLEN, 0.4
        try:
            self.here({'by': 'stays0001', 'cid': 'QmB'})
            key = self.here({'by': 'leader001', 'cid': 'QmA', 'paused': True, 'stands': self.stands(playing=False)})['dig']
            along = Stream(self.base, 'along/' + key)
            first = Stream(self.base, 'here/leader001')
            self.wait_for(lambda: h.lines == {'leader001': 1})
            second = Stream(self.base, 'here/leader001')                  # one takes over from another: here still
            self.wait_for(lambda: h.lines == {'leader001': 2})
            first.shut()
            self.wait_for(lambda: h.lines == {'leader001': 1})
            self.assertEqual(h.fell, {})
            second.shut()
            t = time.time()
            self.assertEqual(along.wait(2)[1], {'gone': True})            # and whoever was along is told, with nobody asking
            self.assertLess(time.time() - t, 3)
            told = self.here()
            self.assertEqual([told['listening'], told['resting'], [d['cid'] for d in told['digs']]], [1, 0, ['QmB']])
        finally:
            together.FALLEN = fallen

    def test_a_fallen_line_is_forgiven_whoever_says_something_or_opens_another(self):
        h = together.Here(now=0)
        for back in (lambda: h.opens('leader001'), lambda: h.hear('leader001', 'QmA', None, 'x', now=105)):
            h.hear('leader001', 'QmA', None, 'x', now=100)
            h.opens('leader001')
            h.falls('leader001', now=101)
            self.assertEqual(h.tell(now=101 + together.FALLEN)['listening'], 1)
            back()
            self.assertEqual(h.tell(now=103 + together.FALLEN)['listening'], 1)
            h.lines.clear()
        h.opens('leader001')
        h.falls('leader001', now=106, was_held=False)                     # there was no room to hold it: no sign of anything
        self.assertEqual(h.tell(now=108 + together.FALLEN)['listening'], 1)
        h.opens('leader001')
        h.falls('leader001', now=110)
        self.assertEqual(h.tell(now=111 + together.FALLEN)['listening'], 0)
        h.opens('nobody001')
        h.falls('nobody001', now=130)                                     # one who said nothing leaves nothing behind
        self.assertEqual([h.lines, h.fell], [{}, {}])

    def test_a_line_there_is_no_room_for_counts_nobody_out(self):
        together.LISTENERS = h = together.Here(now=0)
        most, together.MOST_FROM_ONE = together.MOST_FROM_ONE, 1
        fallen, together.FALLEN = together.FALLEN, 0.1
        try:
            self.here({'by': 'leader001', 'cid': 'QmA'})
            held = Stream(self.base, 'here/leader000')
            self.wait_for(lambda: 'leader000' in h.lines)
            with self.assertRaises(urllib.error.HTTPError) as no:
                Stream(self.base, 'here/leader001')
            self.assertEqual(no.exception.code, 503)
            ear = Stream(self.base, 'roomforit')                          # nor does it take a room's place
            ear.wait(1, of=ear.counts)
            time.sleep(0.3)
            self.assertEqual([self.here()['listening'], h.fell], [1, {}])
            held.shut()
            ear.shut()
        finally:
            together.MOST_FROM_ONE, together.FALLEN = most, fallen

    def test_a_room_knows_at_once_that_somebody_has_shut_their_page(self):
        stays, goes = Stream(self.base, 'shutroom'), Stream(self.base, 'shutroom')
        self.assertEqual(stays.wait(2, of=stays.counts), [1, 2])
        goes.shut()
        self.assertEqual(stays.wait(3, t=3, of=stays.counts), [1, 2, 1])
        stays.shut()

    def test_refuses_what_is_no_listener(self):
        for said in (b'not json', b'[1]', {'by': 'NO', 'cid': 'QmA'}, {'by': 'listener1', 'cid': 7}, {'by': 'listener1', 'cid': 'a\nb'},
                     {'by': 'listener1', 'cid': 'Q' * 401}):
            self.assertEqual(self.here(said, code=True), 400, said)
        self.assertEqual(self.here({'by': 'listener1', 'cid': 'QmA', 'song': 'x' * 140000}, code=True), 413)
        together.LISTENERS = together.Here()
        self.assertIsNone(self.here({'by': 'listener1', 'cid': 'QmA', 'song': 'x' * 301})['now'][0]['song'])

    # Justin, #connectome, 29 Dec 2026, 01:46Z: "let's definitely give people the option to show their names, and to
    # listening along".

    def stands(self, cid='QmA', t=12.5, playing=True, seq=1, **more):
        return {'seq': seq, 'now': {'cid': cid, 'song': 'A', 't': t, 'playing': playing, 'mark': None}, 'queue': [], **more}

    def test_a_name_is_the_wikis_word_for_a_page_of_the_wikis_own(self):
        asked = []

        class TheWiki(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                asked.append((self.path.split('?')[0], self.headers['Cookie'], self.headers['Host']))
                info = {'s=sky': {'id': 7, 'name': 'Skyler'}, 's=blocked': {'id': 8, 'name': 'Rude', 'blockid': 3},
                        's=temp': {'id': 9, 'name': '~2026-1', 'temp': True}}.get(self.headers['Cookie'], {'id': 0, 'name': '1.2.3.4', 'anon': True})
                body = json.dumps({'query': {'userinfo': info}}).encode()
                self.send_response(500 if self.headers['Cookie'] == 's=ill' else 200)
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        wiki = http.server.ThreadingHTTPServer(('127.0.0.1', 0), TheWiki)
        threading.Thread(target=wiki.serve_forever, daemon=True).start()
        together.THE_WIKI = together.Wiki('127.0.0.1:%d' % wiki.server_port)
        together.LISTENERS = together.Here()
        ours = {'Host': 'pickipedia.xyz', 'Origin': 'https://pickipedia.xyz'}

        def shown(cookie, headers=ours, named=True):
            told = self.here({'by': 'listener1', 'cid': 'QmA', 'named': named}, Cookie=cookie, **headers)
            self.assertEqual(told['now'][0]['who'], [])                 # they know it themselves
            return [p['name'] for p in self.here()['now'][0]['who']]
        self.assertEqual(shown('s=sky'), ['Skyler'])
        self.assertEqual(asked, [('/api.php', 's=sky', 'pickipedia.xyz')])
        self.assertEqual(shown('s=sky'), ['Skyler'])
        self.assertEqual(len(asked), 1)                                 # kept a while: not asked at every beat
        self.assertEqual(shown('s=sky', named=False), [])               # not unless they say so, each time
        self.assertEqual(shown('s=sky', named='yes'), [])
        # another site's page posting with this browser's cookies learns nobody's name, and the wiki isn't asked
        self.assertEqual(shown('s=sky', {**ours, 'Origin': 'https://elsewhere.example'}), [])
        self.assertEqual(shown('s=sky', {'Host': 'pickipedia.xyz'}), [])
        self.assertEqual(len(asked), 1)
        for cookie in ('s=nobody', 's=blocked', 's=temp', 's=ill'):
            self.assertEqual(shown(cookie), [], cookie)
        together.THE_WIKI = together.Wiki('127.0.0.1:9')                 # the wiki away: counted all the same
        self.assertEqual(shown('s=sky'), [])
        self.assertEqual(self.here()['listening'], 1)
        wiki.shutdown()
        wiki.server_close()

    def test_whoever_is_followed_is_heard_and_cannot_be_moved(self):
        together.LISTENERS = together.Here(now=0)                        # a relay long up
        told = self.here({'by': 'leader001', 'cid': 'QmA', 'stands': self.stands(rude='BUY', queue=[{'cid': 'QmB', 'song': 'B', 'mark': {'why': 'quest', 'x': 1}}] * 99)})
        key = told['dig']                                               # alone, a dig goes by the key it is dug along with by
        self.assertEqual(self.here()['digs'], [{'id': key, 'cid': 'QmA', 'song': None, 'n': 1, 'rest': 0, 'together': False, 'along': key, 'by': None,
                                                'songs': None, 'came': None, 'next': [{'cid': 'QmB', 'song': 'B'}] * together.NEXT, 'who': []}])
        self.assertNotIn('leader001', json.dumps(told))
        ear = Stream(self.base, 'along/' + key)
        first = dict(ear.wait(1)[0])
        self.assertLess(first.pop('ago'), 5)
        song = {'cid': 'QmB', 'song': 'B', 'mark': {'why': 'quest'}}
        self.assertEqual(first, {**self.stands(), 'queue': [song] * together.MOST_AHEAD, 'by': key})
        self.assertEqual(self.post('along/' + key, {'seq': 9, 'by': 'x'}), 404)     # there is no saying anything to it
        self.assertEqual(self.post(key, {'seq': 9, 'by': 'x', 'now': None}), 204)   # a room of that name is some other room
        # one digging along is in the dig of whoever they are along with, whatever song they are on this moment
        told = self.here({'by': 'follower1', 'cid': 'QmB', 'with': key})
        self.assertEqual([told['dig'], [(d['id'], d['n'], d['cid'], d['along']) for d in told['digs']]], [key, [(key, 2, 'QmA', key)]])
        self.assertEqual(self.here({'by': 'leader001', 'cid': 'QmA', 'stands': self.stands(seq=2)})['along'], 1)
        self.assertEqual(ear.wait(2)[1]['seq'], 2)
        # paused: no longer counted, still there; then gone, and said so, and the line ends
        self.assertEqual(self.here({'by': 'leader001', 'cid': None, 'stands': self.stands(seq=3, playing=False)})['listening'], 1)
        self.assertFalse(ear.wait(3)[2]['now']['playing'])
        self.assertEqual([(d['id'], d['n']) for d in self.here()['digs']], [(key, 1)])      # theirs still, while it is there
        self.here({'by': 'leader001', 'cid': None})
        self.assertEqual([d['id'] for d in self.here()['digs']], [together.key_of('follower1')])
        self.assertEqual(ear.wait(4)[3], {'gone': True})
        self.assertEqual(Stream(self.base, 'along/' + key).wait(1), [{'gone': True}])

    # Justin, #connectome, 30 Dec 2026, 02:39Z: "a playlist is a rabbithole, and a dig is the activity of one or more
    # people / devices playing that rabbithole".
    def test_a_dig_is_everybody_on_one_rabbithole_and_a_rooms_name_is_told_to_nobody(self):
        h = together.Here(now=0)
        h.hear('roomer001', 'QmA', 'A', 'x', now=10, name='Sky', stands=self.stands(), room='abcdefghij')
        h.hear('roomer002', 'QmC', 'C', 'x', now=20, name='Harry', stands=self.stands('QmC', queue=[{'cid': 'QmB', 'song': 'B'}]), room='abcdefghij')
        h.hear('roomer003', 'QmA', 'A', 'x', now=15, name='Harry', stands=self.stands(), room='abcdefghij')         # Harry's phone
        h.hear('along0001', 'QmA', 'A', 'x', now=30, along=together.key_of('roomer001'))
        h.hear('alone0001', 'QmA', 'A', 'x', now=5, stands=self.stands())
        told = h.tell(now=31, who='along0001')
        dig = together.dig_of('abcdefghij')
        self.assertEqual([told['going'], told['listening'], told['dig']], [2, 5, dig])
        self.assertEqual(told['digs'][0], {'id': dig, 'cid': 'QmC', 'song': 'C', 'n': 4, 'rest': 0, 'songs': None, 'came': None, 'together': True,              # the last to have picked
                                           'along': together.key_of('roomer002'), 'by': 'Harry', 'next': [{'cid': 'QmB', 'song': 'B'}],
                                           'who': [{'name': 'Harry', 'on': 2}, {'name': 'Sky', 'on': 1}]})
        self.assertEqual([told['digs'][1]['n'], told['digs'][1]['together']], [1, False])
        self.assertNotIn('abcdefghij', json.dumps(told))
        self.assertEqual(h.tell(now=31, who='roomer002')['digs'][0]['who'], [{'name': 'Sky', 'on': 1}, {'name': 'Harry', 'on': 1}])
        # over the wire
        together.LISTENERS = together.Here(now=0)
        for by in ('roomer001', 'roomer002'):
            told = self.here({'by': by, 'cid': 'QmA', 'in': 'abcdefghij'})
        self.assertEqual([told['going'], told['digs'][0]['n'], told['dig']], [1, 2, dig])
        self.assertIsNone(told['digs'][0]['along'])                      # neither has said where they stand
        self.assertEqual(self.here({'by': 'roomer002', 'cid': 'QmA', 'in': 'NO/WAY'})['going'], 2)

    # Justin, #connectome, 31 Dec 2026, 20:53Z: "the social card for a Dig Together link needs to be much better"
    def test_a_rooms_link_says_what_is_on_in_it_and_asking_makes_no_room(self):
        together.LISTENERS = together.Here(now=0)

        def card(room):
            with urllib.request.urlopen(self.base + '/together/' + room + '/card', timeout=10) as r:
                self.assertEqual([r.status, r.headers['Content-Type'].split(';')[0]], [200, 'application/json'])
                return json.load(r)
        self.assertEqual(card('nobodyhere'), {'songs': []})
        self.assertNotIn('nobodyhere', together.ROOMS.rooms)
        hops = [{'cid': 'Qm%d' % i, 'song': 'Song %d' % i, 'mark': {'kind': 'picker', 'name': 'Picker %d' % i} if i else None} for i in range(6)]
        now = {'cid': 'Qm4', 'song': 'Song 4', 'playing': True, 't': 5}
        self.post('cardroom1', {'type': 'state', 'by': 'roomer001', 'seq': 1, 'secret': 'no',
                                'now': now, 'walk': {'at': 4, 'hops': hops}, 'queue': [{'cid': 'QmN', 'song': 'Next', 'mark': {'kind': 'picker', 'name': 'Sky'}}]})
        c = card('cardroom1')
        self.assertEqual([s['song'] for s in c['songs']], ['Song 1', 'Song 2', 'Song 3', 'Song 4', 'Next'])
        self.assertEqual([c['at'], c['in'], c['songs'][3]['via'], c['songs'][4]['via'], c['playing'], c['by'], c['n']], [3, 5, 'Picker 4', 'Sky', True, None, 0])
        self.assertNotIn('secret', json.dumps(c))
        self.assertEqual(card('cardroom1')['state'], c['state'])
        together.LISTENERS.hear('roomer001', 'Qm4', 'Song 4', 'x', name='Harry', room='cardroom1')
        self.assertEqual([card('cardroom1')['by'], card('cardroom1')['n']], ['Harry', 1])
        self.post('cardroom1', {'type': 'state', 'by': 'roomer001', 'seq': 2, 'now': {'cid': 'QmN', 'song': 'Next', 'playing': False, 't': 0}})
        c2 = card('cardroom1')
        self.assertEqual([c2['at'], c2['in'], [s['song'] for s in c2['songs']], c2['playing']], [0, 1, ['Next'], False])
        self.assertNotEqual(c2['state'], c['state'])
        # Caddy runs what it includes as a template: nobody's song is one
        song = '{{env "HOME"}} {{{{x}}}} {'
        self.post('cardroom2', {'type': 'state', 'by': 'roomer001', 'seq': 1, 'now': {'cid': 'QmN', 'song': song, 'playing': True, 't': 0}})
        with urllib.request.urlopen(self.base + '/together/cardroom2/card', timeout=10) as r:
            body = r.read().decode()
        self.assertNotIn('{{', body)
        self.assertEqual(json.loads(body)['songs'][0]['song'], song)

    # Justin, #connectome, 30 Dec 2026, 02:56Z: "Why paused digs not listed? Why don't we just list them as paused?"
    def test_a_paused_dig_is_a_dig_still_and_nobody_in_it_is_listening(self):
        h = together.Here(now=0)
        for by, cid, at in (('leader001', 'QmA', 10), ('other0001', 'QmB', 20)):
            h.hear(by, cid, None, 'x', now=at, stands=self.stands(cid))
        h.hear('along0001', 'QmA', None, 'x', now=30, along=together.key_of('leader001'))
        h.hear('leader001', 'QmA', None, 'x', now=40, stands=self.stands(playing=False), paused=True)
        told = h.tell(now=41, who='leader001')                            # one of two paused: going still
        self.assertEqual([told[k] for k in ('listening', 'going', 'resting')], [2, 2, 0])
        self.assertEqual([(d['n'], d['rest']) for d in told['digs']], [(1, 1), (1, 0)])
        h.hear('along0001', 'QmA', None, 'x', now=42, along=together.key_of('leader001'), paused=True)
        told = h.tell(now=43, who='leader001')
        self.assertEqual([told[k] for k in ('listening', 'going', 'resting', 'dig')], [1, 1, 1, together.key_of('leader001')])
        self.assertEqual([(d['n'], d['rest'], d['along']) for d in told['digs']],
                         [(1, 0, together.key_of('other0001')), (0, 2, together.key_of('leader001'))])      # paused ones last
        self.assertEqual([s['cid'] for s in told['now']], ['QmB'])       # and nobody is on its song, for the graphs
        self.assertEqual(h.tell(now=40 + together.RESTS)['resting'], 1)   # as long as they say so
        self.assertEqual(h.tell(now=43 + together.RESTS)['resting'], 0)
        h.hear('leader001', 'QmA', None, 'x', now=2000, stands=self.stands(playing=False), paused=True)
        h.hear('leader001', None, None, 'x', now=2001)                    # shut
        self.assertEqual(h.tell(now=2002)['digs'], [])

    # The same minute: "Why only see what's next? Isn't the whole point to share the rabbithole?"
    def test_a_rabbithole_is_told_whole_to_whoever_is_along_or_looks_and_looking_is_not_along(self):
        together.LISTENERS = together.Here(now=0)
        hops = [{'cid': 'QmZ', 'song': 'Z', 'mark': None, 'rude': 'BUY'}, {'cid': 'QmA', 'song': None, 'mark': {'name': 'Sky', 'why': 'quest', 'x': 1}}]
        walk = {'hops': hops, 'at': 1, 'chasing': 'Sky', 'mode': 'quest', 'rude': 'BUY'}
        key = self.here({'by': 'leader001', 'cid': 'QmA', 'stands': self.stands(walk=walk)})['dig']
        d = self.here()['digs'][0]
        self.assertEqual([d['songs'], d['came']], [2, {'cid': 'QmZ', 'song': 'Z', 'mark': {'name': 'Sky', 'why': 'quest'}}])
        looks = Stream(self.base, 'along/' + key, '?look=1')
        said = looks.wait(1)[0]['walk']
        self.assertEqual(said, {'hops': [{'cid': 'QmZ', 'song': 'Z', 'mark': None}, {'cid': 'QmA', 'song': None, 'mark': {'name': 'Sky', 'why': 'quest'}}],
                                'at': 1, 'chasing': 'Sky', 'mode': 'quest'})
        self.assertEqual(self.here({'by': 'leader001', 'cid': 'QmA', 'stands': self.stands(seq=2)})['along'], 0)
        self.assertEqual(looks.wait(2)[1]['seq'], 2)
        self.assertNotIn('walk', looks.posts[1])
        for bad in (7, {}, {**walk, 'at': 2}, {**walk, 'at': True}, {**walk, 'hops': []}, {**walk, 'hops': [*hops, 7]}, {**walk, 'hops': hops * together.MOST_BEHIND}):
            self.assertNotIn('walk', together.stands_of(self.stands(walk=bad)), bad)

    def test_a_followed_listener_who_falls_silent_is_gone_and_a_new_relay_calls_nobody_gone(self):
        h = together.Here(now=1000)
        self.assertIs(h.follow('abcdefgh', now=1000), False)             # not known yet: asked again
        self.assertIsNone(h.follow('abcdefgh', now=1000 + together.STARTING))
        h.hear('leader001', 'QmA', 'A', 'x', now=1100, stands=self.stands())
        key = together.key_of('leader001')
        ear = h.follow(key, now=1101)
        self.assertEqual(h.heard(key, ear, now=1103)['ago'], 3)
        self.assertIsNone(h.heard(key, ear, now=1104))
        self.assertEqual(h.heard(key, ear, now=1101 + together.STAYS), {'gone': True})
        h.hear('leader001', None, None, 'x', now=1200, stands=self.stands(playing=False))
        self.assertEqual(h.along, {})                                    # nothing to rest: they weren't on
        h.hear('leader001', 'QmA', 'A', 'x', now=1200, stands=self.stands(cid='QmElse'))
        self.assertEqual(h.along, {})                                    # the song that is counted, or none

    def test_where_a_rabbithole_stands_is_passed_on_only_where_it_is_one(self):
        self.assertIsNone(together.stands_of(None))
        for t in (-1, 'x', None, True, float('nan'), float('inf')):
            self.assertIsNone(together.stands_of(self.stands(t=t)), t)
        self.assertIsNone(together.stands_of(self.stands(cid='a\nb')))
        self.assertIsNone(together.stands_of(self.stands(seq='1')))
        self.assertEqual(together.stands_of(self.stands(queue=[7, {'cid': 7}, {'cid': 'QmB', 'mark': 'x'}]))['queue'],
                         [{'cid': 'QmB', 'song': None, 'mark': None}])


if __name__ == '__main__':
    unittest.main()
