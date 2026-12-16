/**
 * A song of a tape: who is on it is everybody on its night, from every taper's notes, as the bacon graph draws the
 * night (src/wiki/archive.js nightOf and castOf; src/traverse.js baconAddress).
 *
 * Justin, #connectome, 16 Dec 2026, 05:57Z, of Billy Strings at Edgefield, 12 Aug 2022: "it only shows Billy and
 * Sam in the ensemble, but it shows Jarrod and Royal on the graph." The tape playing named only Samson Grisman, who
 * sat in; John Hermsen's and Keith Litzenberger's tapes of the same night name the band.
 */
import { describe, expect, it } from 'vitest';
import { castOf, nightOf } from '../src/wiki/archive.js';
import { baconAddress } from '../src/traverse.js';

const AUD = 'billystrings2022-08-12';
const HERMSEN = 'billystrings2022-08-12._6chMTX_hermsen.mracheck_flac1644';
const LITZ16 = 'billystrings2022-08-12.litz.schoepsMK41v.flac16';
const LITZ24 = 'billystrings2022-08-12.litz.schoepsMK41v.flac24';
const EDGEFIELD = { artist: 'Billy Strings', date: '2022-08-12' };

const GRAPH = {
	people: [ [ 'Billy Strings' ], [ 'Samson Grisman' ], [ 'Jarrod Walker' ], [ 'Royal Masat' ], [ 'Billy Failing' ],
		[ 'Alex Hargreaves' ], [ 'Somebody Else' ] ],
	music: [
		[ 'lma:' + AUD, 'show', 'Billy Strings', '2022-08-12' ],
		[ 'lma:billystrings2022-08-13', 'show', 'Billy Strings', '2022-08-13' ],
		[ 'lma:' + HERMSEN, 'show', 'Billy Strings', '2022-08-12' ],
		[ 'discogs:1', 'record', 'Billy Strings', '2022-08-12' ],
		[ 'lma:other2022-08-12', 'show', 'Another Band', '2022-08-12' ],
		[ 'lma:' + LITZ16, 'show', 'Billy Strings', '2022-08-12' ],
	],
	cast: [
		[ [ 0, '' ], [ 1, '' ] ],
		[ [ 0, '' ], [ 1, '' ] ],
		[ [ 0, '' ], [ 2, 'mandolin' ], [ 3, '' ], [ 1, '' ], [ 4, 'banjo' ] ],
		[ [ 6, '' ] ],
		[ [ 6, '' ] ],
		[ [ 5, 'fiddle' ], [ 4, 'banjo; vocals' ], [ 0, '' ], [ 2, '' ], [ 3, '' ], [ 1, '' ] ],
	],
};

describe( 'nightOf', () => {
	it( 'is every show of the same band on the same date, the tape\'s own first', () => {
		expect( nightOf( GRAPH, AUD ) ).toEqual( [ 0, 2, 5 ] );
		expect( nightOf( GRAPH, LITZ16 ) ).toEqual( [ 5, 0, 2 ] );
		expect( nightOf( GRAPH, 'billystrings2022-08-13' ) ).toEqual( [ 1 ] );
	} );

	it( 'finds the night of a tape the file leaves out by the band and date archive.org gives it', () => {
		expect( nightOf( GRAPH, LITZ24, EDGEFIELD ) ).toEqual( [ 0, 2, 5 ] );
		expect( nightOf( GRAPH, LITZ24 ) ).toEqual( [] );
		expect( nightOf( GRAPH, LITZ24, { artist: 'Billy Strings', date: '2022-08-14' } ) ).toEqual( [] );
		expect( nightOf( null, AUD, EDGEFIELD ) ).toEqual( [] );
	} );
} );

describe( 'castOf, a tape\'s night', () => {
	it( 'is the whole band, though the tape playing names only who sat in', () => {
		expect( castOf( GRAPH, AUD ) ).toEqual( {
			'Billy Strings': [], 'Samson Grisman': [], 'Jarrod Walker': [ 'mandolin' ], 'Royal Masat': [],
			'Billy Failing': [ 'banjo', 'vocals' ], 'Alex Hargreaves': [ 'fiddle' ],
		} );
	} );

	it( 'is not another night of the band, another band that night, nor a record of that date', () => {
		expect( castOf( GRAPH, 'billystrings2022-08-13' ) ).toEqual( { 'Billy Strings': [], 'Samson Grisman': [] } );
		expect( Object.keys( castOf( GRAPH, AUD ) ) ).not.toContain( 'Somebody Else' );
	} );

	it( 'is the night\'s for a tape the file leaves out, and nothing where the graph has no night of it', () => {
		expect( Object.keys( castOf( GRAPH, LITZ24, EDGEFIELD ) ) ).toHaveLength( 6 );
		expect( castOf( GRAPH, LITZ24 ) ).toBe( null );
	} );
} );

describe( 'baconAddress, a tape the file leaves out', () => {
	const song = 'archive.org/' + LITZ24 + '/t12';

	it( 'opens its night by the name the graph gives it', () => {
		expect( baconAddress( song, null, { night: 'lma:' + AUD } ) ).toBe( '?m=lma%3A' + AUD );
		expect( baconAddress( song ) ).toBe( '?m=lma%3A' + encodeURIComponent( LITZ24 ) );
	} );

	it( 'is the one known on it, where the graph draws no night of it', () => {
		expect( baconAddress( song, 'Billy Strings', { held: false, night: null } ) ).toBe( '?p=Billy+Strings' );
	} );
} );
