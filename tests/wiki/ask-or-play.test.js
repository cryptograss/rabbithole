// @vitest-environment happy-dom
/**
 * A track asked for from anywhere: it plays, or it asks.
 *
 * Justin, #rabbithole 15 Nov 2026, item 36: "I'm still not getting options
 * when I click any of the 'listen in rabbithole' buttons, on a page or in
 * a bacon graph." A connectome in the pane or in the drawer played its
 * pick straight over whatever was on; only the pane's own buttons asked.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => globalThis.__songs } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => globalThis.__walk } ) );
vi.mock( '../../src/stores/layout.js', () => ( { useLayoutStore: () => globalThis.__layout } ) );
vi.mock( '../../src/stores/listen.js', () => ( { useListenStore: () => globalThis.__listen } ) );
vi.mock( '../../src/stores/pane.js', () => ( { usePaneStore: () => globalThis.__pane } ) );
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => globalThis.__picker } ) );
vi.mock( '../../src/stores/showmenu.js', () => ( { useShowMenuStore: () => globalThis.__shows } ) );
vi.mock( '../../src/wiki/archive.js', async ( actual ) => ( { ...await actual(), archiveTitle: async () => null,
	settleArchive: async ( cid ) => ( cid.split( '/' ).length > 2 ? cid : cid + '/first.flac' ) } ) );
vi.mock( '../../src/wiki/api.js', () => ( {
	performerResults: async () => [],
	songPageOf: async () => null,
	trackCidForSong: async () => null,
} ) );

import { askOrPlay } from '../../src/wiki/queue.js';

const AUGUST = 'QmAugust';
const SILVER = 'QmSilver';

function world( { playing = false, on = AUGUST } = {} ) {
	globalThis.__player = { playing, song: on ? { _trackCid: on } : null };
	globalThis.__songs = { playCid: vi.fn( async () => ( {} ) ) };
	globalThis.__walk = { mark: vi.fn() };
	globalThis.__layout = { openDock: vi.fn(), stopTraversing: vi.fn(), startTraversing: vi.fn() };
	globalThis.__listen = { ask: vi.fn( async () => {} ) };
	globalThis.__pane = { open: vi.fn() };
	globalThis.__shows = { open: vi.fn( async () => true ) };
	globalThis.__picker = { giveWay: vi.fn() };
}

describe( 'askOrPlay', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	it( 'asks the three questions when something else is playing', async () => {
		world( { playing: true } );
		await askOrPlay( SILVER, { name: 'Harry Clark', instrument: 'mandolin' } );
		expect( globalThis.__listen.ask ).toHaveBeenCalledWith( SILVER, null, { name: 'Harry Clark', instrument: 'mandolin' } );
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
	} );

	it( 'just plays when the dock is quiet, and says who was followed there', async () => {
		world( { playing: false } );
		await askOrPlay( SILVER, { name: 'Harry Clark', instrument: 'mandolin' } );
		expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
		expect( globalThis.__walk.mark ).toHaveBeenCalledWith( SILVER, { name: 'Harry Clark', instrument: 'mandolin' } );
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( SILVER, { play: true } );
	} );

	// Justin, #connectome, 30 Dec 2026, 16:24Z: "if I come across a show on a graph, and I click the play button, I'd
	// rather have it bring up the show list and let me 'now, next, chase' it instead of just assuming I want the first
	// track"
	it( 'opens a show\'s list where a show is asked for, a song on or not, and plays none of it', async () => {
		const via = { name: 'Sam Bush', instrument: 'mandolin' };
		for ( const playing of [ true, false ] ) {
			world( { playing } );
			await askOrPlay( 'archive.org/tnj2006', via );
			expect( globalThis.__shows.open ).toHaveBeenCalledWith( 'archive.org/tnj2006', { via } );
			expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
			expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		}
	} );

	it( 'asks about a song of a show by itself, and a visit by a show\'s link plays without the list', async () => {
		world( { playing: true } );
		await askOrPlay( 'archive.org/tnj2006/03.flac' );
		expect( globalThis.__listen.ask ).toHaveBeenCalledWith( 'archive.org/tnj2006/03.flac', null, null );
		world();
		await askOrPlay( 'archive.org/tnj2006', null, null, { menu: false } );
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( 'archive.org/tnj2006/first.flac', { play: true } );
		expect( globalThis.__shows.open ).not.toHaveBeenCalled();
	} );

	it( 'does not ask about the song already playing: it plays it again', async () => {
		world( { playing: true, on: AUGUST } );
		await askOrPlay( AUGUST );
		expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( AUGUST, { play: true } );
	} );

	it( 'with songs lined up behind it, plays it from the top and leaves them where they are; paused, another is asked about', async () => {
		world( { playing: false, on: AUGUST } );
		globalThis.__songs.queuedCids = [ SILVER ];
		globalThis.__walk.markOf = () => ( { why: 'next' } );
		globalThis.__player.model = { seekToTime: vi.fn(), play: vi.fn() };
		await askOrPlay( AUGUST );
		expect( globalThis.__player.model.seekToTime ).toHaveBeenCalledWith( 0 );
		expect( globalThis.__player.model.play ).toHaveBeenCalled();
		await askOrPlay( 'QmPaint' );
		expect( globalThis.__listen.ask ).toHaveBeenCalledWith( 'QmPaint', null, null );
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
	} );
} );
