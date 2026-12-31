// @vitest-environment happy-dom
/**
 * Next and back belong to the rabbithole.
 *
 * Justin, #rabbithole 15 Nov 2026:
 *
 * - "I just clicked 'next' on Cicada Song and it started a new rabbithole
 *   instead of questing through a picker" (item 38): the floor's pick was
 *   queued with no word on it, and a song played with no word is a song
 *   played cold, which closes the rabbithole you were in.
 * - "I just had an issue where the webamp 'back' and 'forth' buttons
 *   didn't do anything" (item 37), and "If webamp is stopped, and I click
 *   'next', it goes to another song, but doesn't count it in the
 *   rabbithole" (item 39): next plays, so what it reaches is heard.
 * - "it needs to go back _in the rabbithole_ to that song and play through
 *   the rabbithole the same way that it had been playing" (item 40).
 *
 * The player, the song store, the walk and the layout are stubs: this is
 * about which song the rabbithole steps to, and what the walk is told.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ref, nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

vi.mock( '../../src/wiki/api.js', () => ( { recordsOf: async () => [] } ) );
// no tapes unless a test says so: { [picker]: { song, cid, with } }, handed out until this rabbithole has played it
vi.mock( '../../src/wiki/live.js', () => ( {
	// (no tape of anybody's: with no record ready, the floor reaches for a show of any night, reach.js)
	liveAny: async () => null,
	hasGreen: async ( name ) => !! ( globalThis.__live || {} )[ name ],
	liveFor: async ( name, { skip = new Set(), featuring = null } = {} ) => {
		const found = ( globalThis.__live || {} )[ name ] || null;
		return found && ! skip.has( found.cid ) && ( ! featuring || ( found.with && featuring.includes( found.with ) ) ) ? { live: true, ...found } : null;
	},
} ) );
vi.mock( '../../src/wiki/queue.js', () => ( {
	performerGraph: async () => globalThis.__graph,
	songCid: async ( song ) => globalThis.__cids[ song ] || null,
	linedUp: () => globalThis.__lined || [],
	// no longer way to anybody unless a test says so
	towards: async ( name ) => ( globalThis.__towards || {} )[ name ] || null,
} ) );
vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => globalThis.__songs } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => globalThis.__walk } ) );
vi.mock( '../../src/stores/layout.js', () => ( { useLayoutStore: () => globalThis.__layout } ) );

import { usePickerStore } from '../../src/stores/picker.js';

const AUGUST = 'QmAugust';
const CICADA = 'QmCicada';
const SILVER = 'QmSilver';
const PROX = 'QmProximity';

async function settle() {
	for ( let i = 0; i < 60; i++ ) {
		await nextTick();
	}
}

function world( { band = {}, plays = {}, charted = [] } = {} ) {
	const song = ref( null );
	const cards = ref( [] );
	globalThis.__graph = { band, plays, records: {} };
	globalThis.__unready = null;
	globalThis.__cids = { 'Song:Cicada Song': CICADA, 'Song:Silver 44': SILVER, 'Song:August': AUGUST, 'Song:Proximity': PROX };
	// The walk, as its store really behaves: a mark with a step moves where
	// you stand, anything else adds a hop at the end (stores/walk.js).
	const marks = [];
	globalThis.__walk = {
		hops: [],
		cut: [],
		at: -1,
		marks,
		mark: vi.fn( ( cid, via ) => marks.push( [ cid, via ] ) ),
		/** A recording started: what the store's watcher does with it. */
		heard( cid, song ) {
			const marked = ( marks.filter( ( [ c ] ) => c === cid ).pop() || [] )[ 1 ] || null;
			if ( marked && typeof marked.step === 'number' && globalThis.__walk.hops[ marked.step ]
				&& globalThis.__walk.hops[ marked.step ].cid === cid ) {
				globalThis.__walk.at = marked.step;
				return;
			}
			// Somewhere new from the middle cuts the walk there (stores/walk.js).
			if ( globalThis.__walk.at >= 0 && globalThis.__walk.at < globalThis.__walk.hops.length - 1 ) {
				globalThis.__walk.cut = globalThis.__walk.hops.slice( globalThis.__walk.at + 1 ).concat( globalThis.__walk.cut );
				globalThis.__walk.hops = globalThis.__walk.hops.slice( 0, globalThis.__walk.at + 1 );
			}
			const last = globalThis.__walk.hops[ globalThis.__walk.hops.length - 1 ];
			if ( ! last || last.cid !== cid ) {
				globalThis.__walk.hops.push( { cid, song, via: marked && marked.name ? marked : null, why: marked ? marked.why || null : null } );
			}
			globalThis.__walk.at = globalThis.__walk.hops.length - 1;
		},
	};
	globalThis.__layout = { startTraversing: vi.fn(), stopTraversing: vi.fn() };
	globalThis.__player = {
		get song() { return song.value; },
		get cards() { return cards.value; },
		status: 'PLAYING',
		model: {
			dropFromQueue: vi.fn( ( cid ) => {
				const queue = globalThis.__songs.queuedCids;
				const at = queue.indexOf( cid );
				if ( at === -1 ) {
					return [];
				}
				queue.splice( at, 1 );
				return [ at ];
			} ),
			// Webamp, as far as this is concerned: the next song in the
			// queue comes on, and it plays.
			playNext: vi.fn( () => {
				const next = globalThis.__songs.queuedCids.shift();
				if ( ! next ) {
					return false;
				}
				song.value = { _trackCid: next, title: next };
				globalThis.__walk.heard( next, next );
				return true;
			} ),
		},
	};
	globalThis.__songs = {
		get current() { return song.value; },
		queuedCids: [],
		recordRest: [],
		chartedList: async () => charted,
		// What the rabbithole may hand out (wiki/api.js, STATES): the floor's list, and the gate a chase and a quest ask at.
		readyList: async () => charted,
		isReady: async ( cid ) => ! ( globalThis.__unready || [] ).includes( cid ),
		queueCid: vi.fn( async ( cid ) => {
			globalThis.__songs.queuedCids.push( cid );
			return true;
		} ),
		playCid: vi.fn( async ( cid ) => {
			globalThis.__songs.queuedCids.length = 0;
			song.value = { _trackCid: cid, title: cid };
			globalThis.__walk.heard( cid, cid );
			return song.value;
		} ),
	};
	return {
		song, cards,
		async plays( cid, on = [] ) {
			cards.value = on.map( ( name ) => ( { name } ) );
			song.value = { _trackCid: cid, title: cid };
			globalThis.__walk.heard( cid, cid );
			await settle();
		},
	};
}

/** What the walk was told about a recording. */
function wordFor( cid ) {
	const call = globalThis.__walk.mark.mock.calls.filter( ( [ c ] ) => c === cid ).pop();
	return call ? ( call[ 1 ] || {} ).why || null : null;
}

describe( 'the floor says what it is', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	it( 'marks the track it reaches for, so the rabbithole does not close behind it', async () => {
		// Nobody on this song is in the graph: the quest has nowhere to go,
		// which is where Cicada Song left it after a whole record.
		const w = world( { charted: [ { cid: CICADA }, { cid: SILVER } ] } );
		usePickerStore();
		await w.plays( CICADA, [ 'Somebody Uncharted' ] );

		expect( globalThis.__songs.queuedCids ).toEqual( [ SILVER ] );
		expect( wordFor( SILVER ) ).toBe( 'wander' );
	} );
} );

describe( 'forward', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	it( 'plays what is lined up, and travels with it', async () => {
		const w = world( {
			band: { 'Song:August': { 'Kyle Tuttle': [ 'banjo' ] } },
			plays: { 'Kyle Tuttle': [ 'Song:Cicada Song' ] },
		} );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Kyle Tuttle' ] );
		expect( globalThis.__songs.queuedCids ).toEqual( [ CICADA ] );

		expect( await picker.forward() ).toBe( true );
		expect( w.song.value._trackCid ).toBe( CICADA );
		expect( globalThis.__layout.startTraversing ).toHaveBeenCalled();
	} );

	it( 'lines something up first when the queue has run dry', async () => {
		const w = world( { charted: [ { cid: CICADA }, { cid: SILVER } ] } );
		const picker = usePickerStore();
		await w.plays( CICADA, [ 'Somebody Uncharted' ] );
		// A person took the queue away: Play next, then stopping a chase.
		globalThis.__songs.queuedCids.length = 0;

		expect( await picker.forward() ).toBe( true );
		expect( w.song.value._trackCid ).toBe( SILVER );
		// And it arrived with a word, so it is a step of this rabbithole.
		expect( wordFor( SILVER ) ).toBe( 'wander' );
	} );
} );

describe( 'back and forward along the walk', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	/** A rabbithole three songs long, the last one playing. */
	async function walked( w ) {
		await w.plays( AUGUST, [] );
		globalThis.__walk.hops[ 0 ].why = null;
		await w.plays( SILVER, [] );
		await w.plays( CICADA, [] );
		return globalThis.__walk;
	}

	it( 'plays the song before where you stand', async () => {
		const w = world();
		const picker = usePickerStore();
		const walk = await walked( w );
		const mode = picker.mode;

		expect( await picker.back() ).toBe( true );
		expect( w.song.value._trackCid ).toBe( SILVER );
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( SILVER, { play: true } );
		// The chain is the same chain: going back is not a new place.
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ AUGUST, SILVER, CICADA ] );
		expect( walk.at ).toBe( 1 );
		// And where you are going is untouched.
		expect( picker.mode ).toBe( mode );
	} );

	it( 'goes back two songs when you press it twice', async () => {
		// re, #rabbithole, 16 Nov 2026: a step back that wrote a hop of its
		// own left the next step back on the song just left, so previous
		// bounced between two songs instead of walking out.
		const w = world();
		const picker = usePickerStore();
		const walk = await walked( w );

		await picker.back();
		await picker.back();
		expect( w.song.value._trackCid ).toBe( AUGUST );
		expect( walk.at ).toBe( 0 );
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ AUGUST, SILVER, CICADA ] );
	} );

	it( 'is nothing to do at the start of a rabbithole', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [] );

		expect( await picker.back() ).toBe( false );
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
	} );

	it( 'plays the rabbithole forward again from where you went back to', async () => {
		// Justin's item 40: "play through the rabbithole the same way that
		// it had been playing".
		const w = world( { charted: [ { cid: AUGUST }, { cid: SILVER }, { cid: CICADA } ] } );
		const picker = usePickerStore();
		const walk = await walked( w );
		await picker.back();
		await picker.back();

		expect( await picker.forward() ).toBe( true );
		expect( w.song.value._trackCid ).toBe( SILVER );
		expect( walk.at ).toBe( 1 );
		expect( await picker.forward() ).toBe( true );
		expect( w.song.value._trackCid ).toBe( CICADA );
		expect( walk.hops ).toHaveLength( 3 );
	} );

	it( 'takes a step clicked in the graph to that place in the walk', async () => {
		const w = world();
		const picker = usePickerStore();
		const walk = await walked( w );

		expect( await picker.playHop( AUGUST, 0 ) ).toBe( true );
		expect( walk.at ).toBe( 0 );
		expect( walk.hops ).toHaveLength( 3 );
	} );

	it( 'knows which August you are standing on when the walk has two', async () => {
		// Where you are is a place, not a song: a rabbithole can come back
		// to a recording, and then the song you are on does not say where
		// in the walk you are.
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [] );
		await w.plays( SILVER, [] );
		await w.plays( AUGUST, [] );
		await w.plays( CICADA, [] );
		expect( globalThis.__walk.hops.map( ( h ) => h.cid ) ).toEqual( [ AUGUST, SILVER, AUGUST, CICADA ] );

		// Clicked the first August in the graph: that is where you stand.
		await picker.playHop( AUGUST, 0 );
		expect( globalThis.__walk.at ).toBe( 0 );
		// And there is nothing before the first song of a rabbithole.
		expect( await picker.back() ).toBe( false );
	} );

	it( 'lines the walk\'s own next song up while you stand behind the end', async () => {
		// re, #rabbithole, 16 Nov 2026: only the next button replayed the
		// walk. A song that ended where you stood played the quest's pick,
		// and it joined the walk after the hop you had walked back from --
		// a step nobody took.
		const w = world( {
			// The quest and the floor both have somewhere fresh to go:
			// Proximity, which this rabbithole has not played.
			band: { [ 'Song:' + SILVER ]: { 'Kyle Tuttle': [ 'banjo' ] } },
			plays: { 'Kyle Tuttle': [ 'Song:Proximity' ] },
			charted: [ { cid: AUGUST }, { cid: SILVER }, { cid: CICADA }, { cid: PROX } ],
		} );
		const picker = usePickerStore();
		const walk = await walked( w );

		await picker.back();
		await settle();
		// Not a quest's pick, nor the floor's: the song the walk goes to.
		expect( globalThis.__songs.queuedCids ).toEqual( [ CICADA ] );

		// And when this song ends by itself, that is what plays.
		globalThis.__player.model.playNext();
		await settle();
		expect( w.song.value._trackCid ).toBe( CICADA );
		expect( walk.at ).toBe( 2 );
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ AUGUST, SILVER, CICADA ] );
	} );

	it( 'counts what was cut from the walk as heard, when the rabbithole reaches for a song itself', async () => {
		// August, Silver 44, Cicada Song; back to August; then somewhere new
		// by following somebody. The walk is cut after August: Silver 44 and
		// Cicada Song are off the chain, and were heard minutes ago (re,
		// #rabbithole, 16 Nov 2026). The walk is walked before the picker is
		// made, as a refresh in the middle of a rabbithole leaves it.
		const FRESH = 'QmNotHeardYet';
		const w = world( { charted: [ { cid: SILVER }, { cid: CICADA }, { cid: AUGUST }, { cid: PROX }, { cid: FRESH } ] } );
		const walk = await walked( w );
		walk.mark( AUGUST, { step: 0 } );
		await w.plays( AUGUST, [] );
		walk.mark( PROX, { name: 'Harry Clark', why: 'chase' } );
		await w.plays( PROX, [] );
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ AUGUST, PROX ] );
		expect( walk.cut.map( ( h ) => h.cid ) ).toEqual( [ SILVER, CICADA ] );

		// The first it may choose: Silver 44, were the cut forgotten.
		const first = vi.spyOn( Math, 'random' ).mockReturnValue( 0 );
		const picker = usePickerStore();
		await settle();
		expect( await picker.forward() ).toBe( true );
		first.mockRestore();
		expect( w.song.value._trackCid ).toBe( FRESH );
	} );

	it( 'plays a song that is not in this walk as what it is: a song played cold', async () => {
		const w = world();
		const picker = usePickerStore();
		await walked( w );

		expect( await picker.playHop( 'QmSomewhereElse' ) ).toBe( true );
		// Nothing claimed it was a step of this walk.
		expect( globalThis.__walk.mark ).toHaveBeenCalledWith( 'QmSomewhereElse', null );
	} );
} );

/*
 * A track's state (wiki/api.js, STATES; Justin, 16 and 20 Nov 2026): the
 * rabbithole hands out only what is in production, on every path that
 * names a song by itself -- the quest, the chase, the floor, next.
 */
describe( 'only what is in production is handed out', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	const kyle = {
		band: { 'Song:August': { 'Kyle Tuttle': [ 'banjo' ] } },
		plays: { 'Kyle Tuttle': [ 'Song:August', 'Song:Cicada Song', 'Song:Silver 44' ] },
	};

	it( 'a quest passes over a picker\'s song that is not ready, for their next that is', async () => {
		const w = world( kyle );
		globalThis.__unready = [ CICADA ];
		usePickerStore();
		await w.plays( AUGUST, [ 'Kyle Tuttle' ] );
		expect( globalThis.__songs.queuedCids ).toEqual( [ SILVER ] );
	} );

	it( 'a chase does too, and says so in its offer', async () => {
		const w = world( kyle );
		globalThis.__unready = [ CICADA ];
		const picker = usePickerStore();
		await w.plays( AUGUST, [] );
		await picker.chase( 'Kyle Tuttle' );
		expect( picker.next ).toEqual( { song: 'Song:Silver 44', cid: SILVER } );
		expect( globalThis.__songs.queuedCids ).toEqual( [ SILVER ] );
	} );

	it( 'a chase of a picker with nothing ready leaves the floor under the song, not silence', async () => {
		const w = world( { ...kyle, charted: [ { cid: AUGUST }, { cid: PROX } ] } );
		globalThis.__unready = [ CICADA, SILVER ];
		const picker = usePickerStore();
		await w.plays( AUGUST, [] );
		globalThis.__songs.queuedCids.length = 0;
		await picker.chase( 'Kyle Tuttle' );
		expect( picker.next ).toBe( null );
		expect( globalThis.__songs.queuedCids ).toEqual( [ PROX ] );
		expect( wordFor( PROX ) ).toBe( 'wander' );
	} );

	it( 'with nothing in production at all, nothing is lined up and next does nothing', async () => {
		const w = world( { ...kyle, charted: [] } );
		globalThis.__unready = [ AUGUST, CICADA, SILVER, PROX ];
		// Charted, and not in production: the floor may not reach for it either.
		globalThis.__songs.chartedList = async () => [ { cid: PROX, state: 'beta' } ];
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Kyle Tuttle' ] );
		expect( globalThis.__songs.queuedCids ).toEqual( [] );
		expect( await picker.forward() ).toBe( false );
		expect( w.song.value._trackCid ).toBe( AUGUST );
		expect( globalThis.__songs.queueCid ).not.toHaveBeenCalled();
	} );

	it( 'with nothing in production, next says so, and the rabbit stays where it was', async () => {
		// Justin, #connectome, 21 Nov 2026, 19:35Z: next on Victory played nothing, and the rabbit moved
		const w = world( { band: { 'Song:August': { 'Kyle Tuttle': [ 'banjo' ], 'Molly Tuttle': [ 'guitar' ] } },
			plays: { 'Kyle Tuttle': [ 'Song:August', 'Song:Cicada Song' ], 'Molly Tuttle': [ 'Song:August', 'Song:Silver 44' ] }, charted: [] } );
		globalThis.__unready = [ AUGUST, CICADA, SILVER, PROX ];
		globalThis.__songs.chartedList = async () => [];
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Kyle Tuttle', 'Molly Tuttle' ] );
		const was = picker.following;
		expect( was ).not.toBe( null );
		expect( await picker.forward() ).toBe( false );
		expect( picker.following ).toBe( was );
		expect( picker.moved ).toEqual( { from: null, to: null, song: null, cid: null } );
		expect( w.song.value._trackCid ).toBe( AUGUST );
	} );

	it( 'a step back along your own walk plays whatever its state', async () => {
		const w = world( kyle );
		const picker = usePickerStore();
		await w.plays( CICADA, [] );
		await w.plays( AUGUST, [] );
		globalThis.__unready = [ CICADA ];
		expect( await picker.back() ).toBe( true );
		expect( w.song.value._trackCid ).toBe( CICADA );
	} );
} );
