/**
 * Trails through the people who played on the songs.
 *
 * The fixture is small and deliberately shaped like the real catalogue: one
 * person on nearly everything, and a couple of people who are on two songs
 * each. That shape is what makes plain shortest-path give a boring answer.
 */
import { describe, it, expect } from 'vitest';
import { buildGraph, findTrail, reach, recordsOn, saysOmit, trailSongs, widened } from '../../src/trail.js';

function subobject( song, person, instrument, cut = null ) {
	return [
		`${ song }# ${ person.replace( /\W/g, '' ) }${ cut ? cut.replace( /\W/g, '' ) : '' }`,
		{ printouts: {
			'Has performer': [ { fulltext: person } ],
			'Has instrument': [ instrument ],
			...( cut ? { 'Has cut': [ cut ] } : {} ),
		} },
	];
}

/** The appearance subobject {{Studio cut}} writes beside the musicians'. */
function appearance( song, cut, record ) {
	return [
		`${ song }# appears${ cut.replace( /\W/g, '' ) }`,
		{ printouts: { 'Has cut': [ cut ], 'Has record': [ { fulltext: record } ] } },
	];
}

// Hub is on all four songs. Grier and Walker are each on two, and together
// they make a two-hop route from A to D that never touches the hub.
const results = Object.fromEntries( [
	subobject( 'Song:A', 'Hub', 'guitar' ),
	subobject( 'Song:B', 'Hub', 'guitar' ),
	subobject( 'Song:C', 'Hub', 'guitar' ),
	subobject( 'Song:D', 'Hub', 'guitar' ),
	subobject( 'Song:A', 'Grier', 'guitar' ),
	subobject( 'Song:B', 'Grier', 'guitar' ),
	subobject( 'Song:B', 'Walker', 'banjo' ),
	subobject( 'Song:D', 'Walker', 'banjo' ),
] );

const graph = buildGraph( results );

describe( 'buildGraph', () => {
	it( 'reads a song and its players out of the subobject ids', () => {
		expect( Object.keys( graph.band ).sort() ).toEqual( [ 'Song:A', 'Song:B', 'Song:C', 'Song:D' ] );
		expect( Object.keys( graph.band[ 'Song:B' ] ).sort() ).toEqual( [ 'Grier', 'Hub', 'Walker' ] );
		expect( graph.band[ 'Song:B' ].Walker ).toEqual( [ 'banjo' ] );
	} );

	it( 'counts how many songs each person is on', () => {
		expect( reach( graph ) ).toEqual( { Hub: 4, Grier: 2, Walker: 2 } );
	} );

	it( 'ignores a subobject with no performer', () => {
		const thin = buildGraph( { 'Song:X# 1': { printouts: { 'Has instrument': [ 'kazoo' ] } } } );
		expect( thin.band ).toEqual( {} );
	} );

	it( 'knows which record each credit is on, through the cut', () => {
		// Barlow's Jig twice: Grier on the 4masks cut, Clark on Vowel Sounds.
		// A cut with a block height for a name is matched to its record by
		// the appearance subobject; a cut named after its record is its own.
		const twice = buildGraph( Object.fromEntries( [
			subobject( 'Song:Jig', 'Grier', 'guitar', '24638686' ),
			appearance( 'Song:Jig', '24638686', '4masks' ),
			subobject( 'Song:Jig', 'Clark', 'mandolin', 'Vowel Sounds' ),
			subobject( 'Song:Jig', 'Hub', 'guitar', '24638686' ),
			subobject( 'Song:Jig', 'Hub', 'guitar', 'Vowel Sounds' ),
		] ) );
		expect( recordsOn( twice, 'Song:Jig', 'Grier' ) ).toEqual( [ '4masks' ] );
		expect( recordsOn( twice, 'Song:Jig', 'Clark' ) ).toEqual( [ 'Vowel Sounds' ] );
		expect( recordsOn( twice, 'Song:Jig', 'Hub' ) ).toEqual( [ '4masks', 'Vowel Sounds' ] );
		expect( recordsOn( twice, 'Song:Jig', 'Nobody' ) ).toEqual( [] );
		// An appearance is not a player.
		expect( Object.keys( twice.band[ 'Song:Jig' ] ).sort() ).toEqual( [ 'Clark', 'Grier', 'Hub' ] );
	} );

	it( 'rules nothing out for a credit that names no cut', () => {
		expect( recordsOn( graph, 'Song:A', 'Hub' ) ).toEqual( [] );
		expect( graph.records ).toEqual( {} );
	} );
} );

describe( 'findTrail', () => {
	it( 'routes around the hub rather than through it', () => {
		const hops = findTrail( graph, 'Song:A', 'Song:D' );

		// One hop through Hub would be shorter. It is also the answer nobody
		// wants: a rabbithole that always goes through the same person.
		expect( hops.map( ( h ) => h.via ) ).toEqual( [ 'Grier', 'Walker' ] );
		expect( hops[ 0 ] ).toMatchObject( { from: 'Song:A', to: 'Song:B', instrument: 'guitar' } );
		expect( hops[ 1 ] ).toMatchObject( { from: 'Song:B', to: 'Song:D', instrument: 'banjo' } );
	} );

	it( 'does take the hub when that is the only way', () => {
		// Song:C has nobody on it but Hub.
		const hops = findTrail( graph, 'Song:A', 'Song:C' );

		expect( hops.map( ( h ) => h.via ) ).toEqual( [ 'Hub' ] );
	} );

	it( 'takes the short way when the penalty is switched off', () => {
		const hops = findTrail( graph, 'Song:A', 'Song:D', { hubPenalty: 0 } );

		expect( hops ).toHaveLength( 1 );
		expect( hops[ 0 ].via ).toBe( 'Hub' );
	} );

	it( 'honours a person to avoid', () => {
		expect( findTrail( graph, 'Song:A', 'Song:C', { avoid: [ 'Hub' ] } ) ).toBeNull();
	} );

	it( 'returns an empty trail for a song to itself, not null', () => {
		expect( findTrail( graph, 'Song:A', 'Song:A' ) ).toEqual( [] );
	} );

	it( 'returns null for a song it has never heard of', () => {
		expect( findTrail( graph, 'Song:A', 'Song:Nope' ) ).toBeNull();
	} );

	it( 'gives up rather than wandering, past maxHops', () => {
		expect( findTrail( graph, 'Song:A', 'Song:D', { maxHops: 1, avoid: [ 'Hub' ] } ) ).toBeNull();
	} );
} );

describe( 'trailSongs', () => {
	it( 'lists the songs in playing order, starting where you are', () => {
		const hops = findTrail( graph, 'Song:A', 'Song:D' );

		expect( trailSongs( 'Song:A', hops ) ).toEqual( [ 'Song:A', 'Song:B', 'Song:D' ] );
	} );
} );

describe( 'a graph with more places in it', () => {
	// Justin, #connectome, 15 Dec 2026, 23:12Z: "even if there's no _song_ page, we can still craft a rabbithole to get there"
	const graph = buildGraph( results );
	it( 'reaches a place with no Song page through the people on it', () => {
		const wide = widened( graph, { 'archive.org/night/pig': { Walker: [], Stranger: [] } } );
		expect( findTrail( wide, 'Song:A', 'archive.org/night/pig' ).map( ( h ) => h.to ) ).toEqual( [ 'Song:B', 'archive.org/night/pig' ] );
		expect( wide.plays.Walker ).toEqual( [ 'Song:B', 'Song:D', 'archive.org/night/pig' ] );
	} );
	it( 'passes through a tape on the way, and leaves the graph it was given as it was', () => {
		const wide = widened( graph, { 'archive.org/tape': { Grier: [], Kosak: [] }, 'archive.org/far/song': { Kosak: [ 'fiddle' ] } } );
		expect( trailSongs( 'Song:A', findTrail( wide, 'Song:A', 'archive.org/far/song' ) ) ).toEqual( [ 'Song:A', 'archive.org/tape', 'archive.org/far/song' ] );
		expect( graph.plays.Grier ).toEqual( [ 'Song:A', 'Song:B' ] );
		expect( graph.band[ 'archive.org/tape' ] ).toBe( undefined );
	} );
	it( 'keeps a place the graph has already as the graph has it, and skips one nobody is on', () => {
		const wide = widened( graph, { 'Song:A': { Stranger: [] }, 'archive.org/empty': {} } );
		expect( Object.keys( wide.band[ 'Song:A' ] ) ).not.toContain( 'Stranger' );
		expect( wide.band[ 'archive.org/empty' ] ).toBe( undefined );
	} );
} );

// A cut its Song page leaves off Rabbithole (Justin, #connectome, 21 Dec 2026, 02:10Z: "I'd like to omit the version
// of Bank Run from the Nanny State Fiddler single entirely. Can we have an omit_on_rabbithole setting?").
describe( 'a cut left off Rabbithole', () => {
	const left = ( song, cut, record, says ) => {
		const [ key, value ] = appearance( song, cut, record );
		return [ key, { printouts: { ...value.printouts, 'Omit on Rabbithole': [ says ] } } ];
	};
	it( 'puts nobody on the song by it, and leaves the song\'s other cut as it was', () => {
		const g = buildGraph( Object.fromEntries( [
			subobject( 'Song:Bank Run', 'Dani Jaye', 'fiddle', 'Nanny State Fiddler' ),
			subobject( 'Song:Bank Run', 'Cory Walker', '5-string banjo', 'Nanny State Fiddler' ),
			left( 'Song:Bank Run', 'Nanny State Fiddler', 'Nanny State Fiddler', true ),
			subobject( 'Song:Bank Run', 'Cory Walker', '5-string banjo', 'Vowel Sounds' ),
			subobject( 'Song:Bank Run', 'Harry Clark', 'mandolin', 'Vowel Sounds' ),
			appearance( 'Song:Bank Run', 'Vowel Sounds', 'Vowel Sounds' ),
			subobject( 'Song:Nanny State Fiddler', 'Dani Jaye', 'fiddle', 'Nanny State Fiddler' ),
			appearance( 'Song:Nanny State Fiddler', 'Nanny State Fiddler', 'Nanny State Fiddler' ),
		] ) );
		expect( Object.keys( g.band[ 'Song:Bank Run' ] ).sort() ).toEqual( [ 'Cory Walker', 'Harry Clark' ] );
		expect( g.plays[ 'Dani Jaye' ] ).toEqual( [ 'Song:Nanny State Fiddler' ] );
	} );
	it( 'is said by a Boolean property, or by a page "True" while the property has no type', () => {
		expect( saysOmit( { 'Omit on Rabbithole': [ true ] } ) ).toBe( true );
		expect( saysOmit( { 'Omit on Rabbithole': [ 't' ] } ) ).toBe( true );
		expect( saysOmit( { 'Omit on Rabbithole': [ { fulltext: 'True' } ] } ) ).toBe( true );
		expect( saysOmit( { 'Omit on Rabbithole': [ false ] } ) ).toBe( false );
		expect( saysOmit( { 'Omit on Rabbithole': [] } ) ).toBe( false );
		expect( saysOmit( {} ) ).toBe( false );
	} );
} );

// Justin, #connectome, 30 Dec 2026, 05:03Z: a chase is "the shortest path from this song to the one I've select[ed]"
describe( 'the shortest trail', () => {
	it( 'takes one hop through somebody on everything over two through people on little', () => {
		expect( findTrail( graph, 'Song:A', 'Song:D' ).map( ( h ) => h.via ) ).toEqual( [ 'Grier', 'Walker' ] );
		expect( findTrail( graph, 'Song:A', 'Song:D', { shortest: true } ).map( ( h ) => h.via ) ).toEqual( [ 'Hub' ] );
	} );
	it( 'among those as short, goes by the one on fewer songs, and by a studio song before a tape', () => {
		const g = widened( buildGraph( Object.fromEntries( [ subobject( 'Song:A', 'Ann', 'fiddle' ), subobject( 'Song:M', 'Ann', 'fiddle' ),
			subobject( 'Song:M', 'Zed', 'bass' ), subobject( 'Song:Z', 'Zed', 'bass' ) ] ) ), { 'archive.org/t': { Ann: [], Zed: [] } } );
		expect( findTrail( g, 'Song:A', 'Song:Z', { shortest: true } ).map( ( h ) => h.to ) ).toEqual( [ 'Song:M', 'Song:Z' ] );
		expect( findTrail( g, 'Song:A', 'Song:Z', { shortest: true, avoidSongs: [ 'Song:M' ] } ).map( ( h ) => h.to ) ).toEqual( [ 'archive.org/t', 'Song:Z' ] );
	} );
} );
