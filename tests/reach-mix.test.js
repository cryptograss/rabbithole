/**
 * The mix of records, shows and talks as numbers: the slider's stops, the triangle's spots, and the draw
 * (src/reach.js). Justin, #connectome, 27 Dec 2026, 19:37Z: "a slider, with 7 levels ... a triangle, with
 * records-shows-talks."
 */
import { describe, it, expect } from 'vitest';
import { MIDDLE, PARTS, atStop, everyMix, mixOf, mixWords, nearestMix, reachOrder, reachesRecords, reachesShows, reachesTalks, sameMix, spotOf, stopsOf } from '../src/reach.js';

const mix = ( records, shows, talks = 0 ) => ( { records, shows, talks } );

describe( 'a mix', () => {
	it( 'is six parts among the three, and nothing else is one', () => {
		expect( mixOf( mix( 3, 2, 1 ) ) ).toEqual( mix( 3, 2, 1 ) );
		expect( mixOf( '0,6,0' ) ).toEqual( mix( 0, 6 ) );
		for ( const not of [ mix( 3, 2, 0 ), mix( 7, -1, 0 ), mix( 2.5, 3.5, 0 ), '3,3', '3,3,0,0', 'polka', null, 6 ] ) {
			expect( mixOf( not ) ).toBe( null );
		}
	} );

	it( 'reads the rocker\'s three words as the slider\'s two ends and its middle', () => {
		expect( mixOf( 'records' ) ).toEqual( mix( 6, 0 ) );
		expect( mixOf( 'both' ) ).toEqual( MIDDLE );
		expect( mixOf( 'shows' ) ).toEqual( mix( 0, 6 ) );
	} );

	it( 'has seven stops on the slider with no talks, from all records to all shows', () => {
		expect( stopsOf( MIDDLE ) ).toBe( 7 );
		expect( [ 0, 1, 2, 3, 4, 5, 6 ].map( ( stop ) => atStop( MIDDLE, stop ) ) ).toEqual(
			[ mix( 6, 0 ), mix( 5, 1 ), mix( 4, 2 ), mix( 3, 3 ), mix( 2, 4 ), mix( 1, 5 ), mix( 0, 6 ) ] );
	} );

	it( 'keeps its talks when the slider moves, on a row as much shorter, and stops at the row\'s ends', () => {
		expect( stopsOf( mix( 2, 2, 2 ) ) ).toBe( 5 );
		expect( atStop( mix( 2, 2, 2 ), 4 ) ).toEqual( mix( 0, 4, 2 ) );
		expect( atStop( mix( 2, 2, 2 ), 9 ) ).toEqual( mix( 0, 4, 2 ) );
		expect( atStop( mix( 2, 2, 2 ), -3 ) ).toEqual( mix( 4, 0, 2 ) );
	} );

	it( 'has twenty-eight spots in the triangle, each a mix and no two the same', () => {
		const all = everyMix();
		expect( all.length ).toBe( 28 );
		expect( all.every( ( m ) => m.records + m.shows + m.talks === PARTS && mixOf( m ) ) ).toBe( true );
		expect( new Set( all.map( ( m ) => [ m.records, m.shows, m.talks ].join() ) ).size ).toBe( 28 );
	} );

	it( 'puts records bottom left, shows bottom right and talks at the top; the nearest spot to a point is its mix', () => {
		expect( spotOf( mix( 6, 0 ) ) ).toEqual( { x: 0, y: 1 } );
		expect( spotOf( mix( 0, 6 ) ) ).toEqual( { x: 1, y: 1 } );
		expect( spotOf( mix( 0, 0, 6 ) ) ).toEqual( { x: 0.5, y: 0 } );
		for ( const m of everyMix() ) {
			const at = spotOf( m );
			expect( nearestMix( at.x + 0.02, at.y - 0.02 ) ).toEqual( m );
		}
		expect( nearestMix( -4, 9 ) ).toEqual( mix( 6, 0 ) );          // far outside it: the nearest corner
		expect( nearestMix( 0.5, 0, everyMix().filter( ( m ) => ! m.talks ) ) ).toEqual( mix( 3, 3 ) );
	} );

	it( 'says itself in words', () => {
		expect( mixWords( mix( 6, 0 ) ) ).toBe( 'all records' );
		expect( mixWords( mix( 0, 0, 6 ) ) ).toBe( 'all talks' );
		expect( mixWords( mix( 3, 3 ) ) ).toBe( '3 records, 3 shows in every six' );
		expect( mixWords( mix( 3, 2, 1 ) ) ).toBe( '3 records, 2 shows, 1 talk in every six' );
		expect( mixWords( mix( 1, 1, 4 ) ) ).toBe( '1 record, 1 show, 4 talks in every six' );
	} );

	it( 'knows what it reaches for', () => {
		expect( [ reachesRecords( mix( 0, 6 ) ), reachesShows( mix( 0, 6 ) ), reachesTalks( mix( 0, 6 ) ) ] ).toEqual( [ false, true, false ] );
		expect( [ reachesRecords( mix( 1, 0, 5 ) ), reachesShows( mix( 1, 0, 5 ) ), reachesTalks( mix( 1, 0, 5 ) ) ] ).toEqual( [ true, false, true ] );
		expect( sameMix( mix( 1, 0, 5 ), mix( 1, 0, 5 ) ) ).toBe( true );
		expect( sameMix( mix( 1, 0, 5 ), mix( 0, 1, 5 ) ) ).toBe( false );
	} );
} );

describe( 'the order the kinds are reached for in', () => {
	it( 'never names a kind with no share', () => {
		expect( reachOrder( mix( 6, 0 ), () => 0.7 ) ).toEqual( [ 'records' ] );
		expect( reachOrder( mix( 0, 6 ), () => 0.1 ) ).toEqual( [ 'shows' ] );
		expect( reachOrder( mix( 0, 3, 3 ), () => 0 ) ).toEqual( [ 'shows', 'talks' ] );
	} );

	it( 'goes by the lot: the first drawn comes first, and the rest follow by lot too', () => {
		expect( reachOrder( mix( 3, 3 ), () => 0 ) ).toEqual( [ 'records', 'shows' ] );
		expect( reachOrder( mix( 3, 3 ), () => 0.49 ) ).toEqual( [ 'records', 'shows' ] );
		expect( reachOrder( mix( 3, 3 ), () => 0.5 ) ).toEqual( [ 'shows', 'records' ] );
		expect( reachOrder( mix( 5, 1 ), () => 0.8 ) ).toEqual( [ 'records', 'shows' ] );
		expect( reachOrder( mix( 5, 1 ), () => 0.84 ) ).toEqual( [ 'shows', 'records' ] );
		const lots = [ 0.9, 0.1 ];
		expect( reachOrder( mix( 2, 2, 2 ), () => lots.shift() ) ).toEqual( [ 'talks', 'records', 'shows' ] );
	} );

	it( 'draws a kind first about as often as its share', () => {
		let seed = 7;
		const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
		const first = { records: 0, shows: 0, talks: 0 };
		for ( let i = 0; i < 6000; i++ ) {
			first[ reachOrder( mix( 3, 2, 1 ), random )[ 0 ] ]++;
		}
		expect( Math.abs( first.records - 3000 ) ).toBeLessThan( 150 );
		expect( Math.abs( first.shows - 2000 ) ).toBeLessThan( 150 );
		expect( Math.abs( first.talks - 1000 ) ).toBeLessThan( 150 );
	} );
} );
