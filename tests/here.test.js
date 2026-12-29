/**
 * Who is listening, and to what (Justin, #connectome, 29 Dec 2026, 01:12Z): what the relay says is named only by our
 * own files, and counted all the same where they don't know it.
 */
import { describe, it, expect } from 'vitest';
import { headline, hereSaid, named, onNow, whoIs } from '../src/here.js';

const graph = {
	music: [
		[ 'lma:tm2024-01-12', 'show', 'The Travelin\' McCourys', '2024-01-12', 'The Travelin\' McCourys Live at The Grey Eagle on 2024-01-12', 2, '', '', '', [ '', 'The Grey Eagle', 'Asheville, NC' ] ],
		[ 'discogs:1', 'record', 'Justin Holmes', '2024', 'Vowel Sounds', 3 ],
		[ 'video:QmVid', 'show', '', 'block 1', 'Red Haired Boy - Gorlitzer Park 2024', 1, '', '', '', [ 'x', 'Gorlitzer Park', '' ] ],
		[ '78:78_flowers', 'record', 'The Foggy Mountain Boys', '', 'GIVE ME FLOWERS', 1 ],
	],
	songcast: { QmAugust: { song: 'August', on: [ 1 ] } },
};
const index = { tapes: [
	[ 'tm2024-01-12', 2, [ '01. King of the Hill*', 'Southbound', '????' ] ],
	[ 'solo2010', 1, [ 'Terrapin Station' ], 'Grahame Lesh', '2010-05-01', 'Ashkenaz', 'Berkeley, CA', [ 'Grahame Lesh' ] ],
] };
const files = { graph, index, charted: [ { cid: 'QmChart', title: 'Cork Board', album: 'Vowel Sounds' } ] };

describe( 'a song somebody is on', () => {
	it( 'is named by the graph, the songs\' index or the wiki\'s list, with where it is from and its graph', () => {
		expect( named( { cid: 'QmAugust', song: 'x' }, files ) ).toEqual( { title: 'August', line: 'Justin Holmes · Vowel Sounds', graph: '?cut=QmAugust' } );
		expect( named( { cid: 'archive.org/tm2024-01-12/t01', song: 'King of the Hill' }, files ) ).toEqual( {
			title: '01. King of the Hill*', line: 'The Travelin\' McCourys · 2024-01-12 · The Grey Eagle, Asheville, NC', graph: '?m=lma%3Atm2024-01-12' } );
		expect( named( { cid: 'archive.org/solo2010/t02', song: 'Terrapin Station' }, files ) ).toEqual( {
			title: 'Terrapin Station', line: 'Grahame Lesh · 2010-05-01 · Ashkenaz, Berkeley, CA', graph: null } );
		expect( named( { cid: 'QmVid', song: null }, files ) ).toEqual( { title: 'Red Haired Boy - Gorlitzer Park 2024', line: 'Gorlitzer Park', graph: '?m=video%3AQmVid' } );
		expect( named( { cid: 'archive.org/78_flowers/a', song: 'x' }, files ).title ).toBe( 'GIVE ME FLOWERS' );
		expect( named( { cid: 'QmChart', song: 'x' }, files ) ).toEqual( { title: 'Cork Board', line: 'Vowel Sounds', graph: null } );
	} );

	it( 'is its show where the tape has no song by the name said, and nothing at all where no file knows it', () => {
		expect( named( { cid: 'archive.org/tm2024-01-12/t01', song: 'BUY MY THING' }, files ) ).toEqual( {
			title: 'The Travelin\' McCourys Live at The Grey Eagle on 2024-01-12', line: 'a song of this show', graph: '?m=lma%3Atm2024-01-12' } );
		expect( named( { cid: 'archive.org/solo2010/t9', song: null }, files ).title ).toBe( 'Grahame Lesh Live at Ashkenaz on 2010-05-01' );
		for ( const cid of [ 'archive.org/somebody-elses', 'QmNobody', 'podcast/Anything I Like', 'constructor' ] ) {
			expect( named( { cid, song: 'BUY MY THING' }, files ), cid ).toBeNull();
		}
		expect( named( { cid: 'QmAugust', song: 'August' }, {} ) ).toBeNull();
	} );
} );

describe( 'the list', () => {
	const said = hereSaid( { listening: 7, now: [ { cid: 'QmAugust', song: 'August', n: 1 }, { cid: 'archive.org/tm2024-01-12/t02', song: 'Southbound', n: 3 },
		{ cid: 'QmNobody', song: 'BUY MY THING', n: 2 }, { cid: 'QmVid', song: '', n: 1 } ] } );

	it( 'has others\' songs first, then the one only you are on, and counts what it can\'t name', () => {
		const { rows, more } = onNow( said, 'QmAugust', files );
		expect( rows.map( ( r ) => [ r.title, r.who ] ) ).toEqual( [ [ 'Southbound', '3 people' ], [ 'Red Haired Boy - Gorlitzer Park 2024', '1 person' ], [ 'August', 'you' ] ] );
		expect( more ).toBe( 2 );
		expect( JSON.stringify( rows ) ).not.toContain( 'BUY MY THING' );
		// A song you are on with others stays where the relay had it.
		expect( onNow( said, 'archive.org/tm2024-01-12/t02', files ).rows.map( ( r ) => r.who ) ).toEqual( [ '1 person', 'you + 2', '1 person' ] );
	} );

	it( 'takes only an answer that is one', () => {
		for ( const bad of [ null, 'x', {}, { listening: -1, now: [] }, { listening: 1 } ] ) {
			expect( hereSaid( bad ) ).toBeNull();
		}
		expect( hereSaid( { listening: 2, now: [ null, { cid: 7, n: 1 }, { cid: 'a', n: 0 }, { cid: 'b', song: 4, n: 2 } ] } ) )
			.toEqual( { listening: 2, now: [ { cid: 'b', song: null, n: 2 } ] } );
		expect( onNow( null, null, files ) ).toEqual( { rows: [], more: 0 } );
	} );

	it( 'says how many, and whether you are one', () => {
		expect( [ headline( 0, false ), headline( 1, true ), headline( 1, false ), headline( 4, true ) ] ).toEqual( [ 'Nobody is listening just now',
			'Just you listening, right now', '1 person listening right now', '4 people listening right now, you among them' ] );
		expect( [ whoIs( 1 ), whoIs( 2 ), whoIs( 1, true ), whoIs( 3, true ) ] ).toEqual( [ '1 person', '2 people', 'you', 'you + 2' ] );
	} );
} );
