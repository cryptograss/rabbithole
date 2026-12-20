/**
 * What somebody plays is drawn with the wiki's own icon for it, never an emoji (instruments.js, wiki/api.js).
 *
 * Justin, #connectome, 20 Dec 2026, 05:28Z, of the folded strip: "if we left the collapsed left pane to local
 * emojis, we get electrics guitars, which is a buzzkill for a bluegrass graph." One emoji, a guitar, stood for a
 * guitar, a mandolin, a bass and a dobro, and the reader's computer drew it electric.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { iconUrl, instrumentIcon } from '../src/instruments.js';
import { fetchInstrumentIcons } from '../src/wiki/api.js';

// the wiki's icons on 20 Dec 2026 (api.php, list=allimages, aiprefix=Instrument-icon-)
const KEPT = [ 'autoharp', 'banjo', 'bass', 'dobro', 'fiddle', 'guitar', 'mandolin', 'percussion', 'tin_whistle', 'ukulele', 'vocals' ];
const ICONS = new Set( KEPT );

describe( 'the wiki\'s icon for what somebody has in hand', () => {
	it( 'is the instrument\'s own: a mandolin, a bass and a dobro are no guitar', () => {
		expect( [ 'guitar', 'mandolin', 'bass', 'dobro', 'banjo', 'fiddle' ].map( ( i ) => instrumentIcon( [ i ], ICONS ) ) )
			.toEqual( [ 'guitar', 'mandolin', 'bass', 'dobro', 'banjo', 'fiddle' ] );
	} );
	it( 'is found as the bacon graphs\' build finds it: without its strings, by the tail of its words, by what it is filed as', () => {
		expect( instrumentIcon( [ '5-string banjo' ], ICONS ) ).toBe( 'banjo' );
		expect( instrumentIcon( [ 'Upright Bass' ], ICONS ) ).toBe( 'bass' );
		expect( instrumentIcon( [ 'tin whistle' ], ICONS ) ).toBe( 'tin_whistle' );
		expect( instrumentIcon( [ 'six-whistle' ], ICONS ) ).toBe( 'tin_whistle' );
		expect( instrumentIcon( [ 'violin' ], ICONS ) ).toBe( 'fiddle' );
		expect( instrumentIcon( 'mandolin', ICONS ) ).toBe( 'mandolin' );            // one thing, not a list
	} );
	it( 'is vocals for a voice, however it is written', () => {
		for ( const voice of [ 'vocals', 'harmony vocals', 'lead vocal', 'throatsinging', 'throat singing', 'voice' ] ) {
			expect( instrumentIcon( [ voice ], ICONS ), voice ).toBe( 'vocals' );
		}
		expect( instrumentIcon( [ 'singing saw' ], ICONS ) ).toBe( '' );             // an instrument, and the wiki keeps no icon for it
	} );
	it( 'is the first of what they have in hand that the wiki has one for', () => {
		expect( instrumentIcon( [ 'cello', 'guitar' ], ICONS ) ).toBe( 'guitar' );
		expect( instrumentIcon( [ 'guitar/ throatsinging' ], ICONS ) ).toBe( 'guitar' );
		expect( instrumentIcon( [ 'guitar', 'vocals' ], ICONS ) ).toBe( 'guitar' );
	} );
	it( 'is none where the wiki keeps none, or has not answered yet: nothing is guessed, and nothing is an emoji', () => {
		expect( instrumentIcon( [ 'cello' ], ICONS ) ).toBe( '' );
		expect( instrumentIcon( [], ICONS ) ).toBe( '' );
		expect( instrumentIcon( undefined, ICONS ) ).toBe( '' );
		expect( instrumentIcon( [ 'guitar' ], new Set() ) ).toBe( '' );
		expect( instrumentIcon( [ 'guitar' ], undefined ) ).toBe( '' );
		for ( const i of [ ...KEPT, 'cello', '' ] ) {
			expect( instrumentIcon( [ i ], ICONS ) ).toMatch( /^[a-z_]*$/ );
		}
	} );
	it( 'is at the wiki, by its file\'s name', () => {
		expect( iconUrl( 'tin_whistle' ) ).toBe( '/index.php?title=Special:Redirect/file/Instrument-icon-tin_whistle.png' );
	} );
} );

describe( 'which instruments the wiki keeps an icon for', () => {
	afterEach( () => vi.unstubAllGlobals() );
	it( 'is asked of the wiki, again after an answer that failed, and once after one that came', async () => {
		const answer = { query: { allimages: [ ...KEPT.map( ( n ) => ( { name: `Instrument-icon-${ n }.png` } ) ), { name: '' } ] } };
		const fetched = vi.fn()
			.mockRejectedValueOnce( new Error( 'the wiki is away' ) )
			.mockResolvedValue( { ok: true, json: async () => answer } );
		vi.stubGlobal( 'fetch', fetched );
		await expect( fetchInstrumentIcons() ).rejects.toThrow( 'the wiki is away' );
		const found = await fetchInstrumentIcons();
		expect( [ ...found ].sort() ).toEqual( KEPT );
		expect( await fetchInstrumentIcons() ).toBe( found );
		expect( fetched ).toHaveBeenCalledTimes( 2 );
		const asked = new URLSearchParams( String( fetched.mock.calls[ 1 ][ 0 ] ).split( '?' )[ 1 ] );
		expect( [ asked.get( 'list' ), asked.get( 'aiprefix' ) ] ).toEqual( [ 'allimages', 'Instrument-icon-' ] );
	} );
} );
