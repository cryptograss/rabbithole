/**
 * The way to what was said of a video, from wherever it was played.
 *
 * Justin, #rabbithole, 15 Dec 2026, 19:34Z: "If you play a video from the DK
 * front page or bacon graphs, it is easy to get to the tiding to see the
 * comments?" It was not: the talk was on the video's own page, and a video
 * played from a tile or a graph is not on its page. So the corner picture
 * has a button with the count on it, the page has one beside Play, and one
 * answer from magenta serves both (stores/deliveries.js).
 */
// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

import { useDeliveriesStore } from '../../src/stores/deliveries.js';
import { useLayoutStore } from '../../src/stores/layout.js';
import { usePaneStore } from '../../src/stores/pane.js';
import { usePlayerStore } from '../../src/stores/player.js';
import VideoStage from '../../src/components/VideoStage.vue';
import PaneRelease from '../../src/components/pane/PaneRelease.vue';

const CID = 'bafyvideo';
const TIDING = 'https://magenta.pickipedia.xyz/tidings/5c04b444/';
const VIDEO = {
	cid: CID, kind: 'video', title: 'IBMA 2022 pickin\' crew', page: 'Release:' + CID, by: 'JMyles', at: '2026-12-01T00:00:00Z',
	performers: [], tracks: [], description: '', hls: 'https://gateway.example/ipfs/' + CID + '/master.m3u8',
};

/** magenta's answer for a release: shared with two comments, or not shared. */
let shared;
let asks;

beforeEach( () => {
	setActivePinia( createPinia() );
	shared = true;
	asks = 0;
	globalThis.fetch = vi.fn( async ( url ) => {
		if ( String( url ).includes( '/api/wiki/tiding/' ) ) {
			asks++;
			expect( String( url ) ).toContain( 'title=Release%3A' + CID );
			return { ok: true, json: async () => ( shared
				? { tiding: TIDING, score: 3, comments: 2, recent: [ { who: 'skyler', text: '0:41 that slide!', at: '2026-12-02T00:00:00Z', href: TIDING + '#c1', kind: 'comment' } ] }
				: { tiding: null } ) };
		}
		return { ok: true, json: async () => ( { query: { pages: [] } } ) };
	} );
	Element.prototype.scrollIntoView = vi.fn();
} );

describe( 'what was said of a release', () => {
	it( 'is asked of magenta once, kept, and asked afresh only when told to', async () => {
		const deliveries = useDeliveriesStore();
		expect( CID in deliveries.talks ).toBe( false );                   // not answered yet
		await Promise.all( [ deliveries.askTalk( CID ), deliveries.askTalk( CID ) ] );
		expect( asks ).toBe( 1 );
		expect( deliveries.talks[ CID ] ).toMatchObject( { tiding: TIDING, comments: 2 } );
		await deliveries.askTalk( CID, { again: true } );
		expect( asks ).toBe( 2 );
	} );

	it( 'is null for a release not shared on Tidings, and when magenta does not answer', async () => {
		const deliveries = useDeliveriesStore();
		shared = false;
		await deliveries.askTalk( CID );
		expect( deliveries.talks[ CID ] ).toBeNull();
		globalThis.fetch = vi.fn( async () => {
			throw new Error( 'down' );
		} );
		await deliveries.askTalk( 'bafyother' );
		expect( deliveries.talks.bafyother ).toBeNull();
	} );
} );

describe( 'the corner picture\'s way to the talk', () => {
	function playing() {
		const player = usePlayerStore();
		// The player as the stores read it: a model whose state says what is on (stores/player.js).
		player.model = { state: { song: { _trackCid: CID, _video: { file: 'https://gateway.example/ipfs/' + CID + '/video.mp4', poster: '' } },
			status: 'STOPPED', time: 0, duration: 0 } };
		return mount( VideoStage, { attachTo: document.body } );
	}

	it( 'has the count on it once the video is known to be shared, and opens the video\'s page at its talk', async () => {
		const w = playing();
		expect( w.find( '.rh-video-talk' ).exists() ).toBe( false );       // nothing said to be there until magenta says so
		await flushPromises();
		const chip = w.find( '.rh-video-talk' );
		expect( chip.text() ).toBe( '💬 2' );
		expect( chip.attributes( 'aria-label' ) ).toMatch( /2 comments/ );

		const deliveries = useDeliveriesStore();
		const openRelease = vi.spyOn( usePaneStore(), 'openRelease' ).mockImplementation( () => {} );
		const layout = useLayoutStore();
		layout.stopTraversing();
		await chip.trigger( 'click' );
		expect( openRelease ).toHaveBeenCalledWith( CID );
		expect( deliveries.toTalk ).toBe( CID );
		expect( layout.traverse ).toBe( 'bacon' );                         // the page of what is playing: back to the music
		w.unmount();
	} );

	it( 'has no such button for a video nobody shared', async () => {
		shared = false;
		const w = playing();
		await flushPromises();
		expect( w.find( '.rh-video-talk' ).exists() ).toBe( false );
		w.unmount();
	} );
} );

describe( 'a release\'s own page', () => {
	function page() {
		const deliveries = useDeliveriesStore();
		vi.spyOn( deliveries, 'load' ).mockImplementation( () => Promise.resolve() );
		deliveries.catalog = { items: [ VIDEO ], byCid: { [ CID ]: VIDEO } };
		return mount( PaneRelease, { props: { cid: CID }, attachTo: document.body } );
	}

	it( 'has a button to its talk beside Play, with the count, which brings the talk into view', async () => {
		const w = page();
		await flushPromises();
		const to = w.find( '.rel-totalk' );
		expect( to.text() ).toBe( '💬 2 said' );
		expect( w.find( '.rel-talk .rel-said li .rel-text' ).text() ).toBe( '0:41 that slide!' );
		expect( Element.prototype.scrollIntoView ).not.toHaveBeenCalled();
		await to.trigger( 'click' );
		expect( Element.prototype.scrollIntoView ).toHaveBeenCalledTimes( 1 );
		expect( Element.prototype.scrollIntoView.mock.instances[ 0 ] ).toBe( w.find( '.rel-talk' ).element );
		w.unmount();
	} );

	it( 'opened for its talk, goes there once the talk is in, and only once', async () => {
		const deliveries = useDeliveriesStore();
		deliveries.toTalk = CID;
		const w = page();
		await flushPromises();
		expect( Element.prototype.scrollIntoView ).toHaveBeenCalledTimes( 1 );
		expect( deliveries.toTalk ).toBeNull();
		// Asked afresh as the page opens, though the corner picture may have asked already.
		expect( asks ).toBe( 1 );
		w.unmount();
	} );

	it( 'says so where nobody has shared it, and offers no button to a talk that is not there', async () => {
		shared = false;
		const w = page();
		await flushPromises();
		expect( w.find( '.rel-totalk' ).exists() ).toBe( false );
		expect( w.find( '.rel-talk' ).text() ).toMatch( /Not shared on\s+Tidings\s+yet/ );
		w.unmount();
	} );
} );
