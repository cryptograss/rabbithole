/**
 * What a visit to a bacon graph plays by itself (src/shell.js arrival).
 *
 * Justin, #connectome, 23 Dec 2026, 01:05Z: "I think we need an autoplay for bacon graphs, wherein a link to a
 * particular track plays that track (obvioulsy) and a link to a record or show starts it from the top".
 */
import { describe, it, expect } from 'vitest';
import { arrival, frameSrc, graphAt } from '../src/shell.js';

const come = ( address, how ) => arrival( graphAt( address ), new URL( address, 'https://pickipedia.xyz' ).searchParams, how );

describe( 'a link to one thing to hear', () => {
	it( 'plays the track the address names, at the track\'s own graph', () => {
		expect( come( '/bacon?s=August&cut&track=QmAugust1234' ) ).toBe( 'track' );
		expect( come( '/bacon?s=August&cut=QmAugust1234&track=QmAugust1234' ) ).toBe( 'track' );
	} );
	it( 'asks the graph, where only the graph knows what plays: a cut, a record, a show', () => {
		[ '/bacon?s=August&cut=QmAugust1234', '/bacon?m=arthel:4masks', '/bacon?m=lma:AB2021-06-19', '/bacon?s=August' ]
			.forEach( ( a ) => expect( come( a ), a ).toBe( 'graph' ) );
	} );
	it( 'plays the song that was on, where a record\'s or a show\'s graph was copied with one on', () => {
		expect( come( '/bacon?m=lma:AB2021-06-19&track=archive.org/AB2021-06-19/x' ) ).toBe( 'track' );
	} );
	it( 'is quiet at a picker\'s graph, a way, two pieces, a band, the front, a kept graph and a challenge', () => {
		[ '/bacon?p=Cory+Walker', '/bacon?p=Cory+Walker&track=QmX', '/bacon?a=Cory+Walker&b=Harry+Clark', '/bacon?m=arthel:4masks&m2=lma:x',
			'/bacon?band=water-tower', '/bacon', '/bacon/c0123456789', '/bacon/challenge/Tony_Rice' ].forEach( ( a ) => expect( come( a ), a ).toBe( null ) );
	} );
	it( 'is quiet on a reload, on Back into the page, and when the link says play=0', () => {
		expect( come( '/bacon?m=arthel:4masks', 'reload' ) ).toBe( null );
		expect( come( '/bacon?s=August&cut&track=QmX', 'back_forward' ) ).toBe( null );
		expect( come( '/bacon?m=arthel:4masks&play=0' ) ).toBe( null );
	} );
	it( 'plays a Listen link\'s track wherever it opens, as before', () => {
		expect( come( '/bacon?p=Cory+Walker&track=QmX&play=1' ) ).toBe( 'track' );
	} );
	it( 'is asked of the frame in a word of the frame\'s own, which stays out of the shell\'s address', () => {
		const src = frameSrc( '/bacon?m=arthel:4masks', false, 0, true );
		expect( src ).toContain( 'autoplay=1' );
		expect( graphAt( src ) ).toBe( '/bacon?m=arthel%3A4masks' );
	} );
} );
