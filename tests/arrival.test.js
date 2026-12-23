/**
 * What a visit to a bacon graph plays by itself (src/shell.js arrival).
 *
 * Justin, #connectome, 23 Dec 2026, 13:49Z: "I don't think it makes sense to _always_ autoplay a link to a track; it
 * needs to be an option when copying the link or something".
 */
import { describe, it, expect } from 'vitest';
import { arrival, frameSrc, graphAt, shellAddress } from '../src/shell.js';

const come = ( address ) => arrival( new URL( address, 'https://pickipedia.xyz' ).searchParams );

describe( 'a link to a bacon graph', () => {
	it( 'is quiet, whatever it names, unless it asks to play', () => {
		[ '/bacon?s=August&cut&track=QmAugust1234', '/bacon?s=August&cut=QmAugust1234', '/bacon?m=arthel:4masks', '/bacon?m=lma:AB2021-06-19',
			'/bacon?m=lma:AB2021-06-19&track=archive.org/AB2021-06-19/x', '/bacon?p=Cory+Walker', '/bacon', '/bacon/c0123456789',
			'/bacon?m=arthel:4masks&play=0', '/bacon?m=arthel:4masks&play=no' ].forEach( ( a ) => expect( come( a ), a ).toBe( null ) );
	} );
	it( 'plays the track it names, asked to, wherever it opens', () => {
		[ '/bacon?s=August&cut&track=QmAugust1234&play=1', '/bacon?m=lma:AB2021-06-19&track=archive.org/AB2021-06-19/x&play=1',
			'/bacon?p=Cory+Walker&track=QmX&play=1', '/bacon/c0123456789?track=QmX&play=1' ].forEach( ( a ) => expect( come( a ), a ).toBe( 'track' ) );
	} );
	it( 'asks the graph, asked to with no track named: a cut, a record, a show, a kept graph', () => {
		[ '/bacon?s=August&cut=QmAugust1234&play=1', '/bacon?m=arthel:4masks&play=1', '/bacon/r0123456789?play=1' ]
			.forEach( ( a ) => expect( come( a ), a ).toBe( 'graph' ) );
	} );
	it( 'says so to the frame in a word of the frame\'s own, and neither word stays in the shell\'s address', () => {
		const at = graphAt( '/bacon?m=arthel:4masks&play=1' ), src = frameSrc( at, false, 0, true );
		expect( src ).toContain( 'autoplay=1' );
		expect( graphAt( src ) ).toBe( '/bacon?m=arthel%3A4masks' );
		expect( shellAddress( at, 'QmX' ) ).not.toContain( 'play' );
		expect( frameSrc( graphAt( '/bacon/r0123456789?play=1' ), false, 0, true ) ).toMatch( /^\/bacon\/r0123456789\?.*autoplay=1/ );
	} );
} );
