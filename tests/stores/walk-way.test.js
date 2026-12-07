/**
 * What a graph in a frame may ask of the player about a way: "Play this
 * rabbithole" (Justin, #rabbithole, 1 Dec 2026), and a play of a tape.
 */
import { describe, it, expect } from 'vitest';

import { drawerDoes } from '../../src/stores/walk.js';

const KYLE = { name: 'Kyle Tuttle', instrument: 'banjo' };

describe( 'what a graph may ask', () => {
	it( 'a way: the songs in order, each with the song asked for and whom it was reached through', () => {
		expect( drawerDoes( { connectome: true, way: [
			{ play: 'QmAugust', song: 'August' },
			{ play: 'archive.org/sgp2025', song: 'Pig in a Pen', via: { name: ' Kyle Tuttle ', instrument: 'banjo', more: 1 } },
			{ nothing: true }, null, { play: 7 },
		] } ) ).toEqual( { way: [
			{ play: 'QmAugust', song: 'August', via: null },
			{ play: 'archive.org/sgp2025', song: 'Pig in a Pen', via: KYLE },
		] } );
	} );

	it( 'a way of nothing is no ask, and a long one is cut', () => {
		expect( drawerDoes( { connectome: true, way: [] } ) ).toBe( null );
		const long = Array.from( { length: 60 }, ( _, i ) => ( { play: 'Qm' + i } ) );
		expect( drawerDoes( { connectome: true, way: long } ).way ).toHaveLength( 24 );
	} );

	it( 'a play of a tape carries the song asked for', () => {
		expect( drawerDoes( { connectome: true, play: 'archive.org/sgp2025', song: 'Pig in a Pen' } ) )
			.toEqual( { play: 'archive.org/sgp2025', via: null, song: 'Pig in a Pen', step: null } );
	} );
} );

describe( 'the rabbit, sent from a picker\'s card on a graph', () => {
	// Justin, #connectome, 7 Dec 2026, 22:01Z: "in the upper-right of a picker's card on the bacon graphs, let's have
	// a rabbit that you can click to move the rabbit to that picker"
	it( 'is who to send it to, and whether the white rabbit was the one pressed', () => {
		expect( drawerDoes( { connectome: true, rabbit: ' Billy Strings ' } ) ).toEqual( { rabbit: 'Billy Strings', auto: false } );
		expect( drawerDoes( { connectome: true, rabbit: 'Billy Strings', auto: true } ) ).toEqual( { rabbit: 'Billy Strings', auto: true } );
	} );
	it( 'is nothing without a name, or from anything but a graph', () => {
		expect( drawerDoes( { connectome: true, rabbit: '  ' } ) ).toBe( null );
		expect( drawerDoes( { connectome: true, rabbit: 7 } ) ).toBe( null );
		expect( drawerDoes( { rabbit: 'Billy Strings' } ) ).toBe( null );
	} );
	it( 'keeps a name to a name\'s length', () => {
		expect( drawerDoes( { connectome: true, rabbit: 'x'.repeat( 999 ) } ).rabbit ).toHaveLength( 200 );
	} );
} );
