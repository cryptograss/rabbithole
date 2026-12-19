// @vitest-environment happy-dom
/**
 * The timeline beside the page is folded until asked for (Justin, #connectome, 19 Dec 2026, 23:07Z: "the 'timeline'
 * pane on the right needs to be collapsed by default"), the old key's "open" no longer counts, and it is offered only
 * for a song in production (App.vue's timelineHere, by timeline.animates).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { nextTick } from 'vue';
import { setActivePinia, createPinia } from 'pinia';
import { useLayoutStore } from '../../src/stores/layout.js';
import { animates } from '../../src/player/timeline.js';

describe( 'the timeline beside the page', () => {
	beforeEach( () => {
		window.localStorage.clear();
		setActivePinia( createPinia() );
	} );

	it( 'starts folded', () => {
		expect( useLayoutStore().timelineView ).toBe( false );
	} );

	it( 'starts folded for a browser that kept the old default open', () => {
		window.localStorage.setItem( 'rabbitholeTimelineView', 'on' );
		expect( useLayoutStore().timelineView ).toBe( false );
	} );

	it( 'keeps being opened, once asked for', async () => {
		useLayoutStore().timelineView = true;
		await nextTick();
		setActivePinia( createPinia() );
		expect( useLayoutStore().timelineView ).toBe( true );
	} );

	it( 'is for a song in production only', () => {
		expect( animates( { _state: 'production' } ) ).toBe( true );
		expect( animates( { _state: 'beta' } ) ).toBe( false );
		expect( animates( {} ) ).toBe( false );
		expect( animates( null ) ).toBe( false );
	} );
} );
