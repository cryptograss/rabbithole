// @vitest-environment happy-dom
/**
 * What is ahead of the song on now, for "Your rabbithole" to draw (Justin, #connectome, 17 Dec 2026, 00:19Z: "The
 * past is behind you, make it super clear where you are, and then ahead, where you're going, including of course
 * where warps have happened and will happen based on current queue").
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { computed, reactive, nextTick } from 'vue';
import { aheadOf, AHEAD_CAP, LEAD_S, leadLeft, useWalkStore } from '../src/stores/walk.js';
import { usePlayerStore } from '../src/stores/player.js';
import { walkMessage } from '../src/wiki/graph-frame.js';

const song = ( cid, title ) => ( { _trackCid: cid, title } );

describe( 'aheadOf', () => {
	it( 'is the queue in the order it plays, each with who it follows and why, a warp among them', () => {
		const marks = new Map( [
			[ 'Qb', { name: 'Harry Clark', instrument: 'mandolin', why: 'quest' } ],
			[ 'archive.org/t/1', { name: 'Sharon Gilchrist', instrument: null, why: 'warp' } ],
			[ 'Qd', { why: 'record' } ],
		] );
		const got = aheadOf( [ song( 'Qb', 'Silver 44' ), song( 'archive.org/t/1', 'Midnight Blues' ), song( 'Qd', 'Barlows' ) ],
			( cid ) => marks.get( cid ) || null );
		expect( got ).toEqual( [
			{ cid: 'Qb', song: 'Silver 44', via: { name: 'Harry Clark', instrument: 'mandolin' }, why: 'quest' },
			{ cid: 'archive.org/t/1', song: 'Midnight Blues', via: { name: 'Sharon Gilchrist', instrument: null }, why: 'warp' },
			{ cid: 'Qd', song: 'Barlows', via: null, why: 'record' },
		] );
	} );

	it( "leaves out the walk's own next step, queued standing back: the walk draws it where it is", () => {
		const got = aheadOf( [ song( 'Qa', 'August' ), song( 'Qe', 'Elk' ) ],
			( cid ) => ( cid === 'Qa' ? { step: 0 } : null ) );
		expect( got.map( ( a ) => a.cid ) ).toEqual( [ 'Qe' ] );
	} );

	it( 'keeps a song queued with no word, with nothing said of it; a name with no word was followed', () => {
		const got = aheadOf( [ song( 'Qe', 'Elk' ), song( 'Qf', 'Fox' ) ],
			( cid ) => ( cid === 'Qf' ? { name: 'Kyle Tuttle' } : null ) );
		expect( got ).toEqual( [
			{ cid: 'Qe', song: 'Elk', via: null, why: null },
			{ cid: 'Qf', song: 'Fox', via: { name: 'Kyle Tuttle', instrument: null }, why: 'followed' },
		] );
	} );

	it( 'skips what has no recording, and stops at the cap', () => {
		const many = Array.from( { length: AHEAD_CAP + 5 }, ( _, i ) => song( 'Q' + i, 'S' + i ) );
		expect( aheadOf( [ null, { title: 'no cid' }, ...many ], () => null ) ).toHaveLength( AHEAD_CAP );
	} );
} );

describe( 'the way ahead, as a song ends', () => {
	it( 'says a quest\'s or a chase\'s own pick, and no other', () => {
		const got = aheadOf( [ song( 'Qb', 'Silver 44' ), song( 'Qc', 'Elk' ) ], ( cid ) => ( cid === 'Qb' ? { name: 'Harry Clark', why: 'quest' } : { why: 'next' } ), 'Qb' );
		expect( got[ 0 ].own ).toBe( true );
		expect( 'own' in got[ 1 ] ).toBe( false );
		expect( aheadOf( [ song( 'Qb', 'Silver 44' ) ], () => null )[ 0 ].own ).toBeUndefined();
		expect( walkMessage( { ahead: got } ).ahead.map( ( a ) => a.own ) ).toEqual( [ true, undefined ] );
	} );
	it( 'counts the last thirty seconds, and nothing of a song whose length is not known', () => {
		expect( leadLeft( 100, 179 ) ).toBe( null );
		expect( leadLeft( 148.9, 179 ) ).toBe( null );
		expect( leadLeft( 149, 179 ) ).toBe( 30 );
		expect( leadLeft( 175.5, 179 ) ).toBe( 3.5 );
		expect( leadLeft( 180, 179 ) ).toBe( 0 );
		expect( leadLeft( 5, 0 ) ).toBe( null );
		expect( leadLeft( NaN, 179 ) ).toBe( null );
		expect( LEAD_S ).toBe( 30 );
		expect( walkMessage( {} ).leadOf ).toBe( 30 );
		expect( walkMessage( { lead: 3.46 } ).lead ).toBe( 3.5 );
		expect( walkMessage( {} ).lead ).toBe( null );
		expect( walkMessage( { lead: -1 } ).lead ).toBe( null );
	} );
} );

describe( 'walkMessage ahead', () => {
	it( 'tells the graph what is queued, and nothing when nothing is', () => {
		const ahead = [ { cid: 'Qb', song: 'Silver 44', via: { name: 'Harry Clark', instrument: 'mandolin', extra: 1 }, why: 'warp' } ];
		expect( walkMessage( { hops: [], ahead } ).ahead ).toEqual( [
			{ cid: 'Qb', song: 'Silver 44', via: { name: 'Harry Clark', instrument: 'mandolin' }, why: 'warp' },
		] );
		expect( walkMessage( { hops: [] } ).ahead ).toEqual( [] );
	} );
} );

describe( 'ahead, as the drawer computes it', () => {
	beforeEach( () => {
		window.localStorage.clear();
		window.sessionStorage.clear();
		setActivePinia( createPinia() );
	} );

	it( 'follows the queue and what is said of it, and lets go of a song once it is on', async () => {
		const player = usePlayerStore();
		const model = { state: reactive( { song: { _trackCid: 'Qa', title: 'August' }, status: 'PLAYING', upNext: [] } ) };
		player.model = model;
		const walk = useWalkStore();
		const ahead = computed( () => aheadOf( player.upNext, walk.markOf ) );
		expect( ahead.value ).toEqual( [] );
		model.state.upNext = [ { _trackCid: 'Qs', title: 'Silver 44' } ];
		await nextTick();
		expect( ahead.value ).toEqual( [ { cid: 'Qs', song: 'Silver 44', via: null, why: null } ] );
		// the word comes after the song was queued: the drawing hears it all the same
		walk.mark( 'Qs', { name: 'Sharon Gilchrist', instrument: null, why: 'warp' } );
		await nextTick();
		expect( ahead.value[ 0 ].why ).toBe( 'warp' );
		model.state.upNext = [];
		model.state.song = { _trackCid: 'Qs', title: 'Silver 44' };
		await nextTick();
		expect( ahead.value ).toEqual( [] );
		expect( walk.markOf( 'Qs' ) ).toBe( null );
		expect( walk.hops[ 1 ].why ).toBe( 'warp' );
	} );
} );
