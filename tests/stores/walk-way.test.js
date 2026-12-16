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
		expect( drawerDoes( { connectome: true, way: long } ).way ).toHaveLength( 40 );
	} );

	// Justin, #connectome, 15 Dec 2026, 23:12Z: a show's graph "needs" a play button; and full records "that are
	// anthologies and might not have a common picker from one track to the next"
	it( 'a show or a record played whole: a tape named whole, and what joins each song to the one before', () => {
		expect( drawerDoes( { connectome: true, why: 'show', way: [ { play: 'archive.org/sgp2025', whole: true } ] } ) )
			.toEqual( { why: 'show', way: [ { play: 'archive.org/sgp2025', song: null, via: null, whole: true } ] } );
		expect( drawerDoes( { connectome: true, why: 'record', way: [ { play: 'QmOne' }, { play: 'QmTwo', whole: 'yes' } ] } ) )
			.toEqual( { why: 'record', way: [ { play: 'QmOne', song: null, via: null }, { play: 'QmTwo', song: null, via: null } ] } );
		// only the record or the night joins songs whoever is on them: any other word is no word
		expect( drawerDoes( { connectome: true, why: 'warp', way: [ { play: 'QmOne' } ] } ) ).toEqual( { way: [ { play: 'QmOne', song: null, via: null } ] } );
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
	// the play button on a picker's own graph (Justin, #connectome, 15 Dec 2026, 23:12Z)
	it( 'with now, their music at once', () => {
		expect( drawerDoes( { connectome: true, rabbit: 'Sharon Gilchrist', now: true } ) ).toEqual( { rabbit: 'Sharon Gilchrist', auto: false, now: true } );
		expect( drawerDoes( { connectome: true, rabbit: 'Sharon Gilchrist', now: 1 } ) ).toEqual( { rabbit: 'Sharon Gilchrist', auto: false } );
	} );
	it( 'keeps a name to a name\'s length', () => {
		expect( drawerDoes( { connectome: true, rabbit: 'x'.repeat( 999 ) } ).rabbit ).toHaveLength( 200 );
	} );
} );
