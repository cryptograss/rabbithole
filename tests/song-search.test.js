/**
 * The bar's search box: what answers a name (src/wiki/search.js).
 *
 * Justin, #connectome, 16 Dec 2026, 03:10Z: a hankering for Terrapin Station
 * should find every Terrapin the bacon graphs can play, and chase there. The
 * graph and the index here are made up, in the shapes graph.json and
 * songs-index.json have.
 */
import { describe, expect, it } from 'vitest';
import { find, score, words } from '../src/wiki/search.js';

const graph = {
	people: [ [ 'Todd Sheaffer', 0, '' ], [ 'Allen Cooke', 1, 'dobro' ], [ 'Samson Grisman', 1, 'bass' ] ],
	music: [
		[ 'lma:tsheaffer2022-06-03', 'show', 'Todd Sheaffer', '2022-06-03', 'Todd Sheaffer Live at Breckenridge Brewery on 2022-06-03', 2,
			'', '', '', [ '', 'Breckenridge Brewery', 'Littleton, CO' ] ],
		[ 'lma:LD2016-04-07', 'show', 'Luther Dickinson', '2016-04-07', 'Luther Dickinson Live at Terrapin Crossroads on 2016-04-07', 2,
			'', '', '', [ '', 'Terrapin Crossroads', 'San Rafael, CA' ] ],
		[ 'discogs:1', 'record', 'Silver 44', '2017', 'Terrapin Sessions', 1 ],
	],
	cast: [ [ [ 0, '' ], [ 1, '' ] ] ],
	songcast: { QmPaint: { song: 'Paint Exchange', on: [ 2 ], recorded: '3 April, 2024' } },
};
const index = {
	tapes: [
		[ 'tsheaffer2022-06-03', 2, [ 'Bird Song', 'Terrapin Station' ] ],
		[ 'SGP2025-03-06', 2, [ 'Loser', 't-14 Terrapin Station' ], 'Sam Grisman Project', '2025-03-06', 'Bearsville Theater',
			'Woodstock, NY', [ 'Samson Grisman' ] ],
		[ 'YMSB2004-04-01', 2, [ 'Terrapin Tease (April Fools)' ], 'Yonder Mountain String Band', '2004-04-01', '', '', [] ],
	],
};

describe( 'words and score', () => {
	it( 'compares names without case, accents or apostrophes', () => {
		expect( words( "Béla's  Terrapin-Station" ) ).toEqual( [ 'belas', 'terrapin', 'station' ] );
	} );
	it( 'needs every word typed to begin a word of the name', () => {
		expect( score( words( 'terr sta' ), 'Terrapin Station' ) ).toBeGreaterThan( 0 );
		expect( score( words( 'terrapin x' ), 'Terrapin Station' ) ).toBe( 0 );
		expect( score( words( 'rapin' ), 'Terrapin Station' ) ).toBe( 0 );
	} );
	it( 'ranks the name itself over a name that begins with it, over one that has it', () => {
		const a = words( 'terrapin station' );
		expect( score( a, 'Terrapin Station' ) ).toBeGreaterThan( score( a, 'Terrapin Station Suite' ) );
		expect( score( a, 'Terrapin Station Suite' ) ).toBeGreaterThan( score( a, 'Live Terrapin Station' ) );
		expect( score( a, 'Live Terrapin Station' ) ).toBeGreaterThan( score( a, 'Station of the Terrapin' ) );
	} );
} );

describe( 'find', () => {
	it( 'finds the song on every tape, drawn or not, songs before shows by name', () => {
		const got = find( 'terrapin station', { graph, index } );
		const songs = got.filter( ( r ) => r.kind === 'song' );
		expect( songs.map( ( r ) => r.play ) ).toEqual( [ 'archive.org/tsheaffer2022-06-03', 'archive.org/SGP2025-03-06' ] );
		expect( songs[ 0 ] ).toMatchObject( { title: 'Terrapin Station', song: 'Terrapin Station', by: 'Todd Sheaffer',
			place: 'Breckenridge Brewery, Littleton, CO', cast: null } );
		// The tape the graph doesn't draw says who is on it, so a rabbithole can reach it through him.
		expect( songs[ 1 ] ).toMatchObject( { song: 't-14 Terrapin Station', by: 'Sam Grisman Project', cast: [ 'Samson Grisman' ],
			place: 'Bearsville Theater, Woodstock, NY' } );
	} );
	it( 'finds shows and records by name, a graph to open, a name that begins with the words first', () => {
		const got = find( 'terrapin', { graph, index } );
		expect( got.filter( ( r ) => r.kind !== 'song' ).map( ( r ) => [ r.kind, r.key ] ) ).toEqual( [
			[ 'record', 'discogs:1' ], [ 'show', 'lma:LD2016-04-07' ] ] );
		expect( got.filter( ( r ) => r.kind === 'song' ) ).toHaveLength( 3 );
	} );
	it( 'finds a studio cut by its CID and a picker by name', () => {
		expect( find( 'paint', { graph, index } )[ 0 ] ).toMatchObject( { kind: 'song', play: 'QmPaint', song: null } );
		expect( find( 'samson', { graph, index } ) ).toEqual( [ { kind: 'picker', title: 'Samson Grisman', s: 3, rank: 0 } ] );
	} );
	it( 'says nothing for nothing typed, and works with no index yet', () => {
		expect( find( '  ', { graph, index } ) ).toEqual( [] );
		expect( find( 'todd', { graph, index: null } ).map( ( r ) => r.kind ) ).toEqual( [ 'picker', 'show' ] );
	} );
} );
