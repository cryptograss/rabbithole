// @vitest-environment happy-dom
/**
 * The rabbit moves on when the picker it was chasing has no next song.
 *
 * Justin, #connectome, 21 Nov 2026, 01:56Z: "I just heard August and then
 * Paint Exchange, and the rabbit was on Harry. Then new next song. I'm
 * guessing that's because there isn't another Harry song? In that event,
 * the rabbit needs to change to another picker for whom a next song is
 * available."
 *
 * The player, the song store, the walk and the wiki are stubs, as in
 * picker-queue.test.js: this is about who the rabbit is on and what it
 * lines up, not about Webamp.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { ref, nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';

vi.mock( '../../src/wiki/api.js', () => ( {
	recordsOf: async () => [],
	// the page a name comes to: the wiki follows a redirect, and says the page's own title
	parsePage: async ( name ) => ( { title: ( globalThis.__titles || {} )[ name ] || name, text: '' } ),
} ) );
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
	// queue.js's own rule: a track is on, and it is not this one
	interrupts: ( cid ) => !! globalThis.__player.playing && cid !== ( globalThis.__player.song && globalThis.__player.song._trackCid ),
} ) );
vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => globalThis.__songs } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => globalThis.__walk } ) );

import { usePickerStore, rabbitMovesTo } from '../../src/stores/picker.js';
import { useListenStore } from '../../src/stores/listen.js';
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
		/** A recording starts, with this band on its cards; what was queued behind the last one is spent, and the walk has heard it, come to by `via`. */
		async plays( cid, on, via = null ) {
			queue.length = 0;
			hops.value = hops.value.concat( [ { cid, via: via && { name: via } } ] );
			cards.value = on.map( ( name ) => ( { name } ) );
			song.value = { _trackCid: cid, title: cid };
			await settle();
		},
	};
}

describe( 'where the rabbit goes (rabbitMovesTo)', () => {
	const first = ( list ) => list[ 0 ];
	it( 'is another of the band who has a song, never the one who ran out', () => {
		const has = ( name ) => name !== 'Sam Grisman';
		expect( rabbitMovesTo( [ 'Harry Clark', 'Sam Grisman', 'Cory Walker' ], { from: 'Harry Clark', hasNext: has, choose: first } ) ).toBe( 'Cory Walker' );
	} );
	it( 'is nobody when none of the others has one: it does not settle for a picker who leads nowhere', () => {
		expect( rabbitMovesTo( [ 'Harry Clark', 'Sam Grisman' ], { from: 'Harry Clark', hasNext: () => false } ) ).toBe( null );
		expect( rabbitMovesTo( [ 'Harry Clark' ], { from: 'Harry Clark', hasNext: () => true } ) ).toBe( null );
		expect( rabbitMovesTo( [], {} ) ).toBe( null );
	} );
	it( 'chooses among those who have one, and only those', () => {
		const seen = [];
		rabbitMovesTo( [ 'A', 'B', 'C', 'D' ], { from: 'A', hasNext: ( n ) => n !== 'C', choose: ( list ) => ( seen.push( ...list ), list[ 0 ] ) } );
		expect( seen ).toEqual( [ 'B', 'D' ] );
	} );
} );

describe( 'a chase whose picker runs out', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	it( 'goes on with another of the band who has a song, and says who', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		expect( w.queue ).toEqual( [ PAINT ] );                      // Harry's other song
		expect( picker.moved ).toBe( null );

		// Paint Exchange comes on: Harry has nothing left. Cory has Barlow's Jig; Sam has nothing unplayed.
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker', 'Sam Grisman' ] );
		// Nobody specified Cory: the rabbit is automatic from here (Justin, #connectome, 7 Dec 2026, 22:01Z: the
		// specified rabbit "only changes when there are no more tracks available for that picker").
		expect( picker.mode ).toBe( 'quest' );
		expect( picker.following ).toBe( 'Cory Walker' );
		expect( w.queue ).toEqual( [ JIG ] );
		expect( picker.next ).toEqual( { song: "Song:Barlow's Jig", cid: JIG } );
		expect( picker.moved ).toEqual( { from: 'Harry Clark', to: 'Cory Walker', song: "Song:Barlow's Jig", cid: JIG } );
		// The walk will say the next song came through Cory, and that the song chose him.
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( JIG, { name: 'Cory Walker', instrument: null, why: 'quest' } );
	} );

	it( 'knows a card by its page\'s name: the chart\'s "Justin Holmes" is the graph\'s "Justin Myles Holmes"', async () => {
		// Seen on the live data, 21 Nov 2026: with Drowsy Maggie ready, the rabbit did not go to Justin from Paint Exchange.
		globalThis.__titles = { 'Justin Holmes': 'Justin Myles Holmes' };
		const MAGGIE = 'QmMaggie';
		const w = world( { ready: [ AUGUST, PAINT, MAGGIE ], plays: {
			'Harry Clark': [ 'Song:August', 'Song:Paint Exchange' ],
			'Justin Myles Holmes': [ 'Song:August', 'Song:Paint Exchange', 'Song:Drowsy Maggie' ],
		} } );
		globalThis.__cids[ 'Song:Drowsy Maggie' ] = MAGGIE;
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Justin Holmes' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		expect( picker.rabbitCard ).toBe( null );
		await w.plays( PAINT, [ 'Justin Holmes', 'Harry Clark' ] );
		expect( picker.following ).toBe( 'Justin Myles Holmes' );    // the chase is of the page's name, as a chase from his page is
		expect( picker.rabbitCard ).toBe( 'Justin Holmes' );         // and the card that is his wears the rabbit
		expect( w.queue ).toEqual( [ MAGGIE ] );
		expect( picker.moved ).toEqual( { from: 'Harry Clark', to: 'Justin Myles Holmes', song: 'Song:Drowsy Maggie', cid: MAGGIE } );
		// chased by hand again, the card is whoever's name it is
		await picker.chase( 'Harry Clark' );
		expect( picker.rabbitCard ).toBe( null );
		globalThis.__titles = {};
	} );

	it( 'with nobody on the song to go to, stays put, takes the rabbithole\'s own pick, and records it', async () => {
		// The live case once the three are tagged: Reuben's Train is ready and credits nobody.
		const w = world( { ready: [ AUGUST, PAINT, REUBEN ] } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker', 'Sam Grisman' ] );
		expect( picker.following ).toBe( 'Harry Clark' );
		expect( w.queue ).toEqual( [ REUBEN ] );
		expect( picker.moved ).toEqual( { from: 'Harry Clark', to: null, song: "Reuben's Train", cid: REUBEN } );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( REUBEN, { why: 'wander' } );
	} );

	it( 'with nothing in production at all, lines up nothing and says the music stops here', async () => {
		// The live wiki on 21 Nov 2026, 02:00Z: none of the charted tracks says `state: production`.
		const w = world( { ready: [] } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		expect( w.queue ).toEqual( [] );
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker', 'Sam Grisman' ] );
		expect( picker.following ).toBe( 'Harry Clark' );
		expect( w.queue ).toEqual( [] );
		expect( picker.moved ).toEqual( { from: 'Harry Clark', to: null, song: null, cid: null } );
	} );

	it( 'leaves a song a person queued where it is: that is what comes next', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		// Paint Exchange starts with something already queued by hand behind it.
		globalThis.__songs.queueCid.mockClear();
		const plays = w.plays( PAINT, [ 'Harry Clark', 'Cory Walker' ] );
		w.queue.push( REUBEN );
		await plays;
		expect( picker.following ).toBe( 'Harry Clark' );
		expect( globalThis.__songs.queueCid ).not.toHaveBeenCalled();
		expect( picker.moved ).toBe( null );
	} );

	it( 'says nothing of an old move once the reader chases somebody themselves, or stops', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker' ] );
		expect( picker.moved ).not.toBe( null );
		await picker.stop();
		expect( picker.moved ).toBe( null );
		expect( picker.mode ).toBe( 'quest' );
	} );

	it( 'the next button asks the same: no song of theirs, so the rabbit moves before it plays on', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker' ] );
		// Whatever was lined up is gone (a person cleared the queue); next is pressed.
		w.queue.length = 0;
		picker.heardMoved();
		await picker.chase( 'Harry Clark' );                         // chased again by hand: he still has nothing
		await settle();
		w.queue.length = 0;
		await picker.forward();
		expect( picker.following ).toBe( 'Cory Walker' );
		expect( w.queue ).toEqual( [ JIG ] );
		expect( globalThis.__player.model.playNext ).toHaveBeenCalled();
	} );
} );

describe( 'what the reader is told, and for how long', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	it( 'the word goes when the next song comes on', async () => {
		const w = world( { ready: [ AUGUST, PAINT, JIG, REUBEN, 'QmExtra' ], plays: {
			'Harry Clark': [ 'Song:August', 'Song:Paint Exchange' ],
			'Cory Walker': [ 'Song:August', 'Song:Paint Exchange', "Song:Barlow's Jig", 'Song:Extra' ],
		} } );
		globalThis.__cids[ 'Song:Extra' ] = 'QmExtra';
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker' ] );
		expect( picker.moved ).toMatchObject( { from: 'Harry Clark', to: 'Cory Walker' } );
		// Barlow's Jig comes on: Cory has another, so nothing new is said, and the old word is gone.
		await w.plays( JIG, [ 'Cory Walker' ] );
		expect( picker.following ).toBe( 'Cory Walker' );
		expect( w.queue ).toEqual( [ 'QmExtra' ] );
		expect( picker.moved ).toBe( null );
	} );

	it( 'or when the reader has read it', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker' ] );
		picker.heardMoved();
		expect( picker.moved ).toBe( null );
		expect( picker.following ).toBe( 'Cory Walker' );            // the rabbit stays where it went
	} );

	it( 'a picker chased by hand who has nothing keeps the rabbit, and what follows is said', async () => {
		const w = world( { ready: [ AUGUST, PAINT, REUBEN ] } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Sam Grisman' ] );
		await picker.chase( 'Sam Grisman' );                         // only Paint Exchange, which is ready: he has one
		await settle();
		expect( picker.moved ).toBe( null );
		await w.plays( PAINT, [ 'Harry Clark', 'Sam Grisman' ] );
		await picker.chase( 'Harry Clark' );                         // both of his are played
		await settle();
		expect( picker.following ).toBe( 'Harry Clark' );
		expect( picker.moved ).toEqual( { from: 'Harry Clark', to: null, song: "Reuben's Train", cid: REUBEN } );
	} );

	it( 'a quest whose band has nowhere left to lead records what follows: the rabbithole\'s pick, or nothing', async () => {
		const w = world( { ready: [ AUGUST, REUBEN ], plays: { 'Harry Clark': [ 'Song:August' ] } } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( picker.mode ).toBe( 'quest' );
		expect( w.queue ).toEqual( [ REUBEN ] );
		expect( picker.moved ).toEqual( { from: null, to: null, song: "Reuben's Train", cid: REUBEN } );

		setActivePinia( createPinia() );
		const none = world( { ready: [], plays: { 'Harry Clark': [ 'Song:August', 'Song:Paint Exchange' ] } } );
		const quiet = usePickerStore();
		await none.plays( PAINT, [ 'Harry Clark' ] );
		expect( none.queue ).toEqual( [] );
		expect( quiet.moved ).toEqual( { from: null, to: null, song: null, cid: null } );
	} );

	it( 'a quest that does have somebody to follow says nothing', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( picker.following ).toBe( 'Harry Clark' );
		expect( w.queue ).toEqual( [ PAINT ] );
		expect( picker.moved ).toBe( null );
	} );
} );

/**
 * The rabbit's two states, and the green lines.
 *
 * Justin, #connectome, 7 Dec 2026, 22:01Z: studio work first, then "move on
 * to green lines (copyleft live recordings)"; "two rabbit states - an
 * automatic one (which can change according to priority) and a specified
 * one (which only changes when there are no more tracks available for that
 * picker)"; a rabbit on a card to press; and, sent to a picker nothing
 * playable connects this song to, "just warp to them and note that on the
 * rabbithole".
 */
describe( 'the rabbit, automatic and specified', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		globalThis.__live = {};
	} );
	const TAPE = 'archive.org/tape1/t03';

	it( 'a specified rabbit stays on its picker for their live recordings once their studio work is played', async () => {
		const w = world();
		globalThis.__live = { 'Harry Clark': { song: 'Whiskey Before Breakfast', cid: TAPE } };
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Harry Clark' );
		await settle();
		expect( w.queue ).toEqual( [ PAINT ] );                      // studio work first
		await w.plays( PAINT, [ 'Harry Clark', 'Cory Walker', 'Sam Grisman' ] );
		expect( picker.mode ).toBe( 'chase' );
		expect( picker.following ).toBe( 'Harry Clark' );            // Cory has Barlow's Jig, and the rabbit does not go to him
		expect( w.queue ).toEqual( [ TAPE ] );
		expect( picker.moved ).toBe( null );
		// and with that played too, he has nothing left: only now does the rabbit move, and it is automatic from there
		await w.plays( TAPE, [ 'Harry Clark', 'Cory Walker' ] );
		expect( picker.following ).toBe( 'Cory Walker' );
		expect( picker.mode ).toBe( 'quest' );
		expect( w.queue ).toEqual( [ JIG ] );
	} );

	it( 'an automatic rabbit moves on to its picker\'s live recordings, and to studio work again as soon as a song has some', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ], 'Cory Walker': [ "Song:Barlow's Jig" ] } } );
		globalThis.__live = { 'Harry Clark': { song: 'Whiskey Before Breakfast', cid: TAPE } };
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );                  // his only studio work is the song on now
		expect( picker.mode ).toBe( 'quest' );
		expect( picker.following ).toBe( 'Harry Clark' );
		expect( w.queue ).toEqual( [ TAPE ] );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( TAPE, { name: 'Harry Clark', instrument: null, why: 'quest' } );
		// the live song comes on, and Cory is on it, who has studio work this rabbithole has not played
		await w.plays( TAPE, [ 'Harry Clark', 'Cory Walker' ] );
		expect( picker.following ).toBe( 'Cory Walker' );
		expect( w.queue ).toEqual( [ JIG ] );
	} );

	it( 'studio work comes before anybody\'s tape', async () => {
		const w = world();
		globalThis.__live = { 'Harry Clark': { song: 'Whiskey Before Breakfast', cid: TAPE }, 'Cory Walker': { song: 'Big Mon', cid: 'archive.org/tape2/t01' } };
		usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		expect( w.queue ).toEqual( [ PAINT ] );
	} );

	it( 'pressing a card\'s rabbit specifies it there, and pressing the white rabbit sets it free where it stands', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		expect( picker.mode ).toBe( 'quest' );
		await picker.toggleOn( 'Cory Walker' );
		await settle();
		expect( picker.mode ).toBe( 'chase' );
		expect( picker.following ).toBe( 'Cory Walker' );
		expect( w.queue ).toEqual( [ PAINT ] );
		await picker.toggleOn( 'Cory Walker' );
		expect( picker.mode ).toBe( 'quest' );
		expect( picker.following ).toBe( 'Cory Walker' );            // automatic, and still on him until the priority moves it
		expect( w.queue ).toEqual( [ PAINT ] );                      // what was lined up is left as it is
		// the automatic rabbit's own card, pressed, is specified
		await picker.toggleOn( 'Cory Walker' );
		await settle();
		expect( picker.mode ).toBe( 'chase' );
	} );

	it( 'a card is pressed by the name the chart gives, and the rabbit is on the page\'s', async () => {
		globalThis.__titles = { 'Justin Holmes': 'Justin Myles Holmes' };
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ], 'Justin Myles Holmes': [ 'Song:August', 'Song:Paint Exchange' ] } } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Justin Holmes' ] );
		await picker.toggleOn( 'Justin Holmes' );
		await settle();
		expect( picker.following ).toBe( 'Justin Myles Holmes' );
		expect( picker.rabbitCard ).toBe( 'Justin Holmes' );
		expect( w.queue ).toEqual( [ PAINT ] );
		await picker.toggleOn( 'Justin Holmes' );                    // the white rabbit, by the card's name
		expect( picker.mode ).toBe( 'quest' );
		globalThis.__titles = {};
	} );

	it( 'sent to a picker who is not on this song, it takes a song one of this band is on too, and the walk says through whom', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August', 'Song:Paint Exchange' ], 'Sam Grisman': [ 'Song:Paint Exchange' ] } } );
		globalThis.__graph.band = { 'Song:Paint Exchange': { 'Harry Clark': [ 'mandolin' ], 'Sam Grisman': [ 'bass' ] } };
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		await picker.chase( 'Sam Grisman' );
		await settle();
		expect( picker.mode ).toBe( 'chase' );
		expect( picker.following ).toBe( 'Sam Grisman' );
		expect( w.queue ).toEqual( [ PAINT ] );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( PAINT, { name: 'Harry Clark', instrument: 'mandolin', why: 'chase' } );
		expect( picker.moved ).toEqual( { chosen: true, from: null, to: 'Sam Grisman', song: 'Song:Paint Exchange', cid: PAINT, warp: false, with: 'Harry Clark' } );
	} );

	it( 'with nothing playable between them it warps, and the walk says so', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ], 'Cory Walker': [ "Song:Barlow's Jig" ] } } );
		globalThis.__graph.band = { "Song:Barlow's Jig": { 'Cory Walker': [ 'banjo' ] } };
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		await picker.chase( 'Cory Walker' );
		await settle();
		expect( w.queue ).toEqual( [ JIG ] );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( JIG, { name: 'Cory Walker', instrument: 'banjo', why: 'warp' } );
		expect( picker.moved ).toEqual( { chosen: true, from: null, to: 'Cory Walker', song: "Song:Barlow's Jig", cid: JIG, warp: true, with: null } );
	} );

	it( 'sent to a picker who has only tapes, a tape one of this band is on comes before a warp', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ] } } );
		globalThis.__live = { 'Jason Carter': { song: 'Mountain Bluebird', cid: TAPE, with: 'Harry Clark' } };
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		await picker.chase( 'Jason Carter' );
		await settle();
		expect( w.queue ).toEqual( [ TAPE ] );
		expect( picker.moved.warp ).toBe( false );
		expect( picker.moved.with ).toBe( 'Harry Clark' );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( TAPE, { name: 'Harry Clark', instrument: null, why: 'chase' } );
	} );

	// Justin, #connectome, 15 Dec 2026, 23:12Z: a picker's bacon graph needs a play button
	it( 'the play button on a picker\'s graph plays their music at once, ahead of anything queued, the walk saying how', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ], 'Cory Walker': [ "Song:Barlow's Jig" ] } } );
		globalThis.__graph.band = { "Song:Barlow's Jig": { 'Cory Walker': [ 'banjo' ] } };
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		w.queue.push( REUBEN );                                       // a person's own pick, queued
		await picker.chase( 'Cory Walker', null, { now: true } );
		await settle();
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( JIG, { play: true } );
		expect( w.queue ).toEqual( [ REUBEN ] );                     // left where it was
		expect( picker.mode ).toBe( 'chase' );
		expect( picker.following ).toBe( 'Cory Walker' );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( JIG, { name: 'Cory Walker', instrument: 'banjo', why: 'warp' } );
		expect( picker.moved.warp ).toBe( true );
	} );

	it( 'a picker on the song on now is a plain chase: no word is needed', async () => {
		const w = world();
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
		await picker.chase( 'Cory Walker' );
		await settle();
		expect( picker.moved ).toBe( null );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( PAINT, { name: 'Cory Walker', instrument: null, why: 'chase' } );
	} );

	// Justin, #connectome, 18 Dec 2026, 23:39Z: "instead of giving me a now/next/chase choice, it immediately stopped
	// what I was listening to and started playing something else"
	it( 'the play button by a picker, pressed while a song is on, asks: nothing plays, nothing is lined up, the rabbit stays', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ], 'Cory Walker': [ "Song:Barlow's Jig" ] } } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		w.queue.push( REUBEN );
		const was = { mode: picker.mode, following: picker.following, queue: w.queue.slice(), marks: globalThis.__walk.mark.mock.calls.length };
		expect( await picker.play( 'Cory Walker' ) ).toEqual( { asked: JIG } );
		await settle();
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		expect( { mode: picker.mode, following: picker.following, queue: w.queue.slice(), marks: globalThis.__walk.mark.mock.calls.length } ).toEqual( was );
		expect( useListenStore().asking ).toMatchObject( { cid: JIG, song: "Barlow's Jig", about: 'with Cory Walker on it', rest: [],
			rabbit: { name: 'Cory Walker', pick: { cid: JIG, song: "Song:Barlow's Jig" } } } );
	} );

	it( 'the question is about the very song a chase is then given: a tape\'s song is one at random, and is not drawn twice', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ] } } );
		globalThis.__live = { 'Jason Carter': { song: 'Mountain Bluebird', cid: TAPE, with: 'Harry Clark' } };
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		await picker.play( 'Jason Carter' );
		const { rabbit } = useListenStore().asking;
		expect( rabbit.pick ).toMatchObject( { cid: TAPE, song: 'Mountain Bluebird', with: 'Harry Clark' } );
		globalThis.__live = { 'Jason Carter': { song: 'Another Night', cid: 'archive.org/other/01.flac', with: 'Harry Clark' } };   // what a second draw would give
		await picker.chase( rabbit.name, null, { now: true, pick: rabbit.pick } );                 // "Play now" (ListenChoice)
		await settle();
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( TAPE, { play: true } );
		expect( picker.following ).toBe( 'Jason Carter' );
		expect( globalThis.__walk.mark ).toHaveBeenCalledWith( TAPE, { name: 'Harry Clark', instrument: null, why: 'chase' } );
	} );

	it( 'with nothing playing the press is the asking: their music at once, and no question', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ], 'Cory Walker': [ "Song:Barlow's Jig" ] } } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		globalThis.__player.status = 'PAUSED';
		expect( await picker.play( 'Cory Walker' ) ).toBe( null );
		await settle();
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( JIG, { play: true } );
		expect( useListenStore().asking ).toBe( null );
		expect( picker.following ).toBe( 'Cory Walker' );
	} );

	it( 'a picker with nothing to play is no question either: the chase as it was, which cuts nothing off', async () => {
		const w = world( { plays: { 'Harry Clark': [ 'Song:August' ] } } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		expect( await picker.play( 'Nobody Recorded' ) ).toBe( null );
		await settle();
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		expect( useListenStore().asking ).toBe( null );
		expect( picker.following ).toBe( 'Nobody Recorded' );
	} );
} );

/*
 * Justin, #connectome, 30 Dec 2026, 05:13Z: chasing Michael Cleveland, he asked for August next, and 16 Grapes on the
 * Vine followed it: "It didn't chase - it just skipped. Nobody from August is on Grapes o[n] the Vine, although there are
 * many 1-hops it could've chosen."
 */
describe( 'a chase from a song its picker is not on', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		globalThis.__live = {};
		globalThis.__towards = {};
	} );
	const MC = 'Michael Cleveland';
	const CLEVELANDS = { 'Harry Clark': [ 'Song:August', 'Song:Paint Exchange' ], 'Cory Walker': [ 'Song:August' ], [ MC ]: [ "Song:Barlow's Jig" ] };

	async function toAugust( w, picker ) {
		await w.plays( JIG, [ MC ] );
		await picker.chase( MC );
		await settle();
		globalThis.__walk.mark.mockClear();
		await w.plays( AUGUST, [ 'Harry Clark', 'Cory Walker' ] );
	}

	it( 'goes by a song one of this band is on with them, and says whom it came by', async () => {
		globalThis.__live = { [ MC ]: { song: 'Big Mon', cid: 'archive.org/night/1', with: 'Harry Clark' } };
		const w = world( { plays: CLEVELANDS } );
		const picker = usePickerStore();
		await toAugust( w, picker );
		expect( w.queue ).toEqual( [ 'archive.org/night/1' ] );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( 'archive.org/night/1', { name: 'Harry Clark', instrument: null, why: 'chase' } );
		expect( picker.mode ).toBe( 'chase' );
		expect( picker.following ).toBe( MC );
	} );

	it( 'with no such song, by the first of the shortest way to them; with no way, it warps and says so', async () => {
		globalThis.__live = { [ MC ]: { song: 'Big Mon', cid: 'archive.org/night/1' } };        // with nobody of August's
		globalThis.__towards = { [ MC ]: { song: 'Song:Paint Exchange', cid: PAINT, with: 'Harry Clark', hops: 2 } };
		let w = world( { plays: CLEVELANDS } );
		await toAugust( w, usePickerStore() );
		expect( w.queue ).toEqual( [ PAINT ] );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( PAINT, { name: 'Harry Clark', instrument: null, why: 'chase' } );

		setActivePinia( createPinia() );
		globalThis.__towards = {};
		w = world( { plays: CLEVELANDS } );
		await toAugust( w, usePickerStore() );
		expect( w.queue ).toEqual( [ 'archive.org/night/1' ] );
		expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( 'archive.org/night/1', { name: MC, instrument: null, why: 'warp' } );
	} );

	it( 'waits for songs a person lined up, and goes on from the last of them', async () => {
		globalThis.__live = { [ MC ]: { song: 'Big Mon', cid: 'archive.org/night/1', with: 'Harry Clark' } };
		const w = world( { plays: CLEVELANDS } );
		const picker = usePickerStore();
		await w.plays( JIG, [ MC ] );
		await picker.chase( MC );
		await settle();
		// August comes on with Reuben's Train lined up behind it: nothing of the chase's goes between or behind
		const plays = w.plays;
		globalThis.__songs.queueCid.mockClear();
		globalThis.__player.model.dropFromQueue( PAINT );
		const later = plays( AUGUST, [ 'Harry Clark' ] );
		w.queue.push( REUBEN );
		await later;
		expect( w.queue ).toEqual( [ REUBEN ] );
		expect( globalThis.__songs.queueCid ).not.toHaveBeenCalled();   // not put in and taken out again
		expect( picker.next ).toBe( null );
		expect( picker.following ).toBe( MC );
	} );

	it( 'asked for by hand is next, ahead of the rabbithole\'s own pick', async () => {
		const w = world( { plays: CLEVELANDS } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		await picker.chase( 'Harry Clark' );
		expect( globalThis.__songs.queueCid ).toHaveBeenLastCalledWith( PAINT, { after: null } );
	} );

	// Justin, #connectome, 30 Dec 2026, 17:50Z, of chase: "by default, it needs to go at the end of the rabbithole"
	it( 'asked for by hand with songs lined up, waits for them, and says so', async () => {
		const w = world( { plays: CLEVELANDS } );
		const picker = usePickerStore();
		await w.plays( AUGUST, [ 'Harry Clark' ] );
		globalThis.__songs.queueCid.mockClear();
		globalThis.__lined = [ REUBEN, JIG ];
		await picker.chase( 'Harry Clark' );
		globalThis.__lined = [];
		expect( globalThis.__songs.queueCid ).not.toHaveBeenCalled();
		expect( [ picker.mode, picker.following, picker.next ] ).toEqual( [ 'chase', 'Harry Clark', null ] );
		expect( picker.moved ).toEqual( { waits: 2, to: 'Harry Clark' } );
	} );
} );

/**
 * A quest moves on, song after song.
 *
 * Justin, #connectome, 31 Dec 2026, 21:41Z: "I just listened to like 10 SGP songs in a row, with Sam as the
 * questy-rabbit the whole time ... plenty of his shows had other pickers we hadn't quested yet."
 */
describe( 'a quest among tapes', () => {
	const tape = ( n ) => 'archive.org/sgp' + n + '/t01';
	const SAM = 'Samson Grisman', RIC = 'Ric Robinson', AARON = 'Aaron Lipp', CORY = 'Cory Walker';
	const band = [ SAM, RIC, AARON ];
	beforeEach( () => {
		setActivePinia( createPinia() );
		globalThis.__titles = {};
		drawBy( () => 0.99 );                                        // the lot draws shows
	} );
	afterEach( () => {
		drawBy( null );
		globalThis.__live = {};
	} );

	it( 'goes to somebody it has not followed yet, though the picker it is on has a tape left', async () => {
		const w = world( { plays: {} } ), picker = usePickerStore(), rabbits = [];
		let via = null;
		for ( let n = 1; n <= 7; n++ ) {
			globalThis.__live = Object.fromEntries( band.map( ( name, i ) => [ name, { song: 'Song ' + n, cid: tape( n * 10 + i ) } ] ) );
			await w.plays( tape( n ), band, via );
			via = picker.following;
			rabbits.push( via );
			expect( w.queue ).toEqual( [ tape( n * 10 + band.indexOf( via ) ) ] );
		}
		expect( new Set( rabbits.slice( 0, 3 ) ).size ).toBe( 3 );   // each of the three before any of them again
		rabbits.forEach( ( name, i ) => i > 2 && expect( name ).toBe( rabbits[ i - 3 ] ) );   // and then round by who was longest ago
	} );

	it( 'stays on its picker where nobody else on the song leads anywhere', async () => {
		globalThis.__live = { [ SAM ]: { song: 'Opus 38', cid: tape( 9 ) } };
		const w = world( { plays: {} } ), picker = usePickerStore();
		await w.plays( tape( 1 ), band );
		await w.plays( tape( 2 ), band, SAM );
		expect( picker.following ).toBe( SAM );
		expect( w.queue ).toEqual( [ tape( 9 ) ] );
	} );

	it( 'favours a picker with studio work to hear only where a record is what comes next', async () => {
		for ( const [ lot, who, queued ] of [ [ 0.99, RIC, tape( 9 ) ], [ 0, CORY, JIG ] ] ) {
			setActivePinia( createPinia() );
			drawBy( () => lot );
			globalThis.__live = { [ RIC ]: { song: 'Opus 38', cid: tape( 9 ) }, [ CORY ]: { song: 'Big Mon', cid: tape( 8 ) } };
			const w = world( { plays: { [ CORY ]: [ "Song:Barlow's Jig" ] } } ), picker = usePickerStore();
			await w.plays( tape( 1 ), [ SAM ] );
			await w.plays( tape( 2 ), [ CORY, RIC ], CORY );           // followed already; Ric is not
			expect( picker.following ).toBe( who );
			expect( w.queue ).toEqual( [ queued ] );
		}
	} );

	it( 'knows somebody by their page where the chart calls them something else', async () => {
		globalThis.__titles = { 'Justin Holmes': 'Justin Myles Holmes' };
		drawBy( () => 0 );
		const w = world( { plays: { 'Justin Myles Holmes': [ 'Song:Paint Exchange' ] } } ), picker = usePickerStore();
		await w.plays( tape( 1 ), [ 'Justin Holmes' ] );
		expect( picker.following ).toBe( 'Justin Myles Holmes' );
		expect( picker.rabbitCard ).toBe( 'Justin Holmes' );
		expect( w.queue ).toEqual( [ PAINT ] );
	} );

	it( 'goes on from a song whose chart names nobody, by whoever its page credits on it', async () => {
		globalThis.__live = { [ SAM ]: { song: 'Opus 38', cid: tape( 9 ) } };
		const w = world( { plays: { [ SAM ]: [ 'Song:QmJig' ] } } ), picker = usePickerStore();
		globalThis.__graph.band = { 'Song:QmJig': { [ SAM ]: [ 'bass' ] } };   // (a recording's title is its cid in this world)
		await w.plays( JIG, [] );
		expect( picker.following ).toBe( SAM );
		expect( w.queue ).toEqual( [ tape( 9 ) ] );
		expect( picker.moved ).toBe( null );
	} );

	it( 'does not go round one night by everybody who was only ever taped there: whoever leads off it is asked first', async () => {
		const here = ( name, n, item ) => [ name, { song: 'Song ' + n, cid: 'archive.org/' + item + '/t0' + n, item } ];
		globalThis.__live = Object.fromEntries( [ here( RIC, 5, 'sgp1' ), here( AARON, 6, 'sgp1' ), here( SAM, 7, 'sgp9' ) ] );
		const w = world( { plays: {} } ), picker = usePickerStore();
		await w.plays( tape( 1 ), band, SAM );                       // Sam was followed here, and he alone has another tape
		expect( picker.following ).toBe( SAM );
		expect( w.queue ).toEqual( [ 'archive.org/sgp9/t07' ] );
		// with nobody leading off it, a song of the same night after all
		setActivePinia( createPinia() );
		globalThis.__live = Object.fromEntries( [ here( RIC, 5, 'sgp1' ) ] );
		const v = world( { plays: {} } );
		usePickerStore();
		await v.plays( tape( 1 ), band );
		expect( v.queue ).toEqual( [ 'archive.org/sgp1/t05' ] );
	} );
} );
