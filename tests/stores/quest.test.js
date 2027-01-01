/**
 * Quest mode: who the song hands you, and what plays when it ends.
 *
 * Justin's items 27 and 28, #rabbithole, 15 Nov 2026.
 */
import { describe, it, expect } from 'vitest';
import { questOrder, followedIn, anotherTrack, anyOf } from '../../src/stores/picker.js';

const first = ( list ) => list[ 0 ];
const band = [ 'Maddie Denton', 'Kyle Tuttle', 'Harry Clark' ];

describe( 'questOrder', () => {
	const asIs = ( list ) => list.slice();

	it( 'turns first to whoever this rabbithole has not followed yet (Justin, 31 Dec 2026, 21:41Z)', () => {
		expect( questOrder( band, [ 'Maddie Denton', 'Harry Clark' ], asIs )[ 0 ] ).toBe( 'Kyle Tuttle' );
	} );

	it( 'with everybody followed, to whoever was longest ago, by the last time each was', () => {
		expect( questOrder( band, [ 'Maddie Denton', 'Harry Clark', 'Kyle Tuttle', 'Maddie Denton' ], asIs ) )
			.toEqual( [ 'Harry Clark', 'Kyle Tuttle', 'Maddie Denton' ] );
	} );

	it( 'knows a name however it is cased, and leaves nobody out', () => {
		expect( questOrder( band, [ 'maddie denton' ], asIs ) ).toEqual( [ 'Kyle Tuttle', 'Harry Clark', 'Maddie Denton' ] );
		expect( questOrder( [], [ 'Maddie Denton' ] ) ).toEqual( [] );
	} );

	it( 'takes the ones never followed in any order, so the rabbithole is not a running order', () => {
		const seen = new Set();
		for ( let i = 0; i < 80; i++ ) {
			seen.add( questOrder( band )[ 0 ] );
		}
		expect( seen.size ).toBeGreaterThan( 1 );
	} );
} );

describe( 'followedIn', () => {
	it( 'is who the hops were come to by, oldest first; a hop come to by nobody is left out', () => {
		expect( followedIn( [ { cid: 'a', via: null }, { cid: 'b', via: { name: 'Sam Grisman' } }, { cid: 'c' }, { cid: 'd', via: { name: 'Kyle Tuttle' } } ] ) )
			.toEqual( [ 'Sam Grisman', 'Kyle Tuttle' ] );
	} );
} );

describe( 'anotherTrack', () => {
	const charted = [
		{ cid: 'Qa', title: 'August' },
		{ cid: 'Qs', title: 'Silver 44' },
		{ cid: 'Qp', title: 'Paint Exchange' },
	];

	it( 'is a track this rabbithole has not heard, and never the one playing', () => {
		const track = anotherTrack( charted, {
			currentCid: 'Qa', playedCids: new Set( [ 'Qa', 'Qs' ] ), choose: first,
		} );
		expect( track.cid ).toBe( 'Qp' );
	} );

	it( 'falls back to a track already heard rather than to nothing (item 28)', () => {
		const track = anotherTrack( charted, {
			currentCid: 'Qp', playedCids: new Set( [ 'Qa', 'Qs', 'Qp' ] ), choose: first,
		} );
		expect( track.cid ).toBe( 'Qa' );
	} );

	it( 'is null only when there is no other charted track at all', () => {
		expect( anotherTrack( [ { cid: 'Qa' } ], { currentCid: 'Qa' } ) ).toBe( null );
		expect( anotherTrack( [], {} ) ).toBe( null );
		expect( anotherTrack( null, {} ) ).toBe( null );
	} );

	it( 'skips entries with no recording', () => {
		expect( anotherTrack( [ null, { title: 'no cid' }, { cid: 'Qs' } ], { choose: first } ).cid )
			.toBe( 'Qs' );
	} );
} );

describe( 'anyOf', () => {
	it( 'picks from the list', () => {
		expect( band ).toContain( anyOf( band ) );
	} );
} );
