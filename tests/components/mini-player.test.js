// @vitest-environment happy-dom
/**
 * The folded strip's band (MiniPlayer.vue).
 *
 * Justin, #connectome, 7 Dec 2026, 21:46Z: "the musician cards are waaaay to
 * small ... Very awkwardly abbreviated." The strip said initials. It says
 * what the band calls each of them, and the whole name is still the tooltip.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

// The model would build a Webamp; the store's `create` is what we drive.
vi.mock( '../../src/player/webamp-global.js', () => ( { default: () => class {} } ) );

import { usePlayerStore } from '../../src/stores/player.js';
import MiniPlayer from '../../src/components/MiniPlayer.vue';

const TAPE = {
	title: 'Midnight Moonlight',
	audioFile: 'moonlight.ogg',
	ensemble: {
		'Jerry Garcia': [ 'banjo' ], 'David Grisman': [ 'mandolin' ], 'Peter Rowan': [ 'guitar' ],
		'Vassar Clements': [ 'fiddle' ], 'John Kahn': [ 'bass' ],
	},
	timeline: { 0: { part: 'intro' }, 30: { part: 'A', solo: 'Vassar Clements' } },
};

describe( 'the folded strip\'s band', () => {
	let player;
	beforeEach( () => {
		// the wiki's answer to which instruments it keeps an icon for (wiki/api.js, fetchInstrumentIcons)
		vi.stubGlobal( 'fetch', vi.fn( async () => ( { ok: true, json: async () => ( { query: { allimages:
			[ 'banjo', 'mandolin', 'guitar', 'fiddle', 'vocals' ].map( ( n ) => ( { name: `Instrument-icon-${ n }.png` } ) ) } } ) } ) ) );
		setActivePinia( createPinia() );
		player = usePlayerStore();
		player.create( TAPE );
	} );
	const said = ( w ) => Object.fromEntries( w.findAll( '.mini-musician' ).map( ( m ) => [ m.attributes( 'data-musician' ), m.find( '.name' ).text() ] ) );

	it( 'calls each by a first name, not by initials', () => {
		const w = mount( MiniPlayer );
		expect( said( w ) ).toEqual( {
			'Jerry Garcia': 'Jerry', 'David Grisman': 'David', 'Peter Rowan': 'Peter', 'Vassar Clements': 'Vassar', 'John Kahn': 'John',
		} );
	} );
	it( 'draws what each plays with the wiki\'s own icon, a plain note where it keeps none, and never an emoji', async () => {
		// Justin, #connectome, 20 Dec 2026, 05:28Z: "if we left the collapsed left pane to local emojis, we get
		// electrics guitars, which is a buzzkill for a bluegrass graph."
		const w = mount( MiniPlayer );
		await new Promise( ( r ) => setTimeout( r ) );
		await w.vm.$nextTick();
		const drawn = Object.fromEntries( w.findAll( '.mini-musician' ).map( ( m ) => [ m.attributes( 'data-musician' ),
			m.find( '.icon img' ).exists() ? m.find( '.icon img' ).attributes( 'src' ) : m.find( '.icon' ).text() ] ) );
		const at = ( name ) => '/index.php?title=Special:Redirect/file/Instrument-icon-' + name + '.png';
		expect( drawn ).toEqual( { 'Jerry Garcia': at( 'banjo' ), 'David Grisman': at( 'mandolin' ), 'Peter Rowan': at( 'guitar' ),
			'Vassar Clements': at( 'fiddle' ), 'John Kahn': '♪' } );              // the answer above keeps no bass
		expect( w.find( '#mini-musicians' ).text() ).not.toMatch( /\p{Extended_Pictographic}/u );
	} );
	it( 'keeps the whole name as the tooltip', () => {
		const w = mount( MiniPlayer );
		expect( w.find( '[data-musician="Vassar Clements"]' ).attributes( 'title' ) ).toContain( 'Vassar Clements' );
	} );
	it( 'tells two of a name apart when a second one is on', async () => {
		const w = mount( MiniPlayer );
		expect( said( w )[ 'Jerry Garcia' ] ).toBe( 'Jerry' );
		player.model.showSong( { ...TAPE, audioFile: 'moonlight-2.ogg', ensemble: { ...TAPE.ensemble, 'Jerry Douglas': [ 'dobro' ] } } );
		await w.vm.$nextTick();
		expect( said( w )[ 'Jerry Garcia' ] ).toBe( 'Jerry G' );
		expect( said( w )[ 'Jerry Douglas' ] ).toBe( 'Jerry D' );
		expect( said( w )[ 'David Grisman' ] ).toBe( 'David' );
	} );
} );
