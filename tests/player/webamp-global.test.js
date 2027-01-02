// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import webampClass from '../../src/player/webamp-global.js';

// Webamp comes beside the app and not before it (Justin, #connectome, 2 Jan 2027: "load times are getting long").
function tag( came ) {
	const s = document.createElement( 'script' );
	s.setAttribute( 'src', 'about:blank?webamp.bundle.js' );
	s.type = 'text/plain';                                         // not run: what it does is played out here
	if ( came ) {
		s.dataset.came = came;
	}
	document.head.append( s );
	return s;
}

describe( 'webampClass', () => {
	afterEach( () => {
		document.head.innerHTML = '';
		delete window.Webamp;
	} );

	it( 'is there at once where the script has run', async () => {
		tag( 'yes' );
		window.Webamp = class {};
		expect( await webampClass() ).toBe( window.Webamp );
	} );

	it( 'waits for a script still on its way', async () => {
		const s = tag();
		let got = null;
		const asked = webampClass().then( ( w ) => {
			got = w;
		} );
		await new Promise( ( r ) => setTimeout( r, 20 ) );
		expect( got ).toBe( null );
		window.Webamp = class {};
		s.dispatchEvent( new Event( 'load' ) );
		await asked;
		expect( got ).toBe( window.Webamp );
	} );

	it( 'says so where the script fails, whether before it is waited for or after', async () => {
		tag( 'no' );
		await expect( webampClass() ).rejects.toThrow( 'did not load' );
		document.head.innerHTML = '';
		const s = tag();
		const asked = webampClass();
		s.dispatchEvent( new Event( 'error' ) );
		await expect( asked ).rejects.toThrow( 'did not load' );
	} );

	it( 'is loaded so by index.html, which writes on its tag whether it came', () => {
		const at = readFileSync( 'index.html', 'utf8' ).match( /<script[^>]*webamp\.bundle\.js[^>]*>/ )[ 0 ];
		expect( at ).toMatch( /\basync\b/ );
		expect( at ).toMatch( /onload="this\.dataset\.came = 'yes'"/ );
		expect( at ).toMatch( /onerror="this\.dataset\.came = 'no'"/ );
	} );
} );
