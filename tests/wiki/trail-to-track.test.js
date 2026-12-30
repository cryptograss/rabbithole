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
	songPageOf: async ( cid ) => ( { QmPaint: 'Song:Paint Exchange', QmPaintLive: 'Song:Paint Exchange', QmAugust: 'Song:August', QmReuben: 'Song:Reuben\'s Train' }[ cid ] || null ),
	trackCidForSong: async ( song ) => ( { 'Song:August': 'QmAugust', 'Song:Paint Exchange': 'QmPaint', 'Song:Reuben\'s Train': 'QmReuben' }[ song ] || null ),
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

import { linedUp, queueBehind, queueTrack, queueTrail, towards, trailStart, trailToTrack, bandOf } from '../../src/wiki/queue.js';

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
	it( 'goes by who is on the recording where its Song page says nobody', async () => {
		// "Chase to here" to Reuben's Train warped, with Harry on the song before it: a traditional's page has no band
		globalThis.__tracks.QmReuben = { title: 'Reuben\'s Train (from web3summit)', ensemble: { 'Harry Clark': [ 'mandolin' ] } };
		expect( await trailToTrack( 'QmReuben' ) ).toEqual( { hops: 2, queued: 2, end: 'QmReuben' } );
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'QmPaint', 'QmReuben' ] );
		expect( globalThis.__pane.trail.hops.at( -1 ).to ).toBe( 'Reuben\'s Train (from web3summit)' );
	} );

	it( 'goes to the recording that was pressed, where its Song page is of another one', async () => {
		globalThis.__tracks.QmPaintLive = { title: 'Paint Exchange, live', ensemble: { 'Harry Clark': [ 'mandolin' ] } };
		expect( await trailToTrack( 'QmPaintLive' ) ).toEqual( { hops: 2, queued: 2, end: 'QmPaintLive' } );
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'QmPaint', 'QmPaintLive' ] );
		// and by its page's band, where the recording says nobody
		globalThis.__songs.queueCid.mockClear();
		globalThis.__tracks.QmPaintLive = { title: 'Paint Exchange, live', ensemble: {} };
		expect( await trailToTrack( 'QmPaintLive' ) ).toEqual( { hops: 1, queued: 1, end: 'QmPaintLive' } );
	} );

	it( 'goes there through the people on it, by a green tape, and queues each song on the way', async () => {
		const said = [];
		const found = await trailToTrack( ROCKYGRASS, ( m ) => said.push( m ) );
		expect( found ).toEqual( { hops: 3, queued: 3, end: ROCKYGRASS } );
		// August -> Paint Exchange (Justin) -> a song of Harry's night (Harry), not its tuning -> the RockyGrass song (Sharon)
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'QmPaint', 'archive.org/harrys-night/harrys-night-02', ROCKYGRASS ] );
		expect( globalThis.__walk.mark.mock.calls.map( ( c ) => [ c[ 1 ].name, c[ 1 ].why ] ) ).toEqual( [
			[ 'Justin Myles Holmes', 'trail' ], [ 'Harry Clark', 'trail' ], [ 'Sharon Gilchrist', 'trail' ] ] );
		// the pane's trail says each place by what it is called
		expect( globalThis.__pane.trail.hops.map( ( h ) => h.to ) ).toEqual( [ 'Paint Exchange', 'Pig in a Pen', 'Pig in a Pen' ] );
		expect( said.at( -1 ) ).toBe( '3 hops, 3 queued' );
	} );

	// (it said "nobody known on that track to trail to", and lined up nothing; a step asked for is a step made)
	it( 'warps there where nobody is known on the track, or nothing playable joins the two, and says so', async () => {
		globalThis.__tracks[ 'archive.org/nobody/x' ] = { title: 'x', ensemble: {} };
		globalThis.__tracks[ 'archive.org/island/y' ] = { title: 'y', ensemble: { 'Nobody We Know': [] } };
		for ( const cid of [ 'archive.org/nobody/x', 'archive.org/island/y' ] ) {
			const said = [];
			expect( await trailToTrack( cid, ( m ) => said.push( m ) ) ).toEqual( { hops: 0, queued: 1, end: cid, warp: true } );
			expect( globalThis.__walk.mark ).toHaveBeenLastCalledWith( cid, { why: 'warp' } );
			expect( said.at( -1 ) ).toBe( 'nothing playable joins them, so the rabbit warps' );
		}
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'archive.org/nobody/x', 'archive.org/island/y' ] );
	} );

	it( 'takes back its word for one that will not load', async () => {
		globalThis.__tracks[ 'archive.org/nobody/x' ] = { title: 'x', ensemble: {} };
		globalThis.__walk.forget = vi.fn();
		globalThis.__songs.queueCid = vi.fn( async () => {
			throw new Error( 'gone' );
		} );
		expect( await trailToTrack( 'archive.org/nobody/x' ) ).toBe( null );
		expect( globalThis.__walk.forget ).toHaveBeenCalledWith( 'archive.org/nobody/x' );
	} );

	it( 'starts from a song of a tape playing now, as a place of its own', async () => {
		globalThis.__songs.current = { title: 'Pig in a Pen', _trackCid: ROCKYGRASS, ensemble: { 'Sharon Gilchrist': [], 'Samson Grisman': [] } };
		const found = await queueTrail( 'Song:Paint Exchange' );
		expect( found ).toEqual( { hops: 2, queued: 2, end: 'QmPaint' } );
		expect( globalThis.__songs.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'archive.org/harrys-night/harrys-night-02', 'QmPaint' ] );
	} );
} );

// Justin, #connectome, 30 Dec 2026, 05:03Z: "next" is the very next song, not after the rest of the show; a chase is
// "the shortest path from this song to the one I've select[ed]". 17:50Z: a chase "by default ... needs to go at the end of
// the rabbithole", from the last song lined up, and after this song where it is sent there.
describe( 'next, and the chase, where something is lined up already', () => {
	const REST = [ 'archive.org/tonight/05', 'archive.org/tonight/06' ];
	const placed = () => globalThis.__songs.queueCid.mock.calls.map( ( c ) => [ c[ 0 ], ( c[ 1 ] || {} ).after ] );
	beforeEach( () => {
		globalThis.__songs.queuedCids = REST.slice();
		globalThis.__walk.markOf = () => ( { why: 'show' } );
		globalThis.__player.upNext = [ { _trackCid: REST[ 0 ] }, { _trackCid: REST[ 1 ], title: 'Shady Grove', ensemble: { 'Sharon Gilchrist': [] } } ];
	} );

	it( 'puts a song asked for next straight after the song on now, one already lined up too', async () => {
		await queueTrack( 'QmPaint' );
		await queueTrack( REST[ 1 ] );
		expect( placed() ).toEqual( [ [ 'QmPaint', null ], [ REST[ 1 ], null ] ] );
		expect( globalThis.__walk.mark.mock.calls ).toEqual( [ [ 'QmPaint', { why: 'next' } ], [ REST[ 1 ], { why: 'next' } ] ] );
	} );

	it( 'keeps what follows a song straight behind it, in order, past one that will not load', async () => {
		globalThis.__walk.forget = vi.fn();
		globalThis.__songs.queueCid = vi.fn( async ( cid ) => {
			if ( cid === 'QmGone' ) {
				throw new Error( 'gone' );
			}
			return true;
		} );
		await queueBehind( [ 'QmA', 'QmGone', 'QmB' ], 'show', { after: 'QmFirst' } );
		expect( placed() ).toEqual( [ [ 'QmA', 'QmFirst' ], [ 'QmGone', 'QmA' ], [ 'QmB', 'QmA' ] ] );
	} );

	it( 'chases from the song on now where it is sent there, each song of the way straight after the one before it', async () => {
		await trailToTrack( ROCKYGRASS, () => {}, { last: false } );
		const on = 'archive.org/harrys-night/harrys-night-02';
		expect( placed() ).toEqual( [ [ 'QmPaint', null ], [ on, 'QmPaint' ], [ ROCKYGRASS, on ] ] );
	} );

	it( 'chases from the last song lined up, and behind it, unless it is told otherwise', async () => {
		const found = await trailToTrack( 'QmPaint' );
		// Sharon, on Shady Grove, to Harry's night, to Paint Exchange: not from August, which Justin is on with Paint Exchange
		expect( placed() ).toEqual( [ [ 'archive.org/harrys-night/harrys-night-02', undefined ], [ 'QmPaint', undefined ] ] );
		expect( found.hops ).toBe( 2 );
	} );

	it( 'to a song lined up already, adds none of the way to it, and says where it is', async () => {
		const said = [];
		globalThis.__tracks[ REST[ 1 ] ] = { title: 'Shady Grove', ensemble: { 'Sharon Gilchrist': [] } };
		expect( await trailToTrack( REST[ 1 ], ( m ) => said.push( m ) ) ).toBe( null );
		expect( said.at( -1 ) ).toBe( 'it is the last song lined up already' );
		globalThis.__songs.queuedCids = [ 'QmPaint', REST[ 1 ] ];
		expect( await trailToTrack( 'QmPaint', ( m ) => said.push( m ) ) ).toBe( null );
		expect( said.at( -1 ) ).toBe( 'it is lined up already' );
		expect( placed() ).toEqual( [] );
	} );

	it( 'says what it lined up and where, under the player, since the question is gone by then', async () => {
		globalThis.__songs.queueCid = vi.fn( async ( cid ) => {
			globalThis.__songs.queuedCids.push( cid );
			globalThis.__player.upNext.push( { _trackCid: cid, title: { QmPaint: 'Paint Exchange' }[ cid ] || 'Pig in a Pen' } );
			return true;
		} );
		await trailToTrack( 'QmPaint' );
		expect( globalThis.__picker.moved ).toEqual( { lined: [ 'Pig in a Pen', 'Paint Exchange' ], last: true, warp: false } );
	} );

	it( 'counts as lined up neither the rabbithole\'s own pick nor a step back along the walk', () => {
		globalThis.__picker.ours = REST[ 0 ];
		expect( linedUp() ).toEqual( [ REST[ 1 ] ] );
		globalThis.__walk.markOf = () => ( { step: 3 } );
		expect( linedUp() ).toEqual( [] );
	} );
} );

describe( 'the way towards a picker nobody on now shares a song with', () => {
	it( 'is the first song of the shortest one, and whom it goes by', async () => {
		// August (Justin) -> Paint Exchange (Harry) -> Harry's night, where Sharon is; Samson is one night on from her
		expect( await towards( 'Sharon Gilchrist' ) ).toEqual( { song: 'Song:Paint Exchange', cid: 'QmPaint', with: 'Justin Myles Holmes', hops: 2 } );
		expect( ( await towards( 'Samson Grisman' ) ).hops ).toBe( 3 );
	} );
	it( 'is none where they are on this song, where there is no way, or where the mix leaves the way out', async () => {
		expect( await towards( 'Justin Myles Holmes' ) ).toBe( null );
		expect( await towards( 'Nobody Known' ) ).toBe( null );
		expect( await towards( 'Sharon Gilchrist', { shows: false } ) ).toBe( null );
		expect( await towards( 'Sharon Gilchrist', { records: false } ) ).toBe( null );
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
