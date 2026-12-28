// @vitest-environment happy-dom
/**
 * The dock says so when there is no player.
 *
 * Webamp is a classic script the app reads off window. When it has not
 * loaded, the model cannot be built, and the one thing that must not
 * happen is "Loading player..." forever: that is how the jsDelivr failure
 * of October 2026 sat unseen in production. The error goes on screen.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

import { useSongStore } from '../../src/stores/song.js';
import { usePlayerStore } from '../../src/stores/player.js';
import { useLayoutStore } from '../../src/stores/layout.js';
import WebampDock from '../../src/components/WebampDock.vue';

const SONG = { title: 'Swords to Ploughshares', audioFile: 'swords.ogg', ensemble: {}, timeline: { 0: { part: 'intro' } } };

describe( 'the dock without Webamp', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		delete window.Webamp;
	} );

	it( 'shows the error instead of loading forever', async () => {
		const songs = useSongStore();
		const player = usePlayerStore();
		songs.initial = SONG;
		const wrapper = mount( WebampDock );
		await flushPromises();
		expect( player.error ).toMatch( /window\.Webamp is missing/ );
		expect( wrapper.text() ).toContain( 'Could not start the player' );
		expect( wrapper.text() ).not.toContain( 'Loading player' );
	} );
} );

describe( 'a song the browser holds for a press', () => {
	let wrapper, player, model;
	beforeEach( async () => {
		setActivePinia( createPinia() );
		player = usePlayerStore();
		model = player.create( SONG );
		Object.assign( model.state, { ready: true, status: 'PLAYING', sounding: false, held: true } );
		model.pressed = vi.fn( () => {
			model.state.held = false;
			return true;
		} );
		wrapper = mount( WebampDock, { attachTo: document.body } );
		await flushPromises();
	} );

	it( 'has a play button over the player, and no words that let the press through', () => {
		expect( wrapper.find( 'button.player-press' ).text() ).toBe( 'Play' );
		expect( wrapper.find( '.player-wait' ).exists() ).toBe( false );
		wrapper.unmount();
	} );

	it( 'starts at the click on it, not at the pointer coming up, which would bare the time bar to the click', async () => {
		const button = wrapper.find( 'button.player-press' );
		button.element.dispatchEvent( new Event( 'pointerup', { bubbles: true } ) );
		expect( model.pressed ).not.toHaveBeenCalled();
		await button.trigger( 'click' );
		expect( model.pressed ).toHaveBeenCalledTimes( 1 );
		wrapper.unmount();
	} );

	it( 'still starts at a press anywhere else, and the button goes', async () => {
		document.body.dispatchEvent( new Event( 'pointerup', { bubbles: true } ) );
		await flushPromises();
		expect( model.pressed ).toHaveBeenCalledTimes( 1 );
		expect( wrapper.find( 'button.player-press' ).exists() ).toBe( false );
		wrapper.unmount();
	} );
} );

describe( 'Webamp\'s x', () => {
	for ( const [ status, pauses ] of [ [ 'PLAYING', 1 ], [ 'PAUSED', 0 ] ] ) {
		it( `folds the drawer, and leaves the song paused: ${ status }`, async () => {
			setActivePinia( createPinia() );
			delete window.Webamp;
			useSongStore().initial = SONG;
			const wrapper = mount( WebampDock );
			await flushPromises();
			const model = usePlayerStore().model, layout = useLayoutStore();
			model.state.status = status;
			model.pause = vi.fn();
			model.onPutAway();
			expect( model.pause ).toHaveBeenCalledTimes( pauses );
			expect( layout.isBar ? layout.collapsed : layout.minimized ).toBe( true );
			wrapper.unmount();
		} );
	}
} );
