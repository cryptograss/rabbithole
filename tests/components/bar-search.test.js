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
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => ( { current: globalThis.__on || null } ) } ) );
vi.mock( '../../src/wiki/archive.js', () => ( { settleArchive: async ( n ) => n } ) );
vi.mock( '../../src/wiki/queue.js', () => ( { playWay: vi.fn( async () => ( { menu: 'x', queued: 0 } ) ), queueTrail: vi.fn(), trailToTrack: vi.fn(), playInstead: vi.fn( async () => true ),
	queueTrack: vi.fn( async () => true ), linedUp: () => [] } ) );
vi.mock( '../../src/wiki/search.js', () => ( {
	searchFiles: async () => ( { graph: {}, index: {} } ),
	seek: ( typed ) => {
		const picker = { kind: 'picker', title: 'Samson Grisman', key: 'Samson Grisman' };
		const tape = { kind: 'show', title: 'Sam Bush Live at Town Park on 2019-06-22', by: 'Sam Bush', date: '2019-06-22',
			place: 'Town Park, Telluride, CO', key: 'lma:sbb2019-06-22', tape: 'archive.org/sbb2019-06-22' };
		const loose = { kind: 'show', title: 'Green Lemon Live at Smilefest on 2006-06-02', by: 'Green Lemon', date: '2006-06-02',
			place: 'Smilefest', key: null, tape: 'archive.org/GLemon2006-06-02', cast: [ 'Sam Bush' ], with: [ 'Sam Bush' ] };
		const none = { rows: [], total: 0, closest: false, read: [] };
		return {
			august: { ...none, rows: [ { kind: 'song', title: 'August', play: 'QmAugust' } ], total: 1 },
			samson: { ...none, rows: [ picker ], total: 1 },
			'telluride 2019': { ...none, rows: [ tape, loose ], total: 2 },
			'telluride 2031': { ...none, rows: [ { ...tape, miss: [ '2031' ] }, { ...loose, miss: [ '2031' ] } ], total: 2, closest: true },
			'terrapin telluride 2031': { ...none, rows: [ { ...tape, miss: [ 'terrapin', '2031' ] }, { ...loose, miss: [ 'telluride', '2031' ] } ], total: 2, closest: true },
			'tellurde 2019': { ...none, rows: [ tape ], total: 1, read: [ [ 'tellurde', 'telluride' ] ] },
			bush: { ...none, rows: [ tape ], total: 213 },
		}[ typed.trim() ] || none;
	},
} ) );

import BarSearch from '../../src/components/BarSearch.vue';
import { playInstead, playWay, queueTrack, trailToTrack } from '../../src/wiki/queue.js';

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

/**
 * Justin, #connectome, 28 Dec 2026, 03:19Z: a festival and a year "returned no results, though I know others
 * already appear with those phrases", asked so as to hear whether a friend was on the tapes. What is found is
 * search.js's (tests/song-search.test.js); here, what the box makes of it.
 */
describe( 'what the box says of how it read the words', () => {
	const typing = async ( typed ) => {
		const w = mount( BarSearch, { attachTo: document.body } );
		await w.find( '.rh-search-btn' ).trigger( 'click' );
		await flushPromises();
		await w.find( '.rh-search-input' ).setValue( typed );
		return w;
	};

	it( 'plays a show that is a tape from its row, by its menu, and offers a graph only where the graph draws it', async () => {
		const w = await typing( 'telluride 2019' );
		const rows = w.findAll( '.rh-search-row' );
		expect( rows.map( ( r ) => r.findAll( '.rh-search-act' ).map( ( b ) => b.text() ) ) ).toEqual( [ [ '▶ Play', 'Graph' ], [ '▶ Play' ] ] );
		expect( rows[ 1 ].find( '.rh-search-line' ).text() ).toBe( 'Green Lemon · 2006-06-02 · Smilefest · with Sam Bush' );
		await rows[ 1 ].find( '.rh-search-act.play' ).trigger( 'click' );
		await flushPromises();
		expect( playWay ).toHaveBeenLastCalledWith( [ { play: 'archive.org/GLemon2006-06-02', whole: true } ], { why: 'show' } );
		expect( w.find( '.rh-search-results' ).exists() ).toBe( false );
		w.unmount();
	} );

	// Justin, #connectome, 30 Dec 2026, 17:50Z: now is in the place of the song on; and "an easier / more obvious way to
	// hop around and add steps"
	it( 'offers a song now, next and by a chase, where one is on, and stays open while steps are added', async () => {
		let w = await typing( 'august' );
		expect( w.findAll( '.rh-search-act' ).map( ( b ) => b.text() ) ).toEqual( [ '▶ Play' ] );
		w.unmount();
		globalThis.__on = { _trackCid: 'QmHoss', title: 'Wheel Hoss' };
		w = await typing( 'august' );
		globalThis.__on = null;
		expect( w.findAll( '.rh-search-act' ).map( ( b ) => b.text() ) ).toEqual( [ '▶ Now', 'Next', 'Chase' ] );
		await w.findAll( '.rh-search-act' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( queueTrack ).toHaveBeenLastCalledWith( 'QmAugust' );
		expect( w.find( '.rh-search-said' ).text() ).toBe( 'plays next' );
		await w.findAll( '.rh-search-act' )[ 2 ].trigger( 'click' );
		await flushPromises();
		expect( trailToTrack.mock.calls.at( -1 )[ 0 ] ).toBe( 'QmAugust' );
		expect( w.find( '.rh-search-results' ).exists() ).toBe( true );
		await w.findAll( '.rh-search-act' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( playInstead ).toHaveBeenLastCalledWith( 'QmAugust' );
		expect( w.find( '.rh-search-results' ).exists() ).toBe( false );
		w.unmount();
	} );

	it( 'says so where nothing has every word, and which word each answer lacks', async () => {
		// Each lacking its own: on each.
		const w = await typing( 'terrapin telluride 2031' );
		expect( w.find( '.rh-search-closest' ).text() ).toBe( 'Nothing has every word. The closest:' );
		expect( w.findAll( '.rh-search-miss' ).map( ( m ) => m.text() ) ).toEqual( [ 'without terrapin, 2031', 'without telluride, 2031' ] );
		w.unmount();
		// All lacking the same: once, over them.
		const same = await typing( 'telluride 2031' );
		expect( same.find( '.rh-search-closest' ).text() ).toBe( 'Nothing has every word. These are without 2031:' );
		expect( same.find( '.rh-search-miss' ).exists() ).toBe( false );
		same.unmount();
		const all = await typing( 'telluride 2019' );
		expect( all.find( '.rh-search-closest' ).exists() ).toBe( false );
		expect( all.find( '.rh-search-miss' ).exists() ).toBe( false );
		all.unmount();
	} );

	it( 'says which word it took for another, and how many more answer than are listed', async () => {
		const w = await typing( 'tellurde 2019' );
		expect( w.find( '.rh-search-read' ).text() ).toBe( '“tellurde” read as “telluride”' );
		expect( w.find( '.rh-search-more' ).exists() ).toBe( false );
		await w.find( '.rh-search-input' ).setValue( 'bush' );
		expect( w.find( '.rh-search-read' ).exists() ).toBe( false );
		expect( w.find( '.rh-search-more' ).text() ).toBe( 'and 212 more: another word narrows it' );
		w.unmount();
	} );
} );
