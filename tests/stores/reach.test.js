// @vitest-environment happy-dom
/**
 * The mix of records, shows and talks, and what it does to the rabbithole's own picks (src/reach.js).
 *
 * Justin, #connectome, 23 Dec 2026, 01:05Z: "I'd also like a rocker, "records / shows / both", that will direct track
 * selection"; 27 Dec 2026, 19:37Z: "let's make records - shows - both a slider, with 7 levels. And then if you click
 * on it, I actually want it to pull up a triangle, with records-shows-talks." Stubs as in rabbit-moves.test.js.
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
// no talks unless a test says so: { [picker]: { song, cid } }, and one about anybody
vi.mock( '../../src/wiki/talks.js', () => ( {
	hasTalk: async ( name ) => !! ( globalThis.__talks || {} )[ name ],
	talkFor: async ( name, { skip = new Set() } = {} ) => {
		const found = ( globalThis.__talks || {} )[ name ] || null;
		return found && ! skip.has( found.cid ) ? { talk: true, ...found } : null;
	},
	talkAny: async ( { skip } ) => ( globalThis.__anyTalk && ! skip.has( globalThis.__anyTalk.cid ) ? globalThis.__anyTalk : null ),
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
import { drawBy } from '../../src/reach.js';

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
const TALK = { song: 'Harry Clark on the mandolin', cid: 'podcast/Some Podcast/Harry Clark on the mandolin' };

const RECORDS = { records: 6, shows: 0, talks: 0 }, SHOWS = { records: 0, shows: 6, talks: 0 }, TALKS = { records: 0, shows: 0, talks: 6 };

describe( 'where the next song comes from', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		window.localStorage.clear();
		globalThis.__live = { 'Harry Clark': HARRYS, 'Cory Walker': TAPE };
		globalThis.__any = null;
		globalThis.__talks = {};
		globalThis.__anyTalk = null;
	} );

	it( 'starts in the middle of the slider: three parts records, three shows, no talks (Justin, 23 Dec 2026, 16:01Z)', () => {
		world();
		expect( usePickerStore().reach ).toEqual( { records: 3, shows: 3, talks: 0 } );
	} );

	it( 'in the middle, the lot says which is reached for first: a record when it draws records', async () => {
		const w = world();
		const picker = usePickerStore();
		drawBy( () => 0 );
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ PAINT ] );
	} );

	it( 'in the middle, a show when the lot draws shows, though there is a record to be had', async () => {
		const w = world();
		const picker = usePickerStore();
		drawBy( () => 0.99 );
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		expect( [ [ HARRYS.cid ], [ TAPE.cid ] ] ).toContainEqual( w.queue );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ HARRYS.cid ] );
	} );

	it( 'with the lot on shows and no tape of anybody on the song, the record after all', async () => {
		globalThis.__live = {};
		const w = world();
		const picker = usePickerStore();
		drawBy( () => 0.99 );
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ PAINT ] );
	} );

	it( 'when the picker chased runs out, the rabbit moves by the lot too: to a tape of somebody else\'s before their record', async () => {
		globalThis.__live = { 'Cory Walker': TAPE };
		for ( const [ lot, queued ] of [ [ 0.99, TAPE.cid ], [ 0, JIG ] ] ) {
			setActivePinia( createPinia() );
			const w = world();
			const picker = usePickerStore();
			drawBy( () => lot );
			await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
			await picker.chase( 'Harry Clark' );
			await settle();
			expect( w.queue ).toEqual( [ PAINT ] );                  // Harry has no tape: his other record, whatever the lot
			// Paint Exchange comes on and Harry has nothing left. Cory has Barlow's Jig, and a tape.
			await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker', 'Sam Grisman' ] );
			expect( picker.following ).toBe( 'Cory Walker' );
			expect( w.queue ).toEqual( [ queued ] );
		}
	} );

	it( 'on all shows, a chase and a quest line up live songs only', async () => {
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( SHOWS );
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		expect( [ [ HARRYS.cid ], [ TAPE.cid ] ] ).toContainEqual( w.queue );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ HARRYS.cid ] );
	} );

	it( 'on all records, a picker with only tapes left does not hand one out', async () => {
		const w = world( { ready: [ AUGUST, REUBEN ], plays: { 'Harry Clark': [ 'Song:August' ] } } );
		const picker = usePickerStore();
		await picker.setReach( RECORDS );
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ REUBEN ] );                     // the floor's, a record's
	} );

	it( 'on all shows with nobody on the song on a tape, reaches for any show before a record', async () => {
		globalThis.__live = {};
		globalThis.__any = { song: 'Any', cid: 'archive.org/other/one' };
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( SHOWS );
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ 'archive.org/other/one' ] );
	} );

	it( 'on all shows with no show to be had anywhere, a record that is ready all the same', async () => {
		globalThis.__live = {};
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( SHOWS );
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue.length ).toBe( 1 );
		expect( [ PAINT, JIG, REUBEN ] ).toContain( w.queue[ 0 ] );
	} );

	it( 'on all talks, lines up a talk about the picker and never a record or a show of theirs', async () => {
		globalThis.__talks = { 'Harry Clark': TALK };
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( TALKS );
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		expect( w.queue ).toEqual( [ TALK.cid ] );
		await picker.chase( 'Harry Clark' );
		expect( w.queue ).toEqual( [ TALK.cid ] );
	} );

	it( 'on all talks with nobody on the song talked about, a talk about anybody', async () => {
		globalThis.__anyTalk = { song: 'Anybody', cid: 'podcast/Some Podcast/Anybody' };
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( TALKS );
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ 'podcast/Some Podcast/Anybody' ] );
	} );

	it( 'with talk in the mix and the lot on talks, a talk before the record there is', async () => {
		globalThis.__talks = { 'Harry Clark': TALK };
		const w = world();
		const picker = usePickerStore();
		await picker.setReach( { records: 2, shows: 2, talks: 2 } );
		drawBy( () => 0.99 );
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ TALK.cid ] );
	} );

	it( 'moved mid-song, picks again what the rabbithole had lined up', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( w.queue ).toEqual( [ PAINT ] );
		await picker.setReach( SHOWS );
		await settle();
		expect( w.queue ).toEqual( [ HARRYS.cid ] );
		await picker.setReach( RECORDS );
		await settle();
		expect( w.queue ).toEqual( [ PAINT ] );
	} );

	it( 'leaves a song a person queued where it is', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		picker.giveWay();
		w.queue.push( JIG );
		await picker.setReach( SHOWS );
		await settle();
		expect( w.queue ).toEqual( [ JIG ] );
	} );

	it( 'is kept in the browser as three shares; the rocker\'s old word is read as its mix, and junk is the middle', () => {
		world();
		const picker = usePickerStore();
		picker.setReach( { records: 1, shows: 4, talks: 1 } );
		expect( window.localStorage.getItem( 'rabbitholeReach' ) ).toBe( '1,4,1' );
		setActivePinia( createPinia() );
		expect( usePickerStore().reach ).toEqual( { records: 1, shows: 4, talks: 1 } );
		for ( const [ kept, mix ] of [ [ 'shows', SHOWS ], [ 'records', RECORDS ], [ 'both', { records: 3, shows: 3, talks: 0 } ], [ 'polka', { records: 3, shows: 3, talks: 0 } ], [ '4,4,4', { records: 3, shows: 3, talks: 0 } ] ] ) {
			setActivePinia( createPinia() );
			window.localStorage.setItem( 'rabbitholeReach', kept );
			expect( usePickerStore().reach ).toEqual( mix );
		}
	} );

	it( 'takes nothing that is not a mix', async () => {
		world();
		const picker = usePickerStore();
		await picker.setReach( { records: 5, shows: 5, talks: 0 } );
		await picker.setReach( 'polka' );
		expect( picker.reach ).toEqual( { records: 3, shows: 3, talks: 0 } );
	} );
} );
