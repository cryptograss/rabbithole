// @vitest-environment happy-dom
/**
 * The search box's answers say what the search is, at their top, from the moment the box opens.
 *
 * Justin, #connectome, 16 Dec 2026, 19:24Z: "Let's put '❗search is early-alpha; expect breakage' in the bacon
 * search dialogue at the top."
 *
 * The stores and what the search reads are stubs: this is about the words, not about what is found
 * (wiki/search.test.js is).
 */
import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

vi.mock( '../../src/stores/layout.js', () => ( { useLayoutStore: () => ( { stopTraversing: vi.fn() } ) } ) );
vi.mock( '../../src/stores/pane.js', () => ( { usePaneStore: () => ( { openGraph: vi.fn() } ) } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => ( { current: null } ) } ) );
vi.mock( '../../src/wiki/archive.js', () => ( { baconGraph: async () => ( {} ), settleArchive: async ( n ) => n } ) );
vi.mock( '../../src/wiki/queue.js', () => ( { playWay: vi.fn(), queueTrail: vi.fn(), trailToTrack: vi.fn() } ) );
vi.mock( '../../src/wiki/search.js', () => ( {
	songIndex: async () => ( {} ),
	find: ( typed ) => ( typed.trim() ? [ { kind: 'picker', title: 'Samson Grisman', key: 'Samson Grisman' } ] : [] ),
} ) );

import BarSearch from '../../src/components/BarSearch.vue';

const WORDS = '❗search is early-alpha; expect breakage';

describe( 'the search\'s answers', () => {
	it( 'are not there until the box opens', () => {
		const w = mount( BarSearch );
		expect( w.find( '.rh-search-results' ).exists() ).toBe( false );
	} );

	it( 'open with the early-alpha line at their top, before anything is typed', async () => {
		const w = mount( BarSearch, { attachTo: document.body } );
		await w.find( '.rh-search-btn' ).trigger( 'click' );
		await flushPromises();
		const box = w.find( '.rh-search-results' );
		expect( box.exists() ).toBe( true );
		expect( box.element.firstElementChild.textContent.trim() ).toBe( WORDS );
		expect( w.findAll( '.rh-search-note' ) ).toHaveLength( 0 );
		w.unmount();
	} );

	it( 'keep it at their top over what is found, and over finding nothing', async () => {
		const w = mount( BarSearch, { attachTo: document.body } );
		await w.find( '.rh-search-btn' ).trigger( 'click' );
		await flushPromises();
		await w.find( '.rh-search-input' ).setValue( 'samson' );
		const box = w.find( '.rh-search-results' );
		expect( box.element.firstElementChild.textContent.trim() ).toBe( WORDS );
		expect( w.findAll( '.rh-search-row' ) ).toHaveLength( 1 );
		await w.find( '.rh-search-input' ).setValue( '   ' );
		expect( box.element.firstElementChild.textContent.trim() ).toBe( WORDS );
		expect( w.findAll( '.rh-search-note' ) ).toHaveLength( 0 );
		w.unmount();
	} );
} );
