/**
 * Traverse mode and a video: in bacon graphs, its graph; in pages, its own page (src/traverse.js videoGraph).
 *
 * Justin, #connectome, 16 Dec 2026, 03:53Z: "if you're listening to something that happens to have a video, and
 * you click 'bacon graph' on the traverse rocker, it's jarring that it takes you back to the video page."
 */
import { describe, expect, it } from 'vitest';
import { baconAddress, videoGraph } from '../src/traverse.js';
import { noteVideo } from '../src/wiki/video.js';

const HELD = 'bafyheldvideo';
const LONE = 'bafylonevideo';
const NOBODY = 'bafynobodyvideo';
noteVideo( HELD, true );
noteVideo( LONE, false );
noteVideo( NOBODY, false );

describe( 'videoGraph', () => {
	it( 'in bacon graphs, a video the graph holds goes to its night', () => {
		expect( videoGraph( 'bacon', HELD, { 'Cory Walker': [ 'banjo' ], 'Justin Holmes': [ 'guitar' ] } ) ).toEqual( { solo: null } );
		expect( baconAddress( HELD, null ) ).toBe( '?m=video%3A' + HELD );
	} );
	it( 'one the graph holds no night of goes to the one picker in it', () => {
		expect( videoGraph( 'bacon', LONE, { 'Sam Bush': [ 'mandolin' ] } ) ).toEqual( { solo: 'Sam Bush' } );
		expect( baconAddress( LONE, 'Sam Bush' ) ).toBe( '?p=Sam+Bush' );
	} );
	it( 'with nobody in it, and in pages or with the rocker off, its own page', () => {
		expect( videoGraph( 'bacon', NOBODY, {} ) ).toBeNull();
		expect( videoGraph( 'pages', HELD, { 'Cory Walker': [] } ) ).toBeNull();
		expect( videoGraph( 'off', HELD, { 'Cory Walker': [] } ) ).toBeNull();
	} );
} );
