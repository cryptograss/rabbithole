/**
 * A show or a record played whole from a bacon graph, while a song is on, is asked about by its first song, and the
 * rest of it follows whichever answer, joined on the walk by the night or the record (Justin, #connectome, 17 Dec
 * 2026, 03:57Z: "I clicked the big play button at the center node, and it immediately deleted my old rabbithole and
 * started a new one, instead of bringing up the "now, next, chase" menu"). queue.js playWay puts the question;
 * tests/wiki/play-way.test.js has that half. A show's play opens the show's menu now (tests/components/show-menu.test.js);
 * the question still lines up a night's rest behind its first song when asked so ('show').
 */
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

const giveWay = vi.fn();
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => ( { giveWay } ) } ) );

import { useListenStore } from '../../src/stores/listen.js';
import { usePlayerStore } from '../../src/stores/player.js';
import { useSongStore } from '../../src/stores/song.js';
import { useWalkStore } from '../../src/stores/walk.js';
import ListenChoice from '../../src/components/ListenChoice.vue';

const NIGHT = [ 'archive.org/lsm2009/02.flac', 'archive.org/lsm2009/03.flac' ];

beforeEach( () => {
	setActivePinia( createPinia() );
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { pages: [] } } ) } ) );
	const model = { state: reactive( { song: { _trackCid: 'QmAugust', title: 'August' }, status: 'PLAYING', time: 30, duration: 200, upNext: [] } ),
		dropFromQueue: vi.fn(), togglePlay: vi.fn(), dropBehind: vi.fn(), playNext: vi.fn( () => {
			[ model.state.song, ...model.state.upNext ] = model.state.upNext;
		} ) };
	usePlayerStore().model = model;
} );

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

describe( 'a night asked about by its first song', () => {
	it( 'says how much follows, and "Play next" lines the night up, each the next that night', async () => {
		const store = songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( 'archive.org/lsm2009/01.flac', 'Bend in the River', null, NIGHT, 'show', 'and the 2 songs after it that night' );
		await flushPromises();
		expect( w.find( '.listen-choice-asks' ).text() ).toBe( 'What about Bend in the River, and the 2 songs after it that night?' );
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'archive.org/lsm2009/01.flac', ...NIGHT ] );
		expect( useWalkStore().markOf( 'archive.org/lsm2009/01.flac' ) ).toEqual( { why: 'next' } );
		expect( useWalkStore().markOf( NIGHT[ 0 ] ) ).toEqual( { why: 'show' } );
		expect( useWalkStore().markOf( NIGHT[ 1 ] ) ).toEqual( { why: 'show' } );
		w.unmount();
	} );

	// Justin, #connectome, 30 Dec 2026, 05:03Z: next is the very next song; 17:50Z: a chase, by default, "needs to go at
	// the end of the rabbithole"
	it( 'with songs lined up, next goes ahead of them, and a chase behind them all unless it is sent after this song', async () => {
		usePlayerStore().model.state.upNext = [ { _trackCid: 'QmVictory' }, { _trackCid: 'QmCicada' } ];
		const store = songs(), listen = useListenStore(), first = 'archive.org/lsm2009/01.flac';
		const w = mount( ListenChoice, { attachTo: document.body } );
		const pressed = () => w.findAll( '.where-next button' ).map( ( b ) => [ b.text(), b.attributes( 'aria-pressed' ) ] );
		await listen.ask( first, 'Bend in the River', null, NIGHT, 'show' );
		await flushPromises();
		expect( pressed() ).toEqual( [ [ 'after the 2 lined up', 'true' ], [ 'after this song', 'false' ] ] );
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( store.queuedCids ).toEqual( [ first, ...NIGHT, 'QmVictory', 'QmCicada' ] );
		await listen.ask( 'QmPaint', 'Paint Exchange' );
		await flushPromises();
		await w.findAll( '.where-next button' )[ 1 ].trigger( 'click' );
		expect( pressed().map( ( b ) => b[ 1 ] ) ).toEqual( [ 'false', 'true' ] );
		// asked anew each time
		await listen.ask( 'QmBarlow', 'Barlow' );
		listen.close();
		await flushPromises();
		await listen.ask( 'QmBarlow', 'Barlow' );
		await flushPromises();
		expect( pressed().map( ( b ) => b[ 1 ] ) ).toEqual( [ 'true', 'false' ] );
		w.unmount();
	} );

	it( 'with nothing lined up there is one place for a chase to go, and nothing to choose', async () => {
		songs();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await useListenStore().ask( 'QmVictory', 'Victory' );
		await flushPromises();
		expect( w.find( '.listen-choice' ).exists() ).toBe( true );
		expect( w.find( '.where-next' ).exists() ).toBe( false );
		w.unmount();
	} );

	it( '"Play now" plays its first song in the place of the one on, and the night follows it', async () => {
		const store = songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( 'archive.org/lsm2009/01.flac', 'Bend in the River', null, NIGHT, 'show', 'and the 2 songs after it that night' );
		await flushPromises();
		await w.findAll( '.listen-choice-buttons button' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( usePlayerStore().song._trackCid ).toBe( 'archive.org/lsm2009/01.flac' );
		expect( store.queuedCids ).toEqual( NIGHT );
		expect( useWalkStore().markOf( NIGHT[ 1 ] ) ).toEqual( { why: 'show' } );
		w.unmount();
	} );
} );
