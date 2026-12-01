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
