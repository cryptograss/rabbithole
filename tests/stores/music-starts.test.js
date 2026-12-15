/**
 * Where the music starts on a recording whose first moments are talk (Justin, #connectome, 15 Dec 2026, 21:13Z):
 * `music_starts` on a track's /Metadata page, read as seconds, and written back by a save as it was written.
 */
import { describe, it, expect } from 'vitest';
import jsYaml from 'js-yaml';
import { musicStartsOf, metadataYaml } from '../../src/wiki/api.js';

describe( 'musicStartsOf', () => {
	it( 'reads seconds, and a time on the clock', () => {
		expect( musicStartsOf( { music_starts: 14 } ) ).toEqual( { at: 14, said: 14 } );
		expect( musicStartsOf( { music_starts: 14.5 } ).at ).toBe( 14.5 );
		expect( musicStartsOf( { music_starts: '0:14' } ) ).toEqual( { at: 14, said: '0:14' } );
		expect( musicStartsOf( { music_starts: '1:02' } ).at ).toBe( 62 );
		expect( musicStartsOf( { music_starts: '1:02:30' } ).at ).toBe( 3750 );
		expect( musicStartsOf( { music_starts: ' 12.25 ' } ).at ).toBe( 12.25 );
		// as the page's YAML gives it
		expect( musicStartsOf( jsYaml.load( 'music_starts: 0:14\n' ) ).at ).toBe( 14 );
	} );

	it( 'is null for none, nothing it can read, or the very top', () => {
		for ( const data of [ {}, null, { music_starts: 0 }, { music_starts: '0:00' }, { music_starts: 'soon' }, { music_starts: -3 }, { music_starts: [ 1 ] } ] ) {
			expect( musicStartsOf( data ) ).toBe( null );
		}
	} );

	it( 'is written back by a save as the page had it, and not made up where it had none', () => {
		const working = { timeline: { 0: { part: 'intro' } }, ensemble: {} };
		expect( jsYaml.load( metadataYaml( working, { title: 'Talky', _musicStarts: { at: 14, said: '0:14' } } ) ).music_starts ).toBe( '0:14' );
		expect( 'music_starts' in jsYaml.load( metadataYaml( working, { title: 'Plain', _musicStarts: null } ) ) ).toBe( false );
	} );
} );
