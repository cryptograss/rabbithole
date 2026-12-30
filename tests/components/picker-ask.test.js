/**
 * The play button beside a picker on a bacon graph, pressed while a song is on, puts the question every other play
 * button puts (Justin, #connectome, 18 Dec 2026, 23:39Z: "I just clicked the green play button next to a picker (in
 * this case, Max Flansburg) and instead of giving me a now/next/chase choice, it immediately stopped what I was
 * listening to and started playing something else"). stores/picker.js play puts it (tests/stores/rabbit-moves.test.js
 * has that half); here, what each answer does: now and next are the chase of that picker, of the very song asked
 * about, and chase to here is the trail to it.
 */
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const chase = vi.fn( async () => {} );
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => ( { chase, giveWay: vi.fn() } ) } ) );
const trailToTrack = vi.fn( async () => true );
const playTrackInDock = vi.fn( async () => {} );
const queueTrack = vi.fn( async () => {} );
const queueBehind = vi.fn( async () => {} );
const playInstead = vi.fn( async () => true );
vi.mock( '../../src/wiki/queue.js', () => ( {
	trailToTrack: ( ...args ) => trailToTrack( ...args ), playTrackInDock: ( ...args ) => playTrackInDock( ...args ),
	queueTrack: ( ...args ) => queueTrack( ...args ), queueBehind: ( ...args ) => queueBehind( ...args ),
	linedUp: () => globalThis.__lined || [], playInstead: ( ...args ) => playInstead( ...args ),
} ) );

import { useListenStore } from '../../src/stores/listen.js';
import { usePlayerStore } from '../../src/stores/player.js';
import { choicesSay } from '../../src/wiki/choices.js';
import ListenChoice from '../../src/components/ListenChoice.vue';

const TAPE = 'archive.org/SGP2025-03-09/05.flac';
const PICK = { song: 'Cedar Hill', cid: TAPE, live: true, item: 'SGP2025-03-09', with: null };

beforeEach( () => {
	setActivePinia( createPinia() );
	[ chase, trailToTrack, playTrackInDock, queueTrack, queueBehind, playInstead ].forEach( ( f ) => f.mockClear() );
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { pages: [] } } ) } ) );
	usePlayerStore().model = { state: { song: { _trackCid: 'QmAugust', title: 'August' }, status: 'PLAYING', time: 30, duration: 200, upNext: [] },
		dropFromQueue: vi.fn(), togglePlay: vi.fn() };
} );

async function asked() {
	const w = mount( ListenChoice, { attachTo: document.body } );
	await useListenStore().ask( TAPE, 'Cedar Hill', null, [], 'record', 'with Max Flansburg on it', { name: 'Max Flansburg', pick: PICK } );
	await flushPromises();
	return w;
}

describe( 'a picker\'s play button, asked about by the song of theirs a chase reaches for', () => {
	it( 'says whose song it is, with the four answers', async () => {
		const w = await asked();
		expect( w.find( '.listen-choice-says' ).text() ).toBe( 'August is playing.' );
		expect( w.find( '.listen-choice-asks' ).text() ).toBe( 'What about Cedar Hill, with Max Flansburg on it?' );
		expect( w.findAll( '.listen-choice-buttons button' ).map( ( b ) => b.text() ) ).toEqual( [ 'Play now', 'Play next', 'Play instead', 'Chase to here' ] );
		expect( chase ).not.toHaveBeenCalled();
		w.unmount();
	} );

	it( '"Play now" is the chase of them at once, of the song asked about', async () => {
		const w = await asked();
		await w.findAll( '.listen-choice-buttons button' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( chase.mock.calls ).toEqual( [ [ 'Max Flansburg', null, { now: true, pick: PICK } ] ] );
		expect( playTrackInDock ).not.toHaveBeenCalled();
		expect( useListenStore().asking ).toBe( null );
		w.unmount();
	} );

	it( '"Play next" is the chase of them after this song: nothing is cut off', async () => {
		const w = await asked();
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( chase.mock.calls ).toEqual( [ [ 'Max Flansburg', null, { pick: PICK } ] ] );
		expect( queueTrack ).not.toHaveBeenCalled();
		expect( useListenStore().asking ).toBe( null );
		w.unmount();
	} );

	// Justin, #connectome, 30 Dec 2026, 16:24Z
	it( '"Play instead" is the chase of them, in the place of the song on now', async () => {
		const w = await asked();
		expect( w.findAll( '.listen-choice-buttons button' )[ 2 ].attributes( 'title' ) ).toBe( choicesSay( 'August' ).instead );
		await w.findAll( '.listen-choice-buttons button' )[ 2 ].trigger( 'click' );
		await flushPromises();
		expect( playInstead.mock.calls ).toEqual( [ [ TAPE, { rest: [], restWhy: 'record', rabbit: { name: 'Max Flansburg', pick: PICK } } ] ] );
		expect( chase ).not.toHaveBeenCalled();
		expect( useListenStore().asking ).toBe( null );
		w.unmount();
	} );

	it( '"Chase to here" is the trail to that song, and the rabbit is not sent', async () => {
		const w = await asked();
		await w.findAll( '.listen-choice-buttons button' )[ 3 ].trigger( 'click' );
		await flushPromises();
		expect( trailToTrack.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ TAPE ] );
		expect( chase ).not.toHaveBeenCalled();
		expect( useListenStore().asking ).toBe( null );
		w.unmount();
	} );

	it( 'a track asked about with no picker behind it is answered as it always was', async () => {
		const w = mount( ListenChoice, { attachTo: document.body } );
		await useListenStore().ask( 'QmPaint', 'Paint Exchange' );
		await flushPromises();
		await w.findAll( '.listen-choice-buttons button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( queueTrack ).toHaveBeenCalledWith( 'QmPaint', null, { last: false } );
		expect( chase ).not.toHaveBeenCalled();
		w.unmount();
	} );
} );
