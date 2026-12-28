// @vitest-environment happy-dom
/**
 * Webamp's main window can't be closed, by any of the ways Webamp has: asked of the real, vendored Webamp's store.
 */
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';

import { mainWindowStays } from '../../src/player/main-window.js';

let Webamp;
beforeAll( () => {
	const box = {};
	new Function( 'exports', 'module', 'define', readFileSync( 'public/vendor/webamp.bundle.js', 'utf8' ) )
		.call( box, box, undefined, undefined );
	Webamp = box.Webamp || box.default;
} );

/** Just enough of the audio for Webamp to be built where there is none. */
class Silence {
	on() {}
	setVolume() {}
	setBalance() {}
	setPreamp() {}
	stop() {}
	dispose() {}
	getAnalyser() {}
	timeElapsed() { return 0; }
	duration() { return 0; }
}

const WAYS = {
	'the x, and Exit in the menu': ( w ) => w.close(),
	'"Main Window" in the menu, and Alt+W': ( w ) => w.store.dispatch( { type: 'TOGGLE_WINDOW', windowId: 'main' } ),
	'its window closed by name': ( w ) => w.store.dispatch( { type: 'CLOSE_WINDOW', windowId: 'main' } ),
};
const there = ( w ) => ! w.store.getState().display.closed && w.store.getState().windows.genWindows.main.open;
const build = ( more = {} ) => new Webamp( { __customMediaClass: Silence, ...more } );

describe( 'Webamp\'s main window', () => {
	for ( const [ way, close ] of Object.entries( WAYS ) ) {
		it( `stays, and the player is put away once: ${ way }`, () => {
			const bare = build();
			close( bare );
			expect( there( bare ) ).toBe( false );        // what Webamp does left to itself

			const putAway = vi.fn();
			const ours = build( { __customMiddlewares: [ mainWindowStays( putAway ) ] } );
			close( ours );
			expect( there( ours ) ).toBe( true );
			expect( putAway ).toHaveBeenCalledTimes( 1 );
		} );
	}

	it( 'leaves the other windows to Webamp', () => {
		const putAway = vi.fn();
		const w = build( { __customMiddlewares: [ mainWindowStays( putAway ) ] } );
		const was = w.store.getState().windows.genWindows.playlist.open;
		w.store.dispatch( { type: 'TOGGLE_WINDOW', windowId: 'playlist' } );
		expect( w.store.getState().windows.genWindows.playlist.open ).toBe( ! was );
		expect( putAway ).not.toHaveBeenCalled();
	} );
} );
