// @vitest-environment happy-dom
/**
 * A playlist in the address: ?tracks=<name>|<name>|… (playlist-order.js).
 *
 * Justin, #general, 11 Dec 2026, of delivery-kid's front end: "be able to
 * use that interface to populate a rabbit hole playlist." Its link is
 * /rabbithole/?track=<first>&tracks=<all of them, parted by |>&play=1.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

import { playlistFrom, PLAYLIST_MOST } from '../src/playlist-order.js';
import { cameToListen } from '../src/initial-params.js';
import { SHELL_KEYS, startsFolded } from '../src/shell.js';

describe( 'playlistFrom', () => {
	it( 'is the songs in the order given', () => {
		expect( playlistFrom( 'QmC|QmA|QmB' ) ).toEqual( [ 'QmC', 'QmA', 'QmB' ] );
	} );

	it( 'starts at the song the address names: the first, from the link, or where a reload had got to', () => {
		expect( playlistFrom( 'QmC|QmA|QmB', 'QmC' ) ).toEqual( [ 'QmC', 'QmA', 'QmB' ] );
		expect( playlistFrom( 'QmC|QmA|QmB', 'QmA' ) ).toEqual( [ 'QmA', 'QmB' ] );
		expect( playlistFrom( 'QmC|QmA|QmB', 'QmB' ) ).toEqual( [ 'QmB' ] );
	} );

	it( 'is no playlist once the listener is on a song that is not on it', () => {
		// They came with the list, then went somewhere else; the address still carries it. A reload
		// stays on the song they are on, and does not jump back to the top of a list they left.
		expect( playlistFrom( 'QmC|QmA|QmB', 'QmElsewhere' ) ).toEqual( [] );
	} );

	it( 'holds each song once, and passes over nothing between two marks', () => {
		expect( playlistFrom( 'QmA| QmB||QmA | ' ) ).toEqual( [ 'QmA', 'QmB' ] );
	} );

	it( 'takes a readable alias as ?track= does, commas and all', () => {
		// The alias that exists: a wiki page's title, with a comma in it. | is the one mark a title can't hold.
		const reubens = "Reuben's Train (Immutable Strings, Funkhaus 2024)";
		expect( playlistFrom( reubens + '|QmA' ) ).toEqual( [ reubens, 'QmA' ] );
		expect( playlistFrom( 'QmA|' + reubens, reubens ) ).toEqual( [ reubens ] );
	} );

	it( 'reads the address as a browser hands it over', () => {
		const address = new URLSearchParams( { track: 'QmA', tracks: [ 'QmA', 'QmB' ].join( '|' ), play: '1' } ).toString();
		expect( address ).toBe( 'track=QmA&tracks=QmA%7CQmB&play=1' );
		const params = new URLSearchParams( address );
		expect( playlistFrom( params.get( 'tracks' ), params.get( 'track' ) ) ).toEqual( [ 'QmA', 'QmB' ] );
	} );

	it( 'is empty for none', () => {
		expect( playlistFrom( null ) ).toEqual( [] );
		expect( playlistFrom( '' ) ).toEqual( [] );
		expect( playlistFrom( undefined, 'QmA' ) ).toEqual( [] );
	} );

	it( 'is cut where an address has more than anyone meant', () => {
		const many = Array.from( { length: PLAYLIST_MOST + 50 }, ( _, i ) => 'Qm' + i ).join( '|' );
		expect( playlistFrom( many ) ).toHaveLength( PLAYLIST_MOST );
	} );
} );

describe( 'an address with a playlist', () => {
	it( 'plays on arrival, as a Listen link does', () => {
		expect( cameToListen( new URLSearchParams( '?track=QmA&tracks=QmA%7CQmB&play=1' ) ) ).toBe( true );
		expect( cameToListen( new URLSearchParams( '?tracks=QmA%7CQmB' ) ) ).toBe( true );
	} );

	it( 'opens quiet on a reload, which names a page', () => {
		expect( cameToListen( new URLSearchParams( '?track=QmB&tracks=QmA%7CQmB&page=Song%3AAugust' ) ) ).toBe( false );
	} );

	it( 'keeps the list as the pane moves, and opens the drawer at /bacon', () => {
		expect( SHELL_KEYS ).toContain( 'tracks' );
		expect( startsFolded( true, new URLSearchParams( 'tracks=QmA%7CQmB' ) ) ).toBe( false );
	} );
} );

describe( 'a playlist link (?tracks=) plays its songs in order', () => {
	beforeEach( () => {
		vi.resetModules();
		setActivePinia( createPinia() );
	} );

	/** The song store, booted at an address. `broken`: names that will not load. `aliases`: readable names. */
	async function booted( query, { broken = [], aliases = {} } = {} ) {
		const loaded = [];
		vi.doMock( '../src/initial-params.js', async ( original ) => ( { ...( await original() ), INITIAL_PARAMS: new URLSearchParams( query ) } ) );
		vi.doMock( '../src/wiki/api.js', async ( original ) => ( {
			...( await original() ),
			chartedTracks: vi.fn( async () => [] ),
			resolveTrack: async ( name ) => ( aliases[ name ] ? { cid: aliases[ name ], alias: name } : { cid: name, alias: null } ),
			loadAlbum: async () => null,
			loadTrack: async ( cid ) => {
				if ( broken.includes( cid ) ) {
					throw new Error( 'Track Release page not found: ' + cid );
				}
				loaded.push( cid );
				return { title: cid, _trackCid: cid };
			},
			recordPageOf: async () => null,
			findAlbumArt: async () => null,
		} ) );
		const { useSongStore } = await import( '../src/stores/song.js' );
		const { usePlayerStore } = await import( '../src/stores/player.js' );
		const { useWalkStore } = await import( '../src/stores/walk.js' );
		const songs = useSongStore();
		await songs.boot();
		return { songs, player: usePlayerStore(), walk: useWalkStore(), loaded };
	}

	it( 'starts on the first and holds the rest to line up', async () => {
		const { songs } = await booted( 'track=QmA&tracks=QmA%7CQmB%7CQmC&play=1' );
		expect( songs.initial._trackCid ).toBe( 'QmA' );
		expect( songs.recordRest ).toEqual( [ 'QmB', 'QmC' ] );
		expect( songs.lockedToTrack ).toBe( true );
		expect( songs.loadError ).toBe( null );
	} );

	it( 'picks up where a reload had got to', async () => {
		const { songs } = await booted( 'track=QmB&tracks=QmA%7CQmB%7CQmC&page=Song%3AAugust' );
		expect( songs.initial._trackCid ).toBe( 'QmB' );
		expect( songs.recordRest ).toEqual( [ 'QmC' ] );
	} );

	it( 'needs no ?track=: a list alone starts at its top', async () => {
		const { songs } = await booted( 'tracks=QmA%7CQmB' );
		expect( songs.initial._trackCid ).toBe( 'QmA' );
		expect( songs.recordRest ).toEqual( [ 'QmB' ] );
	} );

	it( 'passes over a song that will not load, and starts on the next', async () => {
		const { songs } = await booted( 'tracks=QmGone%7CQmB%7CQmC', { broken: [ 'QmGone' ] } );
		expect( songs.initial._trackCid ).toBe( 'QmB' );
		expect( songs.recordRest ).toEqual( [ 'QmC' ] );
	} );

	it( 'plays the one song the address names when it is not on the list', async () => {
		const { songs, loaded } = await booted( 'track=QmElsewhere&tracks=QmA%7CQmB' );
		expect( songs.initial._trackCid ).toBe( 'QmElsewhere' );
		expect( songs.recordRest ).toEqual( [] );
		expect( loaded ).toEqual( [ 'QmElsewhere' ] );
	} );

	it( 'a record named in the address is the record, whatever list is beside it', async () => {
		// ?record= and ?tracks= together is nobody's link; the record's own rule stands, and it finds
		// no such record here, so the default song plays, as for any record that is not there.
		const { songs } = await booted( 'record=QmNoSuchRecord&tracks=QmA%7CQmB' );
		expect( songs.recordRest ).toEqual( [] );
		expect( songs.loadError ).toMatch( /Record Release page not found/ );
	} );

	it( 'lines the rest up behind it once the player stands, each one queued next', async () => {
		const { songs, player, walk } = await booted( 'track=QmA&tracks=QmA%7CAugust%7CQmGone%7CQmC', { broken: [ 'QmGone' ], aliases: { August: 'QmAugust' } } );
		const queued = [];
		// The player's model, as far as lining songs up asks of it.
		player.attach = undefined;
		const model = { enqueue: ( song ) => {
			queued.push( song._trackCid );
			return true;
		} };
		Object.defineProperty( player, 'model', { get: () => model, configurable: true } );
		const marked = [];
		const mark = walk.mark;
		walk.mark = ( cid, via ) => {
			marked.push( [ cid, via.why ] );
			return mark( cid, via );
		};
		await songs.queueRecordRest();
		// The alias is the CID its redirect points at; the one that will not load is passed over.
		expect( queued ).toEqual( [ 'QmAugust', 'QmC' ] );
		expect( marked ).toEqual( [ [ 'QmAugust', 'next' ], [ 'QmGone', 'next' ], [ 'QmC', 'next' ] ] );
		expect( songs.recordRest ).toEqual( [] );
	} );
} );
