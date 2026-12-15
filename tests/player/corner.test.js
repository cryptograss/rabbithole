/**
 * The corner picture, moved by hand (src/player/corner.js).
 *
 * Justin, #rabbithole, 15 Dec 2026, 22:29Z: "If I navigate away from the
 * video page, it looks like I'd be able to drag it, but I can't."
 */
import { describe, expect, it } from 'vitest';

import { moved, SLOP } from '../../src/player/corner.js';

/** A pane 1000 by 700 at the window's (200, 60); the picture 340 by 191 in its bottom-right corner, 16 and 56 in. */
const PANE = { left: 200, top: 60, right: 1200, bottom: 760 };
const HOME = { left: 844, top: 513, right: 1184, bottom: 704 };
const at = ( box, by ) => ( { left: box.left + by.x, top: box.top + by.y, right: box.right + by.x, bottom: box.bottom + by.y } );

describe( 'the corner picture, dragged', () => {
	it( 'goes where the hand takes it', () => {
		expect( moved( { box: HOME, within: PANE, from: { x: 0, y: 0 }, by: { x: -300, y: -200 } } ) ).toEqual( { x: -300, y: -200 } );
	} );

	it( 'goes on from where it was left', () => {
		const from = { x: -300, y: -200 };
		expect( moved( { box: at( HOME, from ), within: PANE, from, by: { x: 50, y: -10 } } ) ).toEqual( { x: -250, y: -210 } );
	} );

	it( 'stays whole inside the pane, whichever edge it is pushed at', () => {
		const start = { box: HOME, within: PANE, from: { x: 0, y: 0 } };
		expect( moved( { ...start, by: { x: 500, y: 500 } } ) ).toEqual( { x: 16, y: 56 } );          // into the corner itself
		expect( moved( { ...start, by: { x: -5000, y: -5000 } } ) ).toEqual( { x: -644, y: -453 } ); // the far corner
		const far = moved( { ...start, by: { x: -5000, y: -5000 } } );
		expect( at( HOME, far ) ).toMatchObject( { left: PANE.left, top: PANE.top } );
	} );

	it( 'is brought back into sight when the pane gets smaller under it', () => {
		const from = { x: -600, y: -400 };
		const smaller = { left: 700, top: 300, right: 1200, bottom: 760 };
		const to = moved( { box: at( HOME, from ), within: smaller, from } );
		expect( at( HOME, to ) ).toMatchObject( { left: 700, top: 300 } );
	} );

	it( 'keeps its near edge in sight in a room narrower than itself', () => {
		const narrow = { left: 900, top: 60, right: 1100, bottom: 760 };
		const to = moved( { box: HOME, within: narrow, from: { x: 0, y: 0 } } );
		expect( at( HOME, to ).left ).toBe( 900 );
	} );

	it( 'takes a press that barely moves for a press', () => {
		expect( SLOP ).toBeGreaterThan( 2 );
		expect( SLOP ).toBeLessThan( 12 );
	} );
} );
