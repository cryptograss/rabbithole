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
	usePlayerStore().model = { state: { song: { _trackCid: 'QmAugust', title: 'August' }, status: 'PLAYING', time: 30, duration: 200, upNext: [] },
		dropFromQueue: vi.fn(), togglePlay: vi.fn() };
} );

function songs() {
	const store = useSongStore();
	store.playCid = vi.fn( async () => ( {} ) );
	store.queueCid = vi.fn( async () => true );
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

	// Justin, #connectome, 30 Dec 2026, 05:03Z: next is the very next song; and there is "after the currently rabithole
	// is done, play this song"
	it( 'with songs lined up, next goes ahead of them; or, chosen so, behind them all', async () => {
		usePlayerStore().model.state.upNext = [ { _trackCid: 'QmVictory' }, { _trackCid: 'QmCicada' } ];
		const store = songs(), listen = useListenStore(), first = 'archive.org/lsm2009/01.flac';
		const w = mount( ListenChoice, { attachTo: document.body } );
		const placed = () => store.queueCid.mock.calls.map( ( c ) => c[ 1 ].after );
		await listen.ask( first, 'Bend in the River', null, NIGHT, 'show' );
		await flushPromises();
		expect( w.findAll( '.where-next button' ).map( ( b ) => [ b.text(), b.attributes( 'aria-pressed' ) ] ) )
			.toEqual( [ [ 'after this song', 'true' ], [ 'after the 2 lined up', 'false' ] ] );
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( placed() ).toEqual( [ null, first, NIGHT[ 0 ] ] );
		store.queueCid.mockClear();
		await listen.ask( first, 'Bend in the River', null, NIGHT, 'show' );
		await flushPromises();
		await w.findAll( '.where-next button' )[ 1 ].trigger( 'click' );
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( placed() ).toEqual( [ undefined, undefined, undefined ] );
		expect( useWalkStore().markOf( first ) ).toEqual( { why: 'after' } );
		// asked anew each time
		await listen.ask( first, 'Bend in the River' );
		await flushPromises();
		expect( w.find( '.where-next button' ).attributes( 'aria-pressed' ) ).toBe( 'true' );
		w.unmount();
	} );

	it( 'with nothing lined up there is one place for next to go, and nothing to choose', async () => {
		songs();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await useListenStore().ask( 'QmVictory', 'Victory' );
		await flushPromises();
		expect( w.find( '.listen-choice' ).exists() ).toBe( true );
		expect( w.find( '.where-next' ).exists() ).toBe( false );
		w.unmount();
	} );

	it( '"Play now" plays its first song and the night follows it', async () => {
		const store = songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( 'archive.org/lsm2009/01.flac', 'Bend in the River', null, NIGHT, 'show', 'and the 2 songs after it that night' );
		await flushPromises();
		await w.findAll( '.listen-choice-buttons button' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).toHaveBeenCalledWith( 'archive.org/lsm2009/01.flac', { play: true } );
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( NIGHT );
		expect( useWalkStore().markOf( NIGHT[ 1 ] ) ).toEqual( { why: 'show' } );
		w.unmount();
	} );
} );
