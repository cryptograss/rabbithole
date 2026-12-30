// @vitest-environment happy-dom
/**
 * What the listener has rated, and what it does to the rabbithole's own picks (src/ratings.js; stores/picker.js).
 *
 * Stubs as in reach.test.js; the ratings are the ones a browser keeps for somebody signed out.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ref, nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

vi.mock( '../../src/wiki/api.js', () => ( {
	recordsOf: async () => [],
	// the page a name comes to: the wiki follows a redirect, and says the page's own title
	parsePage: async ( name ) => ( { title: ( globalThis.__titles || {} )[ name ] || name, text: '' } ),
} ) );
// no tapes unless a test says so: { [picker]: { song, cid, with } }, handed out until this rabbithole has played it
vi.mock( '../../src/wiki/live.js', () => ( {
	liveAny: async ( { skip } ) => ( globalThis.__any && ! skip.has( globalThis.__any.cid ) ? globalThis.__any : null ),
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
	// queue.js's own rule: a track is on, and it is not this one
	interrupts: ( cid ) => !! globalThis.__player.playing && cid !== ( globalThis.__player.song && globalThis.__player.song._trackCid ),
} ) );
vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => globalThis.__songs } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => globalThis.__walk } ) );

import { usePickerStore } from '../../src/stores/picker.js';

const AUGUST = 'QmAugust';
const PAINT = 'QmPaint';
const JIG = 'QmJig';
const REUBEN = 'QmReuben';

async function settle() {
	for ( let i = 0; i < 240; i++ ) {
		await nextTick();
	}
}

/** The three songs of 20 Nov 2026, and who the wiki says is on them. Harry Clark and Cory Walker are on August and Paint Exchange; Cory is on Barlow's Jig too. */
function world( { ready = [ AUGUST, PAINT, JIG, REUBEN ], plays } = {} ) {
	const song = ref( null );
	const cards = ref( [] );
	const hops = ref( [] );
	globalThis.__graph = {
		band: {}, records: {},
		plays: plays || {
			'Harry Clark': [ 'Song:August', 'Song:Paint Exchange' ],
			'Cory Walker': [ 'Song:August', 'Song:Paint Exchange', "Song:Barlow's Jig" ],
			'Sam Grisman': [ 'Song:Paint Exchange' ],
		},
	};
	globalThis.__cids = { 'Song:August': AUGUST, 'Song:Paint Exchange': PAINT, "Song:Barlow's Jig": JIG };
	globalThis.__walk = { get hops() { return hops.value; }, cut: [], at: -1, mark: vi.fn() };
	const queue = [];
	globalThis.__player = {
		get song() { return song.value; },
		get cards() { return cards.value; },
		status: 'PLAYING',
		get playing() { return this.status === 'PLAYING' && !! song.value; },
		model: {
			dropFromQueue: vi.fn( ( cid ) => {
				const at = queue.indexOf( cid );
				return at === -1 ? [] : queue.splice( at, 1 ) && [ at ];
			} ),
			playNext: vi.fn(),
		},
	};
	const list = () => ready.map( ( cid ) => ( { cid, title: cid === REUBEN ? "Reuben's Train" : cid } ) );
	globalThis.__songs = {
		get current() { return song.value; },
		queuedCids: queue,
		recordRest: [],
		readyList: async () => list(),
		isReady: async ( cid ) => ready.includes( cid ),
		queueCid: vi.fn( async ( cid ) => {
			queue.push( cid );
			return true;
		} ),
		playCid: vi.fn( async () => ( {} ) ),
	};
	return {
		queue,
		/** A recording starts, with this band on its cards; what was queued behind the last one is spent, and the walk has heard it. */
		async plays( cid, on ) {
			queue.length = 0;
			hops.value = hops.value.concat( [ { cid } ] );
			cards.value = on.map( ( name ) => ( { name } ) );
			song.value = { _trackCid: cid, title: cid };
			await settle();
		},
	};
}

const TAPE = { song: 'Reuben', cid: 'archive.org/tape/one' };
const HARRYS = { song: 'Salt Creek', cid: 'archive.org/tape/two' };

/** Ratings this browser holds: { [track]: awesome }. */
const rated = ( marks ) => window.localStorage.setItem( 'rabbithole-ratings-unsaved', JSON.stringify(
	Object.fromEntries( Object.entries( marks ).map( ( [ cid, awesome ] ) => [ cid, { sound: null, awesome } ] ) ) ) );

describe( 'the rabbit goes by the ratings', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		window.localStorage.clear();
		globalThis.__live = { 'Harry Clark': HARRYS, 'Cory Walker': TAPE };
		globalThis.__any = null;
	} );
	const PLAYS = { 'Harry Clark': [ 'Song:August', 'Song:Paint Exchange', "Song:Barlow's Jig" ] };
	const first = async ( marks, ready ) => {
		rated( marks );
		const w = world( { plays: PLAYS, ...( ready ? { ready } : {} ) } );
		usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		return w.queue;
	};

	it( 'and with none, picks as it always has', async () => {
		expect( await first( {} ) ).toEqual( [ PAINT ] );
	} );
	it( 'to the record they call awesome before the one that stood first', async () => {
		expect( await first( { [ JIG ]: 5 } ) ).toEqual( [ JIG ] );
	} );
	it( 'past one they call not awesome at all, to the next record', async () => {
		expect( await first( { [ PAINT ]: 1 } ) ).toEqual( [ JIG ] );
	} );
	it( 'and to a tape before it, with no other record left', async () => {
		expect( await first( { [ PAINT ]: 1 }, [ AUGUST, PAINT ] ) ).toEqual( [ HARRYS.cid ] );
	} );
	it( 'and to it all the same on a chase, when it is all there is', async () => {
		globalThis.__live = {};
		rated( { [ PAINT ]: 1 } );
		const w = world( { plays: PLAYS, ready: [ AUGUST, PAINT ] } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ PAINT ] );
	} );
} );
