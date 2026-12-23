/*
 * The card the deliveries' link shows (Skyler, #other-web, 16 Dec 2026: the
 * email announcing the page goes out today, and a pasted link to it showed a
 * blank title and no picture). public/delivery-kid.html is a Caddy template,
 * as public/bacon.html is: served for /delivery-kid, it reads the built
 * index.html and writes the deliveries' head over the app's own title and
 * description, found by their exact text. Caddy is not run here; what is held
 * here is what would break it without a word.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = ( rel ) => fileURLToPath( new URL( '../../' + rel, import.meta.url ) );
const index = readFileSync( at( 'index.html' ), 'utf8' );
const template = readFileSync( at( 'public/delivery-kid.html' ), 'utf8' );
const bacon = readFileSync( at( 'public/bacon.html' ), 'utf8' );

describe( 'the deliveries\' social card', () => {
	it( 'swaps the app\'s title and its description, each found once in index.html as written', () => {
		const last = template.slice( template.lastIndexOf( 'readFile "index.html"' ) );
		const found = [ ...last.matchAll( /replace (?:"((?:[^"\\]|\\.)*)"|`([^`]*)`) \$/g ) ].map( ( m ) => m[ 1 ] ?? m[ 2 ] );
		expect( found ).toEqual( [ '<title>Rabbithole</title>', '<meta name="description" content="Discover music by connections, not algorithms.">' ] );
		for ( const text of found ) {
			expect( index.split( text ).length - 1, text ).toBe( 1 );
		}
	} );

	it( 'writes the same head the bacon card does, so a fix to one is a fix to both', () => {
		// All but the site's own name: the Oracle's cards go by the Oracle's (Justin, #connectome, 23 Dec 2026, 23:20Z).
		const tail = ( t ) => t.slice( t.indexOf( '{{- $head := printf' ) )
			.replace( /(<meta property="og:site_name" content=")[^"]*/, '$1' );
		expect( tail( template ) ).toBe( tail( bacon ) );
	} );

	it( 'names a picture that is there, 1200 by 630 as it says', () => {
		expect( template ).toContain( '"%s/rabbithole/cards/delivery-kid.png"' );
		const png = readFileSync( at( 'public/cards/delivery-kid.png' ) );
		expect( png.subarray( 1, 4 ).toString( 'latin1' ) ).toBe( 'PNG' );
		expect( [ png.readUInt32BE( 16 ), png.readUInt32BE( 20 ) ] ).toEqual( [ 1200, 630 ] );
	} );

	it( 'takes nothing from the address but the address itself', () => {
		expect( template ).not.toMatch( /\.Get "/ );
		expect( template ).not.toContain( 'httpInclude' );
	} );
} );
