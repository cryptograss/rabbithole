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
