// @vitest-environment happy-dom
/** The two dials (src/components/RateSong.vue). */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createApp, nextTick, reactive } from 'vue';

vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );

import RateSong from '../../src/components/RateSong.vue';
import { useAccountStore } from '../../src/stores/account.js';
import { useRatingsStore } from '../../src/stores/ratings.js';

const DREAM = 'archive.org/travelinmccourys2026-07-03/11 Running Down a Dream';
const song = ( cid ) => ( { _trackCid: cid, title: "Runnin' Down a Dream", artist: "Travelin' McCourys", _archive: { date: '2026-07-03' } } );
let root;

async function show( name, track ) {
	globalThis.__player = reactive( { song: track ? song( track ) : null } );
	const pinia = createPinia();
	setActivePinia( pinia );
	useAccountStore().name = name;
	root = document.createElement( 'div' );
	createApp( RateSong ).use( pinia ).mount( root );
	await nextTick();
}
const lit = ( dial ) => root.querySelectorAll( `.rate-dial.${ dial } button.on` ).length;

beforeEach( () => {
	window.localStorage.clear();
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { pages: { 1: { missing: '' } } } } ) } ) );
} );

describe( 'the dials', () => {
	it( 'are not there with no song, or one nobody can rate', async () => {
		await show( null, null );
		expect( root.querySelector( '.rate-song' ) ).toBe( null );
		await show( null, 'archive.org/a-whole-tape' );
		expect( root.querySelector( '.rate-song' ) ).toBe( null );
	} );
	it( 'light up to where they are pressed, each its own, and go out at the same press again', async () => {
		await show( null, DREAM );
		root.querySelectorAll( '.rate-dial.sound button' )[ 2 ].click();
		root.querySelectorAll( '.rate-dial.awesome button' )[ 4 ].click();
		await nextTick();
		expect( [ lit( 'sound' ), lit( 'awesome' ) ] ).toEqual( [ 3, 5 ] );
		expect( useRatingsStore().of( DREAM ) ).toMatchObject( { title: "Runnin' Down a Dream", by: "Travelin' McCourys, 2026-07-03" } );
		root.querySelectorAll( '.rate-dial.sound button' )[ 2 ].click();
		await nextTick();
		expect( [ lit( 'sound' ), lit( 'awesome' ) ] ).toEqual( [ 0, 5 ] );
	} );
	it( 'follow the song on', async () => {
		await show( null, DREAM );
		root.querySelectorAll( '.rate-dial.awesome button' )[ 4 ].click();
		globalThis.__player.song = song( DREAM + ' (reprise)' );
		await nextTick();
		expect( lit( 'awesome' ) ).toBe( 0 );
	} );
	it( 'offer the sign-in to a listener with something to keep, back on the same song', async () => {
		await show( null, DREAM );
		expect( root.querySelector( '.rate-end' ) ).toBe( null );
		root.querySelector( '.rate-dial button' ).click();
		await nextTick();
		expect( root.querySelector( '.rate-end' ).textContent ).toBe( 'sign in' );
		expect( decodeURIComponent( decodeURIComponent( root.querySelector( '.rate-end' ).getAttribute( 'href' ) ) ).replace( /\+/g, ' ' ) ).toContain( DREAM );
	} );
	it( 'lead to the listener\'s own page', async () => {
		await show( 'Doc Fiddler', DREAM );
		root.querySelector( '.rate-dial button' ).click();
		await nextTick();
		expect( root.querySelector( '.rate-end' ).getAttribute( 'href' ) ).toBe( '/wiki/User:Doc_Fiddler/Ratings' );
	} );
} );
