/**
 * Who is listening, and to what (Justin, #connectome, 29 Dec 2026, 01:12Z): what the relay says is named only by our
 * own files, and counted all the same where they don't know it.
 */
import { describe, it, expect } from 'vitest';
import { cameBy, headline, heardSaid, hereSaid, lookSays, named, digsOn, whoIs, alongSays } from '../src/here.js';

const graph = {
	people: [ [ 'Jake Stargel' ] ],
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
		expect( named( { cid: 'archive.org/tm2024-01-12/t01', song: 'King of the Hill' }, files ) ).toEqual( { song: true,
			title: '01. King of the Hill*', line: 'The Travelin\' McCourys · 2024-01-12 · The Grey Eagle, Asheville, NC', graph: '?m=lma%3Atm2024-01-12' } );
		expect( named( { cid: 'archive.org/solo2010/t02', song: 'Terrapin Station' }, files ) ).toEqual( { song: true,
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

// Justin, #connectome, 29 Dec 2026, 03:59Z: whoever else is hearing what a bacon graph draws goes round it there; 31 Dec,
// 20:11Z: a name pressed there shows their dig, and those in the reader's own are one small mote
describe( 'what the graphs are told of the others', () => {
	const dig = ( id, cid, song, n, who = [], more = {} ) => ( { id, cid, song, n, rest: 0, who: who.map( ( name ) => ( { name, on: 1 } ) ), along: id, ...more } );
	const answer = ( more = {} ) => hereSaid( { listening: 9, dig: 'achart00', digs: [ dig( 'dshared0', 'QmAugust', 'BUY MY THING', 3, [ 'Skyler Golden', 'Rowan' ], { together: true, along: 'askyler0' } ),
		dig( 'aalone00', 'QmAugust', 'August', 1 ), dig( 'afibonac', 'archive.org/tm2024-01-12/t01', 'King of the Hill', 1, [ 'Fibonacci' ] ),
		dig( 'anine000', 'archive.org/tm2024-01-12/t09', 'BUY MY THING', 1 ), dig( 'apaused0', 'QmVid', '', 0, [ 'Jake' ], { rest: 1 } ), dig( 'achart00', 'QmChart', 'Cork Board', 1 ) ],
	now: [ { cid: 'QmAugust', n: 4, who: [ { name: 'Skyler Golden', on: 1 } ] }, { cid: 'archive.org/tm2024-01-12/t01', n: 1, who: [ { name: 'Fibonacci' } ] } ], ...more } );
	const others = ( ...how ) => heardSaid( ...how ).now.flatMap( ( r ) => r.digs.map( ( d ) => [ d.id, d.n, d.yours ] ) );

	it( 'is each song somebody else is on, in which digs, by which names, and never this listener or anybody paused', () => {
		expect( heardSaid( answer(), true, files ) ).toEqual( { rabbithole: 'heard', now: [
			{ cid: 'QmAugust', song: null, night: null, n: 4, who: [ 'Skyler Golden' ], digs: [ { id: 'dshared0', n: 3, who: [ 'Skyler Golden' ], yours: null }, { id: 'aalone00', n: 1, who: [], yours: null } ] },
			{ cid: 'archive.org/tm2024-01-12/t01', song: '01. King of the Hill*', night: 'lma:tm2024-01-12', n: 1, who: [ 'Fibonacci' ], digs: [ { id: 'afibonac', n: 1, who: [ 'Fibonacci' ], yours: null } ] },
			{ cid: 'archive.org/tm2024-01-12/t09', song: null, night: 'lma:tm2024-01-12', n: 1, who: [], digs: [ { id: 'anine000', n: 1, who: [], yours: null } ] } ] } );
	} );

	it( 'says which dig is this listener\'s own: together, along with somebody, or somebody along with them', () => {
		expect( others( answer( { dig: 'dshared0' } ), true )[ 0 ] ).toEqual( [ 'dshared0', 2, 'together' ] );
		expect( others( answer( { dig: 'afibonac' } ), true ).map( ( d ) => d[ 0 ] ) ).not.toContain( 'afibonac' );            // alone in it: nobody to draw
		// along with somebody, and not counted: nobody in it is this listener
		expect( others( answer( { dig: null } ), false, {}, 'afibonac' )[ 2 ] ).toEqual( [ 'afibonac', 1, 'along' ] );
		expect( others( answer( { dig: null } ), false, {}, 'askyler0' )[ 0 ] ).toEqual( [ 'dshared0', 3, 'together' ] );
	} );

	it( 'does not take this listener for another while the relay has yet to hear that they paused, or has', () => {
		const mine = ( n, rest ) => others( hereSaid( { listening: 1, now: [], dig: 'amine000', digs: [ { ...dig( 'amine000', 'QmAugust', 'August', n ), rest } ] } ), false );
		expect( [ mine( 1, 0 ), mine( 0, 1 ), mine( 3, 0 ), mine( 2, 1 ) ] ).toEqual( [ [], [], [ [ 'amine000', 2, 'along' ] ], [ [ 'amine000', 2, 'along' ] ] ] );
	} );

	it( 'is nobody where the relay has not said, and names no song of a tape before the files are read', () => {
		expect( heardSaid( null, false ) ).toEqual( { rabbithole: 'heard', now: [] } );
		expect( heardSaid( answer(), true ).now.map( ( r ) => [ r.song, r.night ] ) ).toEqual( [ [ null, null ], [ null, null ], [ null, null ] ] );
	} );
} );

describe( 'the list', () => {
	const dig = ( id, cid, song, n, more = {} ) => ( { id, cid, song, n, who: [], along: id, by: null, together: false, next: [], ...more } );
	const answer = { listening: 8, going: 5, now: [], dig: 'amine000', digs: [ dig( 'amine000', 'QmAugust', 'August', 1 ),
		dig( 'dsharing', 'archive.org/tm2024-01-12/t02', 'Southbound', 4, { along: 'askyler0', by: 'Sky', together: true, who: [ { name: 'Sky', on: 1 }, { name: 'Harry', on: 2 } ],
			next: [ { cid: 'archive.org/tm2024-01-12/t01', song: 'King of the Hill' }, { cid: 'archive.org/tm2024-01-12/t09', song: 'BUY MY THING' }, { cid: 'QmNobody', song: 'BUY MY THING' }, { cid: 'QmAugust' } ] } ),
		dig( 'anobody0', 'QmNobody', 'BUY MY THING', 2 ), dig( 'avideo00', 'QmVid', '', 1 ) ] };
	const said = hereSaid( answer );

	it( 'has others\' digs first, then yours where it is only you, and counts what it can\'t name', () => {
		const { rows, more } = digsOn( said, files );
		expect( rows.map( ( r ) => [ r.title, r.who, r.along ] ) ).toEqual( [ [ 'Southbound', '4 people', 'askyler0' ], [ 'Red Haired Boy - Gorlitzer Park 2024', '1 person', 'avideo00' ], [ 'August', 'you', null ] ] );
		expect( more ).toBe( 2 );
		expect( JSON.stringify( rows ) ).not.toContain( 'BUY MY THING' );
		// Two who are on one song by themselves are two digs.
		expect( digsOn( hereSaid( { ...answer, digs: [ dig( 'aone0000', 'QmAugust', 'August', 1 ), dig( 'atwo0000', 'QmAugust', 'August', 1 ) ] } ), files ).rows ).toHaveLength( 2 );
	} );

	it( 'has who is in a dig, on how many devices, how many more, and the songs after this one our files know', () => {
		const [ r ] = digsOn( said, files ).rows;
		expect( [ r.folk, r.others, r.together, r.by ] ).toEqual( [ [ { name: 'Sky', on: 1 }, { name: 'Harry', on: 2 } ], 1, true, 'Sky' ] );
		expect( r.next ).toEqual( [ '01. King of the Hill*', 'August' ] );
	} );

	it( 'keeps a dig you are in with others where the relay had it, and offers no digging along with that', () => {
		const mine = digsOn( hereSaid( { ...answer, dig: 'dsharing' } ), files ).rows;
		expect( mine.map( ( r ) => [ r.who, r.others, r.along ] ) ).toEqual( [ [ '1 person', 1, 'amine000' ], [ 'you + 3', 0, null ], [ '1 person', 1, 'avideo00' ] ] );
		expect( digsOn( said, files, 'askyler0' ).rows[ 0 ].along ).toBeNull();          // along with it, and not counted
	} );

	// Justin, #connectome, 30 Dec 2026, 02:56Z: "Why paused digs not listed? Why don't we just list them as paused? Why only see what's next?"
	it( 'lists a paused dig, last and saying so, with how many are in it whether they listen or not', () => {
		const paused = { ...answer, resting: 2, digs: [ dig( 'apaused0', 'QmAugust', 'August', 0, { rest: 1 } ), dig( 'dsharing', 'QmAugust', 'August', 2, { rest: 1 } ), dig( 'amine000', 'QmVid', '', 0, { rest: 1 } ) ] };
		const read = hereSaid( paused ), { rows, more } = digsOn( read, files );
		expect( rows.map( ( r ) => [ r.id, r.who, r.paused, r.along ] ) ).toEqual( [ [ 'dsharing', '3 people', false, 'dsharing' ], [ 'apaused0', '1 person', true, 'apaused0' ], [ 'amine000', 'you', true, null ] ] );
		expect( [ read.going, read.resting, more ] ).toEqual( [ 5, 2, 6 ] );                       // eight are listening: two of them in these
	} );

	it( 'says how a dig came to its song, by who was followed, and nothing our files don\'t know', () => {
		const came = ( cid, mark = null, song = null ) => cameBy( { cid, song, mark }, files );
		expect( [ came( 'QmAugust', { name: 'Jake Stargel', why: 'quest' } ), came( 'QmAugust', { name: 'Jake Stargel', why: 'warp' } ), came( 'QmAugust', { name: 'BUY MY THING', why: 'BUY' } ),
			came( 'QmNobody', null, 'BUY MY THING' ), came( 'archive.org/tm2024-01-12/t09', null, 'BUY MY THING' ), cameBy( null, files ) ] ).toEqual( [
			'from August by way of Jake Stargel', 'from August, warped to Jake Stargel', 'after August', '', '', '' ] );
		const [ r ] = digsOn( hereSaid( { ...answer, digs: [ dig( 'aone0000', 'QmVid', '', 1, { songs: 7, came: { cid: 'QmAugust', song: 'x', mark: { name: 'Jake Stargel' } } } ) ] } ), files ).rows;
		expect( [ r.came, r.songs, r.key ] ).toEqual( [ 'from August by way of Jake Stargel', 7, 'aone0000' ] );
	} );

	it( 'says whose a rabbithole is that is looked at, who stands in it, and whom they chase', () => {
		const row = { by: 'Sky', who: '3 people', all: 3, together: true, paused: true };
		expect( lookSays( row, null, 'Jake Stargel' ) ).toEqual( { title: 'Sky’s rabbithole', here: 'they are here', line: '3 people digging together · paused · chasing Jake Stargel' } );
		expect( lookSays( { ...row, by: null, who: '1 person', all: 1, together: false, paused: false } ) ).toEqual( { title: 'Somebody’s rabbithole', here: 'somebody is here', line: '1 person' } );
		expect( lookSays( row, null, null, false, 'Barely Crooked Badger' ) ).toEqual( { title: 'Barely Crooked Badger', here: 'they are here', line: 'Sky’s rabbithole · 3 people digging together' } );
		expect( lookSays( null, 'Sky' ) ).toEqual( { title: 'Sky’s rabbithole', here: 'Sky is here', line: '' } );
	} );

	it( 'takes only an answer that is one', () => {
		for ( const bad of [ null, 'x', {}, { listening: -1, now: [] }, { listening: 1 } ] ) {
			expect( hereSaid( bad ) ).toBeNull();
		}
		expect( hereSaid( { listening: 2, now: [ null, { cid: 7, n: 1 }, { cid: 'a', n: 0 }, { cid: 'b', song: 4, n: 2, who: [ 7, { name: 5 }, { name: 'Sky', on: 'x' } ] } ], dig: 'x', along: 'two', going: -1,
			digs: [ null, { cid: 'a', n: 1 }, { id: 'NO/WAY', cid: 'a', n: 1 }, { id: 'aone0000', cid: 'a', n: 1, who: 7, along: 'NO/WAY', by: 4, together: 'yes', next: [ 7, { cid: 5 } ] } ] } ) )
			.toEqual( { hears: null, listening: 2, going: 1, resting: 0, now: [ { cid: 'b', song: null, n: 2, who: [ { name: 'Sky', on: 1 } ] } ], dig: null, along: 0, call: null,
				digs: [ { id: 'aone0000', name: null, cid: 'a', song: null, n: 1, rest: 0, who: [], along: null, by: null, together: false, songs: 0, came: null, next: [] } ] } );
		expect( digsOn( null, files ) ).toEqual( { rows: [], more: 0 } );
		// what a rabbithole is called is three words, or nothing
		const called = ( name ) => hereSaid( { listening: 1, now: [], call: name, digs: [ dig( 'aone0000', 'QmAugust', 'August', 1, { name } ) ] } );
		const named = called( 'Barely Crooked Badger' );
		expect( [ named.call, digsOn( named, files ).rows[ 0 ].name ] ).toEqual( [ 'Barely Crooked Badger', 'Barely Crooked Badger' ] );
		for ( const bad of [ 'BUY MY THING', 'Two Words', 'Barely Crooked <b>', 'Barely  Crooked Badger', 7, '' ] ) {
			expect( [ called( bad ).call, called( bad ).digs[ 0 ].name ], bad ).toEqual( [ null, null ] );
		}
		const hears = ( h ) => hereSaid( { listening: 1, now: [], hears: h } ).hears;
		expect( [ hears( undefined ), hears( { n: 'x' } ) ] ).toEqual( [ null, null ] );
		expect( hears( { n: 2, who: [ { name: 'Sky' }, 7 ], digs: [ 'aone0000', 'NO/WAY' ], meets: [ { id: 'aone0000', who: [] }, { id: 7 }, null ] } ) )
			.toEqual( { n: 2, who: [ { name: 'Sky', on: 1 } ], digs: [ 'aone0000' ], meets: [ { id: 'aone0000', who: [] } ] } );
	} );

	it( 'says how it stands with whoever you are along with, named or not', () => {
		const along = { name: 'Sky' }, someone = { name: null };
		expect( [ { along, is: 'coming' }, { along, is: 'with' }, { along: someone, is: 'with' }, { along, is: 'with', paused: true }, { along: someone, is: 'held' }, { along, is: 'lost' },
			{ parted: { name: 'Sky', how: 'gone' } }, { parted: { name: null, how: 'gone' } }, { parted: { name: 'Sky', how: 'left' } }, {} ].map( alongSays ) ).toEqual( [
			'Catching up with Sky…', 'Digging along with Sky', 'Digging along', 'Sky has it paused: it goes on here when they press play', 'Paused. Press play and you catch up',
			'Sky is on something the bacon graphs don’t know: you’re with them again at the next song', 'Sky stopped listening: you’re on your own way again',
			'They stopped listening: you’re on your own way again', 'You’re on your own way again', '' ] );
	} );

	it( 'says how many, and whether you are one', () => {
		expect( [ headline( 0, false ), headline( 1, true ), headline( 1, false, 1 ), headline( 4, true, 3 ), headline( 0, false, 0, 1 ), headline( 2, false, 2, 3 ) ] ).toEqual( [ 'Nobody is listening just now',
			'Just you listening, right now', '1 dig going, 1 person listening', '3 digs going, 4 people listening, you among them', 'Nobody is listening just now; 1 dig paused', '2 digs going, 2 people listening; 3 digs paused' ] );
		expect( [ whoIs( 1 ), whoIs( 2 ), whoIs( 1, true ), whoIs( 3, true ) ] ).toEqual( [ '1 person', '2 people', 'you', 'you + 2' ] );
	} );
} );
