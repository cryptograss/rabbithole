// @vitest-environment happy-dom
/**
 * The walk: where you have been, and who you followed to get there.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { reactive, nextTick } from 'vue';

import { advanced, connected, cutFrom, drawerDoes, followedVia, heard, opened, pushed, revive, stored, trimmed, useWalkStore, without } from '../../src/stores/walk.js';
import { usePlayerStore } from '../../src/stores/player.js';
import { viaPicker } from '../../src/stores/picker.js';

describe( 'pushed', () => {
	it( 'adds a new recording, and not the one already on', () => {
		const a = { cid: 'Qa' };
		const walk = pushed( [], a );
		expect( walk ).toEqual( [ a ] );
		expect( pushed( walk, { cid: 'Qa' } ) ).toBe( walk );
		expect( pushed( walk, { cid: 'Qb' } ) ).toHaveLength( 2 );
	} );
} );

describe( 'connected', () => {
	it( 'is true for a word or a picker, and false for a song played cold', () => {
		expect( connected( { cid: 'Qa', why: 'next' } ) ).toBe( true );
		expect( connected( { cid: 'Qa', via: { name: 'Kyle Tuttle' } } ) ).toBe( true );
		expect( connected( { cid: 'Qa' } ) ).toBe( false );
		expect( connected( null ) ).toBe( false );
	} );
} );

describe( 'advanced', () => {
	const cold = { cid: 'Qb', song: 'Proximity', via: null, why: null, at: 2 };
	const led = { cid: 'Qb', song: 'Proximity', via: { name: 'Cory Walker', instrument: 'banjo' }, why: null, at: 2 };

	it( 'chains a hop that says how it was reached', () => {
		const state = { current: [ { cid: 'Qa', song: 'August', via: null, why: null, at: 1 } ], past: [] };
		const next = advanced( state, led );
		expect( next.current ).toHaveLength( 2 );
		expect( next.past ).toBe( state.past );
	} );

	// Justin, 15 Nov 2026: "If I play a song, without connection to a previous
	// song, then that's a new rabbithole."
	it( 'closes the walk on a song played cold, and starts a new one with it', () => {
		const first = { cid: 'Qa', song: 'August', via: null, why: null, at: 1 };
		const state = { current: [ first ], past: [] };
		const next = advanced( state, cold );
		expect( next.current ).toEqual( [ cold ] );
		expect( next.past ).toEqual( [ { hops: [ first ], closedAt: 2 } ] );
	} );

	it( 'lets the first song be played cold: a walk has to begin somewhere', () => {
		const next = advanced( { current: [], past: [] }, cold );
		expect( next.current ).toEqual( [ cold ] );
		expect( next.past ).toEqual( [] );
	} );

	it( 'adds nothing for the recording already on, however it was reached', () => {
		const state = { current: [ { cid: 'Qa', song: 'August', via: null, why: null, at: 1 } ], past: [] };
		// Replayed, with a connection or cold: the same recording is not a
		// new place in the walk, and not a new rabbithole either.
		expect( advanced( state, { ...cold, cid: 'Qa' } ) ).toBe( state );
		expect( advanced( state, { ...led, cid: 'Qa' } ) ).toBe( state );
	} );

	it( 'keeps eight rabbitholes at most behind the walk of now', () => {
		let state = { current: [], past: [] };
		for ( let i = 0; i < 12; i++ ) {
			state = advanced( state, { cid: 'Qc' + i, song: 'Song ' + i, via: null, why: null, at: i } );
			state = advanced( state, { cid: 'Qd' + i, song: 'Other ' + i, via: null, why: null, at: i } );
		}
		expect( state.past ).toHaveLength( 8 );
		expect( state.current ).toEqual( [ { cid: 'Qd11', song: 'Other 11', via: null, why: null, at: 11 } ] );
	} );
} );

describe( 'cutFrom', () => {
	const hop = ( cid ) => ( { cid } );

	it( 'is what was cut from the walk of now, however many times it was cut', () => {
		const once = trimmed( { current: [ hop( 'Qa' ), hop( 'Qs' ), hop( 'Qc' ) ], past: [] }, 0, 5 );
		expect( cutFrom( once ).map( ( h ) => h.cid ) ).toEqual( [ 'Qs', 'Qc' ] );
		const on = advanced( once, { cid: 'Qp', why: 'chase', at: 6 } );
		const twice = trimmed( advanced( on, { cid: 'Qv', why: 'quest', at: 7 } ), 1, 8 );
		expect( twice.current.map( ( h ) => h.cid ) ).toEqual( [ 'Qa', 'Qp' ] );
		expect( cutFrom( twice ).map( ( h ) => h.cid ).sort() ).toEqual( [ 'Qc', 'Qs', 'Qv' ] );
	} );

	it( 'is nothing for a walk that was never cut, with rabbitholes behind it or not', () => {
		expect( cutFrom( { current: [ hop( 'Qa' ) ], past: [] } ) ).toEqual( [] );
		expect( cutFrom( { current: [ hop( 'Qa' ) ], past: [ { hops: [ hop( 'Qx' ) ], closedAt: 1 } ] } ) ).toEqual( [] );
	} );

	it( 'leaves a cut behind with its rabbithole, when a song played cold starts another', () => {
		const cut = trimmed( { current: [ hop( 'Qa' ), hop( 'Qs' ) ], past: [] }, 0, 5 );
		const cold = advanced( cut, { cid: 'Qx', at: 6 } );
		expect( cold.current.map( ( h ) => h.cid ) ).toEqual( [ 'Qx' ] );
		expect( cold.past.map( ( walk ) => !! walk.cut ) ).toEqual( [ true, false ] );
		expect( cutFrom( cold ) ).toEqual( [] );
	} );

	it( 'is still known after a refresh, and a walk stored before cuts were marked has none', () => {
		const cut = trimmed( { current: [ { cid: 'Qa', song: 'August', via: null, why: null, at: 1 },
			{ cid: 'Qs', song: 'Silver 44', via: null, why: 'quest', at: 2 } ], past: [] }, 0, 5 );
		expect( cutFrom( revive( stored( cut ) ) ).map( ( h ) => h.cid ) ).toEqual( [ 'Qs' ] );
		const older = JSON.stringify( { current: [ { cid: 'Qa' } ], past: [ { hops: [ { cid: 'Qs' } ], closedAt: 5 } ] } );
		expect( cutFrom( revive( older ) ) ).toEqual( [] );
		expect( revive( older ).past[ 0 ] ).not.toHaveProperty( 'cut' );
	} );

	it( 'takes whatever it is handed', () => {
		expect( cutFrom( null ) ).toEqual( [] );
		expect( cutFrom( { current: [] } ) ).toEqual( [] );
	} );
} );

describe( 'trimmed', () => {
	const walk = { current: [ { cid: 'Qa' }, { cid: 'Qs' }, { cid: 'Qc' } ], past: [] };

	it( 'cuts the walk where you stand and keeps what came after', () => {
		const cut = trimmed( walk, 0, 99 );
		expect( cut.current.map( ( h ) => h.cid ) ).toEqual( [ 'Qa' ] );
		expect( cut.past ).toEqual( [ { hops: [ { cid: 'Qs' }, { cid: 'Qc' } ], closedAt: 99, cut: true } ] );
	} );

	it( 'is the same walk when you are standing at the end of it, or nowhere', () => {
		expect( trimmed( walk, 2, 99 ) ).toBe( walk );
		expect( trimmed( walk, -1, 99 ) ).toBe( walk );
	} );
} );

describe( 'revive and stored', () => {
	it( 'keeps a via with its instrument across a refresh', () => {
		const walk = [ { cid: 'Qs', song: 'Silver 44', via: { name: 'Kyle Tuttle', instrument: 'banjo' }, why: 'chase', at: 1 } ];
		expect( revive( stored( walk ) ).current ).toEqual( walk );
	} );

	// The older shape said only who: the word for why came with Justin's
	// every-line rule. A hop that said who gains "followed".
	it( 'brings an older walk back as the walk of now, its who gained a why', () => {
		const old = [ { cid: 'Qs', song: 'Silver 44', via: { name: 'Kyle Tuttle', instrument: 'banjo' }, at: 1 } ];
		expect( revive( JSON.stringify( old ) ) ).toEqual( {
			current: [ { ...old[ 0 ], why: 'followed' } ],
			past: [],
		} );
	} );

	it( 'keeps the rabbitholes closed before this one', () => {
		const state = {
			current: [ { cid: 'Qb', song: 'Proximity', via: null, why: null, at: 2 } ],
			past: [ { hops: [ { cid: 'Qa', song: 'August', via: null, why: null, at: 1 } ], closedAt: 2 } ],
		};
		expect( revive( stored( state ) ) ).toEqual( state );
	} );

	it( 'treats junk as an empty walk', () => {
		expect( revive( 'not json' ) ).toEqual( { current: [], past: [] } );
		expect( revive( '{"cid":"Qa"}' ) ).toEqual( { current: [], past: [] } );
	} );

	// A walk stored() can't read - null, junk, or no current - comes back
	// as an empty walk, never a throw: stored() is revive()'s mirror. (blu,
	// 15 Nov: it was an assignment to a const. The app's own walk was safe
	// behind revive(), but a cold `vite` start's dependency scan failed on
	// it, on re's read.)
	it( 'stores nothing as an empty walk', () => {
		expect( JSON.parse( stored( null ) ) ).toEqual( { current: [], past: [] } );
		expect( JSON.parse( stored( 'junk' ) ) ).toEqual( { current: [], past: [] } );
		expect( JSON.parse( stored( { past: [] } ) ) ).toEqual( { current: [], past: [] } );
	} );
} );

describe( 'viaPicker', () => {
	it( 'names the picker and what they played on the song they led to', () => {
		const graph = { band: { 'Song:Silver 44': { 'Kyle Tuttle': [ 'banjo' ] } } };
		expect( viaPicker( graph, 'Song:Silver 44', 'Kyle Tuttle' ) ).toEqual( { name: 'Kyle Tuttle', instrument: 'banjo' } );
		expect( viaPicker( graph, 'Song:Nowhere', 'Kyle Tuttle' ) ).toEqual( { name: 'Kyle Tuttle', instrument: null } );
	} );
} );

describe( 'useWalkStore', () => {
	beforeEach( () => {
		window.localStorage.clear();
		window.sessionStorage.clear();
		setActivePinia( createPinia() );
	} );

	it( 'gives a marked hop its via when that recording starts', async () => {
		const player = usePlayerStore();
		// The model as the app makes it: a plain object with a reactive state.
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		// Silver 44 was queued by following Kyle Tuttle: the via is marked
		// before the song starts (the bug: nothing marked it, so every hop
		// said "where you came in").
		walk.mark( 'Qs', { name: 'Kyle Tuttle', instrument: 'banjo' } );
		model.state.song = { _trackCid: 'Qs', title: 'Silver 44' };
		await nextTick();
		expect( walk.hops.map( ( h ) => [ h.cid, h.via && h.via.name ] ) ).toEqual( [
			[ 'Qa', null ], [ 'Qs', 'Kyle Tuttle' ],
		] );
		expect( revive( window.localStorage.getItem( 'rabbithole-walk' ) ).current[ 1 ].via ).toEqual( { name: 'Kyle Tuttle', instrument: 'banjo' } );
	} );

	it( 'moves where you stand for a step, and does not lengthen the walk', async () => {
		// A step back or forward along the chain is navigation, not a new
		// place: without this, previous bounced between two songs (re,
		// #rabbithole, 16 Nov 2026).
		const player = usePlayerStore();
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		walk.mark( 'Qs', { why: 'quest' } );
		model.state.song = { _trackCid: 'Qs', title: 'Silver 44' };
		await nextTick();
		expect( walk.at ).toBe( 1 );

		// Back to August: the walk is the same walk, and you stand on it.
		walk.mark( 'Qa', { step: 0 } );
		model.state.song = { _trackCid: 'Qa', title: 'August' };
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa', 'Qs' ] );
		expect( walk.at ).toBe( 0 );

		// A step that does not match the walk is taken for what it is.
		walk.mark( 'Qx', { step: 1 } );
		model.state.song = { _trackCid: 'Qx', title: 'Elsewhere' };
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qx' ] );
		expect( walk.at ).toBe( 0 );
	} );

	it( 'cuts the walk when you go somewhere new from the middle of it', async () => {
		// re, #rabbithole, 16 Nov 2026: what came after where you stand did
		// not happen on the way to where you are going now; it was a walk
		// of its own, so it is kept rather than left hanging off the end.
		const player = usePlayerStore();
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		walk.mark( 'Qs', { why: 'quest' } );
		model.state.song = { _trackCid: 'Qs', title: 'Silver 44' };
		await nextTick();
		walk.mark( 'Qa', { step: 0 } );
		model.state.song = { _trackCid: 'Qa', title: 'August' };
		await nextTick();
		expect( walk.at ).toBe( 0 );

		// From there, somewhere else entirely: followed somebody.
		walk.mark( 'Qc', { name: 'Harry Clark', why: 'chase' } );
		model.state.song = { _trackCid: 'Qc', title: 'Cicada Song' };
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa', 'Qc' ] );
		expect( walk.past.map( ( p ) => p.hops.map( ( h ) => h.cid ) ) ).toEqual( [ [ 'Qs' ] ] );
		expect( walk.at ).toBe( 1 );
		// Off the chain, and still heard in this rabbithole.
		expect( walk.cut.map( ( h ) => h.cid ) ).toEqual( [ 'Qs' ] );

		// Until a song played cold starts another one.
		walk.mark( 'Qx', null );
		model.state.song = { _trackCid: 'Qx', title: 'Somewhere Else' };
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qx' ] );
		expect( walk.cut ).toEqual( [] );
	} );

	// Justin, 15 Nov 2026: "32 hops ... I certainly haven't let it play for 32 tracks". Every visit loads a song;
	// it joins the walk when it plays.
	it( 'leaves out a song that only sat loaded, and takes it in when it plays', async () => {
		const player = usePlayerStore();
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'STOPPED', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		await nextTick();
		expect( walk.hops ).toEqual( [] );
		model.state.status = 'PLAYING';
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa' ] );
		model.state.status = 'PAUSED';
		model.state.song = { _trackCid: 'Qs', title: 'Silver 44' };
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa' ] );          // loaded, not yet heard
	} );

	// Justin, 15 Nov 2026: a song played with no connection to the one before
	// it is a new rabbithole. The one it closed is kept, not thrown away.
	it( 'closes the walk on a song played cold, and keeps the closed one', async () => {
		const player = usePlayerStore();
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		walk.mark( 'Qs', { why: 'next' } );
		model.state.song = { _trackCid: 'Qs', title: 'Silver 44' };            // queued next: chains
		await nextTick();
		expect( walk.hops.map( ( h ) => [ h.cid, h.why ] ) ).toEqual( [ [ 'Qa', null ], [ 'Qs', 'next' ] ] );
		model.state.song = { _trackCid: 'Qc', title: 'Proximity' };            // played cold: closes
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qc' ] );
		expect( walk.past ).toHaveLength( 1 );
		expect( walk.past[ 0 ].hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa', 'Qs' ] );
	} );

	it( 'chains a replay of the recording already on, and starts no new rabbithole', async () => {
		const player = usePlayerStore();
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PAUSED', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		model.state.status = 'PLAYING';
		await nextTick();
		model.state.status = 'PAUSED';
		model.state.status = 'PLAYING';                                       // seeked and replayed
		await nextTick();
		expect( walk.hops ).toHaveLength( 1 );
		expect( walk.past ).toEqual( [] );
	} );

	it( 'closes the walk of now when the drawer starts a new rabbithole', async () => {
		const player = usePlayerStore();
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		await nextTick();
		walk.close();
		expect( walk.hops ).toEqual( [] );
		expect( walk.past ).toHaveLength( 1 );
		expect( walk.past[ 0 ].hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa' ] );
	} );
} );

describe( 'followedVia', () => {
	it( 'is who the drawer says was followed, and no one for anything else', () => {
		expect( followedVia( { name: 'Kyle Tuttle', instrument: 'banjo' } ) ).toEqual( { name: 'Kyle Tuttle', instrument: 'banjo' } );
		expect( followedVia( { name: ' Harry Clark ' } ) ).toEqual( { name: 'Harry Clark', instrument: null } );
		expect( followedVia( { name: '' } ) ).toBe( null );
		expect( followedVia( { name: 7 } ) ).toBe( null );
		expect( followedVia( 'Kyle' ) ).toBe( null );
		expect( followedVia( undefined ) ).toBe( null );
	} );

	it( 'is what the walk records for the song it marks', async () => {
		window.localStorage.clear();
		setActivePinia( createPinia() );
		const model = { state: reactive( { song: null, status: 'STOPPED', upNext: [] } ) };
		usePlayerStore().model = model;
		const walk = useWalkStore();
		walk.mark( 'Qr', followedVia( { name: 'Samson Grisman', instrument: 'bass' } ) );
		model.state.song = { _trackCid: 'Qr', title: 'Moon Factory' };
		model.state.status = 'PLAYING';
		await nextTick();
		expect( walk.hops ).toEqual( [ expect.objectContaining( { cid: 'Qr', via: { name: 'Samson Grisman', instrument: 'bass' } } ) ] );
	} );
} );

describe( 'drawerDoes', () => {
	it( 'does only what the graph\'s word names', () => {
		expect( drawerDoes( { connectome: true, open: true } ) ).toEqual( { open: true } );
		expect( drawerDoes( { connectome: 'close' } ) ).toEqual( { close: true } );
		expect( drawerDoes( { connectome: true, play: 'QmA' } ) ).toEqual( { play: 'QmA', via: null, step: null } );
		expect( drawerDoes( { connectome: true, play: 'QmA', via: { name: 'Kyle Tuttle', instrument: 'banjo' } } ) )
			.toEqual( { play: 'QmA', via: { name: 'Kyle Tuttle', instrument: 'banjo' }, step: null } );
		expect( drawerDoes( { connectome: true, page: 'Harry Clark' } ) ).toEqual( { page: 'Harry Clark', close: true } );
		expect( drawerDoes( { rabbithole: 'walk' } ) ).toBe( null );
		expect( [ { look: 'askyler0' }, { digs: true }, { look: 7 }, { digs: 'x' } ].map( ( d ) => drawerDoes( { connectome: true, ...d } ) ) ).toEqual( [ { look: 'askyler0' }, { digs: true }, null, null ] );
		expect( drawerDoes( { connectome: true } ) ).toBe( null );
		expect( drawerDoes( null ) ).toBe( null );
	} );

	// re, 15 Nov 2026: "start a new rabbithole" left the drawer open, so it came back open by itself
	// when the next song played.
	it( 'shuts the drawer when a new walk starts', () => {
		expect( drawerDoes( { connectome: true, clear: true } ) ).toEqual( { clear: true, close: true } );
	} );

	// The contract of 15 Nov 2026: the graph sends { play, step } for a song already in the walk — clicking
	// a previous song in "your rabbithole" goes back in the rabbithole (Justin's item 10), which is the
	// player's to decide from the step. A step that is no number is none.
	it( 'carries the step of the walk a play asks for', () => {
		expect( drawerDoes( { connectome: true, play: 'QmB', step: 2 } ) ).toEqual( { play: 'QmB', via: null, step: 2 } );
		expect( drawerDoes( { connectome: true, play: 'QmB', step: 0 } ).step ).toBe( 0 );
		expect( drawerDoes( { connectome: true, play: 'QmB', step: 'two' } ).step ).toBe( null );
		expect( drawerDoes( { connectome: true, play: 'QmB', step: -1 } ).step ).toBe( null );
	} );
} );

describe( 'heard', () => {
	it( 'is the recording once it plays, and nothing while it only sits loaded', () => {
		expect( heard( 'QmA', false ) ).toBe( null );
		expect( heard( 'QmA', true ) ).toBe( 'QmA' );
		expect( heard( null, true ) ).toBe( null );
	} );
	// Justin, #connectome, 15 Dec 2026, 23:13Z: "Reuben's never played", and the walk had it
	it( 'is nothing while the player says there is no sound yet, and a player that says nothing is taken at its word', () => {
		expect( heard( 'QmA', true, false ) ).toBe( null );
		expect( heard( 'QmA', true, true ) ).toBe( 'QmA' );
		expect( heard( 'QmA', true, undefined ) ).toBe( 'QmA' );
		expect( heard( 'QmA', false, true ) ).toBe( null );
	} );
} );

describe( 'opened', () => {
	// Justin, #connectome, 16 Dec 2026, 00:25Z: "If I close a tab and open a new one, with no connection, it's a
	// different rabbithole."
	const walk = { current: [ { cid: 'Qa', at: 1000 }, { cid: 'Qp', at: 2000 } ], past: [ { hops: [ { cid: 'Qz' } ], closedAt: 900 } ] };
	it( 'goes on with the walk in the tab that wrote it: a reload', () => {
		expect( opened( { ...walk, tab: 'one' }, 'one', 5000 ) ).toEqual( walk );
	} );
	it( 'begins with none in any other tab, the walk it found kept', () => {
		const other = { current: [], past: [ ...walk.past, { hops: walk.current, closedAt: 5000 } ] };
		expect( opened( { ...walk, tab: 'one' }, 'two', 5000 ) ).toEqual( other );
		expect( opened( walk, 'two', 5000 ) ).toEqual( other );                           // written before tabs were named
		expect( opened( { ...walk, tab: 'one' }, null, 5000 ) ).toEqual( other );         // a browser that keeps no tab
		expect( opened( { current: [], past: walk.past, tab: 'one' }, 'two', 5000 ) ).toEqual( { current: [], past: walk.past } );
	} );
	it( 'is written and read back with the tab that wrote it', () => {
		expect( revive( stored( walk, 'one' ) ).tab ).toBe( 'one' );
		expect( 'tab' in revive( stored( walk ) ) ).toBe( false );
	} );
} );

// Justin, #connectome, 1 Jan 2027, 21:33Z: "how are rabbitholes named?"
describe( 'what a walk is called', () => {
	const NAME = 'Barely Crooked Badger';
	const walk = { current: [ { cid: 'Qa' }, { cid: 'Qb', why: 'next' } ], past: [], name: NAME };
	it( 'goes with it as it grows, is cut, has a song put in another\'s place, and is loaded again', () => {
		for ( const same of [ advanced( walk, { cid: 'Qc', why: 'chase' } ), trimmed( walk, 0 ), without( walk, 1, { cid: 'Qb' } ), opened( { ...walk, tab: 'one' }, 'one' ), revive( stored( walk, 'one' ) ) ] ) {
			expect( same.name ).toBe( NAME );
		}
		expect( trimmed( walk, 0 ).past[ 0 ].name ).toBeUndefined();                // the far end of this one is no other
	} );
	it( 'stays with it when another begins, which has none yet', () => {
		for ( const next of [ advanced( walk, { cid: 'Qc' } ), opened( { ...walk, tab: 'one' }, 'two' ) ] ) {
			expect( [ next.name, next.past[ 0 ].name ] ).toEqual( [ undefined, NAME ] );
		}
		expect( revive( stored( { current: [], past: [ { hops: walk.current, name: NAME } ] } ) ).past[ 0 ].name ).toBe( NAME );
		expect( revive( JSON.stringify( { ...walk, name: '<b>BUY</b>' } ) ).name ).toBeUndefined();
	} );
	it( 'is theirs in somebody else\'s, and kept with this listener\'s own; the same one taken up again with no word of it stays as it was', () => {
		window.localStorage.clear();
		setActivePinia( createPinia() );
		const own = useWalkStore();
		own.takeUp( [ { cid: 'Qa' } ], 0, NAME );
		own.takeUp( [ { cid: 'Qa' }, { cid: 'Qb', why: 'next' } ], 1 );
		expect( own.name ).toBe( NAME );
		own.takeUp( [ { cid: 'Qx' }, { cid: 'Qy', why: 'next' } ], 1, 'Mostly Humming Kettle' );
		expect( [ own.name, own.past.at( -1 ).name ] ).toEqual( [ 'Mostly Humming Kettle', NAME ] );
		own.takeUp( [ { cid: 'Qm' } ], 0 );
		expect( own.name ).toBeNull();
		own.call( NAME );
		expect( revive( window.localStorage.getItem( 'rabbithole-walk' ) ).name ).toBe( NAME );
		own.close();
		expect( [ own.name, own.past.at( -1 ).name ] ).toEqual( [ null, NAME ] );
	} );
} );

describe( 'the walk, as the player sounds and as a visit begins', () => {
	beforeEach( () => {
		window.localStorage.clear();
		window.sessionStorage.clear();
		setActivePinia( createPinia() );
	} );

	it( 'takes no hop for a song skipped while it was still coming', async () => {
		const model = { state: reactive( { song: { _trackCid: 'Qp', title: 'Paint Exchange' }, status: 'PLAYING', sounding: true, upNext: [] } ) };
		usePlayerStore().model = model;
		const walk = useWalkStore();
		await nextTick();
		walk.mark( 'Qr', { why: 'wander' } );
		model.state.song = { _trackCid: 'Qr', title: 'Reuben\'s Train' };
		model.state.sounding = false;                                         // asked to play, nothing to hear yet
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qp' ] );
		walk.mark( 'Qt', { why: 'next' } );
		model.state.song = { _trackCid: 'Qt', title: 'Thirsty in the Rain' };   // next pressed before a note of it
		await nextTick();
		model.state.sounding = true;
		await nextTick();
		expect( walk.hops.map( ( h ) => [ h.cid, h.why ] ) ).toEqual( [ [ 'Qp', null ], [ 'Qt', 'next' ] ] );
	} );

	// Justin's walk of 15 Dec: August, then Paint Exchange, from earlier in the day; a new tab, Paint Exchange played
	// cold, and the walk carried on from August.
	const earlier = [
		{ cid: 'Qa', song: 'August', via: null, why: null, at: Date.now() - 200000 },
		{ cid: 'Qp', song: 'Paint Exchange', via: { name: 'Harry Clark' }, why: 'quest', at: Date.now() - 60000 } ];

	it( 'begins a new tab with no walk, and the song the old one ended on starts a new rabbithole', async () => {
		window.localStorage.setItem( 'rabbithole-walk', JSON.stringify( { tab: 'the tab before', current: earlier, past: [] } ) );
		const model = { state: reactive( { song: { _trackCid: 'Qp', title: 'Paint Exchange' }, status: 'PAUSED', sounding: true, upNext: [] } ) };
		usePlayerStore().model = model;
		const walk = useWalkStore();
		await nextTick();
		expect( walk.hops ).toEqual( [] );                                    // nothing played yet: nothing to show
		model.state.status = 'PLAYING';
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qp' ] );
		expect( walk.past.map( ( w ) => w.hops.map( ( h ) => h.cid ) ) ).toEqual( [ [ 'Qa', 'Qp' ] ] );
		// paused and played again in the same tab: the same rabbithole
		model.state.status = 'PAUSED';
		await nextTick();
		model.state.status = 'PLAYING';
		await nextTick();
		expect( walk.hops ).toHaveLength( 1 );
		expect( walk.past ).toHaveLength( 1 );
	} );

	it( 'goes on with the walk after a reload, and not in a new tab', async () => {
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', sounding: true, upNext: [] } ) };
		usePlayerStore().model = model;
		let walk = useWalkStore();
		await nextTick();
		walk.mark( 'Qp', { name: 'Harry Clark', why: 'quest' } );
		model.state.song = { _trackCid: 'Qp', title: 'Paint Exchange' };
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa', 'Qp' ] );

		// a reload: the page again, the same tab
		setActivePinia( createPinia() );
		usePlayerStore().model = model;
		walk = useWalkStore();
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qa', 'Qp' ] );
		expect( walk.past ).toEqual( [] );

		// a new tab: the browser's own, kept for this tab, is gone
		window.sessionStorage.clear();
		setActivePinia( createPinia() );
		usePlayerStore().model = model;
		walk = useWalkStore();
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qp' ] );
		expect( walk.past.map( ( w ) => w.hops.map( ( h ) => h.cid ) ) ).toEqual( [ [ 'Qa', 'Qp' ] ] );
	} );

	it( 'forgets what was said of a song that no longer comes next', async () => {
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', upNext: [] } ) };
		usePlayerStore().model = model;
		const walk = useWalkStore();
		await nextTick();
		walk.mark( 'Qp', { name: 'Samson Grisman', why: 'quest' } );
		walk.forget( 'Qp' );
		model.state.song = { _trackCid: 'Qp', title: 'Paint Exchange' };     // came on some other way: played cold
		await nextTick();
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'Qp' ] );
		expect( walk.past ).toHaveLength( 1 );
	} );
} );
