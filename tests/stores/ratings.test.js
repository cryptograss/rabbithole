// @vitest-environment happy-dom
/** A listener's ratings: kept at once, put on their page a little later, and the rabbit's to go by (src/stores/ratings.js). */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';

import { readRatings, writeRatings } from '../../src/ratings.js';
import { SAVE_AFTER, useRatingsStore } from '../../src/stores/ratings.js';
import { useAccountStore } from '../../src/stores/account.js';

const AUGUST = 'archive.org/travelinmccourys2026-07-03.mc950/tm2026-07-03t-04';   // songs of a tape: a studio recording has no dials
const JIG = 'archive.org/travelinmccourys2026-07-03.mc950/tm2026-07-03t-09';
const song = ( track, title ) => ( { track, title, by: 'A band' } );

/** A wiki of one page, with revisions, a session and edit conflicts. */
let wiki;
function answer( url, init ) {
	const p = new URLSearchParams( init && init.body ? init.body : String( url ).split( '?' )[ 1 ] );
	if ( p.get( 'meta' ) === 'tokens' ) {
		return { query: { tokens: { csrftoken: wiki.session ? 'token+\\' : '+\\' } } };
	}
	if ( p.get( 'meta' ) === 'userinfo' ) {
		return { query: { userinfo: wiki.session ? { id: 1, name: wiki.session } : { id: 0, anon: '' } } };
	}
	if ( p.get( 'action' ) === 'query' ) {
		wiki.reads++;
		const text = wiki.pages[ p.get( 'titles' ) ];
		const out = { query: { pages: { 1: text == null ? { missing: '' } : { revisions: [ { revid: wiki.rev, slots: { main: { '*': text } } } ] } } } };
		if ( wiki.meanwhile ) {
			wiki.meanwhile();
			wiki.meanwhile = null;
		}
		return out;
	}
	wiki.edits.push( Object.fromEntries( p ) );
	if ( wiki.refuse ) {
		return { error: { code: 'ratelimited', info: 'You have exceeded your rate limit.' } };
	}
	if ( p.get( 'assertuser' ) !== wiki.session ) {
		return { error: { code: 'assertnameduserfailed', info: 'no' } };
	}
	const there = wiki.pages[ p.get( 'title' ) ] != null;
	if ( p.get( 'createonly' ) && there ) {
		return { error: { code: 'articleexists' } };
	}
	if ( p.get( 'baserevid' ) && Number( p.get( 'baserevid' ) ) !== wiki.rev ) {
		return { error: { code: 'editconflict' } };
	}
	wiki.pages[ p.get( 'title' ) ] = p.get( 'text' );
	return { edit: { result: 'Success', newrevid: ++wiki.rev } };
}
const PAGE = 'User:Fiddler/Ratings';
const onPage = () => readRatings( wiki.pages[ PAGE ] );

async function settle() {
	for ( let i = 0; i < 60; i++ ) {
		await Promise.resolve();
		await nextTick();
	}
}
async function start( name ) {
	wiki.session = name;
	setActivePinia( createPinia() );
	const ratings = useRatingsStore();
	useAccountStore().name = name;
	await settle();
	return ratings;
}
async function later() {
	vi.advanceTimersByTime( SAVE_AFTER + 10 );
	await settle();
}

beforeEach( () => {
	vi.useFakeTimers();
	window.localStorage.clear();
	wiki = { pages: {}, rev: 10, reads: 0, edits: [], session: null, refuse: false, meanwhile: null };
	globalThis.fetch = vi.fn( async ( url, init ) => ( { ok: true, json: async () => answer( url, init ) } ) );
} );
afterEach( () => vi.useRealTimers() );

describe( 'signed in', () => {
	it( 'a tap counts at once, and both dials go to the page in one edit', async () => {
		const r = await start( 'Fiddler' );
		r.rate( song( AUGUST, 'August' ), 'sound', 4 );
		r.rate( song( AUGUST, 'August' ), 'awesome', 5 );
		expect( r.of( AUGUST ) ).toMatchObject( { sound: 4, awesome: 5 } );
		expect( wiki.edits ).toEqual( [] );
		await later();
		expect( wiki.edits.length ).toBe( 1 );
		expect( wiki.edits[ 0 ] ).toMatchObject( { title: PAGE, createonly: '1', assertuser: 'Fiddler', summary: 'Rated August: 🎧 4, 🔥 5, from Rabbithole' } );
		expect( onPage() ).toEqual( { [ AUGUST ]: { sound: 4, awesome: 5 } } );
		expect( r.state ).toBe( 'saved' );
		expect( window.localStorage.getItem( 'rabbithole-ratings-unsaved' ) ).toBe( '{}' );
	} );
	it( 'the same tap again takes it back', async () => {
		wiki.pages[ PAGE ] = writeRatings( '', { [ AUGUST ]: { sound: 4, awesome: 5 } } );
		const r = await start( 'Fiddler' );
		r.rate( song( AUGUST, 'August' ), 'sound', 4 );
		expect( r.of( AUGUST ) ).toMatchObject( { sound: null, awesome: 5 } );
		r.rate( song( AUGUST, 'August' ), 'awesome', 5 );
		expect( r.any ).toBe( false );
		await later();
		expect( onPage() ).toEqual( {} );
	} );
	it( 'the page as it stands then is written on, not the one read at the start', async () => {
		const r = await start( 'Fiddler' );
		wiki.pages[ PAGE ] = 'From my phone.\n' + writeRatings( '', { [ JIG ]: { sound: 2, awesome: 2 } } );
		r.rate( song( AUGUST, 'August' ), 'awesome', 5 );
		await later();
		expect( onPage() ).toEqual( { [ AUGUST ]: { sound: null, awesome: 5 }, [ JIG ]: { sound: 2, awesome: 2 } } );
		expect( wiki.pages[ PAGE ] ).toMatch( /^From my phone/ );
		expect( r.of( JIG ) ).toMatchObject( { awesome: 2 } );
	} );
	it( 'a page changed between the reading and the writing is read again', async () => {
		wiki.pages[ PAGE ] = writeRatings( '', { [ JIG ]: { sound: 2, awesome: 2 } } );
		const r = await start( 'Fiddler' );
		r.rate( song( AUGUST, 'August' ), 'awesome', 5 );
		wiki.meanwhile = () => {
			wiki.rev++;
			wiki.pages[ PAGE ] = writeRatings( wiki.pages[ PAGE ], { [ JIG ]: { sound: 3, awesome: 3 } } );
		};
		await later();
		expect( wiki.edits.length ).toBe( 2 );
		expect( onPage() ).toEqual( { [ AUGUST ]: { sound: null, awesome: 5 }, [ JIG ]: { sound: 3, awesome: 3 } } );
	} );
	it( 'a wiki that will not take it is said, nothing is lost, and the next visit puts it there', async () => {
		const r = await start( 'Fiddler' );
		wiki.refuse = true;
		r.rate( song( AUGUST, 'August' ), 'awesome', 5 );
		await later();
		expect( [ r.state, r.trouble ] ).toEqual( [ 'error', 'You have exceeded your rate limit.' ] );
		wiki.refuse = false;
		const again = await start( 'Fiddler' );
		expect( onPage() ).toEqual( { [ AUGUST ]: { sound: null, awesome: 5 } } );
		expect( again.of( AUGUST ) ).toMatchObject( { awesome: 5 } );
	} );
	it( 'a tap during the save is saved too', async () => {
		const r = await start( 'Fiddler' );
		r.rate( song( AUGUST, 'August' ), 'awesome', 5 );
		wiki.meanwhile = () => r.rate( song( AUGUST, 'August' ), 'awesome', 4 );
		await later();
		expect( r.of( AUGUST ).awesome ).toBe( 4 );
		await later();
		expect( onPage() ).toEqual( { [ AUGUST ]: { sound: null, awesome: 4 } } );
	} );
	it( 'nothing goes to somebody else\'s page', async () => {
		const r = await start( 'Fiddler' );
		r.rate( song( AUGUST, 'August' ), 'awesome', 5 );
		wiki.session = 'Banjoist';                                   // signed in as another, in another tab
		await later();
		expect( wiki.pages ).toEqual( {} );
		expect( useAccountStore().name ).toBe( 'Banjoist' );
		expect( r.of( AUGUST ) ).toBe( null );
		wiki.session = 'Fiddler';
		useAccountStore().name = 'Fiddler';
		await settle();
		expect( onPage() ).toEqual( { [ AUGUST ]: { sound: null, awesome: 5 } } );
	} );
} );

describe( 'signed out', () => {
	it( 'is kept in the browser, steers all the same, and goes to the page on signing in', async () => {
		let r = await start( null );
		r.rate( song( AUGUST, 'August' ), 'awesome', 1 );
		await later();
		expect( [ r.state, wiki.edits.length, r.passedOver( AUGUST ) ] ).toEqual( [ 'login', 0, true ] );
		r = await start( 'Fiddler' );
		expect( onPage() ).toEqual( { [ AUGUST ]: { sound: null, awesome: 1 } } );
	} );
} );
