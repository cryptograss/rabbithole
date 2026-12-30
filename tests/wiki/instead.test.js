/**
 * A song in the place of the one on now (src/wiki/queue.js playInstead; stores/walk.js drop). Justin, #connectome,
 * 30 Dec 2026, 16:24Z: "There are times when I just don't like (and don't want the rabbithole dug to) a song that gets
 * chosen. I want to be able to "instead" a different song, and not only have it play now, but also direct the
 * rabbithole to this song instead, and not include the one that had been selected at all."
 */
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';

const picker = { ours: null, chase: vi.fn(), giveWay: vi.fn() };
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => picker } ) );

import { usePlayerStore } from '../../src/stores/player.js';
import { useSongStore } from '../../src/stores/song.js';
import { cutFrom, revive, stored, useWalkStore, without } from '../../src/stores/walk.js';
import { playInstead, queueTrack } from '../../src/wiki/queue.js';

const song = ( cid ) => ( { _trackCid: cid, title: 'the song ' + cid } );
let state, model, store, walk;

/** The player and its queue, as the stores read them: what plays is `state.song`, and next takes the first of upNext. */
async function begun( ...hops ) {
	state = reactive( { song: null, status: 'PLAYING', sounding: true, time: 30, duration: 200, upNext: [] } );
	model = { state,
		dropFromQueue: vi.fn( ( cid ) => {
			state.upNext = state.upNext.filter( ( s ) => s._trackCid !== cid );
		} ),
		dropBehind: vi.fn(),
		playNext: vi.fn( () => {
			[ state.song, ...state.upNext ] = state.upNext;
			return true;
		} ) };
	usePlayerStore().model = model;
	store = useSongStore();
	store.queueCid = vi.fn( async ( cid, { after, still } = {} ) => {
		if ( cid === 'gone' ) {
			throw new Error( 'no such song' );
		}
		if ( still && ! still() ) {
			return false;
		}
		const rest = state.upNext.filter( ( s ) => s._trackCid !== cid );
		rest.splice( after === undefined ? rest.length : rest.findIndex( ( s ) => s._trackCid === after ) + 1, 0, song( cid ) );
		state.upNext = rest;
		return true;
	} );
	walk = useWalkStore();
	for ( const [ i, cid ] of hops.entries() ) {
		walk.mark( cid, i ? { name: 'Sam Bush', instrument: 'mandolin', why: 'quest' } : null );
		state.song = song( cid );
		await nextTick();
	}
}
const lineUp = ( cid, mark, own = false ) => {
	state.upNext = state.upNext.concat( [ song( cid ) ] );
	walk.mark( cid, mark );
	picker.ours = own ? cid : picker.ours;
};
const way = () => walk.hops.map( ( h ) => h.cid + ( h.why ? ' ' + h.why : '' ) + ( h.via ? ' ' + h.via.name : '' ) );

beforeEach( () => {
	window.localStorage.clear();
	window.sessionStorage.clear();
	setActivePinia( createPinia() );
	picker.ours = null;
	picker.chase.mockReset();
	picker.giveWay = vi.fn( () => {
		if ( picker.ours ) {
			model.dropFromQueue( picker.ours );
			walk.forget( picker.ours );
			picker.ours = null;
		}
	} );
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { pages: [] } } ) } ) );
} );

describe( 'a song played instead', () => {
	it( 'stands where the one on now stood: the rabbithole comes to it from the song before, and that one is out of it', async () => {
		await begun( 'A', 'B', 'X' );
		lineUp( 'own', { name: 'Kyle Tuttle', why: 'quest' }, true );
		lineUp( 'mine', { why: 'next' } );
		expect( await playInstead( 'Y' ) ).toBe( true );
		await nextTick();
		expect( state.song._trackCid ).toBe( 'Y' );
		expect( way() ).toEqual( [ 'A', 'B quest Sam Bush', 'Y next' ] );                // not by whoever led to X
		expect( walk.at ).toBe( 2 );
		expect( state.upNext.map( ( s ) => s._trackCid ) ).toEqual( [ 'mine' ] );            // what a person lined up stays; the rabbit's own pick doesn't
		expect( walk.markOf( 'own' ) ).toBe( null );
		expect( model.dropBehind ).toHaveBeenCalledWith( 'X' );
		// it is not to be handed out again in this rabbithole (stores/picker.js playedCids), after a reload either
		expect( walk.cut.map( ( h ) => h.cid ) ).toEqual( [ 'X' ] );
		expect( cutFrom( revive( window.localStorage.getItem( 'rabbithole-walk' ) ) ).map( ( h ) => h.cid ) ).toEqual( [ 'X' ] );
	} );

	it( 'and instead of that one, another: both are out, and the walks before are still kept', async () => {
		await begun( 'old', 'older' );
		walk.close();
		walk.mark( 'A', null );
		state.song = song( 'A' );
		await nextTick();
		walk.mark( 'X', { why: 'quest' } );
		state.song = song( 'X' );
		await nextTick();
		for ( let i = 0; i < 12; i++ ) {
			await playInstead( 'Y' + i );
			await nextTick();
		}
		expect( way() ).toEqual( [ 'A', 'Y11 next' ] );
		expect( walk.cut.map( ( h ) => h.cid ) ).toEqual( [ 'X', ...Array.from( { length: 11 }, ( _, i ) => 'Y' + i ) ] );
		expect( walk.past.map( ( p ) => p.hops.length ) ).toEqual( [ 2, 12 ] );
	} );

	it( 'begins the rabbithole where the song on now began it, and closes none', async () => {
		await begun( 'X' );
		await playInstead( 'Y' );
		await nextTick();
		expect( way() ).toEqual( [ 'Y' ] );
		expect( walk.cut.map( ( h ) => h.cid ) ).toEqual( [ 'X' ] );
	} );

	it( 'standing back in the walk, takes the place there: what was reached through the song goes with it', async () => {
		await begun( 'A', 'X', 'B', 'C' );
		walk.mark( 'X', { step: 1 } );
		state.song = song( 'X' );
		await nextTick();
		expect( walk.at ).toBe( 1 );
		await playInstead( 'Y' );
		await nextTick();
		expect( way() ).toEqual( [ 'A', 'Y next' ] );
		expect( walk.cut.map( ( h ) => h.cid ) ).toEqual( [ 'X', 'B', 'C' ] );
	} );

	it( 'back to the song before is that song, and no second hop of it', async () => {
		await begun( 'A', 'B', 'X' );
		await playInstead( 'B' );
		await nextTick();
		expect( way() ).toEqual( [ 'A', 'B quest Sam Bush' ] );
		expect( walk.at ).toBe( 1 );
	} );

	it( 'of a song that never sounded: it is no hop, and is kept from coming all the same', async () => {
		await begun( 'A' );
		state.sounding = false;
		state.song = song( 'X' );
		await nextTick();
		expect( way() ).toEqual( [ 'A' ] );
		await playInstead( 'Y' );
		state.sounding = true;
		await nextTick();
		expect( way() ).toEqual( [ 'A', 'Y next' ] );
		expect( walk.cut.map( ( h ) => h.cid ) ).toEqual( [ 'X' ] );
	} );

	it( 'where it won\'t load, nothing changes: the song on now plays on, and what was lined up is still', async () => {
		await begun( 'A', 'X' );
		lineUp( 'own', { why: 'quest' }, true );
		expect( await playInstead( 'gone' ) ).toBe( false );
		expect( state.song._trackCid ).toBe( 'X' );
		expect( way() ).toEqual( [ 'A', 'X quest Sam Bush' ] );
		expect( state.upNext.map( ( s ) => s._trackCid ) ).toEqual( [ 'own' ] );
		expect( model.playNext ).not.toHaveBeenCalled();
	} );

	it( 'which was the rabbit\'s own next pick, is played as asked for', async () => {
		await begun( 'A', 'X' );
		lineUp( 'Y', { name: 'Kyle Tuttle', why: 'quest' }, true );
		await playInstead( 'Y' );
		await nextTick();
		expect( way() ).toEqual( [ 'A', 'Y next' ] );
	} );

	it( 'asked by a picker\'s play button, is the chase of them from here', async () => {
		await begun( 'A', 'X' );
		const pick = { song: 'Song:Y', cid: 'Y' };
		picker.chase.mockImplementation( async () => {
			walk.mark( 'Y', { name: 'Sierra Hull', instrument: 'mandolin', why: 'warp' } );        // from X there was no way to her
			await store.queueCid( 'Y', { after: null } );
		} );
		await playInstead( 'Y', { rabbit: { name: 'Sierra Hull', pick } } );
		await nextTick();
		expect( picker.chase.mock.calls ).toEqual( [ [ 'Sierra Hull', null, { pick } ] ] );
		expect( way() ).toEqual( [ 'A', 'Y chase Sierra Hull' ] );
	} );

	it( 'of a show the song before was of, is the next that night; and the rest of the show follows it', async () => {
		await begun( 'show1', 'X' );
		await playInstead( 'show3', { why: ( hop ) => ( hop.cid.startsWith( 'show' ) ? 'show' : 'next' ), rest: [ 'show4', 'show5' ], restWhy: 'show' } );
		await nextTick();
		expect( way() ).toEqual( [ 'show1', 'show3 show' ] );
		expect( state.upNext.map( ( s ) => s._trackCid ) ).toEqual( [ 'show4', 'show5' ] );
	} );
} );

describe( 'a trail another song has come in front of', () => {
	// whoever a trail names was on the song it went from, and a graph takes the trail at its word (K.stepJoins)
	it( 'no longer says who is on both, only who was followed', async () => {
		await begun( 'A', 'X' );
		lineUp( 'T', { name: 'Stuart Duncan', instrument: 'fiddle', why: 'trail' } );
		lineUp( 'U', { name: 'Jerry Douglas', instrument: 'dobro', why: 'trail' } );
		await playInstead( 'Y' );
		expect( walk.markOf( 'T' ) ).toEqual( { name: 'Stuart Duncan', instrument: 'fiddle', why: 'followed' } );
		expect( walk.markOf( 'U' ).why ).toBe( 'trail' );                                      // still straight after T
		await begun( 'A' );
		lineUp( 'T', { name: 'Stuart Duncan', instrument: 'fiddle', why: 'trail' } );
		await queueTrack( 'N', null );
		expect( walk.markOf( 'T' ).why ).toBe( 'followed' );
		await queueTrack( 'M', null, { last: true } );
		expect( walk.markOf( 'M' ).why ).toBe( 'after' );
	} );
} );

describe( 'another\'s rabbithole taken up, a song of it sent away', () => {
	it( 'is the same one: no walk of this listener\'s is closed for it, and that song isn\'t handed out here either', async () => {
		await begun( 'A', 'B', 'X' );
		const hop = ( cid, why = null ) => ( { cid, song: null, via: null, why } );
		walk.takeUp( [ hop( 'A' ), hop( 'B', 'quest' ), hop( 'Y', 'next' ) ], 2 );
		expect( walk.hops.map( ( h ) => h.cid ) ).toEqual( [ 'A', 'B', 'Y' ] );
		expect( walk.past.map( ( p ) => [ p.cut, p.hops.map( ( h ) => h.cid ) ] ) ).toEqual( [ [ true, [ 'X' ] ] ] );
		walk.takeUp( [ hop( 'M' ), hop( 'N', 'quest' ) ], 1 );
		expect( walk.past.map( ( p ) => p.hops.map( ( h ) => h.cid ) ) ).toEqual( [ [ 'X' ], [ 'A', 'B', 'Y' ] ] );
		expect( walk.cut ).toEqual( [] );
	} );
} );

describe( 'without', () => {
	const hop = ( cid ) => ( { cid, song: null, via: null, why: 'quest', at: 1 } );
	it( 'leaves what it is handed as it was, and is stored and read back', () => {
		const was = { current: [ hop( 'A' ), hop( 'X' ) ], past: [ { hops: [ hop( 'P' ) ], closedAt: 5 } ] };
		const kept = JSON.stringify( was );
		const now = without( was, 1, { cid: 'X' }, 9 );
		expect( JSON.stringify( was ) ).toBe( kept );
		expect( now ).toEqual( { current: [ hop( 'A' ) ], past: [ { hops: [ hop( 'P' ) ], closedAt: 5 }, { hops: [ hop( 'X' ) ], closedAt: 9, cut: true } ] } );
		expect( revive( stored( now ) ) ).toEqual( now );
	} );
} );
