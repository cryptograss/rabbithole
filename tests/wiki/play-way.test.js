// @vitest-environment happy-dom
/**
 * "Play this rabbithole": the songs along a way clicked through the bacon
 * graph, played in the order walked (Justin, #rabbithole, 1 Dec 2026).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => globalThis.__songs } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => globalThis.__walk, WHOLE_WHY: [ 'record', 'show' ] } ) );
vi.mock( '../../src/stores/layout.js', () => ( { useLayoutStore: () => globalThis.__layout } ) );
vi.mock( '../../src/stores/listen.js', () => ( { useListenStore: () => globalThis.__listen } ) );
vi.mock( '../../src/stores/pane.js', () => ( { usePaneStore: () => globalThis.__pane } ) );
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => globalThis.__picker } ) );
vi.mock( '../../src/wiki/api.js', () => ( { performerResults: async () => [], songPageOf: async () => null, trackCidForSong: async () => null } ) );
vi.mock( '../../src/wiki/archive.js', () => ( {
	isArchiveTrack: ( name ) => String( name ).startsWith( 'archive.org/' ),
	// a tape named whole settles on the song asked for
	settleArchive: async ( name, { song } = {} ) => {
		if ( name.includes( 'gone' ) ) {
			throw new Error( 'archive.org has no such tape' );
		}
		return name.split( '/' ).length > 2 ? name : name + '/' + ( song || 'a song' );
	},
	archiveTitle: async () => 'a song',
	archiveParts: ( name ) => {
		const [ , item, file ] = String( name ).match( /^archive\.org\/([^/]+)(?:\/(.+))?$/ ) || [];
		return { item, file: file || null };
	},
	// a tape played whole: its songs in running order
	wholeTape: async ( name ) => {
		if ( name.includes( 'gone' ) ) {
			throw new Error( 'archive.org has no such tape' );
		}
		return [ 'one', 'two', 'three' ].map( ( f ) => name + '/' + f );
	},
} ) );

import { playWay } from '../../src/wiki/queue.js';

const KYLE = { name: 'Kyle Tuttle', instrument: 'banjo' };

beforeEach( () => {
	setActivePinia( createPinia() );
	globalThis.__player = { model: {}, ready: true };
	globalThis.__songs = { playCid: vi.fn( async () => ( {} ) ), queueCid: vi.fn( async () => true ) };
	globalThis.__walk = { mark: vi.fn() };
	globalThis.__layout = { openDock: vi.fn() };
	globalThis.__picker = { giveWay: vi.fn() };
	globalThis.__listen = { ask: vi.fn( async () => {} ) };
} );

describe( 'play this rabbithole', () => {
	it( 'plays the first song now, cold, and lines up each after it behind, saying whom it was reached through', async () => {
		const done = await playWay( [
			{ play: 'QmAugust', song: 'August', via: null },
			{ play: 'archive.org/sgp2025', song: 'Pig in a Pen', via: KYLE },
			{ play: 'QmPaint', song: null, via: null },
		] );
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( 'QmAugust', { play: true } );
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'archive.org/sgp2025/Pig in a Pen', 'QmPaint' ] );
		// the first is played cold, so it starts a rabbithole of its own: nothing marks it
		expect( globalThis.__walk.mark.mock.calls ).toEqual( [
			[ 'archive.org/sgp2025/Pig in a Pen', { ...KYLE, why: 'trail' } ],
			[ 'QmPaint', { why: 'trail' } ],
		] );
		// the rabbithole's own pick stands aside before each, and is held back while they arrive
		expect( globalThis.__picker.giveWay ).toHaveBeenCalledTimes( 3 );
		expect( globalThis.__songs.wayComing ).toBe( false );
		expect( done ).toEqual( { played: 'QmAugust', queued: 2 } );
	} );

	it( 'passes over a song that will not settle or load, and one it has already', async () => {
		globalThis.__songs.queueCid = vi.fn( async ( cid ) => {
			if ( cid === 'QmBroken' ) {
				throw new Error( 'no encoding' );
			}
			return true;
		} );
		const done = await playWay( [
			{ play: 'archive.org/gone', song: null, via: null },
			{ play: 'QmAugust', song: null, via: null },
			{ play: 'QmBroken', song: null, via: null },
			{ play: 'QmAugust', song: null, via: KYLE },
			{ play: 'QmPaint', song: null, via: KYLE },
		] );
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( 'QmAugust', { play: true } );
		expect( done ).toEqual( { played: 'QmAugust', queued: 1 } );
	} );

	it( 'is nothing done where none of it plays', async () => {
		expect( await playWay( [ { play: 'archive.org/gone', song: null, via: null } ] ) ).toBe( null );
		expect( await playWay( [] ) ).toBe( null );
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
	} );

	// Justin, #connectome, 15 Dec 2026, 23:12Z: a show's bacon graph needs a play button; full records "that are
	// anthologies and might not have a common picker from one track to the next. That needs to be in the model"
	it( 'plays a show whole: the tape\'s songs in running order, each the next that night', async () => {
		const done = await playWay( [ { play: 'archive.org/sgp2025', song: null, via: null, whole: true } ], { why: 'show' } );
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( 'archive.org/sgp2025/one', { play: true } );
		expect( globalThis.__walk.mark.mock.calls ).toEqual( [
			[ 'archive.org/sgp2025/two', { why: 'show' } ],
			[ 'archive.org/sgp2025/three', { why: 'show' } ],
		] );
		expect( done ).toEqual( { played: 'archive.org/sgp2025/one', queued: 2 } );
	} );

	it( 'plays a record whole, each track joined to the one before by the record, whoever is on it', async () => {
		await playWay( [ { play: 'QmOne', song: null, via: null }, { play: 'QmTwo', song: null, via: null } ], { why: 'record' } );
		expect( globalThis.__walk.mark.mock.calls ).toEqual( [ [ 'QmTwo', { why: 'record' } ] ] );
	} );

	it( 'passes over a tape archive.org will not list, and plays what else there is', async () => {
		const done = await playWay( [ { play: 'archive.org/gone', song: null, via: null, whole: true }, { play: 'QmAugust', song: null, via: null } ], { why: 'show' } );
		expect( done ).toEqual( { played: 'QmAugust', queued: 0 } );
	} );

	// Justin, #connectome, 17 Dec 2026, 03:57Z: "I clicked the big play button at the center node, and it immediately
	// deleted my old rabbithole and started a new one, instead of bringing up the "now, next, chase" menu"
	it( 'asks first where a show played whole would cut off the song on now, the rest of the night to follow', async () => {
		globalThis.__player = { model: {}, ready: true, playing: true, song: { _trackCid: 'QmAugust' } };
		const done = await playWay( [ { play: 'archive.org/lsm2009', song: null, via: null, whole: true } ], { why: 'show' } );
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		expect( globalThis.__songs.queueCid ).not.toHaveBeenCalled();
		expect( globalThis.__walk.mark ).not.toHaveBeenCalled();
		expect( globalThis.__listen.ask ).toHaveBeenCalledWith( 'archive.org/lsm2009/one', 'a song', null,
			[ 'archive.org/lsm2009/two', 'archive.org/lsm2009/three' ], 'show', 'and the 2 songs after it that night' );
		expect( done ).toEqual( { asked: 'archive.org/lsm2009/one', queued: 0 } );
	} );

	it( 'asks first for a record played whole too, the rest joined by the record', async () => {
		globalThis.__player = { model: {}, ready: true, playing: true, song: { _trackCid: 'QmAugust' } };
		await playWay( [ { play: 'QmOne', song: 'Hell', via: null }, { play: 'archive.org/gone', song: null, via: null }, { play: 'QmTwo', song: null, via: null } ],
			{ why: 'record' } );
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		expect( globalThis.__listen.ask ).toHaveBeenCalledWith( 'QmOne', 'Hell', null, [ 'QmTwo' ], 'record', 'and the song after it on the record' );
	} );

	it( 'plays a show whole at once where nothing would be cut off: paused, or nothing on', async () => {
		globalThis.__player = { model: {}, ready: true, playing: false, song: { _trackCid: 'QmAugust' } };
		await playWay( [ { play: 'archive.org/lsm2009', song: null, via: null, whole: true } ], { why: 'show' } );
		expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( 'archive.org/lsm2009/one', { play: true } );
	} );

	it( 'still plays a way walked through the graph at once: "Play this rabbithole" is its own asking', async () => {
		globalThis.__player = { model: {}, ready: true, playing: true, song: { _trackCid: 'QmAugust' } };
		await playWay( [ { play: 'QmPaint', song: null, via: null }, { play: 'QmSilver', song: null, via: KYLE } ] );
		expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( 'QmPaint', { play: true } );
	} );
} );
