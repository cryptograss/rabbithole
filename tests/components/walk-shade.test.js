/**
 * Your rabbithole's drawer shades the page, never the player (Justin, #connectome, 17 Dec 2026, 04:09Z: "if you try to
 * click something on webamp (particularly 'next'), that you get kicked back out of the rabbithole modal and then have
 * to click again. Better is to click 'next' and have it update right before you"). The shade covered the whole
 * window, Webamp's buttons with it, and a click on it shut the drawer.
 */
// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const sfc = readFileSync( resolve( __dirname, '../../src/components/WalkTrail.vue' ), 'utf8' );

describe( 'the drawer\'s shade', () => {
	it( 'starts where the drawer does, at the sidebar\'s edge or over the bar, as the drawer does', () => {
		const shade = sfc.match( /<div class="walk-shade"[^>]*>/ )[ 0 ];
		expect( shade ).toMatch( /:style="edge"/ );
		const rule = sfc.match( /\.walk-shade \{[^}]*\}/ )[ 0 ];
		expect( rule ).toMatch( /left: var\(--walk-left, 0px\)/ );
		expect( rule ).toMatch( /bottom: var\(--walk-bottom, 0px\)/ );
		expect( rule ).not.toMatch( /inset: 0/ );
	} );
} );
