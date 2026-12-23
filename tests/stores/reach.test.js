// @vitest-environment happy-dom
/**
 * The rocker: records, shows or both, and what it does to the rabbithole's own picks (src/reach.js).
 *
 * Justin, #connectome, 23 Dec 2026, 01:05Z: "I'd also like a rocker, "records / shows / both", that will direct track
 * selection". Stubs as in rabbit-moves.test.js.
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
	// queue.js's own rule: a track is on, and it is not this one
	interrupts: ( cid ) => !! globalThis.__player.playing && cid !== ( globalThis.__player.song && globalThis.__player.song._trackCid ),
} ) );
vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => globalThis.__songs } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => globalThis.__walk } ) );

import { usePickerStore } from '../../src/stores/picker.js';
import { REACHES } from '../../src/reach.js';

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

describe( 'where the next song comes from', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		window.localStorage.clear();
		globalThis.__live = { 'Harry Clark': HARRYS, 'Cory Walker': TAPE };
		globalThis.__any = null;
	} );

	it( 'stands with both in the middle (Justin, 23 Dec 2026, 16:01Z)', () => {
		expect( REACHES ).toEqual( [ 'records', 'both', 'shows' ] );
	} );

	it( 'is both to start with: a chase reaches for the studio song first', async () => {
		const w = world();
		const picker = usePickerStore();
		expect( picker.reach ).toBe( 'both' );
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ PAINT ] );
	} );

	it( 'on shows, a chase and a quest line up live songs only', async () => {
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( 'shows' );
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		expect( [ [ HARRYS.cid ], [ TAPE.cid ] ] ).toContainEqual( w.queue );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ HARRYS.cid ] );
	} );

	it( 'on records, a picker with only tapes left does not hand one out', async () => {
		const w = world( { ready: [ AUGUST, REUBEN ], plays: { 'Harry Clark': [ 'Song:August' ] } } );
		const picker = usePickerStore();
		await picker.setReach( 'records' );
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ REUBEN ] );                     // the floor's, a record's
	} );

	it( 'on shows with nobody on the song on a tape, reaches for any show before a record', async () => {
		globalThis.__live = {};
		globalThis.__any = { song: 'Any', cid: 'archive.org/other/one' };
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( 'shows' );
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ 'archive.org/other/one' ] );
	} );

	it( 'pressed mid-song, picks again what the rabbithole had lined up', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ PAINT ] );
		await picker.setReach( 'shows' );
		await settle();
		expect( w.queue ).toEqual( [ HARRYS.cid ] );
		await picker.setReach( 'records' );
		await settle();
		expect( w.queue ).toEqual( [ PAINT ] );
	} );

	it( 'leaves a song a person queued where it is', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		picker.giveWay();
		w.queue.push( JIG );
		await picker.setReach( 'shows' );
		await settle();
		expect( w.queue ).toEqual( [ JIG ] );
	} );

	it( 'is kept in the browser, and junk there is both', () => {
		window.localStorage.setItem( 'rabbitholeReach', 'shows' );
		expect( usePickerStore().reach ).toBe( 'shows' );
		setActivePinia( createPinia() );
		window.localStorage.setItem( 'rabbitholeReach', 'polka' );
		expect( usePickerStore().reach ).toBe( 'both' );
	} );
} );
