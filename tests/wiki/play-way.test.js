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
vi.mock( '../../src/stores/showmenu.js', () => ( { useShowMenuStore: () => globalThis.__shows } ) );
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
	globalThis.__shows = { open: vi.fn( async () => true ), openRecord: vi.fn( async () => true ) };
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
	// Justin, #connectome, 17 Dec 2026, 04:50Z: "for full shows, wherever they appear, let's have a dropdown menu"
	it( 'opens a show\'s menu, nothing played or queued, with nothing on as with a song on', async () => {
		for ( const playing of [ false, true ] ) {
			globalThis.__player = { model: {}, ready: true, playing, song: playing ? { _trackCid: 'QmAugust' } : null };
			globalThis.__shows.open.mockClear();
			const done = await playWay( [ { play: 'archive.org/sgp2025', song: null, via: null, whole: true } ], { why: 'show' } );
			expect( globalThis.__shows.open ).toHaveBeenCalledWith( 'archive.org/sgp2025' );
			expect( done ).toEqual( { menu: 'sgp2025', queued: 0 } );
		}
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		expect( globalThis.__songs.queueCid ).not.toHaveBeenCalled();
		expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
	} );

	// Justin, #connectome, 29 Dec 2026, 03:59Z: "when you get to a record and click its play button, rather than just
	// playing right away, it makes more sense to show the track list with now/next/chase, like we do for a show"
	it( 'opens a record\'s menu of its tracks, nothing played or queued, with nothing on as with a song on', async () => {
		for ( const playing of [ false, true ] ) {
			globalThis.__player = { model: {}, ready: true, playing, song: playing ? { _trackCid: 'QmAugust' } : null };
			globalThis.__shows.openRecord.mockClear();
			const done = await playWay( [ { play: 'QmOne', song: 'Hell', via: null }, { play: 'archive.org/gone', song: null, via: null }, { play: 'QmTwo', song: null, via: null } ],
				{ why: 'record', title: 'Vowel Sounds' } );
			expect( globalThis.__shows.openRecord ).toHaveBeenCalledWith( { title: 'Vowel Sounds', songs: [ { cid: 'QmOne', title: 'Hell' }, { cid: 'QmTwo', title: null } ] } );
			expect( done ).toEqual( { menu: 'Vowel Sounds', queued: 0 } );
		}
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		expect( globalThis.__songs.queueCid ).not.toHaveBeenCalled();
		expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
	} );

	it( 'a visit by a record\'s link plays it whole, each track joined to the one before by the record, whoever is on it', async () => {
		await playWay( [ { play: 'QmOne', song: null, via: null }, { play: 'QmTwo', song: null, via: null } ], { why: 'record', menu: false } );
		expect( globalThis.__walk.mark.mock.calls ).toEqual( [ [ 'QmTwo', { why: 'record' } ] ] );
		expect( globalThis.__shows.openRecord ).not.toHaveBeenCalled();
	} );

	it( 'passes over a tape archive.org will not list, and plays what else there is', async () => {
		const done = await playWay( [ { play: 'archive.org/gone', song: null, via: null, whole: true }, { play: 'QmAugust', song: null, via: null } ], { why: 'record' } );
		expect( done ).toEqual( { played: 'QmAugust', queued: 0 } );
	} );

	it( 'asks first for a record with one track that plays: it is a song', async () => {
		globalThis.__player = { model: {}, ready: true, playing: true, song: { _trackCid: 'QmAugust' } };
		await playWay( [ { play: 'QmOne', song: 'Hell', via: null }, { play: 'archive.org/gone', song: null, via: null } ],
			{ why: 'record' } );
		expect( globalThis.__songs.playCid ).not.toHaveBeenCalled();
		expect( globalThis.__listen.ask ).toHaveBeenCalledWith( 'QmOne', 'Hell', null, [], 'record', null );
	} );

	it( 'still plays a way walked through the graph at once: "Play this rabbithole" is its own asking', async () => {
		globalThis.__player = { model: {}, ready: true, playing: true, song: { _trackCid: 'QmAugust' } };
		await playWay( [ { play: 'QmPaint', song: null, via: null }, { play: 'QmSilver', song: null, via: KYLE } ] );
		expect( globalThis.__listen.ask ).not.toHaveBeenCalled();
		expect( globalThis.__songs.playCid ).toHaveBeenCalledWith( 'QmPaint', { play: true } );
	} );
} );
