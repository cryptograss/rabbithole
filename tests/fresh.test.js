/**
 * Whether the page is the newest build (src/fresh.js): a page just opened is loaded again as the new one, once; any other
 * is told, and left as it is.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { ASKED_AT, GRAPHS, buildHere, buildOf, freshLine, sizeOf } from '../src/fresh.js';

const page = ( n ) => `<script type="module" crossorigin src="/rabbithole/assets/index-${ n }.js"></script><link rel="modulepreload" href="/rabbithole/assets/other-1.js"><link rel="stylesheet" crossorigin href="/rabbithole/assets/index-c${ n }.css">`;
let graphs, doc, win, clock, time, site, asked, told, busy, reloads, kept, worker;

function target( more ) {
	const on = {};
	return Object.assign( more, { addEventListener: ( k, f ) => ( on[ k ] = f ), removeEventListener: ( k ) => delete on[ k ], fire: ( k ) => on[ k ] && on[ k ]() } );
}
const settle = async () => {
	for ( let i = 0; i < 20; i++ ) {
		await Promise.resolve();
	}
};
const open = () => freshLine( { busy: () => busy, onStale: () => told++ }, { win, clock, now: () => time, ask: async ( url, how ) => {
	if ( url === GRAPHS ) {
		if ( graphs === null ) {
			throw new TypeError( 'no network' );
		}
		return { ok: true, headers: { get: () => graphs } };
	}
	asked.push( [ url, how.cache ] );
	if ( site === null ) {
		throw new TypeError( 'no network' );
	}
	return { ok: true, text: async () => page( site ) };
} } );

beforeEach( () => {
	[ time, site, asked, told, busy, reloads, kept, worker ] = [ 0, 'old', [], 0, false, 0, {}, undefined ];
	graphs = '"d25eb-663f54a0dddf9"';
	doc = target( { hidden: false, querySelectorAll: () => [ 'index-old.js', 'index-cold.css' ].map( ( f ) => ( { getAttribute: ( k ) => ( k === ( /js$/.test( f ) ? 'src' : 'href' ) ? '/rabbithole/assets/' + f : null ) } ) ) } );
	clock = { at: null, setTimeout: ( f, ms ) => ( clock.at = { f, ms } ), clearTimeout: () => ( clock.at = null ) };
	win = target( { document: doc, location: { reload: () => reloads++ }, navigator: { get serviceWorker() {
		return worker;
	} }, sessionStorage: { getItem: ( k ) => kept[ k ] ?? null, setItem: ( k, v ) => ( kept[ k ] = v ) } } );
} );

describe( 'which build a page is', () => {
	it( 'is told by the names of its own script and stylesheet, in any order', () => {
		expect( buildOf( page( 'old' ) ) ).toBe( 'assets/index-cold.css assets/index-old.js' );
		expect( buildHere( doc ) ).toBe( buildOf( page( 'old' ) ) );
		expect( buildOf( '<script type="module" src="/src/main.js"></script>' ) ).toBe( '' );
	} );
} );

describe( 'a newer one out', () => {
	it( 'is asked for past the service worker and the cache, and says nothing where the page is the newest', async () => {
		open();
		await settle();
		expect( asked ).toEqual( [ [ ASKED_AT, 'no-store' ] ] );
		expect( ASKED_AT ).toContain( '?' );
		expect( [ told, reloads ] ).toEqual( [ 0, 0 ] );
	} );

	it( 'is loaded at once by a page just opened, and only once', async () => {
		site = 'new';
		open();
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 0, 1 ] );
		open();                                                        // the browser gave the old one again
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 1, 1 ] );
	} );

	it( 'is only told of where something has begun, or the page has been open a while', async () => {
		busy = true;
		site = 'new';
		open();
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 1, 0 ] );
		busy = false;
		site = 'old';
		const line = open();
		await settle();
		time = 11 * 60 * 1000;
		site = 'new';
		clock.at.f();                                                  // the clock, with the page in sight
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 2, 0 ] );
		expect( clock.at ).toBe( null );                               // known now: not asked again
		await line.renew();
		await settle();
		expect( reloads ).toBe( 1 );
	} );

	it( 'is asked for when the page is come back to, not twice in a minute, and not out of sight', async () => {
		open();
		await settle();
		doc.fire( 'visibilitychange' );
		await settle();
		expect( asked.length ).toBe( 1 );
		time = 2 * 60 * 1000;
		doc.hidden = true;
		doc.fire( 'visibilitychange' );
		clock.at.f();
		await settle();
		expect( asked.length ).toBe( 1 );
		doc.hidden = false;
		site = 'new';
		doc.fire( 'visibilitychange' );
		await settle();
		expect( [ asked.length, told ] ).toEqual( [ 2, 1 ] );
	} );

	it( 'is no news with no answer, nor to a browser that keeps nothing: that one is told, not sent round', async () => {
		site = null;
		open();
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 0, 0 ] );
		win.sessionStorage.setItem = () => {
			throw new Error( 'full' );
		};
		site = 'new';
		open();
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 1, 0 ] );
	} );

	it( 'lets go of the service worker first, or it would be handed the old page again', async () => {
		let gone = null;
		worker = { controller: {}, getRegistration: async ( scope ) => ( { unregister: () => new Promise( ( done ) => ( gone = () => done( scope ) ) ) } ) };
		site = 'new';
		open();
		await settle();
		expect( reloads ).toBe( 0 );
		gone();
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 0, 1 ] );
		// a song put on while it was asked
		kept = {};
		open();
		await settle();
		busy = true;
		gone();
		await settle();
		expect( [ told, reloads ] ).toEqual( [ 1, 1 ] );
	} );
} );

describe( 'the bacon graphs, which ship by themselves', () => {
	const later = async ( minutes ) => {
		time = minutes * 60 * 1000;
		win.fire( 'focus' );
		doc.fire( 'visibilitychange' );
		await settle();
	};

	it( 'are told apart by size, whatever date the wiki\'s build gave the file', () => {
		expect( sizeOf( '"d25eb-663f54a0dddf9"' ) ).toBe( 'd25eb' );
		expect( sizeOf( 'W/"d25eb-663f54a0dddf9-gzip"' ) ).toBe( 'd25eb' );
		expect( sizeOf( null ) ).toBe( '' );
	} );

	it( 'are a new version once they are other ones than the page came with, and not before', async () => {
		open();
		await settle();
		graphs = '"d25eb-700000000000"';                              // the same file, copied again
		await later( 11 );
		expect( told ).toBe( 0 );
		graphs = '"d2a01-700000000001"';
		await later( 22 );
		expect( [ told, reloads ] ).toEqual( [ 1, 0 ] );
	} );

	it( 'with no word of them are no news, and neither is the first word after', async () => {
		graphs = null;
		open();
		await settle();
		graphs = '"d2a01-700000000001"';
		await later( 11 );
		expect( told ).toBe( 0 );
	} );
} );
