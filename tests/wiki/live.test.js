/**
 * A picker's live recordings the rabbithole may hand out (wiki/live.js): the
 * green lines of a bacon graph, as songs to play.
 *
 * Justin, #connectome, 7 Dec 2026, 22:01Z: "if the rabbit is on a picker
 * who's only copyleft studio work has already been played in this
 * rabbithole, then move on to green lines (copyleft live recordings)."
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock( '../../src/wiki/archive.js', async ( original ) => ( {
	...( await original() ),
	baconGraph: async () => globalThis.__bacon,
	archiveItem: async ( item ) => {
		if ( ! globalThis.__items[ item ] ) {
			throw new Error( 'archive.org has no such tape: ' + item );
		}
		globalThis.__asked.push( item );
		return globalThis.__items[ item ];
	},
} ) );

import { greenNodes, greenTapes, tapeOrder, liveFor, hasGreen } from '../../src/wiki/live.js';
import { songOfTape } from '../../src/wiki/archive.js';

// graph.json, as tools/connectome_graph.py writes it: people [name, ...], music [key, kind, artist, date, title, tier], cast by music
const GRAPH = {
	people: [ [ 'Kyle Tuttle' ], [ 'Billy Strings' ], [ 'Harry Clark' ], [ 'Fred Kosak' ] ],
	music: [
		[ 'lma:green-one', 'show', 'Billy Strings', '2024-01-01', 'A night', 2 ],
		[ 'lma:full-only', 'show', 'Billy Strings', '2024-01-02', 'A night nobody may host', 1 ],
		[ 'arthel:4masks', 'record', 'Justin Holmes', '2024', '4masks', 2 ],
		[ 'lma:green-two', 'show', 'Kyle Tuttle', '2024-02-02', 'Another night', 2 ],
		[ 'arthel:show-1', 'show', 'Immutable String Band', '2024-03-03', 'A show with no tape', 2 ],
	],
	cast: [ [ [ 0, 'banjo' ], [ 1, '' ] ], [ [ 0, '' ], [ 1, '' ] ], [ [ 0, '' ], [ 2, '' ] ], [ [ 0, '' ], [ 2, '' ] ], [ [ 0, '' ] ] ],
};
const file = ( name, track, title, length = '240' ) => ( { name, source: 'original', track: String( track ), title, length } );
const first = ( list ) => list[ 0 ];
const asIs = ( list ) => list;

describe( 'the tapes a picker is on that are Permanent Releases', () => {
	it( 'are the shows that are tapes and Permanent, with their casts by name', () => {
		expect( greenTapes( GRAPH, 'Kyle Tuttle' ) ).toEqual( [
			{ item: 'green-one', cast: [ 'Kyle Tuttle', 'Billy Strings' ] },
			{ item: 'green-two', cast: [ 'Kyle Tuttle', 'Harry Clark' ] },
		] );
	} );
	it( 'are none for a Full Release, a record, or a show with no tape', () => {
		expect( greenTapes( GRAPH, 'Billy Strings' ).map( ( t ) => t.item ) ).toEqual( [ 'green-one' ] );
	} );
	it( 'are none for somebody the graph does not know, or with no graph at all', () => {
		expect( greenTapes( GRAPH, 'Fred Kosak' ) ).toEqual( [] );
		expect( greenTapes( GRAPH, 'Nobody At All' ) ).toEqual( [] );
		expect( greenTapes( null, 'Kyle Tuttle' ) ).toEqual( [] );
	} );
	it( 'know a name whatever case it was typed in', () => {
		expect( greenTapes( GRAPH, 'kyle tuttle' ) ).toHaveLength( 2 );
	} );
} );

describe( 'the order tapes are tried in', () => {
	it( 'is the ones this rabbithole has heard nothing of first', () => {
		const tapes = [ { item: 'a' }, { item: 'b' }, { item: 'c' } ];
		expect( tapeOrder( tapes, new Set( [ 'a' ] ), asIs ).map( ( t ) => t.item ) ).toEqual( [ 'b', 'c', 'a' ] );
	} );
} );

describe( 'a song of a tape, with some passed over', () => {
	const tracks = [ { file: 't01', title: 'One', seconds: 200 }, { file: 't02', title: 'Two', seconds: 200 } ];
	it( 'is one not passed over, and nothing when all are', () => {
		expect( songOfTape( tracks, { skip: new Set( [ 't01' ] ), choose: first } ).file ).toBe( 't02' );
		expect( songOfTape( tracks, { skip: new Set( [ 't01', 't02' ] ) } ) ).toBe( null );
		expect( songOfTape( tracks, { choose: first } ).file ).toBe( 't01' );
	} );
} );

describe( 'a live song to play next', () => {
	beforeEach( () => {
		globalThis.__bacon = GRAPH;
		globalThis.__asked = [];
		globalThis.__items = {
			'green-one': { files: [ file( 'g1t01.flac', 1, 'Dust in a Baggie' ), file( 'g1t02.flac', 2, 'Meet Me at the Creek' ) ] },
			'green-two': { files: [ file( 'g2t01.flac', 1, 'Hellbender' ) ] },
		};
	} );
	const how = { choose: first, shuffle: asIs };

	it( 'is a song of one of their tapes, named as Rabbithole names a tape\'s song', async () => {
		expect( await liveFor( 'Kyle Tuttle', how ) ).toEqual( { song: 'Dust in a Baggie', cid: 'archive.org/green-one/g1t01', live: true, item: 'green-one', with: null } );
		expect( globalThis.__asked ).toEqual( [ 'green-one' ] );      // archive.org is asked about one tape, not all of them
	} );
	it( 'is chosen by one who is told whose tape it is', async () => {
		const choose = vi.fn( first );
		await liveFor( 'Kyle Tuttle', { ...how, choose } );
		expect( choose.mock.calls[ 0 ][ 1 ] ).toBe( 'green-one' );
	} );
	it( 'is from a tape this rabbithole has heard nothing of, where there is one', async () => {
		const found = await liveFor( 'Kyle Tuttle', { ...how, skip: new Set( [ 'archive.org/green-one/g1t01', 'QmSomeStudioTrack' ] ) } );
		expect( found.cid ).toBe( 'archive.org/green-two/g2t01' );
	} );
	it( 'is never a song already played, and nothing when every song of every tape has been', async () => {
		const skip = new Set( [ 'archive.org/green-two/g2t01', 'archive.org/green-one/g1t01' ] );
		expect( ( await liveFor( 'Kyle Tuttle', { ...how, skip } ) ).cid ).toBe( 'archive.org/green-one/g1t02' );
		skip.add( 'archive.org/green-one/g1t02' );
		expect( await liveFor( 'Kyle Tuttle', { ...how, skip } ) ).toBe( null );
	} );
	it( 'with somebody to feature, is only from a tape they are on too, and says who', async () => {
		const found = await liveFor( 'Kyle Tuttle', { ...how, featuring: [ 'Harry Clark', 'Maddie Denton' ] } );
		expect( found.cid ).toBe( 'archive.org/green-two/g2t01' );
		expect( found.with ).toBe( 'Harry Clark' );
		expect( await liveFor( 'Billy Strings', { ...how, featuring: [ 'Harry Clark' ] } ) ).toBe( null );
		// the picker themself is not who it features
		expect( await liveFor( 'Kyle Tuttle', { ...how, featuring: [ 'Kyle Tuttle' ] } ) ).toBe( null );
	} );
	it( 'passes over a tape archive.org will not answer for', async () => {
		delete globalThis.__items[ 'green-one' ];
		expect( ( await liveFor( 'Kyle Tuttle', how ) ).cid ).toBe( 'archive.org/green-two/g2t01' );
	} );
	it( 'is nothing for a picker with no such tape', async () => {
		expect( await liveFor( 'Fred Kosak', how ) ).toBe( null );
		expect( await hasGreen( 'Fred Kosak' ) ).toBe( false );
		expect( await hasGreen( 'Billy Strings' ) ).toBe( true );
	} );
} );

describe( 'the tapes a trail may pass through', () => {
	// Justin, #connectome, 15 Dec 2026, 23:12Z: "even if there's no _song_ page, we can still craft a rabbithole to get there"
	it( 'are the green tapes, each a band of its cast, named as Rabbithole names a tape whole', () => {
		expect( greenNodes( GRAPH ) ).toEqual( {
			'archive.org/green-one': { 'Kyle Tuttle': [], 'Billy Strings': [] },
			'archive.org/green-two': { 'Kyle Tuttle': [], 'Harry Clark': [] },
		} );
		expect( greenNodes( null ) ).toEqual( {} );
	} );
} );
