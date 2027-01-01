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

Beside it whoever is counted holds a line open, /together/here/<name>/events. It is there to fall when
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

And what they say to each other (Justin, #connectome, 31 Dec 2026, 22:29Z: "I think "dig together" needs a chat function
[...] And maybe if more than one rabbithole happens to be on the same song (ie, they are crossing paths), everyone sees
messages from both? I just saw @auntrhonda cross paths with me for the first time. It'd be cool if there was a way to say
hey."). Somebody signed in to the wiki says it to /together/here/say, and everybody in their dig, and in any dig on the
same song, hears it down the line they hold (class Here, speak). Two on one song are on it for a few minutes, and the
answer is often later than that: so whoever has spoken with somebody is heard by them for ten minutes more, wherever the
music has taken either. It is always under the name the wiki has, whether or not they show it in the list. Then it is said
to magenta, which keeps it in a thread of #connectome (class Keeper): after, and apart, so that a slow magenta holds up
nobody's hello. And what is written in that thread, on magenta, is said to the dig (Justin, #connectome, 1 Jan 2027,
18:17Z: "messages in the thread need to go to the UI on rabbithole"): magenta posts it to /together/here/thread, by the
same key (Here.from_thread).

One who is along with somebody may ask to dig together (18:09Z the same day): it is said as anything is, and whoever
picks there answers with their room, /together/here/yes, which goes to the one who asked and nobody else: a room's name is
the way into it, and what is said in a dig is public.

Python's standard library only. python3 together.py [port] [host] [the wiki's host:port on this box]
In the environment: MAGENTA, where what is said is kept, and $CREDENTIALS_DIRECTORY/magenta-key, the key to it. Without
either, it is heard and not kept.
"""
import hashlib
import hmac
import http.client
import json
import os
import queue
import re
import select
import sys
import threading
import time
import urllib.parse
import uuid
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
BACK = 20                      # whoever is along with one who has gone is told after this long: they may be loading their page again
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

SAY = re.compile(r'^/together/here/say/?$')
THREAD = re.compile(r'^/together/here/thread/?$')                 # magenta's alone
YES = re.compile(r'^/together/here/yes/?$')
MOST_TEXT = 1000               # one message, as magenta keeps them (conversations/services/digs.py, MOST and PER_MINUTE)
PER_MINUTE = 20                # from one person
TALKS = 600                    # who has been spoken with hears the answer this long, whatever song each is on by then
ASKED = 600                    # asked to dig together, they may be let in this long
RECENT = 20                    # said in a dig lately: whoever comes into it is told that much of it
LATELY = 3600
MOST_MET = 20000
BARRED = 600                   # somebody magenta won't have is not heard here either, this long at a time
WAITING = 500                  # messages waiting to be kept; past that they are heard and not kept
AGAIN = (2, 10, 30, 60)        # and magenta asked again after so many seconds, while it is being deployed
REFUSED = (400, 403, 409, 429) # its word that a message is not to be said; anything else is its own trouble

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


def spoken(value):
    """What somebody said, as it is passed on: their lines (Shift and Enter, Justin, 1 Jan 2027, 18:17Z), no more than one
    empty one between two, with nothing in them that can't be seen but what joins an emoji together. None where it is
    nothing, or too long."""
    if not isinstance(value, str) or len(value) > 4 * MOST_TEXT:
        return None
    lines = [' '.join(''.join(c if c.isprintable() or c == '\u200d' else ' ' for c in line).split()) for line in value.splitlines()]
    text = re.sub(r'\n{3,}', '\n\n', '\n'.join(lines)).strip()
    return text if 0 < len(text) <= MOST_TEXT else None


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
        self.lines = {}            # who -> the lines they hold open [Ear]: one, or two for a moment as one takes over
        self.fell = {}             # who -> when the last of theirs fell, for those still down as here
        self.met = {}              # (who spoke, who heard) -> when, for two in different digs
        self.talk = {}             # dig -> [(when, said)], lately said in it, or heard
        self.was = {}              # a room's dig -> the dig its first listener had alone: the same talk goes on
        self.spoke = {}            # a name -> when they last spoke, each time in the last minute
        self.barred = {}           # a name -> until when they are not heard
        self.asks = {}             # what was said in asking to dig together, by its id -> {'who' asked, 'to': who heard it, 'when'}
        self.began = time.time() if now is None else now

    def opens(self, who):
        """A listener's line is open: here for as long as it is, if they say so. The Ear of it, which has what was said
        lately in their dig."""
        with self.lock:
            ear = Ear()
            self.lines.setdefault(who, []).append(ear)
            self.fell.pop(who, None)
            if who in self.on:
                self.catch_up(self.on[who]['at'], [ear], time.time())
            return ear

    def falls(self, who, ear=None, now=None, was_held=True):
        """It has fallen. Their last: gone in a moment (FALLEN), unless they open another or say something first. One
        there was no room to hold tells nothing."""
        now = time.time() if now is None else now
        with self.lock:
            self.lines[who] = [e for e in self.lines[who][:-1 if ear is None else None] if e is not ear]
            if not self.lines[who]:
                del self.lines[who]
                if was_held and (who in self.on or key_of(who) in self.along):
                    self.fell[who] = now

    def sweep(self, now=None):
        """Whoever has gone, gone: whoever is along with them is told now, and not at the next thing anybody asks."""
        with self.lock:
            self.forget(time.time() if now is None else now)

    def hear(self, who, cid, song, address, now=None, name=None, stands=None, along=None, room=None, paused=False, left=False):
        """A listener says what is on, playing or paused; cid None: nothing, they have gone (or, a player from before 30
        Dec 2026, paused, where they say how they stand). name: as the wiki has it. stands: theirs to be listened along with. along: the key of whoever they listen along
        with themselves. room: the one they are in, if any. left: gone for good, and no page being loaded again. False where there is no room for them."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            self.fell.pop(who, None)
            was = self.on.get(who)
            if cid is None:
                self.on.pop(who, None)
                if key_of(who) in self.along and stands is None and not left:
                    self.leaves(key_of(who), now)
                elif key_of(who) in self.along:
                    self.stand(key_of(who), stands, now, RESTS, address)
                return True
            if was is None and (len(self.on) >= MOST_HERE
                                or sum(1 for x in self.on.values() if x['from'] == address) >= MOST_FROM_ONE):
                return False
            since = was['since'] if was and was['cid'] == cid and was['plays'] != paused else now
            if room and not any(x['room'] == room for x in self.on.values()):
                if len(self.was) >= MOST_HERE:
                    self.was.clear()
                if self.was.setdefault(dig_of(room), key_of(who)) == key_of(who) and key_of(who) in self.talk:
                    self.talk.setdefault(dig_of(room), self.talk[key_of(who)][:])     # "come dig with me", and whoever comes reads it
            self.on[who] = {'cid': cid, 'song': song, 'plays': not paused, 'from': address, 'since': since, 'seen': now,
                            'name': name, 'with': along, 'dig': dig_of(room) if room else None, 'room': room, 'at': None,
                            'as': was and was['as']}
            self.stand(key_of(who), stands if stands and stands['now']['cid'] == cid else None, now, RESTS if paused else STAYS, address)
            self.come(who, was or {'cid': None, 'at': None, 'plays': False}, now)
            return True

    def come(self, who, was, now):
        """Somebody is in another dig than they were, or on another song: whoever is there is told to look, and sees them
        now and not at their own next word, up to half a minute on (two on one song may have only that long to say hello).
        And they are told what was said lately in the dig they have come into."""
        at, x = self.whose(self.on.items()), self.on[who]
        for w, d in at.items():
            self.on[w]['at'] = d
        if x['at'] != was['at']:
            self.ring([w for w, d in at.items() if d == x['at'] and w != who], {'look': True})
            self.catch_up(x['at'], self.lines.get(who, []), now)
        if x['plays'] and (x['cid'], True) != (was['cid'], was['plays']):
            self.ring([w for w, d in at.items() if d != x['at'] and self.on[w]['cid'] == x['cid']], {'look': True})

    def ring(self, whos, what):
        """Down the lines of these listeners, the lock held. How many of them have one."""
        n = 0
        for w in whos:
            for ear in self.lines.get(w, []):
                ear.append(what)
                ear.event.set()
            n += w in self.lines
        return n

    def catch_up(self, dig, ears, now):
        said = [s for t, s in self.talk.get(dig, []) if now - t < LATELY]
        for ear in ears if said else []:
            ear.append({'before': said})
            ear.event.set()

    def speak(self, who, name, text, now=None, asks=False):
        """Somebody says something, by the name the wiki has: down the line of everybody who hears them (reach). What it
        was, with who it went to, for keeping it and for taking it back; or a word for why not: 'gone', they are on no
        song here; 'fast'; 'barred'. asks: it is to dig together, of whoever they are along with (yes)."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            if who not in self.on:
                return 'gone'
            if self.barred.get(name, 0) > now:
                return 'barred'
            if asks and self.leads(self.on[who]):
                return 'alone'
            self.spoke = {k: ts for k, ts in ((k, [t for t in ts if now - t < 60]) for k, ts in self.spoke.items()) if ts}
            if len(self.spoke.get(name, [])) >= PER_MINUTE:
                return 'fast'
            self.spoke.setdefault(name, []).append(now)
            self.met = {k: t for k, t in self.met.items() if now - t < TALKS} if len(self.met) < MOST_MET else {}
            self.talk = {d: said for d, said in self.talk.items() if now - said[-1][0] < LATELY}
            at = self.whose(self.on.items())
            mine, reach = at[who], self.reach(who, at, now)
            said = {'id': str(uuid.uuid4()), 'dig': mine, 'name': name, 'text': text, **({'asks': True} if asks else {})}
            whos = [w for w, d in at.items() if d in reach]
            for w in whos:
                if at[w] != mine and reach[at[w]]:
                    self.met[(who, w)] = now
            for d in reach:
                self.talk[d] = (self.talk.get(d, []) + [(now, said)])[-RECENT:]
            self.on[who]['as'] = name
            if asks:
                self.asks = {i: a for i, a in self.asks.items() if now - a['when'] < ASKED}
                self.asks[said['id']] = {'who': who, 'to': {w for w, d in at.items() if d == mine and w != who}, 'when': now}
            self.ring([who], {'said': said})
            heard = self.ring([w for w in whos if w != who], {'said': said}) + uncounted(self.on[who]['room'], self.on.values())
            before = [d for d in [self.was.get(mine)] if d]
            return {**said, 'song': self.on[who]['song'], 'crossing': [d for d in reach if d != mine] + before, 'heard': heard, 'by': who,
                    'to': whos, 'rooms': {self.on[w]['room'] for w in whos} - {None}}

    def yes(self, who, ask, room, now=None):
        """Whoever picks in a dig lets in one who asked to dig together: the room's name goes to them alone. False where
        nobody asked that of this one, or too long ago, or who asked has gone."""
        now = time.time() if now is None else now
        with self.lock:
            a = self.asks.get(ask)
            if a is None or now - a['when'] > ASKED or who not in a['to'] or who not in self.on or not self.leads(self.on[who]):
                return False
            return self.ring([a['who']], {'come': room, 'ask': ask}) > 0

    def from_thread(self, said, digs, now=None):
        """Something written in a dig's thread on magenta: to everybody in the digs that talk there, and to whoever comes
        in later. A dig that has been shared since goes by its room's name (was). How many heard it; those in a room who
        have no line are for the asker to tell (in_rooms)."""
        now = time.time() if now is None else now
        with self.lock:
            self.forget(now)
            at = self.whose(self.on.items())
            digs = set(digs) | {d for d, before in self.was.items() if before in digs}
            whos = [w for w, d in at.items() if d in digs]
            for d in {at[w] for w in whos}:
                if any(s['id'] == said['id'] for _, s in self.talk.get(d, [])):
                    return 0, set()                                  # sent again: it was heard
                self.talk[d] = (self.talk.get(d, []) + [(now, said)])[-RECENT:]
            return self.ring(whos, {'said': said}), {self.on[w]['room'] for w in whos} - {None}

    def reach(self, who, at, now):
        """The digs that hear what a listener says: their own, any on the same song, and any that has spoken with theirs in
        the last ten minutes. Each with whether hearing this is speaking with them anew: not where they have moved on and
        said nothing back, or one who goes on and on would be heard for ever."""
        mine, cid = at[who], self.on[who]['cid']
        ours = {w for w, d in at.items() if d == mine}
        here = {at[w] for w, x in self.on.items() if x['cid'] == cid}
        met = [(a, b) for (a, b), t in self.met.items() if a in at and b in at and now - t < TALKS]
        spoke, told = {at[a] for a, b in met if b in ours}, {at[b] for a, b in met if a in ours}
        return {d: d in here or d in spoke for d in {mine} | here | spoke | told}

    def unsay(self, said, name_barred=False, now=None):
        """Magenta won't have it: it is taken back from whoever comes later, and where it is them it won't have, they are
        not heard here for a while."""
        now = time.time() if now is None else now
        with self.lock:
            for d in list(self.talk):
                self.talk[d] = [(t, s) for t, s in self.talk[d] if s['id'] != said['id']]
                if not self.talk[d]:
                    del self.talk[d]
            if name_barred:
                self.barred = {k: t for k, t in self.barred.items() if t > now}
                self.barred[said['name']] = now + BARRED

    def tell_them(self, whos, what):
        with self.lock:
            self.ring(whos, what)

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

    def leaves(self, key, when):
        """Their page has gone, and it may only be being loaded again: whoever is along is left be for a while, and told
        nothing if they are back in it (Justin, #connectome, 1 Jan 2027, 18:03Z: "I tried to refresh and I was no longer
        digging together"). With nobody along, it is there no longer."""
        a = self.along[key]
        if all(ear.looks for ear in a['ears']):
            self.gone(key)
        else:
            a['until'] = min(a['until'], when + BACK)

    def gone(self, key):
        for ear in self.along.pop(key)['ears']:
            ear.append('gone')
            ear.event.set()

    def forget(self, now):
        for who in [w for w, fell in self.fell.items() if now - fell > FALLEN]:
            fell = self.fell.pop(who)
            self.on.pop(who, None)
            if key_of(who) in self.along:
                self.leaves(key_of(who), fell)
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
            at = self.whose(on)
            digs, plays = self.digs(on, who, at), [(w, x) for w, x in on if x['plays']]
            going = sum(1 for d in digs if d['n'])
            told = {'listening': len(plays), 'going': going, 'resting': len(digs) - going, 'digs': some(digs),
                    'now': some(self.songs(plays, who))}
            if who is not None:
                told['dig'] = next((d['id'] for d in digs if who in d['in']), None)
                told['along'] = sum(1 for e in self.along.get(key_of(who), {'ears': []})['ears'] if not e.looks)
                if who in self.on:
                    told['hears'] = self.hears(who, on, at, now)
            for d in told['digs']:
                del d['in']
            return told

    def dig(self, room):
        """The dig a room is, as the list has it, or None where nobody in it says they are here."""
        with self.lock:
            on = list(self.on.items())
            return next((d for d in self.digs(on, None, self.whose(on)) if d['id'] == dig_of(room)), None)

    def hears(self, who, on, at, now):
        """Who hears this listener, if they say something now: how many, those who show their name, the digs they are in;
        and the digs whose path theirs crosses just now, on the same song and playing. One who shows no name in the list and
        has said something to them is no stranger any more: named here, and to nobody else."""
        mine, cid, reach = at[who], self.on[who]['cid'], self.reach(who, at, now)
        told = {a for a, b in self.met if at.get(b) == mine}
        them, meets = [(w, {**x, 'name': x['as']} if x['as'] and (w in told or at[w] == mine) else x) for w, x in on if w != who and at[w] in reach], {}
        for w, x in them:
            if at[w] != mine and x['cid'] == cid and x['plays']:
                meets.setdefault(at[w], []).append((w, x))
        return {'n': len(them) + uncounted(self.on[who]['room'], self.on.values()), 'who': names(them, who), 'digs': [d for d in reach if d != mine][:MOST_SAID],
                'meets': [{'id': d, 'who': names(m, who)} for d, m in meets.items()][:MOST_NAMED]}

    def leads(self, x):
        """Is this one their own, following nobody who is here to follow?"""
        return x['with'] not in self.along

    def whose(self, on):
        """Which dig each listener is in: a room's, that of whoever they are along with, or their own."""
        on = list(on)
        theirs = {key_of(w): x['dig'] or key_of(w) for w, x in on if self.leads(x)}
        return {w: theirs[key_of(w)] if self.leads(x) else theirs.get(x['with'], x['with']) for w, x in on}

    def digs(self, on, who, at):
        """Each dig: how many in it are listening (n), and how many have it paused (rest); who shows their name, but the
        asker; by whoever picks (the last to have picked, in a room), the song on, the one it came by and how (came), how
        many songs in it is, and those lined up next; the key to listen along by, and whose it is."""
        leads, digs = self.leads, {}
        for w, x in on:
            digs.setdefault(at[w], []).append((w, x))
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


def uncounted(room, on):
    """How many are in a room and not to be counted as listening: they hear what is said there by the room's own line."""
    r = ROOMS.rooms.get(room) if room else None
    return max(0, len(r['ears']) - sum(1 for x in on if x['room'] == room)) if r else 0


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


class Keeper:
    """What is said in the digs, said on to magenta, which keeps each dig's talk in a thread of #connectome (magenta:
    conversations/services/digs.py has the contract). One at a time and in the order it was said, on a thread of its own:
    nobody listening waits for it. Asked again for a while where magenta doesn't answer, by the same id, which it keeps
    once; then given up."""

    def __init__(self, at=None, key=None, again=AGAIN):
        self.at, self.key, self.again = urllib.parse.urlsplit(at or ''), key, again
        self.waiting = queue.Queue(WAITING)
        self.well = True           # did it answer the last time?
        if at and key:
            threading.Thread(target=self.run, daemon=True).start()

    def keep(self, said):
        """In line to be kept; False where nothing is kept, or the line is full."""
        if not self.key or not self.at.netloc:
            return False
        try:
            self.waiting.put_nowait(said)
            return True
        except queue.Full:
            return False

    def run(self):
        while True:
            said = self.waiting.get()
            try:
                self.one(said)
            except Exception as e:                      # one that can't be kept is no reason to keep none
                print('not kept:', type(e).__name__, file=sys.stderr, flush=True)

    def one(self, said):
        code, answer = self.ask(said)
        for wait in self.again if self.well else ():
            if code == 201 or code in REFUSED:
                break
            time.sleep(wait)
            code, answer = self.ask(said)
        self.well = code == 201 or code in REFUSED
        if code == 201:
            url = words(answer.get('url'), 500)
            return pass_on(said, {'kept': said['id'], 'url': url if url and url.startswith('https://') else None})
        if code in REFUSED:
            LISTENERS.unsay(said, name_barred=code == 403)
            pass_on(said, {'unsaid': said['id']})
            return LISTENERS.tell_them([said['by']], {'refused': said['id'], 'why': words(answer.get('error'), 200) or 'magenta would not take it'})
        print('magenta did not keep a message:', code, file=sys.stderr, flush=True)
        LISTENERS.tell_them([said['by']], {'unkept': said['id']})

    def ask(self, said):
        """(its status, its answer as a dict); (0, {}) where there was none. Never sent on to another address, the key
        with it."""
        kind = http.client.HTTPSConnection if self.at.scheme == 'https' else http.client.HTTPConnection
        c = kind(self.at.netloc, timeout=15)
        try:
            c.request('POST', self.at.path.rstrip('/') + '/api/digs/say/',
                      body=json.dumps({'id': said['id'], 'dig': said['dig'], 'name': said['name'], 'text': said['text'],
                                       'song': said['song'] or '', 'crossing': said['crossing'][:100]}),
                      headers={'Authorization': 'Bearer ' + self.key, 'Content-Type': 'application/json', 'User-Agent': 'together/1'})
            r = c.getresponse()
            body = r.read(64 * 1024)
            try:
                answer = json.loads(body)
            except ValueError:
                answer = {}
            return r.status, answer if isinstance(answer, dict) else {}
        except (OSError, http.client.HTTPException):
            return 0, {}
        finally:
            c.close()


def pass_on(said, what):
    """To everybody a message went to: down their lines, and in the rooms among them, where one who isn't counted has no
    line."""
    LISTENERS.tell_them(said['to'], what)
    in_rooms(said, what)


def in_rooms(said, what):
    with ROOMS.lock:
        for room in said['rooms']:
            if room in ROOMS.rooms:
                ROOMS.tell(ROOMS.rooms[room], what)


def magenta_key():
    """The key the service was handed (systemd's LoadCredential); None where it was handed none."""
    try:
        with open(os.path.join(os.environ['CREDENTIALS_DIRECTORY'], 'magenta-key')) as f:
            return f.read().strip() or None
    except (KeyError, OSError):
        return None


class Ear(list):
    def __init__(self):
        super().__init__()
        self.event = threading.Event()
        self.looks = False         # only looking at a rabbithole, not along with it


ROOMS = Rooms()
LISTENERS = Here()
THE_WIKI = Wiki()
KEEPER = Keeper()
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
                              stands=stands_of(said.get('stands')), paused=said.get('paused') is True, left=said.get('left') is True):
            return self.plain(503, 'too many listeners')
        self.say_here(who)

    def hear_said(self):
        """Something said to whoever else is there (Here.speak). Only by somebody signed in to the wiki, from a page of the
        wiki's own, and only as them."""
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > MOST_SAYING:
            return self.plain(413, 'too big')
        try:
            body = json.loads(self.rfile.read(n))
        except ValueError:
            return self.plain(400, 'not JSON')
        who = body.get('by') if isinstance(body, dict) else None
        text = spoken(body.get('text')) if isinstance(body, dict) else None
        if not isinstance(who, str) or not WHO.match(who) or text is None:
            return self.plain(400, 'say something, in %d characters or fewer' % MOST_TEXT)
        name = self.signed_in()
        if name is None:
            return self.plain(401, 'sign in to PickiPedia to say something')
        said = LISTENERS.speak(who, name, text, asks=body.get('asks') is True)
        if isinstance(said, str):
            return self.plain(*{'gone': (409, 'put a song on first'), 'fast': (429, 'slow down a little'),
                                'barred': (403, 'you can’t talk here just now'), 'alone': (409, 'dig along with them first')}[said])
        in_rooms(said, {'said': {k: said[k] for k in ('id', 'dig', 'name', 'text')}})
        kept = KEEPER.keep(said)
        self.say({'said': {k: said[k] for k in ('id', 'dig', 'name', 'text')}, 'heard': said['heard'], 'keeping': kept})

    def asked(self, most=MOST_SAYING):
        """The JSON object posted, or None, and it has been answered."""
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > most:
            return self.plain(413, 'too big')
        try:
            body = json.loads(self.rfile.read(n))
        except ValueError:
            body = None
        return body if isinstance(body, dict) else self.plain(400, 'not a JSON object')

    def hear_yes(self):
        """Yes, dig with me: the room's name, to whoever asked (Here.yes)."""
        body = self.asked()
        if body is None:
            return
        who, ask, room = (body.get(k) for k in ('by', 'ask', 'room'))
        if not all(isinstance(w, str) for w in (who, ask, room)) or not WHO.match(who) or not WHO.match(room):
            return self.plain(400, 'a yes has a by, an ask and a room')
        if not LISTENERS.yes(who, ask, room):
            return self.plain(404, 'whoever asked has gone')
        self.plain(204)

    def hear_thread(self):
        """Written in a dig's thread on magenta, and said by magenta, which the key they share says it is."""
        if not KEEPER.key:
            return self.plain(503, 'no key to magenta')
        if not hmac.compare_digest((self.headers.get('Authorization') or '').encode(), ('Bearer ' + KEEPER.key).encode()):
            return self.plain(401, 'for magenta alone')
        body = self.asked()
        if body is None:
            return
        digs, url = body.get('digs'), words(body.get('url'), 500)
        said = {'id': words(body.get('id'), 40), 'name': words(body.get('name'), 255), 'text': spoken(body.get('text'))}
        if None in said.values() or not isinstance(digs, list) or not 0 < len(digs) <= 100 or not all(isinstance(d, str) and WHO.match(d) for d in digs):
            return self.plain(400, 'a thread says an id, a name, a text and digs')
        said.update(dig=digs[0], thread=True, url=url if url and url.startswith('https://') else None)
        heard, rooms = LISTENERS.from_thread(said, digs)
        in_rooms({'rooms': rooms}, {'said': said})
        self.say({'heard': heard})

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
        for path, does in ((SAY, self.hear_said), (YES, self.hear_yes), (THREAD, self.hear_thread)):
            if path.match(self.path):
                return does()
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
        # (true is an int to Python and no number to a browser, which takes what has no seq for the relay's own word: anybody
        # with a room's link could have said something there under anybody's name)
        if not isinstance(post, dict) or type(post.get('seq')) is not int or not isinstance(post.get('by'), str):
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
        """A listener's own line, held for as long as their page is there. On it is what is said to them (Here.speak), and
        a word to look when somebody has come."""
        here = LISTENERS
        ear = here.opens(who)
        held = True

        def news():
            with here.lock:
                said, ear[:] = list(ear), []
                ear.event.clear()
                return said
        try:
            held = self.stream(ear, news, kind='line')
        finally:
            here.falls(who, ear, was_held=held)
        if held:
            time.sleep(FALLEN + 0.1)
            here.sweep()
            if key_of(who) in here.along:                            # somebody is along with them: told when it is time
                time.sleep(max(0, BACK - FALLEN))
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
    global KEEPER
    THE_WIKI.at = wiki
    KEEPER = Keeper(os.environ.get('MAGENTA'), magenta_key())
    httpd = ThreadingHTTPServer((host, port), Handler)
    httpd.daemon_threads = True
    httpd.serve_forever()


if __name__ == '__main__':
    serve(int(sys.argv[1]) if len(sys.argv) > 1 else 8765, *sys.argv[2:4])
