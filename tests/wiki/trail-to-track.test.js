// @vitest-environment happy-dom
/**
 * "Chase to here" to a track with no Song page: a song of a tape, most of the time (Justin, #connectome, 15 Dec
 * 2026, 23:12Z: "If I find a song from the show and click play, and then "Chase to Here", I get "no song page for
 * that track to trail to". OK, but even if there's no _song_ page, we can still craft a rabbithole to get there").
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

// The wiki's performer graph: two studio songs, Justin on both, Harry on Paint Exchange.
const performer = ( song, person, instrument ) => [ `${ song }# ${ person }`, { printouts: { 'Has performer': [ { fulltext: person } ], 'Has instrument': [ instrument ] } } ];
vi.mock( '../../src/wiki/api.js', () => ( {
	performerResults: async () => Object.fromEntries( [
		performer( 'Song:August', 'Justin Myles Holmes', 'guitar' ),
		performer( 'Song:Paint Exchange', 'Justin Myles Holmes', 'guitar' ),
		performer( 'Song:Paint Exchange', 'Harry Clark', 'mandolin' ),
	] ),
	songPageOf: async ( cid ) => ( { QmPaint: 'Song:Paint Exchange', QmAugust: 'Song:August' }[ cid ] || null ),
	trackCidForSong: async ( song ) => ( { 'Song:August': 'QmAugust', 'Song:Paint Exchange': 'QmPaint' }[ song ] || null ),
	loadTrack: async ( cid ) => globalThis.__tracks[ cid ],
} ) );

// graph.json: Harry and Sharon on a green tape; Sharon and Samson on the night the chase is to.
vi.mock( '../../src/wiki/archive.js', async ( original ) => ( {
	...( await original() ),
	baconGraph: async () => ( {
		people: [ [ 'Harry Clark' ], [ 'Sharon Gilchrist' ], [ 'Samson Grisman' ] ],
		music: [ [ 'lma:harrys-night', 'show', 'A band', '2024-01-01', 'A night', 2 ], [ 'lma:sgp2025', 'show', 'Sam Grisman Project', '2025-07-27', 'RockyGrass', 2 ] ],
		cast: [ [ [ 0, '' ], [ 1, '' ] ], [ [ 1, '' ], [ 2, '' ] ] ],
	} ),
	archiveItem: async ( item ) => ( { files: [
		{ name: item + '-01.flac', source: 'original', track: '1', title: 'Tuning', length: '40' },
		{ name: item + '-02.flac', source: 'original', track: '2', title: 'Pig in a Pen', length: '300' },
		{ name: item + '-02.mp3', source: 'derivative', original: item + '-02.flac', format: 'VBR MP3' },
		{ name: item + '-01.mp3', source: 'derivative', original: item + '-01.flac', format: 'VBR MP3' },
	] } ),
} ) );

import { queueTrail, trailStart, trailToTrack, bandOf } from '../../src/wiki/queue.js';

const ROCKYGRASS = 'archive.org/sgp2025/sgp2025-02';

beforeEach( () => {
	setActivePinia( createPinia() );
	globalThis.__player = { model: {}, ready: true };
	globalThis.__songs = {
		current: { title: 'August', _trackCid: 'QmAugust', ensemble: { 'Justin Holmes': [ 'guitar' ] } },
		queuedCids: [], isReady: async () => true, queueCid: vi.fn( async () => true ),
	};
	globalThis.__walk = { mark: vi.fn(), hops: [ { cid: 'QmAugust' } ], cut: [] };
	globalThis.__pane = {};
	globalThis.__picker = { giveWay: vi.fn() };
	globalThis.__tracks = { [ ROCKYGRASS ]: { title: 'Pig in a Pen', ensemble: { 'Sharon Gilchrist': [], 'Samson Grisman': [] } } };
} );

describe( 'chase to a track with no Song page', () => {
	it( 'goes there through the people on it, by a green tape, and queues each song on the way', async () => {
		const said = [];
		const found = await trailToTrack( ROCKYGRASS, ( m ) => said.push( m ) );
		expect( found ).toEqual( { hops: 3, queued: 3 } );
		// August -> Paint Exchange (Justin) -> a song of Harry's night (Harry), not its tuning -> the RockyGrass song (Sharon)
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'QmPaint', 'archive.org/harrys-night/harrys-night-02', ROCKYGRASS ] );
		expect( globalThis.__walk.mark.mock.calls.map( ( c ) => [ c[ 1 ].name, c[ 1 ].why ] ) ).toEqual( [
			[ 'Justin Myles Holmes', 'trail' ], [ 'Harry Clark', 'trail' ], [ 'Sharon Gilchrist', 'trail' ] ] );
		// the pane's trail says each place by what it is called
		expect( globalThis.__pane.trail.hops.map( ( h ) => h.to ) ).toEqual( [ 'Paint Exchange', 'Pig in a Pen', 'Pig in a Pen' ] );
		expect( said.at( -1 ) ).toBe( '3 hops, 3 queued' );
	} );

	it( 'says so where nobody is known on the track', async () => {
		globalThis.__tracks[ 'archive.org/nobody/x' ] = { title: 'x', ensemble: {} };
		const said = [];
		expect( await trailToTrack( 'archive.org/nobody/x', ( m ) => said.push( m ) ) ).toBe( null );
		expect( said.at( -1 ) ).toBe( 'nobody known on that track to trail to' );
	} );

	it( 'starts from a song of a tape playing now, as a place of its own', async () => {
		globalThis.__songs.current = { title: 'Pig in a Pen', _trackCid: ROCKYGRASS, ensemble: { 'Sharon Gilchrist': [], 'Samson Grisman': [] } };
		const found = await queueTrail( 'Song:Paint Exchange' );
		expect( found ).toEqual( { hops: 2, queued: 2 } );
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'archive.org/harrys-night/harrys-night-02', 'QmPaint' ] );
	} );
} );

describe( 'where a trail starts', () => {
	const graph = { band: { 'Song:August': { 'Justin Myles Holmes': [ 'guitar' ] } } };
	it( 'is a studio song\'s page, else the song itself with who is on it', () => {
		expect( trailStart( graph, { title: 'August', _trackCid: 'QmAugust' } ) ).toEqual( { key: 'Song:August', name: 'August', places: {} } );
		expect( trailStart( graph, { title: 'August', _trackCid: 'archive.org/x/y', ensemble: { Kyle: [ 'banjo' ] } } ) )
			.toEqual( { key: 'archive.org/x/y', name: 'August', places: { 'archive.org/x/y': { Kyle: [ 'banjo' ] } } } );
		expect( trailStart( graph, { title: 'Nobody', _trackCid: 'QmN', ensemble: {} } ) ).toBe( null );
		// a track called otherwise than its page: the page the wiki says
		expect( trailStart( graph, { title: 'Augst', _trackCid: 'QmAugust' }, 'Song:August' ).key ).toBe( 'Song:August' );
		expect( trailStart( graph, null ) ).toBe( null );
	} );
	it( 'reads an ensemble as a band', () => {
		expect( bandOf( { ' Kyle ': [ 'banjo', 7 ], '': [], Fred: 'fiddle' } ) ).toEqual( { Kyle: [ 'banjo' ], Fred: [] } );
	} );
} );
