// @vitest-environment happy-dom
/**
 * Listening along (src/along.js, stores/together.js; Justin, #connectome, 29 Dec 2026, 01:46Z: "let's definitely give
 * people the option to show their names, and to listening along"): what is heard is done, nothing is said back, and
 * whoever follows is on their own way again the moment they do something of their own.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, reactive } from 'vue';

const player = reactive( { song: null, status: 'STOPPED', playing: false, waiting: false, coming: false, time: 0, duration: 0, upNext: [], model: null } );
const lines = [];
const files = { graph: { people: [ [ 'Harry Clark' ] ], music: [ [ 'discogs:1', 'record', 'Justin Holmes', '', 'Vowel Sounds' ] ],
	songcast: { QmA: { song: 'August', on: [ 0 ] }, QmB: { song: 'Bee', on: [ 0 ] }, QmC: { song: 'Sea', on: [ 0 ] } } }, index: { tapes: [] } };
const put = ( cid, play ) => Object.assign( player, { song: { _trackCid: cid }, status: play ? 'PLAYING' : 'PAUSED', playing: play, time: 0, duration: 200 } );
const songs = { charted: [], chartedList: async () => [], playCid: vi.fn( async ( cid, { play } ) => put( cid, play ) ),
	queueCid: vi.fn( async ( cid ) => player.upNext.push( { _trackCid: cid } ) ) };
const walk = reactive( { name: null, call: vi.fn(), mark: vi.fn(), markOf: () => null, hops: [], at: -1, takeUp: vi.fn( ( hops, at ) => Object.assign( walk, { hops, at } ) ) } );
vi.mock( '../src/stores/player.js', () => ( { usePlayerStore: () => player } ) );
vi.mock( '../src/stores/song.js', () => ( { useSongStore: () => songs } ) );
vi.mock( '../src/stores/walk.js', () => ( { useWalkStore: () => walk } ) );
vi.mock( '../src/stores/picker.js', () => ( { usePickerStore: () => ( { following: null, mode: 'quest' } ) } ) );
vi.mock( '../src/wiki/search.js', () => ( { searchFiles: async () => files } ) );
vi.mock( '../src/together-link.js', () => ( { link: ( url, on ) => {
	const l = { url, ...on, close: vi.fn() };
	lines.push( l );
	return l;
} } ) );

import { alongDoes, ending, heardAlong, walkFrom } from '../src/along.js';
import { useTogetherStore } from '../src/stores/together.js';

describe( 'what the relay says of whoever is followed', () => {
	const data = { seq: 3, by: 'akey', ago: 2, now: { cid: 'QmA', song: 'BUY MY THING', t: 60, playing: true, mark: { name: 'Harry Clark', why: 'chase' } },
		queue: [ { cid: 'QmB', mark: { name: 'BUY MY THING', why: 'BUY' } }, { cid: 'QmNobody' } ] };
	it( 'is told by this clock, in our own files\' songs and names, and no word of theirs', () => {
		const s = heardAlong( data, files, 100000 );
		expect( s.now ).toEqual( { cid: 'QmA', song: null, t: 60, playing: true, when: 98000, mark: { name: 'Harry Clark', instrument: null, why: 'chase' } } );
		expect( s.queue ).toEqual( [ { cid: 'QmB', song: null, mark: null } ] );
		expect( JSON.stringify( s ) ).not.toContain( 'BUY' );
	} );
	// Justin, #connectome, 30 Dec 2026, 02:56Z: "Isn't the whole point to share the rabbithole, including the experience of digging it?"
	it( 'has the whole rabbithole: the songs it came by, who was followed, whom they chase and all that is ahead, in our words', () => {
		const walk = { hops: [ { cid: 'QmB', song: 'BUY', mark: { name: 'BUY', why: 'quest' } }, { cid: 'QmNobody', song: 'BUY' }, { cid: 'QmA', mark: { name: 'Harry Clark', why: 'chase' } }, { cid: 'QmC' } ], at: 2, chasing: 'Harry Clark', mode: 'chase' };
		const r = heardAlong( { ...data, walk }, files ).rabbithole;
		expect( r.hops.map( ( h ) => [ h.song, h.via && h.via.name, h.why ] ) ).toEqual( [ [ 'Bee', null, 'quest' ], [ 'a song the bacon graphs don’t know', null, null ], [ 'August', 'Harry Clark', 'chase' ], [ 'Sea', null, null ] ] );
		expect( [ r.at, r.chasing, r.mode, r.ahead.map( ( a ) => a.song ) ] ).toEqual( [ 2, 'Harry Clark', 'chase', [ 'Bee', 'a song the bacon graphs don’t know' ] ] );
		expect( JSON.stringify( r ) ).not.toContain( 'BUY' );
		for ( const bad of [ null, 7, { hops: 7 }, { ...walk, at: 9 }, { ...walk, at: 1 }, { ...walk, hops: [ ...walk.hops, null ] } ] ) {
			expect( walkFrom( { ...data, walk: bad }, files ), JSON.stringify( bad ) ).toBeNull();     // at 1: not the song they are on
		}
	} );
	it( 'plays nothing our files don\'t know, and knows a goodbye and a muddle', () => {
		expect( heardAlong( { ...data, now: { ...data.now, cid: 'QmNobody' } }, files ) ).toEqual( { lost: true } );
		expect( heardAlong( { gone: true }, files ) ).toEqual( { gone: true } );
		for ( const bad of [ null, 7, {}, { ...data, seq: '3' }, { ...data, now: { cid: 'QmA', t: -1 } } ] ) {
			expect( heardAlong( bad, files ) ).toBeNull();
		}
	} );
} );

describe( 'what somebody listening along has just done', () => {
	const s = { now: { cid: 'QmA', playing: true } }, rested = { now: { cid: 'QmA', playing: false } };
	const at = ( cid, status, more = {} ) => ( { cid, status, over: false, held: null, ...more } );
	it( 'is still along, paused, back, or on their own way', () => {
		expect( alongDoes( at( 'QmA', 'PLAYING' ), s ) ).toBe( 'with' );
		expect( alongDoes( at( 'QmA', 'PAUSED' ), s ) ).toBe( 'held' );
		expect( alongDoes( at( 'QmA', 'PLAYING', { held: 'QmA' } ), s ) ).toBe( 'back' );
		expect( alongDoes( at( 'QmB', 'PLAYING', { held: 'QmB' } ), s ) ).toBe( 'back' );     // theirs went on meanwhile
		expect( alongDoes( at( 'QmB', 'PAUSED', { held: 'QmB' } ), s ) ).toBe( 'held' );
		expect( alongDoes( at( 'QmC', 'PLAYING', { held: 'QmB' } ), s ) ).toBe( 'left' );
		expect( alongDoes( at( 'QmB', 'PLAYING' ), s ) ).toBe( 'left' );
		expect( alongDoes( at( 'QmB', 'PLAYING', { over: true } ), s ) ).toBe( 'with' );       // the song had ended: theirs is about to
		expect( alongDoes( at( 'QmA', 'STOPPED', { over: true } ), s ) ).toBe( 'with' );
		expect( alongDoes( at( 'QmA', 'PAUSED' ), rested ) ).toBe( 'with' );
		expect( alongDoes( at( 'QmA', 'PLAYING' ), rested ) ).toBe( 'left' );
		expect( alongDoes( at( 'QmB', 'PLAYING' ), null ) ).toBe( 'with' );
	} );
	it( 'a song is ending in its last five seconds', () => {
		expect( [ ending( 194, 200 ), ending( 196, 200 ), ending( 3, 0 ) ] ).toEqual( [ false, true, false ] );
	} );
} );

describe( 'listening along', () => {
	let together, posts;
	const settled = async () => {
		await flushPromises();
		await nextTick();
		await flushPromises();
	};
	const says = async ( seq, cid, t = 10, playing = true, queue = [] ) => {
		lines[ lines.length - 1 ].onSaying( JSON.stringify( { seq, by: 'akey1234', ago: 0, now: { cid, t, playing }, queue: queue.map( ( c ) => ( { cid: c } ) ) } ) );
		await settled();
	};
	const model = { seekToTime: vi.fn( ( t ) => {
		player.time = t;
	} ), play: vi.fn( () => Object.assign( player, { status: 'PLAYING', playing: true } ) ), pause: vi.fn( () => Object.assign( player, { status: 'PAUSED', playing: false } ) ),
	dropFromQueue: ( cid ) => {
		player.upNext = player.upNext.filter( ( s ) => s._trackCid !== cid );
	} };
	beforeEach( async () => {
		setActivePinia( createPinia() );
		vi.clearAllMocks();
		lines.length = 0;
		posts = globalThis.fetch = vi.fn( async () => ( { ok: true } ) );
		Object.assign( player, { song: { _trackCid: 'QmMine' }, status: 'PLAYING', playing: true, waiting: false, coming: false, time: 50, duration: 200, upNext: [], model } );
		together = useTogetherStore();
		together.follow( { key: 'akey1234', name: 'Skyler' } );
		await says( 1, 'QmA', 60, true, [ 'QmB' ] );
	} );

	it( 'puts on what they hear, where they are in it, with what they have next, and says nothing back', async () => {
		expect( lines[ 0 ].url ).toBe( '/together/along/akey1234/events' );
		expect( [ player.song._trackCid, Math.round( player.time ), player.upNext.map( ( s ) => s._trackCid ) ] ).toEqual( [ 'QmA', 60, [ 'QmB' ] ] );
		expect( [ together.along, together.alongIs ] ).toEqual( [ { key: 'akey1234', name: 'Skyler' }, 'with' ] );
		await says( 2, 'QmA', 61, false, [ 'QmB' ] );
		expect( player.status ).toBe( 'PAUSED' );
		await says( 3, 'QmC', 0 );
		expect( player.song._trackCid ).toBe( 'QmC' );
		expect( together.along ).not.toBeNull();
		expect( posts ).not.toHaveBeenCalled();
	} );

	it( 'leaves a pause of their own be, and catches up when they play again', async () => {
		model.pause();
		await settled();
		expect( together.alongIs ).toBe( 'held' );
		await says( 2, 'QmC', 30 );
		expect( [ player.song._trackCid, player.status ] ).toEqual( [ 'QmA', 'PAUSED' ] );
		model.play();
		await settled();
		// what is on here is a song behind: playing it is asking to be back along, not to be left with it
		expect( [ together.alongIs, player.song._trackCid, Math.round( player.time ) ] ).toEqual( [ 'with', 'QmC', 30 ] );
	} );

	it( 'is over when they put something else on, and the line is shut', async () => {
		put( 'QmC', true );
		await settled();
		expect( [ together.along, together.parted ] ).toEqual( [ null, { name: 'Skyler', how: 'left' } ] );
		expect( lines[ 0 ].close ).toHaveBeenCalled();
		await says( 2, 'QmB' );
		expect( player.song._trackCid ).toBe( 'QmC' );
	} );

	it( 'is over at once, though what they put on is still loading and the other has more to say', async () => {
		player.waiting = player.coming = true;
		put( 'QmC', true );
		await says( 2, 'QmA', 62 );
		expect( [ player.song._trackCid, together.along ] ).toEqual( [ 'QmC', null ] );
		player.waiting = player.coming = false;
	} );

	it( 'is along still while the song is on its way here, which is no pause of theirs, and catches up where it was slow', async () => {
		songs.playCid.mockImplementationOnce( async ( cid ) => Object.assign( player, { song: { _trackCid: cid }, status: 'STOPPED', playing: false, coming: true, time: 0, duration: 200 } ) );
		await says( 2, 'QmC', 0 );
		expect( [ together.alongIs, model.seekToTime.mock.calls.length ] ).toEqual( [ 'with', 1 ] );   // (the one, joining)
		vi.spyOn( Date, 'now' ).mockReturnValue( Date.now() + 9000 );
		Object.assign( player, { status: 'PLAYING', playing: true, coming: false } );
		await settled();
		vi.restoreAllMocks();
		expect( [ together.alongIs, player.song._trackCid, Math.round( player.time ) ] ).toEqual( [ 'with', 'QmC', 9 ] );
	} );

	it( 'lets their song go where Stop is pressed, or one of this listener\'s own put on, while it is being read', async () => {
		for ( const own of [ null, 'QmMine' ] ) {
			let read;
			songs.playCid.mockImplementationOnce( async ( cid, { play, still } ) => {
				await new Promise( ( r ) => {
					read = r;
				} );
				return still() ? put( cid, play ) : null;
			} );
			await says( 2, 'QmC', 0, true, [ 'QmB' ] );
			const queued = songs.queueCid.mock.calls.length;
			if ( own ) {
				put( own, true );
			} else {
				together.part();
			}
			await settled();
			read();
			await settled();
			expect( [ together.along, player.song._trackCid ] ).toEqual( [ null, own || 'QmA' ] );
			expect( together.parted ).toEqual( own ? { name: 'Skyler', how: 'left' } : null );
			expect( songs.queueCid.mock.calls ).toHaveLength( queued );
			together.follow( { key: 'akey1234', name: 'Skyler' } );
			await says( 1, 'QmA', 60, true, [ 'QmB' ] );
		}
	} );

	it( 'is along with a pause heard while what comes next is still being read, and does it straight after', async () => {
		let read = null;
		songs.queueCid.mockImplementationOnce( ( cid ) => new Promise( ( done ) => {
			read = () => done( player.upNext.push( { _trackCid: cid } ) );
		} ) );
		await says( 2, 'QmC', 0, true, [ 'QmA', 'QmB' ] );
		Object.assign( player, { status: 'STOPPED', playing: false, coming: true } );
		await says( 3, 'QmC', 1, false, [ 'QmB' ] );
		expect( player.status ).toBe( 'STOPPED' );                       // still at the queue
		read();
		await settled();
		expect( together.alongIs ).toBe( 'with' );
		expect( model.pause ).toHaveBeenCalled();
		expect( player.upNext.map( ( x ) => x._trackCid ) ).toEqual( [ 'QmB' ] );
	} );

	it( 'does what they say while its own rabbit\'s pick is being put behind their queue', async () => {
		let read = null;
		songs.queueCid.mockImplementationOnce( ( cid ) => new Promise( ( done ) => {
			read = () => done( player.upNext.push( { _trackCid: cid } ) );
		} ) );
		player.upNext = [ { _trackCid: 'QmPick' } ];                      // lined up here as the song began
		await settled();
		await says( 2, 'QmC', 0 );
		expect( player.song._trackCid ).toBe( 'QmA' );
		read();
		await settled();
		expect( [ player.song._trackCid, together.alongIs ] ).toEqual( [ 'QmC', 'with' ] );
	} );

	it( 'puts theirs on over the song a page begins with by itself, come up while theirs is being read', async () => {
		put( 'QmX', false );
		player.song = null;
		songs.playCid.mockImplementationOnce( async ( cid, { play, still } ) => {
			put( 'QmMine', false );
			return still() ? put( cid, play ) : null;
		} );
		together.follow( { key: 'akey1234', name: null } );
		await says( 1, 'QmA', 60 );
		expect( [ player.song._trackCid, player.status, together.alongIs ] ).toEqual( [ 'QmA', 'PLAYING', 'with' ] );
	} );

	it( 'is along with a song they have paused, and does not play it', async () => {
		songs.playCid.mockImplementationOnce( async ( cid, { play } ) => put( cid, play || player.playing ) );   // as loadSong: one where another plays, plays
		await says( 2, 'QmC', 12, false );
		expect( [ together.alongIs, player.song._trackCid, player.status ] ).toEqual( [ 'with', 'QmC', 'PAUSED' ] );
	} );

	it( 'goes on to the next song by itself a moment before they do, and is not pulled back for it', async () => {
		player.time = 198;
		await nextTick();
		player.upNext = [];
		put( 'QmB', true );
		await settled();
		expect( together.along ).not.toBeNull();
		await says( 2, 'QmA', 198 );
		expect( player.song._trackCid ).toBe( 'QmB' );
		await says( 3, 'QmB', 0 );
		expect( songs.playCid ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'says so when they are on something our files don\'t know, and is with them again after it', async () => {
		await says( 2, 'QmNobody' );
		expect( [ together.alongIs, player.song._trackCid ] ).toEqual( [ 'lost', 'QmA' ] );
		await says( 3, 'QmB' );
		expect( [ together.alongIs, player.song._trackCid ] ).toEqual( [ 'with', 'QmB' ] );
	} );

	it( 'ends when they stop, the music going on; and sharing a rabbithole of one\'s own ends it too', async () => {
		lines[ 0 ].onSaying( '{"gone":true}' );
		await settled();
		expect( [ together.along, together.parted.how, player.status ] ).toEqual( [ null, 'gone', 'PLAYING' ] );
		together.follow( { key: 'akey1234', name: null } );
		expect( together.parted ).toBeNull();
		await together.share();
		expect( together.along ).toBeNull();
		expect( together.room ).toMatch( /^[a-z0-9]{10}$/ );
		together.follow( { key: 'akey1234', name: null } );
		expect( [ together.room, window.location.search ] ).toEqual( [ null, '' ] );
	} );
} );

// Justin, #connectome, 30 Dec 2026, 02:56Z: "Isn't the whole point to share the rabbithole, including the experience of digging it?"
describe( 'whoever digs along is in the rabbithole they dig along in', () => {
	const hop = ( cid, why = null ) => ( { cid, mark: why ? { name: 'Harry Clark', why } : null } );
	const says = async ( seq, cid, hops, at, queue = [] ) => {
		lines[ lines.length - 1 ].onSaying( JSON.stringify( { seq, by: 'akey1234', ago: 0, now: { cid, t: 10, playing: true, mark: { name: 'Harry Clark', why: 'chase' } }, queue, walk: { hops, at } } ) );
		await flushPromises();
	};
	beforeEach( () => {
		setActivePinia( createPinia() );
		songs.playCid.mockImplementation( async ( cid, { play } ) => put( cid, play ) );
		Object.assign( player, { song: { _trackCid: 'QmC' }, status: 'PLAYING', playing: true, coming: false, upNext: [], model: null } );
		Object.assign( walk, { hops: [ { cid: 'QmC' } ], at: 0 } );
		walk.mark.mockClear();
		walk.takeUp.mockClear();
	} );
	it( 'from its start, come to by nobody of their own, and step for step after that', async () => {
		const together = useTogetherStore();
		together.follow( { key: 'akey1234', name: 'Sky' } );
		await says( 1, 'QmB', [ hop( 'QmA' ), hop( 'QmB', 'chase' ) ], 1, [ hop( 'QmA', 'quest' ), hop( 'QmC' ), hop( 'QmA' ), hop( 'QmB' ) ] );
		expect( walk.mark.mock.calls[ 0 ] ).toEqual( [ 'QmB', null ] );                              // no word of Harry: nobody led there from Sea
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'QmA', 'QmB' ] );
		expect( together.ahead.map( ( h ) => h.song ) ).toEqual( [ 'August', 'Sea', 'August', 'Bee' ] );   // all of it drawn; three of them queued
		walk.mark.mockClear();
		await says( 2, 'QmA', [ hop( 'QmA' ), hop( 'QmB', 'chase' ) ], 0 );                             // they went back: a step, nothing cut
		expect( walk.mark.mock.calls[ 0 ] ).toEqual( [ 'QmA', { step: 0 } ] );
		expect( walk.at ).toBe( 0 );
	} );
	it( 'and stands in no walk of theirs whose song never came on', async () => {
		songs.playCid.mockImplementation( async () => false );
		useTogetherStore().follow( { key: 'akey1234', name: 'Sky' } );
		await says( 1, 'QmB', [ hop( 'QmA' ), hop( 'QmB', 'chase' ) ], 1 );
		expect( walk.takeUp ).not.toHaveBeenCalled();
	} );
	it( 'and a room\'s way is read before it is said again, and no less of it is taken than is had', async () => {
		const post = vi.fn( async () => ( { ok: true } ) );
		vi.stubGlobal( 'fetch', post );
		const together = useTogetherStore();
		together.join( 'abcdefghij' );
		const said = ( s ) => lines[ lines.length - 1 ].onSaying( JSON.stringify( s ) );
		const now = { cid: 'QmB', t: 1, playing: true, when: Date.now(), mark: null };
		said( { seq: 5, by: 'other', now, queue: [], rabbithole: { hops: [ { cid: 'QmB', song: 'BUY MY THING' } ], at: 0, ahead: [] }, walk: { hops: [ hop( 'QmA' ), hop( 'QmB', 'chase' ) ], at: 1 } } );
		await flushPromises();
		expect( [ walk.hops.length, walk.at ] ).toEqual( [ 2, 1 ] );
		expect( JSON.stringify( walk.hops ) ).not.toContain( 'BUY' );
		lines[ lines.length - 1 ].onOpen();                                                           // the line back: said over, as it was said
		expect( Object.keys( JSON.parse( post.mock.calls.pop()[ 1 ].body ) ) ).toEqual( [ 'seq', 'by', 'now', 'queue', 'walk' ] );
		expect( together.standing().walk.hops ).toHaveLength( 2 );
		said( { seq: 6, by: 'other', now, queue: [], walk: { hops: [ hop( 'QmB' ) ], at: 0 } } );
		expect( together.standing().walk ).toBeUndefined();                                           // being read
		await flushPromises();
		expect( walk.hops ).toHaveLength( 2 );
		vi.unstubAllGlobals();
	} );
} );
