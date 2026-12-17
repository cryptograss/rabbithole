/**
 * A show or a record played whole from a bacon graph, while a song is on, is asked about by its first song, and the
 * rest of it follows whichever answer, joined on the walk by the night or the record (Justin, #connectome, 17 Dec
 * 2026, 03:57Z: "I clicked the big play button at the center node, and it immediately deleted my old rabbithole and
 * started a new one, instead of bringing up the "now, next, chase" menu"). queue.js playWay puts the question;
 * tests/wiki/play-way.test.js has that half.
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

	// Justin, #connectome, 17 Dec 2026, 04:07Z: "in the specific case of a show, we need a way to decide whether the
	// queue placement applies to the whole show or just a random track"
	it( 'offers the whole night or one song of it; one song is one, at random, and none of the rest', async () => {
		const store = songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( 'archive.org/lsm2009/01.flac', 'Bend in the River', null, NIGHT, 'show', 'and the 2 songs after it that night' );
		await flushPromises();
		const pick = w.findAll( '.listen-choice-whole button' );
		expect( pick.map( ( b ) => b.text() ) ).toEqual( [ 'the whole night', 'one song of it' ] );
		expect( pick[ 0 ].classes() ).toContain( 'on' );
		const dice = vi.spyOn( Math, 'random' ).mockReturnValue( 0.5 );   // the second of three
		await pick[ 1 ].trigger( 'click' );
		dice.mockRestore();
		expect( w.find( '.listen-choice-asks' ).text() ).toBe( 'What about one song of that night?' );
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ NIGHT[ 0 ] ] );
		expect( useWalkStore().markOf( NIGHT[ 0 ] ) ).toEqual( { why: 'next' } );
		w.unmount();
	} );

	it( 'asks a record whole with no such choice', async () => {
		songs();
		const listen = useListenStore();
		const w = mount( ListenChoice, { attachTo: document.body } );
		await listen.ask( 'QmOne', 'Vowel Sounds', null, [ 'QmTwo' ] );
		await flushPromises();
		expect( w.find( '.listen-choice-whole' ).exists() ).toBe( false );
		w.unmount();
	} );
} );
