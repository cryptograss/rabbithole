/** What the diggers say to each other, read as it comes down the line (src/talk.js), and the words round it. */
import { describe, it, expect } from 'vitest';
import { enterDoes, folk, hearSays, heardOf, meetSays } from '../src/talk.js';

const s = ( id, name = 'Cy', text = id ) => ( { id, name, text, dig: 'adig0001' } );
const ids = ( { said, news } ) => [ said.map( ( x ) => x.id ).join( '' ), news.map( ( x ) => x.id ).join( '' ) ];

describe( 'what is said', () => {
	it( 'is taken in once, whichever way it comes, and nothing that isn’t that', () => {
		const a = heardOf( [], { said: s( 'a' ) } );
		expect( ids( a ) ).toEqual( [ 'a', 'a' ] );
		expect( a.said[ 0 ] ).toEqual( { id: 'a', name: 'Cy', text: 'a', dig: 'adig0001', url: null, unkept: false } );
		expect( ids( heardOf( a.said, { said: s( 'a' ) } ) ) ).toEqual( [ 'a', '' ] );
		for ( const bad of [ null, 7, {}, { said: { id: 'x' } }, { said: s( 'x', '' ) }, { before: 'x' }, { look: true } ] ) {
			expect( ids( heardOf( a.said, bad ) ), JSON.stringify( bad ) ).toEqual( [ 'a', '' ] );
		}
	} );

	it( 'from the thread says so, with its place there; and one that asks to dig together says that', () => {
		const url = 'https://magenta.pickipedia.xyz/moods/connectome.sly-possum/#m-a';
		expect( heardOf( [], { said: { ...s( 'a' ), thread: true, url } } ).said[ 0 ] ).toEqual( { ...s( 'a' ), url, unkept: false, thread: true } );
		expect( heardOf( [], { said: { ...s( 'a' ), asks: true, thread: 'yes', url: 'https://evil.example/' } } ).said[ 0 ] ).toEqual( { ...s( 'a' ), url: null, unkept: false, asks: true } );
	} );

	it( 'before a listener came is there to read and no news; missed while the line was down, it is news, in its place', () => {
		expect( ids( heardOf( [], { before: [ s( 'a' ), s( 'b' ) ] } ) ) ).toEqual( [ 'ab', '' ] );
		const had = heardOf( [], { before: [ s( 'b' ), s( 'd' ) ] } ).said;
		expect( ids( heardOf( had, { before: [ s( 'b' ), s( 'c' ), s( 'd' ), s( 'e' ), null ] } ) ) ).toEqual( [ 'bcde', 'ce' ] );
	} );

	it( 'is kept in the thread, or not, or taken back, and whoever said it is told why', () => {
		const had = heardOf( [], { before: [ s( 'a' ), s( 'b' ) ] } ).said;
		const url = 'https://magenta.pickipedia.xyz/moods/connectome.x/#m-b';
		expect( heardOf( had, { kept: 'b', url } ).said.map( ( x ) => x.url ) ).toEqual( [ null, url ] );
		expect( heardOf( had, { kept: 'b', url: 'javascript:alert(1)' } ).said[ 1 ].url ).toBeNull();
		expect( heardOf( had, { kept: 'b', url: 'https://magenta.pickipedia.xyz.evil.example/' } ).said[ 1 ].url ).toBeNull();
		expect( heardOf( had, { unkept: 'a' } ).said[ 0 ].unkept ).toBe( true );
		expect( ids( heardOf( had, { unsaid: 'a' } ) ) ).toEqual( [ 'b', '' ] );
		expect( heardOf( had, { refused: 'a', why: 'barred here; ask an admin' } ).why ).toBe( 'Not said: barred here; ask an admin' );
	} );
} );

describe( 'the words round it', () => {
	const p = ( name, on = 1 ) => ( { name, on } );
	it( 'name whoever shows a name, and count the rest', () => {
		expect( [ [ [], 1 ], [ [], 3 ], [ [ p( 'Sky' ) ], 1 ], [ [ p( 'Sky' ) ], 3 ], [ [ p( 'Sky' ), p( 'Jus', 2 ) ], 3 ], [ [ p( 'A' ), p( 'B' ), p( 'C' ), p( 'D' ) ], 5 ] ].map( ( [ who, n ] ) => folk( who, n ) ) )
			.toEqual( [ 'somebody', '3 people', 'Sky', 'Sky and 2 more', 'Sky and Jus', 'A, B, C and 2 more' ] );
		expect( hearSays( { n: 1, who: [ p( 'auntrhonda' ) ] } ) ).toBe( 'auntrhonda hears you' );
		expect( hearSays( { n: 2, who: [] } ) ).toBe( '2 people hear you' );
		expect( [ hearSays( { n: 0, who: [] } ), hearSays( null ) ] ).toEqual( [ '', '' ] );
		expect( meetSays( [ { id: 'x', who: [ p( 'auntrhonda' ) ] } ] ) ).toBe( 'auntrhonda is on this song too' );
		expect( meetSays( [ { id: 'x', who: [] } ] ) ).toBe( 'Somebody is on this song too' );
		expect( meetSays( [ { id: 'x', who: [ p( 'auntrhonda' ) ] }, { id: 'y', who: [] } ] ) ).toBe( 'auntrhonda and 1 more are on this song too' );
	} );
} );

describe( 'Enter in the box', () => {
	it( 'sends; with Shift or Alt, or on a touch screen, it is the box’s own new line, and with Ctrl or Cmd one put in', () => {
		const does = ( more, touch = false ) => enterDoes( { key: 'Enter', ...more }, touch );
		expect( [ does(), does( { shiftKey: true } ), does( { altKey: true } ), does( {}, true ), does( { ctrlKey: true } ), does( { metaKey: true }, true ), does( { isComposing: true } ), does( { keyCode: 229 } ), enterDoes( { key: 'a' } ) ] )
			.toEqual( [ 'send', null, null, null, 'line', 'line', null, null, null ] );
	} );
} );
