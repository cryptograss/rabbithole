// @vitest-environment happy-dom
/**
 * How many are listening, in the bar, and what they are on, under it (Justin, #connectome, 29 Dec 2026, 01:12Z:
 * "if others are listening, I'd like to see what they're listening to. And I'd like to show how many total people are
 * listening."). With the store that says and hears it (stores/here.js); the relay is a stub.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, reactive } from 'vue';

const player = reactive( { song: null, playing: false, held: false } );
const pane = { openGraph: vi.fn() };
const layout = { stopTraversing: vi.fn() };
const songs = { charted: [], chartedList: vi.fn() };
vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => player } ) );
vi.mock( '../../src/stores/together.js', () => ( { relayBase: () => '/together' } ) );
vi.mock( '../../src/stores/pane.js', () => ( { usePaneStore: () => pane } ) );
vi.mock( '../../src/stores/layout.js', () => ( { useLayoutStore: () => layout } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => songs } ) );
vi.mock( '../../src/wiki/queue.js', () => ( { askOrPlay: vi.fn( async () => {} ) } ) );
vi.mock( '../../src/wiki/search.js', () => ( { searchFiles: async () => ( {
	graph: { music: [ [ 'discogs:1', 'record', 'Justin Holmes', '', 'Vowel Sounds', 3 ] ], songcast: { QmA: { song: 'August', on: [ 0 ] }, QmV: { song: 'Victory', on: [ 0 ] } } },
	index: { tapes: [] } } ) } ) );

import WhosListening from '../../src/components/WhosListening.vue';
import { useHereStore } from '../../src/stores/here.js';
import { askOrPlay } from '../../src/wiki/queue.js';

let sent, answer, w;
const settled = async () => {
	await flushPromises();
	await nextTick();
};

beforeEach( () => {
	window.localStorage.clear();
	setActivePinia( createPinia() );
	Object.assign( player, { song: null, playing: false, held: false } );
	vi.clearAllMocks();
	sent = [];
	answer = { listening: 0, now: [] };
	globalThis.fetch = vi.fn( async ( url, how ) => {
		sent.push( how.body ? JSON.parse( how.body ) : null );
		return answer ? { ok: true, status: 200, json: async () => answer } : { ok: false, status: 404 };
	} );
	w = mount( WhosListening, { attachTo: document.body } );
} );
afterEach( () => {
	w.unmount();
	useHereStore().$dispose();
} );

describe( 'who is listening', () => {
	it( 'is nowhere in the bar with nobody listening, or no relay to ask', async () => {
		const here = useHereStore();
		here.start();
		await settled();
		expect( w.find( '.rh-here-btn' ).exists() ).toBe( false );
		answer = null;
		here.look();
		await settled();
		expect( w.find( '.rh-here-btn' ).exists() ).toBe( false );
	} );

	it( 'is a number in the bar, and pressed, what they are on: played by asking first, or its graph', async () => {
		answer = { listening: 4, now: [ { cid: 'QmA', song: 'August', n: 2 }, { cid: 'QmV', song: 'Victory', n: 1 }, { cid: 'QmX', song: 'BUY MY THING', n: 1 } ] };
		useHereStore().start();
		await settled();
		expect( w.find( '.rh-here-n' ).text() ).toBe( '4' );
		expect( w.find( '.rh-here-list' ).exists() ).toBe( false );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-head' ).text() ).toBe( '4 people listening right now' );
		expect( w.findAll( '.rh-search-row' ).map( ( r ) => r.find( '.rh-search-kind' ).text() + ' ' + r.find( '.rh-search-title' ).text() ) )
			.toEqual( [ '2 people August', '1 person Victory' ] );
		expect( w.find( '.rh-search-more' ).text() ).toContain( 'and 1 more' );
		expect( w.text() ).not.toContain( 'BUY MY THING' );
		expect( songs.chartedList ).toHaveBeenCalledTimes( 1 );                   // the wiki may know the one the graph doesn't
		await w.findAll( '.rh-search-act' )[ 1 ].trigger( 'click' );
		expect( pane.openGraph ).toHaveBeenCalledWith( '/bacon?cut=QmA', {}, { step: true } );
		expect( w.find( '.rh-here-list' ).exists() ).toBe( false );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		await w.findAll( '.rh-search-act' )[ 0 ].trigger( 'click' );
		expect( askOrPlay ).toHaveBeenCalledWith( 'QmA' );
	} );

	it( 'says this listener\'s song while it plays aloud, and no name but a random one', async () => {
		useHereStore().start();
		await settled();
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true, held: true } );
		await settled();
		expect( sent ).toEqual( [ null ] );                                       // the browser is keeping it quiet: not on yet
		player.held = false;
		await settled();
		expect( sent[ 1 ] ).toEqual( { by: expect.stringMatching( /^[a-z0-9]{16}$/ ), cid: 'QmA', song: 'August' } );
		player.playing = false;
		await settled();
		expect( sent[ 2 ] ).toEqual( { by: sent[ 1 ].by, cid: null } );
	} );

	it( 'takes a listener out who would rather not be counted, keeps that, and leaves them the way back in', async () => {
		answer = { listening: 1, now: [ { cid: 'QmA', song: 'August', n: 1 } ] };
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true } );
		useHereStore().start();
		await settled();
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-head' ).text() ).toBe( 'Just you listening, right now' );
		expect( w.find( '.rh-search-act.play' ).exists() ).toBe( false );         // it is on already
		answer = { listening: 0, now: [] };
		await w.find( '.rh-here-count input' ).setValue( false );
		await settled();
		expect( sent[ sent.length - 1 ].cid ).toBeNull();
		await w.find( '.rh-here-btn' ).trigger( 'click' );                        // the list put away: the button is still there
		expect( w.find( '.rh-here-n' ).text() ).toBe( '0' );
		setActivePinia( createPinia() );
		expect( useHereStore().counted ).toBe( false );
		expect( useHereStore().mine ).toBeNull();
	} );
} );
