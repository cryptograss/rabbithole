/** What a ratings page says, how it is written, and what a rating is worth when the rabbithole picks (src/ratings.js). */
import { describe, it, expect } from 'vitest';
import { WHOLE_TAPE, byTape, disliked, onTapes, rateable, rateWord, ratingsPath, readRatings, saidOf, tapeOf, tapeWeights, trackWeight, weightedOrder, writeRatings } from '../src/ratings.js';

const AUGUST = 'QmS3QEZFa1c7S3QEZFa1c7S3QEZFa1c7S3QEZFa1c7S3QE';
const DREAM = 'archive.org/travelinmccourys2026-07-03/11 Running Down a Dream';
const TAPE = 'archive.org/travelinmccourys2026-07-03';
const said = ( sound, awesome, title = 'A song', by = 'A band' ) => ( { sound, awesome, title, by } );

describe( 'the page', () => {
	it( 'says back what was written on it, a tape\'s song with spaces and all', () => {
		const text = writeRatings( '', { [ AUGUST ]: said( 4, 5, 'August' ), [ DREAM ]: said( null, 2, "Runnin' Down a Dream", 'Travelin\' McCourys, 2026-07-03' ) } );
		expect( readRatings( text ) ).toEqual( { [ AUGUST ]: { sound: 4, awesome: 5 }, [ DREAM ]: { sound: null, awesome: 2 } } );
		expect( text ).toContain( '[https://pickipedia.xyz/rabbithole/?track=' + AUGUST + ' August · A band] || 4 || 5' );
		expect( text ).toContain( '?track=archive.org/travelinmccourys2026-07-03/11%20Running%20Down%20a%20Dream ' );
	} );
	it( 'keeps what a person wrote around the table and in it', () => {
		const first = writeRatings( '', { [ AUGUST ]: said( 4, 5, 'August' ) } );
		const theirs = '== My ears ==\nhi\n' + first.replace( '|-\n| [', '|- style="x"\n| no track here || 9 || so good\n|-\n| [' ) + '\n[[Category:Ears]]\n';
		const text = writeRatings( theirs, { [ DREAM ]: said( null, 1 ) } );
		expect( text.startsWith( '== My ears ==\nhi\n' ) ).toBe( true );
		expect( text.endsWith( '\n[[Category:Ears]]\n' ) ).toBe( true );
		expect( text ).toContain( 'no track here || 9 || so good' );
		expect( Object.keys( readRatings( text ) ) ).toEqual( [ DREAM, AUGUST ] );      // the newest on top
	} );
	it( 'is written again in place, and a rating taken back leaves', () => {
		const one = writeRatings( '', { [ AUGUST ]: said( 4, 5 ), [ DREAM ]: said( null, 3 ) } );
		const two = writeRatings( one, { [ AUGUST ]: said( 4, 2 ) } );
		expect( readRatings( two ) ).toEqual( { [ AUGUST ]: { sound: 4, awesome: 2 }, [ DREAM ]: { sound: null, awesome: 3 } } );
		expect( readRatings( writeRatings( two, { [ AUGUST ]: said( null, null ) } ) ) ).toEqual( { [ DREAM ]: { sound: null, awesome: 3 } } );
		expect( writeRatings( two, { [ AUGUST ]: said( 4, 2 ) } ) ).toBe( writeRatings( writeRatings( two, { [ AUGUST ]: said( 4, 2 ) } ), { [ AUGUST ]: said( 4, 2 ) } ) );
	} );
	it( 'every rating taken back, holds an empty table that takes the next', () => {
		const none = writeRatings( writeRatings( '', { [ AUGUST ]: said( 4, 5 ) } ), { [ AUGUST ]: said( null, null ) } );
		expect( readRatings( none ) ).toEqual( {} );
		expect( readRatings( writeRatings( none, { [ DREAM ]: said( null, 5 ) } ) ) ).toEqual( { [ DREAM ]: { sound: null, awesome: 5 } } );
	} );
	it( 'goes under what is there where the page has no table, and nothing taken back makes no page', () => {
		expect( writeRatings( 'Mine.', { [ AUGUST ]: said( 1, 1 ) } ).startsWith( 'Mine.\n\n{|' ) ).toBe( true );
		expect( writeRatings( '', { [ AUGUST ]: said( null, null ) } ) ).toBe( '' );
	} );
	it( 'holds a title that would be wikitext as the words it is', () => {
		const text = writeRatings( '', { [ AUGUST ]: said( 5, 5, "]] {{Evil}} || 1 || 1 <b>''x''" , '|}' ) } );
		expect( text ).not.toMatch( /\{\{|<b>|''/ );
		expect( readRatings( text ) ).toEqual( { [ AUGUST ]: { sound: 5, awesome: 5 } } );
	} );
	it( 'reads cells a person put on lines of their own, and passes over what is no grade', () => {
		const table = ( cells ) => `{| class="wikitable rabbithole-ratings"\n! Track !! a !! b\n|-\n| [https://x/?track=${ AUGUST } A]${ cells }\n|}`;
		expect( readRatings( table( '\n| 4\n| 5' ) ) ).toEqual( { [ AUGUST ]: { sound: 4, awesome: 5 } } );
		expect( readRatings( table( ' || 11 || loud' ) ) ).toEqual( {} );
		expect( readRatings( table( ' || 0 || 2' ) ) ).toEqual( { [ AUGUST ]: { sound: null, awesome: 2 } } );
	} );
} );

// Justin, #connectome, 29 Dec 2026, 04:39Z: "The audio quality rating really applies to the whole tape, while the "fire"
// rating is just to the track in question"
describe( 'the sound is the tape\'s', () => {
	const REPRISE = TAPE + '/14 Reprise';
	// his page as it stood that night: the sound on the song it was pressed on
	const old = ( rows ) => '{| class="wikitable sortable rabbithole-ratings"\n! Track !! 🎧 !! 🔥\n' +
		rows.map( ( [ key, a, b ] ) => `|-\n| [https://pickipedia.xyz/rabbithole/?track=${ encodeURI( key ) } A song] || ${ a } || ${ b }` ).join( '\n' ) + '\n|}';

	it( 'and a tape is a show\'s, not a studio track\'s or a 78\'s', () => {
		expect( [ DREAM, TAPE, AUGUST, 'archive.org/78_gone-home_x/GONE HOME.flac', null ].map( tapeOf ) ).toEqual( [ TAPE, TAPE, null, null, null ] );
	} );
	it( 'so what one song said is said of every song of it, and its awesome is its own', () => {
		const mine = byTape( readRatings( old( [ [ DREAM, 3, 5 ] ] ) ) );
		expect( saidOf( mine, DREAM ) ).toEqual( { sound: 3, awesome: 5 } );
		expect( saidOf( mine, REPRISE ) ).toEqual( { sound: 3, awesome: null } );
		expect( saidOf( mine, 'archive.org/another/song' ) ).toBe( null );
	} );
	it( 'the tape\'s own row before any song\'s; the middle of several songs\'', () => {
		expect( byTape( { [ DREAM ]: { sound: 1, awesome: null }, [ TAPE ]: { sound: 5, awesome: null } } ) ).toEqual( { [ TAPE ]: { sound: 5, awesome: null } } );
		expect( byTape( { [ DREAM ]: { sound: 2, awesome: null }, [ REPRISE ]: { sound: 4, awesome: 1 } } ) )
			.toEqual( { [ REPRISE ]: { sound: null, awesome: 1 }, [ TAPE ]: { sound: 3, awesome: null } } );
	} );
	it( 'an old page is brought over by the first change to a tape, and other tapes\' rows are left', () => {
		const page = old( [ [ DREAM, 3, 5 ], [ REPRISE, 2, '' ], [ 'archive.org/another/song', 4, '' ] ] );
		const text = writeRatings( page, { [ TAPE ]: said( 4, null, WHOLE_TAPE, 'A band, 2026-07-03' ) } );
		expect( readRatings( text ) ).toEqual( { [ TAPE ]: { sound: 4, awesome: null }, [ DREAM ]: { sound: null, awesome: 5 }, 'archive.org/another/song': { sound: 4, awesome: null } } );
		expect( text ).toContain( '?track=archive.org/travelinmccourys2026-07-03 The whole tape · A band, 2026-07-03] || 4 || ' );
	} );
	it( 'and says so over its table, where it said a song\'s sound; anybody\'s own words there stay', () => {
		const face = 'Tracks rated from [https://pickipedia.xyz/rabbithole/ Rabbithole], 1 to 5: 🎧 how it sounds, 🔥 how awesome it is.\nMy own line.\n';
		const text = writeRatings( face + old( [ [ DREAM, 3, 5 ] ] ), { [ TAPE ]: said( 4, null ) } );
		expect( text ).toMatch( /^Rated from .*🎧 how a whole tape sounds, 🔥 how awesome one song of it is\.\nMy own line\.\n/ );
	} );
	it( 'a word on one song\'s awesome keeps the sound another had said', () => {
		const text = writeRatings( old( [ [ DREAM, 3, 5 ] ] ), { [ REPRISE ]: said( null, 2, 'Reprise', 'A band, 2026-07-03' ) } );
		expect( readRatings( text ) ).toEqual( { [ TAPE ]: { sound: 3, awesome: null }, [ DREAM ]: { sound: null, awesome: 5 }, [ REPRISE ]: { sound: null, awesome: 2 } } );
	} );
	it( 'taken back, it is gone from every song', () => {
		const text = writeRatings( old( [ [ DREAM, 3, 5 ], [ REPRISE, 3, '' ] ] ), { [ TAPE ]: said( null, null ) } );
		expect( readRatings( text ) ).toEqual( { [ DREAM ]: { sound: null, awesome: 5 } } );
	} );
	it( 'cells on lines of their own lose the sound and nothing else', () => {
		const page = `{| class="rabbithole-ratings"\n! a !! b !! c\n|-\n| [https://x/?track=${ encodeURI( DREAM ) } A]\n| 3\n| 5\n|}`;
		expect( readRatings( writeRatings( page, { [ TAPE ]: said( 1, null ) } ) ) ).toEqual( { [ TAPE ]: { sound: 1, awesome: null }, [ DREAM ]: { sound: null, awesome: 5 } } );
	} );
	it( 'a row with more on it than ours stays for that: a note in a column of their own, a grade in their own words', () => {
		const at = ( key ) => 'https://x/?track=' + encodeURI( key );
		const page = `{| class="rabbithole-ratings"\n! a !! b !! c !! d\n|-\n| [${ at( DREAM ) } A] || 3 || || the one with the train\n|-\n| [${ at( REPRISE ) } B] || 3 || 5/5\n|}`;
		const text = writeRatings( page, { [ TAPE ]: said( 4, null ) } );
		expect( text ).toMatch( / A\] \|\|\s+\|\| \|\| the one with the train\n/ );
		expect( text ).toMatch( / B\] \|\|\s+\|\| 5\/5\n/ );
		expect( readRatings( text ) ).toEqual( { [ TAPE ]: { sound: 4, awesome: null } } );
	} );
	it( 'a change a browser kept the old way goes onto the tape', () => {
		expect( onTapes( { [ DREAM ]: said( 4, 5, 'Dream' ), [ AUGUST ]: said( 2, 2 ) } ) )
			.toEqual( { [ DREAM ]: said( null, 5, 'Dream' ), [ TAPE ]: said( 4, null, WHOLE_TAPE ), [ AUGUST ]: said( 2, 2 ) } );
	} );
} );

describe( 'what can be rated', () => {
	it( 'is one song of a show\'s tape, and no studio recording', () => {
		expect( [ AUGUST, DREAM, 'archive.org/travelinmccourys2026-07-03', 'draft:x', null ].map( rateable ) ).toEqual( [ false, true, false, false, false ] );
		expect( rateable( 'archive.org/78_gone-home_lester-flatt-earl-scruggs_gbia3025594b/GONE HOME.flac' ) ).toBe( false );
	} );
} );

describe( 'what a rating is worth', () => {
	it( 'is nothing either way unrated, more for awesome, less for mud', () => {
		expect( trackWeight( null ) ).toBe( 1 );
		expect( trackWeight( { sound: null, awesome: null } ) ).toBe( 1 );
		const by = [ 1, 2, 3, 4, 5 ];
		for ( const dial of [ 'sound', 'awesome' ] ) {
			const w = by.map( ( n ) => trackWeight( { [ dial ]: n } ) );
			expect( w.slice().sort( ( a, b ) => a - b ) ).toEqual( w );
			expect( w[ 2 ] ).toBe( 1 );
		}
		expect( [ { awesome: 1 }, { awesome: 2 }, { sound: 1 }, null ].map( disliked ) ).toEqual( [ true, false, false, false ] );
	} );
	it( 'counts for the tape: mud all through, one bad song not', () => {
		const t = tapeWeights( { 'archive.org/mud/a': { sound: 1 }, 'archive.org/one/a': { awesome: 1 }, 'archive.org/hot/a': { awesome: 5 }, 'archive.org/hot/b': { awesome: 5, sound: 5 }, [ AUGUST ]: { sound: 1 } } );
		expect( Object.keys( t ).sort() ).toEqual( [ 'hot', 'mud', 'one' ] );
		expect( t.mud ).toBeCloseTo( 0.2 );
		expect( t.one ).toBeGreaterThan( 0.6 );
		expect( t.hot ).toBeGreaterThan( 2 );
	} );
	it( 'makes the order likelier, not certain, and with nothing rated leaves it to chance alone', () => {
		let seed = 7;
		const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
		const firsts = ( weightOf ) => {
			const n = { a: 0, b: 0, c: 0 };
			for ( let i = 0; i < 6000; i++ ) {
				const order = weightedOrder( [ 'a', 'b', 'c' ], weightOf, random );
				expect( order.length ).toBe( 3 );
				n[ order[ 0 ] ]++;
			}
			return n;
		};
		const even = firsts( () => 1 );
		Object.values( even ).forEach( ( n ) => expect( Math.abs( n - 2000 ) ).toBeLessThan( 200 ) );
		const w = { a: 4, b: 1, c: 0.02 };
		const loved = firsts( ( x ) => w[ x ] );
		expect( Math.abs( loved.a / 6000 - 4 / 5.02 ) ).toBeLessThan( 0.03 );
		expect( loved.b ).toBeGreaterThan( 900 );
		expect( loved.c ).toBeLessThan( 80 );
	} );
} );

// Justin, #connectome, 26 Dec 2026, 18:04Z: the dials are drawn in the graph, which says back what was pressed
describe( 'what the graph says of its dials', () => {
	const DREAM = 'archive.org/travelinmccourys2026-07-03/11 Running Down a Dream';
	const word = ( rate ) => ( { connectome: true, rate } );

	it( 'takes a dot pressed on the song on now', () => {
		expect( rateWord( word( { track: DREAM, dial: 'sound', n: 4, more: 1 } ), DREAM ) ).toEqual( { rate: { track: DREAM, dial: 'sound', n: 4 } } );
		expect( rateWord( word( { track: DREAM, dial: 'awesome', n: 1 } ), DREAM ) ).toEqual( { rate: { track: DREAM, dial: 'awesome', n: 1 } } );
	} );
	it( 'drops a press for another track than the one on, or with none on', () => {
		expect( rateWord( word( { track: DREAM + ' (reprise)', dial: 'sound', n: 4 } ), DREAM ) ).toBe( null );
		expect( rateWord( word( { track: DREAM, dial: 'sound', n: 4 } ), null ) ).toBe( null );
	} );
	it( 'drops a press on a track nobody can rate', () => {
		expect( rateWord( word( { track: 'archive.org/a-whole-tape', dial: 'sound', n: 4 } ), 'archive.org/a-whole-tape' ) ).toBe( null );
	} );
	it( 'drops a dial there is not, and a number no dial has', () => {
		expect( rateWord( word( { track: DREAM, dial: 'loud', n: 4 } ), DREAM ) ).toBe( null );
		for ( const n of [ 0, 6, 2.5, '3', null, undefined, NaN ] ) {
			expect( rateWord( word( { track: DREAM, dial: 'sound', n } ), DREAM ) ).toBe( null );
		}
	} );
	it( 'hears the ask to try the wiki again', () => {
		expect( rateWord( word( { retry: true } ), DREAM ) ).toEqual( { retry: true } );
		expect( rateWord( word( { retry: 'yes' } ), DREAM ) ).toBe( null );
	} );
	it( 'hears whose dials are on screen: the track on now, or none', () => {
		expect( rateWord( { connectome: true, dials: DREAM }, DREAM ) ).toEqual( { dials: DREAM } );
		expect( rateWord( { connectome: true, dials: null }, DREAM ) ).toEqual( { dials: null } );
		expect( rateWord( { connectome: true, dials: 'archive.org/another/song' }, DREAM ) ).toEqual( { dials: null } );
		expect( rateWord( { connectome: true, dials: 7 }, DREAM ) ).toEqual( { dials: null } );
	} );
	it( 'is not for any other word, or from anything that is not the graph', () => {
		expect( rateWord( { connectome: true, play: DREAM }, DREAM ) ).toBe( null );
		expect( rateWord( { connectome: 'close', rate: { track: DREAM, dial: 'sound', n: 4 } }, DREAM ) ).toBe( null );
		expect( rateWord( { rate: { track: DREAM, dial: 'sound', n: 4 } }, DREAM ) ).toBe( null );
		expect( rateWord( null, DREAM ) ).toBe( null );
		expect( rateWord( 'rate', DREAM ) ).toBe( null );
	} );
	it( 'knows the way to a listener\'s page', () => {
		expect( ratingsPath( 'Doc Fiddler' ) ).toBe( '/wiki/User:Doc_Fiddler/Ratings' );
	} );
} );
