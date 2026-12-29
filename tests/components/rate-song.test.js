// @vitest-environment happy-dom
/** The two dials (src/components/RateSong.vue). */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createApp, nextTick, reactive } from 'vue';

vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => globalThis.__player } ) );

import RateSong from '../../src/components/RateSong.vue';
import { useAccountStore } from '../../src/stores/account.js';
import { useRatingsStore } from '../../src/stores/ratings.js';
import { usePaneStore } from '../../src/stores/pane.js';
import { useSignInStore } from '../../src/stores/signin.js';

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
	it( 'sign them in over the app when that is pressed, not on a page of the wiki', async () => {
		await show( null, DREAM );
		root.querySelector( '.rate-dial button' ).click();
		await nextTick();
		const press = new MouseEvent( 'click', { bubbles: true, cancelable: true } );
		root.querySelector( '.rate-end' ).dispatchEvent( press );
		expect( press.defaultPrevented ).toBe( true );
		expect( useSignInStore().asking ).toEqual( { why: 'ratings' } );
	} );
	it( 'lead to the listener\'s own page', async () => {
		await show( 'Doc Fiddler', DREAM );
		root.querySelector( '.rate-dial button' ).click();
		await nextTick();
		expect( root.querySelector( '.rate-end' ).getAttribute( 'href' ) ).toBe( '/wiki/User:Doc_Fiddler/Ratings' );
	} );
	it( 'end as the graph\'s do: one answer for both', async () => {
		await show( 'Doc Fiddler', DREAM );
		const ratings = useRatingsStore();
		expect( ratings.forGraph( globalThis.__player.song ) ).toEqual( { track: DREAM, sound: 0, awesome: 0, whole: true, end: null, href: null, sign: null } );
		root.querySelectorAll( '.rate-dial.sound button' )[ 3 ].click();
		await nextTick();
		expect( ratings.forGraph( globalThis.__player.song ) ).toEqual( { track: DREAM, sound: 4, awesome: 0, whole: true, end: 'mine', href: '/wiki/User:Doc_Fiddler/Ratings', sign: 'saving' } );
		expect( root.querySelector( '.rate-end' ).textContent ).toBe( 'saving…' );
		ratings.state = 'saved';
		await nextTick();
		expect( root.querySelector( 'a.rate-end.saved' ).textContent ).toBe( '✓ saved' );
		expect( root.querySelector( '[role=status]' ).textContent ).toBe( 'Rating saved' );
		globalThis.__player.song = song( DREAM + ' (reprise)' );
		await nextTick();
		expect( root.querySelector( '.rate-end' ).textContent ).toBe( 'mine' );
		globalThis.__player.song = song( DREAM );
		expect( ratings.forGraph( song( 'archive.org/a-whole-tape' ) ) ).toBe( null );
		expect( ratings.forGraph( null ) ).toBe( null );
	} );
} );

// Justin, #connectome, 26 Dec 2026, 18:04Z: "let's move the ratings ... over to there, right under the song in the middle
// of the graph". The drawer's are for when the graph has not got them.
describe( 'the dials, with the graph in the pane', () => {
	const there = () => !! root.querySelector( '.rate-song' );
	const paneOn = async ( kind ) => {
		usePaneStore().view = { kind };
		await nextTick();
	};

	it( 'are put away while the graph has the song\'s, and a press in the graph is the same press', async () => {
		await show( null, DREAM );
		const ratings = useRatingsStore();
		await paneOn( 'graph' );
		expect( there() ).toBe( true );                              // a graph that has not said it draws them: here they stay
		ratings.heardDials( DREAM, DREAM );
		await nextTick();
		expect( there() ).toBe( false );
		ratings.tap( globalThis.__player.song, 'awesome', 5 );
		expect( ratings.of( DREAM ) ).toMatchObject( { awesome: 5, title: "Runnin' Down a Dream", by: "Travelin' McCourys, 2026-07-03" } );
	} );
	it( 'come back with a wiki page in the pane: the graph is behind it, still saying it has them', async () => {
		await show( null, DREAM );
		useRatingsStore().heardDials( DREAM, DREAM );
		await paneOn( 'graph' );
		expect( there() ).toBe( false );
		await paneOn( 'article' );
		expect( there() ).toBe( true );
		await paneOn( 'graph' );
		expect( there() ).toBe( false );
	} );
	it( 'come back when the graph says it has none', async () => {
		await show( null, DREAM );
		const ratings = useRatingsStore();
		await paneOn( 'graph' );
		ratings.heardDials( DREAM, DREAM );
		ratings.heardDials( null, DREAM );
		await nextTick();
		expect( there() ).toBe( true );
	} );
	it( 'stay away from one song of a show to the next, until the graph says which it has', async () => {
		await show( null, DREAM );
		const ratings = useRatingsStore();
		const next = DREAM + ' (reprise)';
		await paneOn( 'graph' );
		ratings.heardDials( DREAM, DREAM );
		globalThis.__player.song = song( next );
		await nextTick();
		expect( there() ).toBe( false );                             // the graph had the last song's: it is taken to have this one's
		ratings.heardDials( next, next );
		await nextTick();
		expect( there() ).toBe( false );
		ratings.heardDials( null, next );                            // it went somewhere else
		await nextTick();
		expect( there() ).toBe( true );
		globalThis.__player.song = song( DREAM );
		await nextTick();
		expect( there() ).toBe( true );                              // it had none for the last song: here until it says
	} );
} );
