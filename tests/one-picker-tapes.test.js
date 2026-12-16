/**
 * A song of a tape the graph draws no night of: who is on it comes from the songs' index, and bacon graphs show
 * them in their own graph (src/wiki/archive.js castInIndex, src/traverse.js tapeGraph and baconAddress).
 *
 * Justin, #connectome, 16 Dec 2026, 05:53Z, of Grahame Lesh and Friends' Terrapin, found by the search box: "it
 * doesn't show me a bacon graph (I presume because nobody known is on it - so why is it appearing?)". Maggie Rose
 * is known on it; one picker makes no line, so the graph has no night of it.
 */
import { describe, expect, it } from 'vitest';
import { castInIndex } from '../src/wiki/archive.js';
import { baconAddress, tapeGraph } from '../src/traverse.js';

const INDEX = { tapes: [
	[ 'tsheaffer2022-06-03', 2, [ 'Terrapin Station' ] ],
	[ 'glf2026-03-14', 2, [ 'Terrapin Station' ], 'Grahame Lesh and Friends', '2026-03-14', 'The Capitol Theatre', 'Port Chester, NY', [ 'Maggie Rose' ] ],
	[ 'nobody2020-01-01', 2, [ 'Song' ], 'Somebody', '2020-01-01', '', '', [] ],
] };
const SONG = 'archive.org/glf2026-03-14/t14';

describe( 'castInIndex', () => {
	it( 'says who is on a tape the graph does not draw', () => {
		expect( castInIndex( INDEX, 'glf2026-03-14' ) ).toEqual( { 'Maggie Rose': [] } );
	} );
	it( 'says nothing for a drawn tape, a tape naming nobody, or no index', () => {
		expect( castInIndex( INDEX, 'tsheaffer2022-06-03' ) ).toBeNull();
		expect( castInIndex( INDEX, 'nobody2020-01-01' ) ).toBeNull();
		expect( castInIndex( null, 'glf2026-03-14' ) ).toBeNull();
	} );
} );

describe( 'tapeGraph and baconAddress', () => {
	it( 'in bacon graphs, a song of an undrawn tape goes to the one known on it', () => {
		const song = { _trackCid: SONG, _held: false, ensemble: { 'Maggie Rose': [] } };
		expect( tapeGraph( 'bacon', song ) ).toEqual( { solo: 'Maggie Rose' } );
		expect( baconAddress( SONG, 'Maggie Rose', { held: false } ) ).toBe( '?p=Maggie+Rose' );
	} );
	it( 'a drawn tape keeps its night, soloist or not; pages and nobody known are no graph', () => {
		expect( tapeGraph( 'bacon', { _trackCid: SONG, _held: true, ensemble: { A: [] } } ) ).toBeNull();
		expect( baconAddress( SONG, 'Maggie Rose' ) ).toBe( '?m=lma%3Aglf2026-03-14' );
		expect( tapeGraph( 'pages', { _trackCid: SONG, _held: false, ensemble: { A: [] } } ) ).toBeNull();
		expect( tapeGraph( 'bacon', { _trackCid: SONG, _held: false, ensemble: {} } ) ).toBeNull();
		expect( baconAddress( SONG, null, { held: false } ) ).toBeNull();
	} );
} );
