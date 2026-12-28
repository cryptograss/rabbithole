/**
 * The bar's search box: what answers a name (src/wiki/search.js).
 *
 * Justin, #connectome, 16 Dec 2026, 03:10Z: a hankering for Terrapin Station
 * should find every Terrapin the bacon graphs can play, and chase there. The
 * graph and the index here are made up, in the shapes graph.json and
 * songs-index.json have.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerGraph, dayWords, find, nearest, score, seek, seekAsked, words } from '../src/wiki/search.js';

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
		// The picker first, then the tape he is on: his name finds what he played, the tape saying it is he.
		const samson = find( 'samson', { graph, index } );
		expect( samson[ 0 ] ).toEqual( { kind: 'picker', title: 'Samson Grisman', s: 3, rank: 0 } );
		expect( samson.slice( 1 ) ).toMatchObject( [ { kind: 'show', tape: 'archive.org/SGP2025-03-06', key: null, with: [ 'Samson Grisman' ] } ] );
	} );
	it( 'says nothing for nothing typed, and works with no index yet', () => {
		expect( find( '  ', { graph, index } ) ).toEqual( [] );
		expect( find( 'todd', { graph, index: null } ).map( ( r ) => r.kind ) ).toEqual( [ 'picker', 'show' ] );
	} );
} );

/**
 * Justin, #connectome, 28 Dec 2026, 03:19Z: "my inclination was to search '<name of festival I know she played
 * at> <year>', and that returned no results, though I know others already appear with those phrases. I don't
 * know if we need to move to fully 'or' searching". On the live graph that night "telluride 2019" found nothing:
 * the tape is named for Town Park, Telluride is its town, and the year is its day's, so no one name had both.
 */
describe( 'words that land on different parts of a thing', () => {
	const fest = {
		people: [ [ 'Sam Bush', 0, '' ], [ 'Béla Fleck', 0, '' ], [ 'Stephen Mougin', 0, '' ], [ 'Justin Holmes', 0, '' ] ],
		music: [
			[ 'lma:sbb2019-06-22', 'show', 'Sam Bush', '2019-06-22', 'Sam Bush Live at Town Park on 2019-06-22', 2, '', '', '',
				[ '', 'Town Park', 'Telluride, CO' ] ],
			[ 'lma:sbb2019-06-22.matrix', 'show', 'Sam Bush', '2019-06-22', 'Sam Bush Live at Town Park on 2019-06-22', 1, '', '', '',
				[ '', 'Town Park', 'Telluride, CO' ] ],
			[ 'lma:bs2018-07-20', 'show', 'Billy Strings', '2018-07-20', 'Billy Strings Live at Grey Fox Bluegrass Festival on 2018-07-20', 2,
				'', '', '', [ '', 'Grey Fox Bluegrass Festival', 'Oak Hill, NY' ] ],
			[ 'lma:eng2024-05-23', 'show', 'East Nash Grass', '2024-05-23', 'East Nash Grass Live at DelFest on 2024-05-23', 2, '', '', '',
				[ '', 'DelFest', 'Cumberland, MD' ] ],
			[ 'arthel:show:0-17350845', 'show', 'Justin Holmes and the Immutable String Band', 'block 17350845', 'Hello Krabčice', 2, '', '', '',
				[ 'Hello Krabčice', 'Farma', 'Krabčice, Czech Republic' ] ],
			[ 'discogs:2', 'record', 'New Grass Revival', '1986', 'New Grass Revival', 1 ],
			[ 'lma:SGP2024-09-06', 'show', 'Sam Grisman Project', '2024-09-06', 'Sam Grisman Project Live at Gem and Jam Fest on 2024-09-06', 2,
				'', '', '', [ '', 'Gem and Jam Fest', 'Tucson, AZ' ] ],
		],
		cast: [ [ [ 0, 'mandolin' ], [ 2, 'guitar' ] ], [ [ 0, 'mandolin' ] ], [], [], [ [ 3, 'guitar' ] ], [ [ 0, '' ], [ 1, 'banjo' ] ] ],
		nights: { 4: [ 1685000000, 'Europe/Prague' ] },
		songcast: {},
	};
	const tapes = {
		tapes: [
			[ 'sbb2019-06-22', 2, [ 'Same Ol\' River', 'Bringing In The Georgia Mail' ] ],
			[ 'sbb2019-06-22.matrix', 1, [ 'Same Ol River', 'Bringing in the Georgia Mail' ] ],
			[ 'bs2018-07-20', 2, [ 'Meet Me at the Creek', 'Dust in a Baggie' ] ],
			[ 'eng2024-05-23', 2, [ 'Railroadin\' on the Great Divide', 'Del and Dawg' ] ],
			[ 'SGP2024-09-06', 2, [ 'New Delhi Freight Train', 'Dust in a Baggie' ] ],
			[ 'GLemon2006-06-02', 2, [ 'Georgia Mail' ], 'Green Lemon', '2006-06-02', 'Smilefest 12', 'Union Grove, NC', [ 'Sam Bush' ] ],
		],
	};
	const data = { graph: fest, index: tapes };
	const keys = ( typed ) => find( typed, data ).map( ( r ) => r.key || r.tape || r.play + '#' + r.title );

	it( 'finds a festival\'s town and a year, where no one name has both', () => {
		// One night, one row: the better of its two tapes.
		expect( keys( 'telluride 2019' ) ).toEqual( [ 'lma:sbb2019-06-22' ] );
		expect( find( 'telluride 2019', data )[ 0 ] ).toMatchObject( { kind: 'show', place: 'Town Park, Telluride, CO', tape: 'archive.org/sbb2019-06-22' } );
		expect( keys( 'grey fox 2018' ) ).toEqual( [ 'lma:bs2018-07-20' ] );
		// A month by name, and a show kept by its block by the year and the month of its moment.
		expect( keys( 'telluride june 2019' ) ).toEqual( [ 'lma:sbb2019-06-22' ] );
		expect( seek( 'telluride july 2019', data ).closest ).toBe( true );
		expect( keys( 'krabcice may 2023' ) ).toEqual( [ 'arthel:show:0-17350845' ] );
		expect( dayWords( '2018-07-20' ) ).toEqual( [ '2018', '07', '20', 'july' ] );
		expect( dayWords( 'block 17350845', 1685000000 ) ).toEqual( [ 'block', '17350845', '2023', 'may' ] );
	} );

	it( 'finds a show, a record and a song by who is on it, and says who', () => {
		expect( find( 'mougin telluride', data ) ).toMatchObject( [ { key: 'lma:sbb2019-06-22', with: [ 'Stephen Mougin' ] } ] );
		expect( find( 'bela new grass', data ) ).toMatchObject( [ { kind: 'record', key: 'discogs:2', with: [ 'Béla Fleck' ] } ] );
		// A song by its own name, narrowed by its show's words: the Georgia Mail of the Telluride night, once, by the better tape.
		expect( keys( 'georgia mail telluride' ) ).toEqual( [ 'archive.org/sbb2019-06-22#Bringing In The Georgia Mail' ] );
		expect( keys( 'georgia mail' ) ).toEqual( [ 'archive.org/GLemon2006-06-02#Georgia Mail', 'archive.org/sbb2019-06-22#Bringing In The Georgia Mail' ] );
		// A show's words alone do not list its every song: the show answers for itself.
		expect( find( 'grey fox', data ).map( ( r ) => r.kind ) ).toEqual( [ 'show' ] );
		// The band's own name is on the row already: nobody is "with" for it.
		expect( find( 'sam bush telluride', data )[ 0 ].with ).toBeUndefined();
	} );

	it( 'lists a tape the graph does not draw as a show, to play', () => {
		expect( find( 'smilefest 2006', data ) ).toMatchObject( [ { kind: 'show', key: null, tape: 'archive.org/GLemon2006-06-02',
			title: 'Green Lemon Live at Smilefest 12 on 2006-06-02', by: 'Green Lemon', place: 'Smilefest 12, Union Grove, NC', cast: [ 'Sam Bush' ] } ] );
	} );

	it( 'takes two words written as one and one written as two', () => {
		expect( keys( 'greyfox 2018' ) ).toEqual( [ 'lma:bs2018-07-20' ] );
		expect( seek( 'greyfox 2018', data ) ).toMatchObject( { closest: false, read: [] } );
		expect( keys( 'del fest 2024' )[ 0 ] ).toBe( 'lma:eng2024-05-23' );
		expect( keys( 'delfest 2024' ) ).toEqual( [ 'lma:eng2024-05-23' ] );
	} );

	it( 'reads a word nothing begins with as the nearest known word, and says so', () => {
		const got = seek( 'tellurde 2019', data );
		expect( got.rows.map( ( r ) => r.key ) ).toEqual( [ 'lma:sbb2019-06-22' ] );
		expect( got ).toMatchObject( { closest: false, read: [ [ 'tellurde', 'telluride' ] ] } );
		// Half typed and mistyped; two letters swapped; and never a number, nor a short word.
		expect( seek( 'telurid', data ).read ).toEqual( [ [ 'telurid', 'telluride' ] ] );
		expect( seek( 'smielfest', data ).rows ).toHaveLength( 1 );
		const vocab = new Map( [ [ '2019', 3 ], [ 'bush', 2 ], [ 'telluride', 1 ] ] );
		expect( nearest( '2018', vocab ) ).toEqual( [] );
		expect( nearest( 'bsh', vocab ) ).toEqual( [] );
		expect( nearest( 'busch', vocab ) ).toEqual( [ 'bush' ] );
		expect( nearest( 'bsuh', vocab ) ).toEqual( [ 'bush' ] );
		expect( nearest( 'xelluride', vocab ) ).toEqual( [] );
		// A word that is the beginning of a known one is left as typed.
		expect( seek( 'tellur 2019', data ).read ).toEqual( [] );
	} );

	it( 'answers with what has the most of the words where nothing has them all, each saying what it lacks', () => {
		const got = seek( 'telluride 2031', data );
		expect( got.closest ).toBe( true );
		expect( got.rows ).toMatchObject( [ { key: 'lma:sbb2019-06-22', miss: [ '2031' ] } ] );
		// Two of three beat one of three, whichever the one.
		expect( seek( 'grey fox 2031', data ).rows.map( ( r ) => [ r.key, r.miss ] ) ).toEqual( [ [ 'lma:bs2018-07-20', [ '2031' ] ] ] );
		// And everything typed is never "or": where something has every word, nothing with fewer is listed.
		const all = seek( 'bush 2019', data );
		expect( all.closest ).toBe( false );
		expect( all.rows.every( ( r ) => ! r.miss ) ).toBe( true );
		expect( all.rows.map( ( r ) => r.key ) ).toEqual( [ 'lma:sbb2019-06-22' ] );
		expect( seek( 'zzzz qqqq', data ) ).toMatchObject( { rows: [], total: 0 } );
	} );

	it( 'puts a word typed whole over one only begun, and says how many answer beyond those listed', () => {
		// "del fest 2024": DelFest's own song before New Delhi at another fest, though that tape is the newer.
		expect( keys( 'del fest 2024' ) ).toEqual( [ 'lma:eng2024-05-23', 'archive.org/eng2024-05-23#Del and Dawg',
			'archive.org/SGP2024-09-06#New Delhi Freight Train' ] );
		// One song on two nights: the newer night first.
		expect( keys( 'dust baggie' ) ).toEqual( [ 'archive.org/SGP2024-09-06#Dust in a Baggie', 'archive.org/bs2018-07-20#Dust in a Baggie' ] );
		const got = seek( 'sam', data, 1 );
		expect( got.rows.map( ( r ) => r.title ) ).toEqual( [ 'Sam Bush' ] );
		expect( got.total ).toBeGreaterThan( 1 );
	} );
} );

/*
 * The two boxes on the graph's front page ask here, and are told what the bar's own box would say (Justin,
 * #connectome, 28 Dec 2026, 12:57Z: "'sam bush telluride' still not working for me").
 */
describe( 'the graph asks', () => {
	afterEach( () => vi.unstubAllGlobals() );

	it( 'with words to look for, or with none yet; any other word is not an ask', () => {
		expect( seekAsked( { connectome: true, seek: 'sam bush telluride', id: 3 } ) ).toEqual( { typed: 'sam bush telluride', id: 3 } );
		expect( seekAsked( { connectome: true, seek: '', id: 1 } ) ).toEqual( { typed: '', id: 1 } );
		expect( seekAsked( { seek: 'x', id: 1 } ) ).toBe( null );
		expect( seekAsked( { connectome: true, play: 'QmX' } ) ).toBe( null );
		expect( seekAsked( null ) ).toBe( null );
	} );

	it( 'and hears what the bar would answer, by the same ask\'s number; the files are read once, and again only if they did not come', async () => {
		let up = false;
		const asked = vi.fn( async ( url ) => ( { ok: up, json: async () => ( /songs-index/.test( url ) ? index : graph ) } ) );
		vi.stubGlobal( 'fetch', asked );
		expect( ( await answerGraph( { typed: 'terrapin sheaffer', id: 1 } ) ).rows ).toEqual( [] );
		up = true;
		const heard = await answerGraph( { typed: 'terrapin sheaffer', id: 2 } );
		expect( heard ).toEqual( { rabbithole: 'found', id: 2, typed: 'terrapin sheaffer', ...seek( 'terrapin sheaffer', { graph, index } ) } );
		expect( heard.rows[ 0 ] ).toMatchObject( { kind: 'song', title: 'Terrapin Station', by: 'Todd Sheaffer' } );
		const reads = asked.mock.calls.length;
		await answerGraph( { typed: 'loser', id: 3 } );
		expect( asked.mock.calls.length ).toBe( reads );
	} );
} );
