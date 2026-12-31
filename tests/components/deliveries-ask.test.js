/**
 * A play pressed in the deliveries asks first, as every play button does.
 *
 * Justin, #rabbithole, 17 Dec 2026, 01:33Z: "if I'm listening to music in
 * rabbithole, and then I go to the DK frontend, then find a video to play,
 * instead of immediately ending the old rabbithole and starting a new one,
 * it needs to pop up the "now", "next", "chase" menu".
 *
 * The deliveries' buttons went to the song store themselves, around the
 * one rule (wiki/queue.js): a tile's ▶ and a release page's Play played
 * over whatever was on, and their ＋ lined a thing up without telling the
 * walk how it was reached, which reads as played cold and ends the
 * rabbithole by the other door.
 */
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

// The rabbithole's own picker goes looking for a song as soon as it stands; all it is asked here is to give way.
const giveWay = vi.fn();
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => ( { giveWay } ) } ) );

import { useDeliveriesStore } from '../../src/stores/deliveries.js';
import { useListenStore } from '../../src/stores/listen.js';
import { usePlayerStore } from '../../src/stores/player.js';
import { useSongStore } from '../../src/stores/song.js';
import { useWalkStore } from '../../src/stores/walk.js';
import { interrupts } from '../../src/wiki/queue.js';
import DeliveryTile from '../../src/components/pane/DeliveryTile.vue';
import ListenChoice from '../../src/components/ListenChoice.vue';
import PaneRelease from '../../src/components/pane/PaneRelease.vue';

const AUGUST = 'QmAugust';
const VIDEO = {
	cid: 'bafyvideo', kind: 'video', title: 'Dragon Roost Island (live at EthDenver)', page: 'Release:bafyvideo', by: 'JMyles',
	at: '2026-12-01T00:00:00Z', performers: [ 'Cory Walker' ], tracks: [], description: '',
};
const RECORD = {
	cid: 'bafyrecord', kind: 'record', title: 'Vowel Sounds', page: 'Release:bafyrecord', by: 'JMyles', at: '2026-12-01T00:00:00Z',
	performers: [], description: '',
	tracks: [ { cid: 'QmOne', title: 'Hell', n: 1 }, { cid: 'QmTwo', title: 'Drink', n: 2 }, { cid: 'QmThree', title: 'Tennessee Jed', n: 3 } ],
};

/** The player as the stores read it (stores/player.js): a model whose state says what is on. */
function listeningTo( cid, status = 'PLAYING' ) {
	const model = { state: reactive( { song: cid ? { _trackCid: cid, title: 'August' } : null, status, time: 30, duration: 200, upNext: [] } ),
		dropFromQueue: vi.fn(), togglePlay: vi.fn(), dropBehind: vi.fn(), playNext: vi.fn( () => {
			[ model.state.song, ...model.state.upNext ] = model.state.upNext;
		} ) };
	usePlayerStore().model = model;
}

/** The song store's two ways in, watched: nothing here loads a track. */
function songs() {
	const store = useSongStore();
	store.playCid = vi.fn( async () => ( {} ) );
	// Webamp's playlist, as the model keeps it: `after` one waiting, or (null) the song on now; left out, the end
	store.queueCid = vi.fn( async ( cid, { after, still } = {} ) => {
		const { state } = usePlayerStore().model, rest = state.upNext.filter( ( s ) => s._trackCid !== cid );
		if ( still ) {
			still();
		}
		rest.splice( after === undefined ? rest.length : rest.findIndex( ( s ) => s._trackCid === after ) + 1, 0, { _trackCid: cid, title: cid } );
		state.upNext = rest;
		return true;
	} );
	return store;
}

beforeEach( () => {
	setActivePinia( createPinia() );
	giveWay.mockClear();
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { tiding: null, query: { pages: [] } } ) } ) );
	const deliveries = useDeliveriesStore();
	vi.spyOn( deliveries, 'load' ).mockImplementation( () => Promise.resolve() );
	deliveries.catalog = { items: [ VIDEO, RECORD ], byCid: { [ VIDEO.cid ]: VIDEO, [ RECORD.cid ]: RECORD } };
} );

describe( 'whether a play would cut something off', () => {
	it( 'is so while another track is on, and not for the one that is on, nor in the quiet', () => {
		listeningTo( AUGUST );
		expect( interrupts( VIDEO.cid ) ).toBe( true );
		expect( interrupts( AUGUST ) ).toBe( false );
		listeningTo( AUGUST, 'PAUSED' );
		expect( interrupts( VIDEO.cid ) ).toBe( false );
		// paused in a rabbithole that is being made, it is: a play took away all that was lined up (Justin, #connectome, 30
		// Dec 2026, 17:50Z: "thinking of _authoring_ a rabbithole")
		usePlayerStore().model.state.upNext = [ { _trackCid: 'QmMine' } ];
		expect( interrupts( VIDEO.cid ) ).toBe( true );
		expect( interrupts( AUGUST ) ).toBe( false );
		listeningTo( null, 'STOPPED' );
		expect( interrupts( VIDEO.cid ) ).toBe( false );
	} );
} );

describe( 'a tile in the deliveries', () => {
	it( 'asks, by the video\'s own name, when its ▶ is pressed over a song that is on', async () => {
		listeningTo( AUGUST );
		const store = songs();
		const w = mount( DeliveryTile, { props: { item: VIDEO } } );
		await w.find( '.dk-play' ).trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( useListenStore().asking ).toMatchObject( { cid: VIDEO.cid, song: VIDEO.title, rest: [] } );
	} );

	it( 'just plays in the quiet, as it did', async () => {
		listeningTo( AUGUST, 'PAUSED' );
		const store = songs();
		const w = mount( DeliveryTile, { props: { item: VIDEO } } );
		await w.find( '.dk-play' ).trigger( 'click' );
		await flushPromises();
		expect( useListenStore().asking ).toBeNull();
		expect( store.playCid ).toHaveBeenCalledWith( VIDEO.cid, { play: true } );
	} );

	it( 'lines a thing up with its ＋ as "next", so the walk does not read it as played cold', async () => {
		listeningTo( AUGUST );
		const store = songs();
		const w = mount( DeliveryTile, { props: { item: VIDEO } } );
		await w.findAll( '.dk-act' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( useListenStore().asking ).toBeNull();                      // next interrupts nothing
		expect( store.queueCid ).toHaveBeenCalledWith( VIDEO.cid, { after: null } );
		expect( useWalkStore().markOf( VIDEO.cid ) ).toEqual( { why: 'next' } );
		expect( giveWay ).toHaveBeenCalled();                              // next means next: the rabbithole's own pick stands aside
	} );
} );

describe( 'a release\'s own page', () => {
	it( 'asks when Play is pressed over a song that is on', async () => {
		listeningTo( AUGUST );
		const store = songs();
		const w = mount( PaneRelease, { props: { cid: VIDEO.cid }, attachTo: document.body } );
		await flushPromises();
		await w.find( '.rel-acts .dk-btn.primary' ).trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( useListenStore().asking ).toMatchObject( { cid: VIDEO.cid, song: VIDEO.title } );
		w.unmount();
	} );

	it( 'asks about a record whole: its first song, by the record\'s name, with the rest to follow', async () => {
		listeningTo( AUGUST );
		const store = songs();
		const w = mount( PaneRelease, { props: { cid: RECORD.cid }, attachTo: document.body } );
		await flushPromises();
		const whole = w.findAll( '.rel-acts .dk-btn' ).find( ( b ) => b.text().includes( 'Play the record' ) );
		await whole.trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( store.queueCid ).not.toHaveBeenCalled();                   // the rest did not jump the queue meanwhile
		expect( useListenStore().asking ).toMatchObject( { cid: 'QmOne', song: 'Vowel Sounds', rest: [ 'QmTwo', 'QmThree' ] } );
		w.unmount();
	} );

	it( 'plays a record through in the quiet, each song after the first reached as the record\'s next', async () => {
		listeningTo( null, 'STOPPED' );
		const store = songs();
		const w = mount( PaneRelease, { props: { cid: RECORD.cid }, attachTo: document.body } );
		await flushPromises();
		await w.findAll( '.rel-acts .dk-btn' ).find( ( b ) => b.text().includes( 'Play the record' ) ).trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).toHaveBeenCalledWith( 'QmOne', { play: true } );
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'QmTwo', 'QmThree' ] );
		expect( useWalkStore().markOf( 'QmThree' ) ).toEqual( { why: 'record' } );
		w.unmount();
	} );
} );

describe( 'the question, answered about a record', () => {
	it( '"Play next" lines up its first song next and the rest behind it, in order', async () => {
		listeningTo( AUGUST );
		const store = songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( 'QmOne', 'Vowel Sounds', null, [ 'QmTwo', 'QmThree' ] );
		await flushPromises();
		expect( w.find( '.listen-choice-asks' ).text() ).toBe( 'What about Vowel Sounds?' );
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'QmOne', 'QmTwo', 'QmThree' ] );
		expect( useWalkStore().markOf( 'QmOne' ) ).toEqual( { why: 'next' } );
		expect( useWalkStore().markOf( 'QmTwo' ) ).toEqual( { why: 'record' } );
		expect( listen.asking ).toBeNull();
		w.unmount();
	} );

	it( 'can be asked again after "Play next": its buttons are not left dead', async () => {
		listeningTo( AUGUST );
		songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( VIDEO.cid, VIDEO.title );
		await flushPromises();
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		await listen.ask( 'QmOne', 'Hell' );
		await flushPromises();
		for ( const button of w.findAll( '.listen-choice-buttons button' ) ) {
			expect( button.attributes( 'disabled' ) ).toBeUndefined();
		}
		w.unmount();
	} );

	it( '"Play now" plays its first song in the place of the one on, and lines the rest up behind it', async () => {
		listeningTo( AUGUST );
		const store = songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( 'QmOne', 'Vowel Sounds', null, [ 'QmTwo', 'QmThree' ] );
		await flushPromises();
		await w.findAll( '.listen-choice-buttons button' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( usePlayerStore().song._trackCid ).toBe( 'QmOne' );
		expect( store.queuedCids ).toEqual( [ 'QmTwo', 'QmThree' ] );
		w.unmount();
	} );
} );

describe( 'the question, on the screen', () => {
	it( 'is over a phone\'s corner picture and over Webamp, which lay across its buttons', () => {
		const css = readFileSync( join( __dirname, '../../src/styles/app.css' ), 'utf8' );
		const z = ( rule ) => Number( css.match( rule )[ 1 ] );
		const veil = z( /\.listen-choice-veil \{[^}]*z-index: (\d+)/ );
		const corner = z( /body\.bottom-bar \.video-corner \{[^}]*z-index: (\d+)/ );
		const webamp = Number( readFileSync( join( __dirname, '../../src/player/model.js' ), 'utf8' ).match( /zindex: (\d+)/ )[ 1 ] );
		expect( veil ).toBeGreaterThan( corner );
		expect( veil ).toBeGreaterThan( webamp );
	} );
} );
