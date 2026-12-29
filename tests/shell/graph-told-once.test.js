/**
 * A press on a graph while a song is on stays where it went (Justin, #connectome, 29 Dec 2026, 04:03Z: "I can't click
 * the previous or next tracks in the bacon graph"). The pane's graph was sent back to the song on now with each tick of
 * the player's clock; one of those, posted before the graph's word that the reader had moved it was heard, took it back.
 * Guards on the wiring, read as text: jsdom draws no graph to press. Pressed in a browser, desktop and phone.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const pane = readFileSync( resolve( __dirname, '../../src/components/WikiPane.vue' ), 'utf8' );
const told = pane.slice( pane.indexOf( 'function tellGraphs()' ), pane.indexOf( 'function heardFromTraverse' ) );

describe( 'where the pane\'s graph is sent', () => {
	it( 'is said once for each place, and again to a frame that has loaded', () => {
		expect( told ).toContain( 'if ( go && sentTo.get( frame ) !== view.value ) {' );
		expect( told ).toContain( 'sentTo.set( frame, view.value );' );
		expect( told ).toMatch( /addEventListener\( 'load', \(\) => \{\s*sentTo\.delete\( frame \);\s*tellGraphs\(\);/ );
		expect( told.match( /postMessage\( go,/g ) ).toHaveLength( 1 );
	} );

	it( 'goes with news, not with the clock: what is watched is compared by what it says', () => {
		expect( pane ).toContain( 'const news = computed( () => JSON.stringify( [ walk.hops,' );
		expect( pane ).toMatch( /\(\) => \[ view\.value, news\.value \],\s*\(\) => nextTick\( tellGraphs \)/ );
	} );
} );
