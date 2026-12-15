/**
 * The deliveries, tidied (Justin, #rabbithole, 15 Dec 2026, 22:29Z):
 *
 *  - "If I click its "x", I expect it to stop playing, and it doesn't."
 *  - ""Send a video" is not a great name. Just "upload"."
 *  - "just "on <link>delivery-kid</link>"."
 *  - "Make the chef and the word "deliveries" a link to go back home to
 *    this page, clearing search results."
 *
 * And one that was already a rule: bacon means Kevin Bacon, never the food
 * (Justin, #ramp, 11 Dec 2026). The deliveries drew a strip of it in three
 * places.
 */
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

import { useDeliveriesStore } from '../../src/stores/deliveries.js';
import { usePaneStore } from '../../src/stores/pane.js';
import { usePlayerStore } from '../../src/stores/player.js';
import { useStageStore } from '../../src/stores/stage.js';
import PaneDeliveries from '../../src/components/pane/PaneDeliveries.vue';
import VideoStage from '../../src/components/VideoStage.vue';

const CID = 'bafyvideo';

beforeEach( () => {
	setActivePinia( createPinia() );
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { tiding: null, query: { pages: [] } } ) } ) );
} );

describe( 'the corner picture\'s ✕', () => {
	/** The player as the stores read it (stores/player.js): a model whose state says what is on. */
	function model( status ) {
		return { state: { song: { _trackCid: CID, _video: { file: 'https://gateway.example/ipfs/' + CID, poster: '' } }, status, time: 12, duration: 78 },
			pause: vi.fn(), togglePlay: vi.fn() };
	}

	it( 'stops the video and clears the corner; the way back is left there', async () => {
		const player = usePlayerStore();
		const stage = useStageStore();
		player.model = model( 'PLAYING' );
		const w = mount( VideoStage, { attachTo: document.body } );
		await flushPromises();

		const stop = w.find( '.rh-video-stop' );
		expect( stop.attributes( 'aria-label' ) ).toBe( 'Stop, and put the picture away' );
		await stop.trigger( 'click' );
		expect( player.model.pause ).toHaveBeenCalledTimes( 1 );
		expect( stage.away ).toBe( true );
		expect( w.find( '.video-back' ).exists() ).toBe( true );
		w.unmount();
	} );

	it( 'did not hide it for good: played again, it is in the corner again', async () => {
		const player = usePlayerStore();
		const stage = useStageStore();
		player.model = model( 'PLAYING' );
		const w = mount( VideoStage, { attachTo: document.body } );
		await flushPromises();
		await w.find( '.rh-video-stop' ).trigger( 'click' );
		player.model = model( 'PAUSED' );
		await flushPromises();
		expect( stage.away ).toBe( true );                                 // stopped, and still put away

		player.model = model( 'PLAYING' );                                 // Webamp's play, a tile's, anything's
		await flushPromises();
		expect( stage.away ).toBe( false );
		expect( w.find( '.video-back' ).exists() ).toBe( false );
		w.unmount();
	} );

	it( 'has beside it the way back to the video\'s own page, in words where there is room', async () => {
		const player = usePlayerStore();
		player.model = model( 'PLAYING' );
		const w = mount( VideoStage, { attachTo: document.body } );
		await flushPromises();
		const back = w.find( '.rh-video-home' );
		expect( back.text() ).toBe( '⤢ its page' );
		expect( back.attributes( 'title' ) ).toMatch( /native habitat/ );
		const openRelease = vi.spyOn( usePaneStore(), 'openRelease' ).mockImplementation( () => {} );
		await back.trigger( 'click' );
		expect( openRelease ).toHaveBeenCalledWith( CID );
		expect( player.model.pause ).not.toHaveBeenCalled();
		w.unmount();
	} );

	it( 'a press on the picture plays or pauses it, as before; a drag of it does neither, and moves it', async () => {
		const player = usePlayerStore();
		const stage = useStageStore();
		player.model = model( 'PLAYING' );
		const w = mount( VideoStage, { attachTo: document.body } );
		await flushPromises();
		const picture = w.find( 'video' );
		const pointer = { pointerId: 1, pointerType: 'mouse', button: 0 };

		await picture.trigger( 'pointerdown', { ...pointer, clientX: 100, clientY: 100 } );
		await picture.trigger( 'pointermove', { ...pointer, clientX: 102, clientY: 101 } );   // a hand is never quite still
		await picture.trigger( 'pointerup', { ...pointer, clientX: 102, clientY: 101 } );
		expect( player.model.togglePlay ).toHaveBeenCalledTimes( 1 );
		expect( stage.at ).toEqual( { x: 0, y: 0 } );

		await picture.trigger( 'pointerdown', { ...pointer, clientX: 100, clientY: 100 } );
		await picture.trigger( 'pointermove', { ...pointer, clientX: 60, clientY: 70 } );
		expect( w.find( '.video-corner' ).classes() ).toContain( 'dragging' );
		await picture.trigger( 'pointerup', { ...pointer, clientX: 60, clientY: 70 } );
		expect( player.model.togglePlay ).toHaveBeenCalledTimes( 1 );      // still once
		expect( w.find( '.video-corner' ).classes() ).not.toContain( 'dragging' );

		// The buttons on it are buttons: a press that lands on one starts no drag.
		await w.find( '.rh-video-home' ).trigger( 'pointerdown', { ...pointer, clientX: 100, clientY: 100 } );
		await w.find( '.rh-video-home' ).trigger( 'pointermove', { ...pointer, clientX: 0, clientY: 0 } );
		expect( w.find( '.video-corner' ).classes() ).not.toContain( 'dragging' );
		w.unmount();
	} );
} );

describe( 'the head of the deliveries', () => {
	function front() {
		const deliveries = useDeliveriesStore();
		const openDeliveries = vi.spyOn( usePaneStore(), 'openDeliveries' ).mockImplementation( () => {} );
		const w = mount( PaneDeliveries, { attachTo: document.body } );
		return { w, deliveries, openDeliveries };
	}

	it( 'says "Deliveries", on delivery-kid, and no more', () => {
		const { w } = front();
		expect( w.find( '.dk-h1' ).text() ).toBe( 'Deliveries' );
		expect( w.find( '.dk-sub' ).text() ).toBe( 'on delivery-kid' );
		expect( w.find( '.dk-sub a' ).attributes( 'href' ) ).toBe( '/wiki/Cryptograss:Delivery-kid' );
		w.unmount();
	} );

	it( 'calls sending a video "Upload"', () => {
		const { w } = front();
		const send = w.find( '.dk-send a' );
		expect( send.text() ).toBe( '＋ Upload' );
		expect( send.attributes( 'href' ) ).toBe( '/wiki/Special:DeliverVideo' );
		w.unmount();
	} );

	it.each( [ [ 'the chef', '.dk-home-chef' ], [ 'the name', '.dk-h1 .dk-home' ] ] )( '%s is the way home: every shelf, the search cleared', async ( _what, selector ) => {
		const { w, deliveries, openDeliveries } = front();
		deliveries.shelf = 'video';
		deliveries.q = 'lindsay';
		await flushPromises();
		expect( w.find( '.dk-search' ).element.value ).toBe( 'lindsay' );

		const home = w.find( selector );
		expect( home.attributes( 'href' ) ).toBe( '/delivery-kid' );       // a link, so it opens in a new tab too
		await home.trigger( 'click' );
		expect( deliveries.q ).toBe( '' );
		expect( deliveries.shelf ).toBe( 'all' );
		expect( w.find( '.dk-search' ).element.value ).toBe( '' );
		expect( openDeliveries ).toHaveBeenCalledWith( { shelf: 'all' } );
		w.unmount();
	} );
} );

describe( 'bacon', () => {
	/** Every file of the app's own, by name. */
	function files( dir ) {
		return readdirSync( dir, { withFileTypes: true } ).flatMap( ( entry ) => ( entry.isDirectory()
			? files( join( dir, entry.name ) ) : /\.(vue|js|css|html|md|txt)$/.test( entry.name ) ? [ join( dir, entry.name ) ] : [] ) );
	}

	it( 'means Kevin Bacon: the food is drawn nowhere in the app', () => {
		const src = join( process.cwd(), 'src' );
		const drawn = files( src ).filter( ( file ) => readFileSync( file, 'utf8' ).includes( '\u{1F953}' ) );
		expect( drawn.map( ( file ) => file.slice( src.length + 1 ) ) ).toEqual( [] );
	} );
} );
