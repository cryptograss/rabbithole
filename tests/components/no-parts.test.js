/**
 * A song with no parts charted shows no Song Parts: no label, no empty chart (Justin, #connectome, 17 Dec 2026,
 * 03:58Z: "if a song doesn't supply Song Parts, let's just hide the Song Parts section entirely"). The line keeps the
 * timeline editor's pencil, the way a song gets its parts, and the layout switch, which has no other home.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const read = ( p ) => readFileSync( resolve( __dirname, '../..', p ), 'utf8' );

describe( 'a song with no parts', () => {
	it( 'marks the section no-parts by the player\'s parts, and the sheet hides the label and the chart there', () => {
		const section = read( 'src/App.vue' ).match( /<div class="data-section"[^>]*>/ )[ 0 ];
		expect( section ).toMatch( /'no-parts': ! player\.parts\.length/ );
		const css = read( 'src/styles/app.css' );
		const rule = css.match( /body \.data-section\.no-parts > \.section-label,\s*body \.data-section\.no-parts \.parts-chart \{[^}]*\}/ );
		expect( rule && rule[ 0 ] ).toMatch( /display: none/ );
		// and it outweighs the sidebar's own rule for the label (body:not(.bottom-bar) .data-section > .section-label),
		// coming after it with the same weight
		expect( css.indexOf( rule[ 0 ] ) ).toBeGreaterThan( css.indexOf( 'body:not(.bottom-bar) .data-section > .section-label' ) );
	} );

	it( 'keeps the pencil and the layout switch out of what is hidden', () => {
		const css = read( 'src/styles/app.css' );
		expect( css ).not.toMatch( /no-parts[^{]*(editor-pencil|layout-ab)/ );
	} );
} );
