/**
 * A talk as a track: a podcast episode about a picker (src/wiki/talks.js). The wiki's answers here are as its
 * action=ask gives them for {{PodcastEpisode}} pages, read off the live wiki on 27 Dec 2026.
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock( '../../src/wiki/archive.js', async ( original ) => ( {
	...( await original() ),
	baconGraph: async () => ( { people: [ [ 'Nate Lee', 1, '' ], [ 'Michael Daves', 1, '' ] ] } ),
} ) );

import { episodesOf, isTalkTrack, loadTalkTrack, talkAny, talkFor, talkName, talkPage, talkTitle } from '../../src/wiki/talks.js';
import { baconAddress, tapeGraph } from '../../src/traverse.js';

const row = ( page, { audio = 'https://host.example/' + encodeURIComponent( page ) + '.mp3', about = [], podcast = 'Bluegrass BKLYN', seconds = 1800, stamp = '1528070400' } = {} ) => ( {
	[ page ]: {
		printouts: {
			'Has audio url': audio ? [ audio ] : [],
			'Has podcast': [ { fulltext: podcast } ],
			'Has duration': [ seconds ],
			'Has air date': [ { timestamp: stamp, raw: '1/2018/6/4' } ],
			'Has topic': about.map( ( a ) => ( { fulltext: a } ) ),
		},
		fulltext: page,
	},
} );
const answer = ( ...rows ) => ( { query: { results: Object.assign( {}, ...rows ) } } );

const NATE = 'Bluegrass BKLYN/S1E10: Nate Lee!';
const DAVES = 'Bluegrass BKLYN/S1E2: Michael Daves!';

describe( 'a talk\'s name', () => {
	it( 'is its episode\'s page, after podcast/', () => {
		expect( talkName( NATE ) ).toBe( 'podcast/Bluegrass BKLYN/S1E10: Nate Lee!' );
		expect( isTalkTrack( talkName( NATE ) ) ).toBe( true );
		expect( talkPage( talkName( NATE ) ) ).toBe( NATE );
		expect( talkTitle( talkName( NATE ) ) ).toBe( 'S1E10: Nate Lee!' );
		expect( talkTitle( 'podcast/An episode with no podcast over it' ) ).toBe( 'An episode with no podcast over it' );
		for ( const not of [ 'podcast/', 'archive.org/tape/one', 'QmS3QEZFa1c75BBa9vwNEsXkS6GBmS75Cs6RyDJBXqRx8a', null ] ) {
			expect( isTalkTrack( not ) ).toBe( false );
		}
	} );
} );

describe( 'the wiki\'s episodes', () => {
	it( 'are read with what each box says, and one with no audio is no talk', () => {
		const found = episodesOf( answer( row( NATE, { about: [ 'Nate Lee' ] } ), row( 'Bluegrass BKLYN/Silent', { audio: '' } ) ) );
		expect( found ).toEqual( [ { page: NATE, audio: 'https://host.example/' + encodeURIComponent( NATE ) + '.mp3', podcast: 'Bluegrass BKLYN', seconds: 1800, date: '2018-06-04', about: [ 'Nate Lee' ] } ] );
		expect( episodesOf( null ) ).toEqual( [] );
		expect( episodesOf( { query: { results: [] } } ) ).toEqual( [] );
	} );
} );

describe( 'a talk to play next', () => {
	const asked = [];
	const ask = async ( query ) => {
		asked.push( query );
		return answer( row( NATE, { about: [ 'Nate Lee', 'Michael Daves' ] } ), row( 'Bluegrass BKLYN/S2E1: Nate Lee again', { about: [ 'Nate Lee' ] } ) );
	};

	it( 'is an episode about the picker this rabbithole has not played', async () => {
		const first = await talkFor( 'Nate Lee', { ask, choose: ( list ) => list[ 0 ] } );
		expect( first ).toEqual( { song: 'S1E10: Nate Lee!', cid: talkName( NATE ), talk: true, podcast: 'Bluegrass BKLYN', with: null } );
		expect( asked[ 0 ] ).toContain( '[[Has topic::Nate Lee]][[Has audio url::+]]' );
		const second = await talkFor( 'Nate Lee', { ask, skip: new Set( [ talkName( NATE ) ] ), choose: ( list ) => list[ 0 ] } );
		expect( second.cid ).toBe( 'podcast/Bluegrass BKLYN/S2E1: Nate Lee again' );
		expect( await talkFor( 'Nate Lee', { ask, skip: new Set( [ talkName( NATE ), second.cid ] ) } ) ).toBe( null );
		expect( asked.length ).toBe( 1 );                              // the wiki is asked once a name
	} );

	it( 'with others named, only one about one of them too, and says which', async () => {
		const found = await talkFor( 'Nate Lee', { ask, featuring: [ 'Michael Daves', 'Somebody Else' ] } );
		expect( found.cid ).toBe( talkName( NATE ) );
		expect( found.with ).toBe( 'Michael Daves' );
		expect( await talkFor( 'Nate Lee', { ask, featuring: [ 'Somebody Else' ] } ) ).toBe( null );
	} );

	it( 'about anybody: the first not played on or after a day drawn by lot, else the newest before it', async () => {
		const queries = [];
		const any = await talkAny( { random: () => 0.5, now: Date.UTC( 2026, 11, 27 ), skip: new Set( [ talkName( NATE ) ] ), ask: async ( q ) => {
			queries.push( q );
			return queries.length === 1 ? answer( row( NATE ) ) : answer( row( DAVES ) );
		} } );
		expect( any ).toEqual( { song: 'S1E2: Michael Daves!', cid: talkName( DAVES ), talk: true, podcast: 'Bluegrass BKLYN' } );
		expect( queries[ 0 ] ).toMatch( /\[\[Has air date::>2019-06-\d\d\]\].*order=asc/ );
		expect( queries[ 1 ] ).toMatch( /\[\[Has air date::<2019-06-\d\d\]\].*order=desc/ );
	} );
} );

describe( 'a talk, loaded', () => {
	it( 'is a track with its audio, its podcast, and for its cards whom it is about that the graphs know', async () => {
		const queries = [];
		const song = await loadTalkTrack( talkName( DAVES ), { ask: async ( q ) => {
			queries.push( q );
			return answer( row( DAVES, { about: [ 'Michael Daves', 'Brooklyn' ], seconds: 2400 } ) );
		} } );
		expect( queries[ 0 ] ).toContain( '[[:Bluegrass BKLYN/S1E2: Michael Daves!]]' );
		expect( song.title ).toBe( 'S1E2: Michael Daves!' );
		expect( song.artist ).toBe( 'Bluegrass BKLYN' );
		expect( song.audioFile ).toBe( 'https://host.example/' + encodeURIComponent( DAVES ) + '.mp3' );
		expect( song.duration ).toBe( 2400 );
		expect( song.ensemble ).toEqual( { 'Michael Daves': [] } );
		expect( song._trackCid ).toBe( talkName( DAVES ) );
		expect( song._talk.page ).toBe( DAVES );
		expect( song._talk.about ).toEqual( [ 'Michael Daves', 'Brooklyn' ] );
		expect( song._metadataTitle ).toBe( null );
		expect( song._held ).toBe( false );
	} );

	it( 'says so where the wiki has no such episode', async () => {
		await expect( loadTalkTrack( 'podcast/Nowhere/Nothing', { ask: async () => answer() } ) ).rejects.toThrow( /no such episode/ );
	} );
} );

describe( 'where bacon graphs go for a talk', () => {
	it( 'is whoever it is about, in their own graph; nowhere with nobody known', () => {
		expect( baconAddress( talkName( DAVES ), 'Michael Daves' ) ).toBe( '?p=Michael+Daves' );
		expect( baconAddress( talkName( DAVES ), null ) ).toBe( null );
		expect( tapeGraph( 'bacon', { _trackCid: talkName( DAVES ), _held: false, ensemble: { 'Michael Daves': [] } } ) ).toEqual( { solo: 'Michael Daves' } );
		expect( tapeGraph( 'bacon', { _trackCid: talkName( DAVES ), _held: false, ensemble: {} } ) ).toBe( null );
	} );
} );
