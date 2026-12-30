/**
 * A show's menu (components/ShowMenu.vue, stores/showmenu.js): the full show, the rest of it after the song on now,
 * and each song, every one with now, next and chase. Justin, #connectome, 17 Dec 2026, 04:50Z: "for full shows,
 * wherever they appear, let's have a dropdown menu. In it, you'll have "full show" at the top, and then all the
 * tracks, and each option (the full show or any song) having a "now, next, chase" menu", and for "ooo I like this
 * show, keep playing this show to the end": the rest of the show, next. 04:52Z: "if you're already on the show in
 * question, "chase" makes less sense".
 */
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

const giveWay = vi.fn();
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => ( { giveWay } ) } ) );

import { usePlayerStore } from '../../src/stores/player.js';
import { useSongStore } from '../../src/stores/song.js';
import { useWalkStore } from '../../src/stores/walk.js';
import { useShowMenuStore } from '../../src/stores/showmenu.js';
import ShowMenu from '../../src/components/ShowMenu.vue';

const T = ( n ) => 'archive.org/los2014/0' + n;
const SHOW = { item: 'los2014', title: 'Leftover Salmon Live at Town Park on 2014-06-21', loading: false, failed: false,
	songs: [ { cid: T( 1 ), title: 'Oh Atlanta' }, { cid: T( 2 ), title: 'Bend in the River' }, { cid: T( 3 ), title: 'Rivers Rising' },
		{ cid: T( 4 ), title: 'Zombie Jamboree' } ] };

/** The player as the stores read it: a model whose state says what is on (null: nothing). */
function on( song, status = 'PLAYING' ) {
	const model = { state: reactive( { song, status, time: 30, duration: 200, upNext: [] } ), dropFromQueue: vi.fn(), togglePlay: vi.fn(), dropBehind: vi.fn(),
		seekToTime: vi.fn(), play: vi.fn(), playNext: vi.fn( () => {
			[ model.state.song, ...model.state.upNext ] = model.state.upNext;
		} ) };
	usePlayerStore().model = model;
}

function songs() {
	const store = useSongStore();
	store.playCid = vi.fn( async () => ( {} ) );
	// Webamp's playlist, as the model keeps it: `after` one waiting, or (null) the song on now; left out, the end
	store.queueCid = vi.fn( async ( cid, { after, still } = {} ) => {
		const { state } = usePlayerStore().model, rest = state.upNext.filter( ( s ) => s._trackCid !== cid );
		if ( still ) {
			still();
		}
		rest.splice( after === undefined ? rest.length : rest.findIndex( ( s ) => s._trackCid === after ) + 1, 0, { _trackCid: cid, title: cid } );
		state.upNext = rest;
		return true;
	} );
	return store;
}

async function opened( show = SHOW ) {
	const w = mount( ShowMenu, { attachTo: document.body } );
	useShowMenuStore().menu = JSON.parse( JSON.stringify( show ) );
	await flushPromises();
	return w;
}

// a row's name, and the line under it (shown as a line of its own) after a space
const nameOf = ( li ) => {
	const small = li.find( '.show-menu-name small' );
	const all = li.find( '.show-menu-name' ).text();
	return small.exists() ? all.slice( 0, all.length - small.text().length ).trim() + ' ' + small.text() : all;
};
// (chase is the rabbit in outline on a white button, with no word in it: it is known by its class)
const rowsOf = ( w ) => w.findAll( '.show-menu-rows li' ).map( ( li ) => [ nameOf( li ),
	li.findAll( '.show-menu-acts button' ).map( ( b ) => ( b.classes( 'show-menu-chase' ) ? 'chase' : b.text() ) ).join( ' ' ) ] );

beforeEach( () => {
	setActivePinia( createPinia() );
	giveWay.mockClear();
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { pages: [] } } ) } ) );
} );

describe( 'a show\'s menu', () => {
	it( 'with nothing on: the full show, then each song, each one only plays; the full show plays with the night behind it', async () => {
		on( null, 'STOPPED' );
		const store = songs();
		const w = await opened();
		expect( rowsOf( w ) ).toEqual( [ [ 'full show from the top, 4 songs', '▶' ], [ '1Oh Atlanta', '▶' ], [ '2Bend in the River', '▶' ],
			[ '3Rivers Rising', '▶' ], [ '4Zombie Jamboree', '▶' ] ] );
		await w.find( '.show-menu-acts button' ).trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).toHaveBeenCalledWith( T( 1 ), { play: true } );
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ T( 2 ), T( 3 ), T( 4 ) ] );
		expect( useWalkStore().markOf( T( 2 ) ) ).toEqual( { why: 'show' } );
		expect( useWalkStore().markOf( T( 1 ) ) ).toBe( null );              // nothing was on: it starts a rabbithole
		expect( useShowMenuStore().menu ).toBe( null );
		w.unmount();
	} );

	it( 'with another song on: now, next and chase on every row, and no rest of the show; the full show next lines it up', async () => {
		on( { _trackCid: 'QmAugust', title: 'August' } );
		const store = songs();
		const w = await opened();
		const rows = rowsOf( w );
		expect( rows.map( ( r ) => r[ 1 ] ) ).toEqual( Array( 5 ).fill( 'now next chase' ) );
		expect( rows.map( ( r ) => r[ 0 ] ).some( ( r ) => /rest of the show/.test( r ) ) ).toBe( false );
		// chase is the rabbit in outline on a white button (Justin, #connectome, 18 Dec 2026, 23:39Z): the rabbit and
		// no word, and still called what it does
		const chases = w.findAll( '.show-menu-acts button.show-menu-chase' );
		expect( chases.length ).toBe( 5 );
		expect( chases[ 0 ].find( '.show-menu-rabbit' ).text() ).toBe( '🐇' );
		expect( chases[ 0 ].text() ).toBe( '🐇' );
		expect( chases[ 0 ].attributes( 'aria-label' ) ).toBe( 'Chase to here' );
		await w.findAll( '.show-menu-acts button' )[ 1 ].trigger( 'click' );   // full show: next
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ T( 1 ), T( 2 ), T( 3 ), T( 4 ) ] );
		expect( useWalkStore().markOf( T( 1 ) ) ).toEqual( { why: 'next' } );
		expect( useWalkStore().markOf( T( 4 ) ) ).toEqual( { why: 'show' } );
		w.unmount();
	} );

	// Justin, #connectome, 30 Dec 2026, 05:03Z, of the fourth song of a show: next "will play immediately after instead
	// of playing the fifth song"
	// and 17:50Z, of a chase: "by default, it needs to go at the end of the rabbithole"
	it( 'with a show lined up, a song\'s next goes ahead of it; a chase is offered, from the last of it, or from this song where that is chosen', async () => {
		on( { _trackCid: T( 1 ), title: 'Oh Atlanta' } );
		usePlayerStore().model.state.upNext = [ { _trackCid: T( 2 ) }, { _trackCid: T( 3 ) }, { _trackCid: T( 4 ) } ];
		const store = songs();
		const w = await opened( { ...SHOW, songs: SHOW.songs.concat( [ { cid: T( 5 ), title: 'Encore' } ] ) } );
		expect( w.findAll( '.where-next button' ).map( ( b ) => [ b.text(), b.attributes( 'aria-pressed' ) ] ) )
			.toEqual( [ [ 'after the 3 lined up', 'true' ], [ 'after this song', 'false' ] ] );
		expect( rowsOf( w ).every( ( r ) => r[ 1 ] === 'now next chase' ) ).toBe( true );
		await w.findAll( '.show-menu-rows li' )[ 6 ].findAll( 'button' )[ 1 ].trigger( 'click' );   // Encore: next
		await flushPromises();
		expect( store.queueCid.mock.calls ).toEqual( [ [ T( 5 ), { after: null } ] ] );
		w.unmount();
	} );

	it( 'on the show: no chase, the song on now marked, and the rest of the show; its next keeps the show playing to the end', async () => {
		on( { _trackCid: T( 2 ), title: 'Bend in the River' } );
		const store = songs();
		const w = await opened();
		const rows = rowsOf( w );
		expect( rows ).toEqual( [ [ 'full show from the top, 4 songs', 'now next' ], [ 'rest of the show after this song, 2 songs', 'now next' ],
			[ '1Oh Atlanta', 'now next' ], [ '2Bend in the River · on now', 'now next' ], [ '3Rivers Rising', 'now next' ],
			[ '4Zombie Jamboree', 'now next' ] ] );
		await w.findAll( '.show-menu-rows li' )[ 1 ].findAll( 'button' )[ 1 ].trigger( 'click' );   // rest of the show: next
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ T( 3 ), T( 4 ) ] );
		expect( useWalkStore().markOf( T( 3 ) ) ).toEqual( { why: 'show' } );
		expect( giveWay ).toHaveBeenCalled();
		w.unmount();
	} );

	it( 'on the show: the rest of the show now skips to the next song of the night, the rest behind it', async () => {
		on( { _trackCid: T( 2 ), title: 'Bend in the River' } );
		const store = songs();
		const w = await opened();
		await w.findAll( '.show-menu-rows li' )[ 1 ].findAll( 'button' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();                    // the queue is not emptied
		expect( usePlayerStore().song._trackCid ).toBe( T( 3 ) );
		expect( store.queuedCids ).toEqual( [ T( 4 ) ] );
		w.unmount();
	} );

	// Justin, #connectome, 30 Dec 2026, 17:50Z: "let's just make the "now" button perform the "instead" function"
	it( 'now is in the place of the song on now, and what is lined up stays behind it', async () => {
		on( { _trackCid: 'QmAugust', title: 'August' } );
		usePlayerStore().model.state.upNext = [ { _trackCid: 'QmMine', title: 'Mine' } ];
		const store = songs();
		const w = await opened();
		await w.findAll( '.show-menu-rows li' )[ 3 ].findAll( 'button' )[ 0 ].trigger( 'click' );   // Rivers Rising: now
		await flushPromises();
		expect( usePlayerStore().song._trackCid ).toBe( T( 3 ) );
		expect( store.queuedCids ).toEqual( [ 'QmMine' ] );
		expect( usePlayerStore().model.dropBehind ).toHaveBeenCalledWith( 'QmAugust' );
		w.unmount();
	} );

	it( 'the full show now, from a song of it: the top, and the rest behind, the song left among it', async () => {
		on( { _trackCid: T( 2 ), title: 'Bend in the River' } );
		const store = songs();
		const w = await opened();
		await w.findAll( '.show-menu-rows li' )[ 0 ].findAll( 'button' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( usePlayerStore().song._trackCid ).toBe( T( 1 ) );
		expect( store.queuedCids ).toEqual( [ T( 2 ), T( 3 ), T( 4 ) ] );
		w.unmount();
	} );

	it( 'the song on now, now: from its own top, nothing sent away; and the full show that begins with it, the rest behind it', async () => {
		on( { _trackCid: T( 1 ), title: 'Oh Atlanta' } );
		const store = songs(), { model } = usePlayerStore();
		let w = await opened();
		await w.findAll( '.show-menu-rows li' )[ 2 ].findAll( 'button' )[ 0 ].trigger( 'click' );   // Oh Atlanta, on now: now
		await flushPromises();
		expect( model.seekToTime ).toHaveBeenCalledWith( 0 );
		expect( [ model.play.mock.calls.length, model.playNext.mock.calls.length, store.queueCid.mock.calls.length ] ).toEqual( [ 1, 0, 0 ] );
		w.unmount();
		w = await opened();
		await w.findAll( '.show-menu-rows li' )[ 0 ].findAll( 'button' )[ 0 ].trigger( 'click' );   // full show: now
		await flushPromises();
		expect( usePlayerStore().song._trackCid ).toBe( T( 1 ) );
		expect( store.queuedCids ).toEqual( [ T( 2 ), T( 3 ), T( 4 ) ] );
		w.unmount();
	} );

	it( 'on another tape of the same night: the show still, found by the song\'s title', async () => {
		on( { _trackCid: 'archive.org/los2014-other/t05', title: 'Rivers Rising', _night: 'lma:los2014' } );
		songs();
		const w = await opened();
		const rows = rowsOf( w );
		expect( rows[ 1 ] ).toEqual( [ 'rest of the show after this song, 1 song', 'now next' ] );
		expect( rows.every( ( r ) => ! /chase/.test( r[ 1 ] ) ) ).toBe( true );
		w.unmount();
	} );

	it( 'is listed from archive.org by the tape: its own title, and its songs without the talk between them', async () => {
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( {
			metadata: { title: 'Leftover Salmon Live at Town Park on 2014-06-21' },
			files: [
				{ name: 'los2014-x/01.mp3', source: 'original', title: 'Oh Atlanta', track: '1', length: '300' },
				{ name: 'los2014-x/02.mp3', source: 'original', title: 'banter', track: '2', length: '40' },
				{ name: 'los2014-x/03.mp3', source: 'original', title: 'Bend in the River', track: '3', length: '420' },
			] } ) } ) );
		const shows = useShowMenuStore();
		const done = shows.open( 'archive.org/los2014-x/01', { title: 'a tape' } );
		expect( shows.menu ).toMatchObject( { item: 'los2014-x', title: 'a tape', loading: true } );
		await done;
		expect( shows.menu.title ).toBe( 'Leftover Salmon Live at Town Park on 2014-06-21' );
		expect( shows.menu.songs ).toEqual( [ { cid: 'archive.org/los2014-x/los2014-x/01', title: 'Oh Atlanta' },
			{ cid: 'archive.org/los2014-x/los2014-x/03', title: 'Bend in the River' } ] );
		expect( shows.menu.loading ).toBe( false );
	} );

	it( 'drops archive.org\'s answer for a menu closed or replaced meanwhile', async () => {
		const answers = {};
		globalThis.fetch = vi.fn( ( url ) => new Promise( ( r ) => {
			answers[ url.split( '/' ).pop() ] = r;
		} ) );
		const reply = ( title ) => ( { ok: true, json: async () => ( { metadata: { title }, files: [] } ) } );
		const shows = useShowMenuStore();
		const first = shows.open( 'archive.org/los2014-y' );
		const second = shows.open( 'archive.org/los2014-z' );
		answers[ 'los2014-z' ]( reply( 'the second' ) );
		await second;
		answers[ 'los2014-y' ]( reply( 'the first, late' ) );
		await first;
		expect( shows.menu.title ).toBe( 'the second' );
		const third = shows.open( 'archive.org/los2014-w' );
		shows.close();
		answers[ 'los2014-w' ]( reply( 'closed' ) );
		await third;
		expect( shows.menu ).toBe( null );
	} );
} );

/**
 * A record's (Justin, #connectome, 29 Dec 2026, 03:59Z: "when you get to a record and click its play button, rather
 * than just playing right away, it makes more sense to show the track list with now/next/chase, like we do for a
 * show").
 */
describe( 'a record\'s menu', () => {
	const TRACKS = [ { cid: 'QmOne', title: 'Barlow\'s Jig' }, { cid: 'QmTwo', title: 'August' }, { cid: 'QmThree', title: 'Hell' } ];
	async function record( title = 'Vowel Sounds' ) {
		const w = mount( ShowMenu, { attachTo: document.body } );
		await useShowMenuStore().openRecord( { title, songs: TRACKS } );
		await flushPromises();
		return w;
	}

	it( 'is said of the record: the full record, then each track, now, next and chase on every one', async () => {
		on( { _trackCid: 'QmElse', title: 'Silver 44' } );
		const store = songs();
		const w = await record();
		expect( w.find( '.show-menu-title' ).text() ).toBe( 'Vowel Sounds' );
		expect( rowsOf( w ) ).toEqual( [ [ 'full record from the top, 3 songs', 'now next chase' ], [ '1Barlow\'s Jig', 'now next chase' ],
			[ '2August', 'now next chase' ], [ '3Hell', 'now next chase' ] ] );
		await w.findAll( '.show-menu-rows li' )[ 0 ].findAll( 'button' )[ 1 ].trigger( 'click' );
		await flushPromises();
		expect( store.playCid ).not.toHaveBeenCalled();
		expect( store.queueCid.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ 'QmOne', 'QmTwo', 'QmThree' ] );
		expect( useWalkStore().markOf( 'QmThree' ) ).toEqual( { why: 'record' } );       // the next on the record, not the next that night
		w.unmount();
	} );

	it( 'on the record already: the rest of it after this song, no chase, and a track played now goes on through it', async () => {
		on( { _trackCid: 'QmTwo', title: 'August' } );
		const store = songs();
		const w = await record();
		expect( rowsOf( w ).map( ( r ) => r[ 0 ] ) ).toEqual( [ 'full record from the top, 3 songs', 'rest of the record after this song, 1 song', '1Barlow\'s Jig', '2August · on now', '3Hell' ] );
		expect( w.find( '.show-menu-chase' ).exists() ).toBe( false );
		await w.findAll( '.show-menu-rows li' )[ 4 ].findAll( 'button' )[ 0 ].trigger( 'click' );
		await flushPromises();
		expect( usePlayerStore().song._trackCid ).toBe( 'QmThree' );
		expect( store.playCid ).not.toHaveBeenCalled();
		w.unmount();
	} );

	it( 'with nothing on, a row only plays; a track that came with no name goes by its song\'s page', async () => {
		on( null, 'STOPPED' );
		songs();
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { backlinks: [ { ns: 3008, title: 'Song:Paint Exchange' } ] } } ) } ) );
		const w = mount( ShowMenu, { attachTo: document.body } );
		await useShowMenuStore().openRecord( { title: null, songs: [ { cid: 'QmOne', title: 'August' }, { cid: 'QmTwo', title: null } ] } );
		await flushPromises();
		expect( w.find( '.show-menu-title' ).text() ).toBe( 'This record' );
		expect( rowsOf( w ) ).toEqual( [ [ 'full record from the top, 2 songs', '▶' ], [ '1August', '▶' ], [ '2Paint Exchange', '▶' ] ] );
		w.unmount();
	} );
} );
