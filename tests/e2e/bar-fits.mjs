#!/usr/bin/env node
/**
 * The bar across the top, measured in a real browser at the widths people have.
 *
 * `npm test` cannot see this: its DOM lays nothing out. What the bar does
 * where it is short of room is all layout, so this opens the app and reads
 * where things are.
 *
 * What holds at every width from 320 up, signed out and signed in, with
 * nobody listening and with a crowd (WhosListening.vue; the relay is a
 * stand-in too):
 *
 * - Nothing in the bar runs past the window.
 * - The Oracle's name shows whole pieces, the last ones, and never fewer
 *   than "Bacon": "The Oracle of Bluegrass Bacon", "Oracle of Bluegrass
 *   Bacon", "Bluegrass Bacon" or "Bacon" (Justin, #ramp, 11 Dec 2026: "truncate
 *   it from the left"). It shows as many as fit: the piece before the first
 *   one shown would not have fitted beside them. It never loses a piece as
 *   the bar widens, except where the rocker takes a wider form.
 * - The rocker reads "bacon graphs / off / pickipedia pages" above 760,
 *   "graphs / off / pages" from there down, and three pictures under 360.
 * - A long name signed in is what is cut short, not "Bacon".
 *
 *   npm run dev                  # in another shell
 *   npm run check:bar            # http://127.0.0.1:5173/rabbithole/
 *   npm run check:bar -- https://pickipedia.xyz/rabbithole/
 *
 * RH_ENGINE is chromium (the default), webkit or firefox. RH_CHROMIUM is a
 * Chromium of your own, when Playwright's download isn't there.
 *
 * It only reads, and it asks the wiki who is signed in through a stand-in,
 * so no account is needed. Exits 1 if any check fails.
 */
import * as playwright from 'playwright';

const BASE = process.argv[ 2 ] || process.env.RH_URL || 'http://127.0.0.1:5173/rabbithole/';
const ENGINE = process.env.RH_ENGINE || 'chromium';
const WIDTHS = [ 320, 340, 359, 360, 375, 390, 412, 430, 480, 600, 760, 761, 800, 900, 1024, 1280, 1920 ];
/** The widths at which the rocker takes a wider form. */
const WIDER_ROCKER = [ 360, 761 ];
const NAME = [ 'The', 'Oracle of', 'Bluegrass', 'Bacon' ];
/** Nobody, a short name, and one longer than any bar has room for. */
const READERS = [ null, 'JMyles', 'Skyler Golden Of Nashville' ];

/** How many are listening: nobody, so nothing in the bar; and three digits' worth. */
const LISTENING = [ 0, 128 ];

let failures = 0;
function check( name, ok, detail = '' ) {
	if ( ! ok ) {
		failures++;
		console.log( `  FAIL ${ name }${ detail ? `  (${ detail })` : '' }` );
	}
	return ok;
}

/** Where the bar's things are, read in the page. */
function measure() {
	const bar = document.querySelector( '.rabbithole-header' );
	const h1 = bar.querySelector( 'h1' );
	const box = h1.getBoundingClientRect();
	const pieces = [ ...h1.children ].map( ( piece ) => {
		const r = piece.getBoundingClientRect();
		return {
			text: piece.textContent,
			width: r.width,
			// On the one line that shows, and all of it inside the name's box.
			shown: r.top < box.bottom - 2 && r.left >= box.left - 0.5 && r.right <= box.right + 0.5,
		};
	} );
	const seen = ( selector ) => [ ...bar.querySelectorAll( selector ) ].some( ( e ) => e.getClientRects().length > 0 );
	const drawn = [ ...bar.querySelectorAll( '*' ) ].filter( ( e ) => e.getClientRects().length > 0 && ! h1.contains( e ) );
	return {
		pieces,
		nameWidth: box.width,
		gap: parseFloat( getComputedStyle( h1 ).columnGap ) || 0,
		rocker: seen( '.traverse-icon' ) ? 'pictures' : ( seen( '.traverse-lead' ) ? 'whole' : 'last word' ),
		words: [ ...bar.querySelectorAll( '.traverse-pos' ) ].map( ( p ) => p.innerText.trim() ),
		past: Math.max( ...drawn.map( ( e ) => e.getBoundingClientRect().right ) ) - window.innerWidth,
		account: ( () => {
			const a = bar.querySelector( '.rh-account-name' );
			return a ? { width: a.getBoundingClientRect().width, whole: a.scrollWidth } : null;
		} )(),
	};
}

const browser = await playwright[ ENGINE ].launch( ENGINE === 'chromium' ? { executablePath: process.env.RH_CHROMIUM || undefined } : {} );
console.log( `The bar at ${ BASE }, in ${ ENGINE }` );

await Promise.all( READERS.flatMap( ( r ) => LISTENING.map( ( n ) => [ r, n ] ) ).map( async ( [ reader, listening ] ) => {
	const context = await browser.newContext( { viewport: { width: 1280, height: 700 } } );
	const page = await context.newPage();
	await page.route( '**/api.php?action=query&meta=userinfo*', ( route ) => route.fulfill( {
		contentType: 'application/json',
		body: JSON.stringify( { query: { userinfo: reader ? { id: 5, name: reader } : { id: 0, name: '203.0.113.9', anon: '' } } } ),
	} ) );
	await page.route( '**/together/here', ( route ) => route.fulfill( { contentType: 'application/json', body: JSON.stringify( { listening, now: [] } ) } ) );
	await page.goto( BASE, { waitUntil: 'domcontentloaded' } );
	await page.waitForSelector( '.rabbithole-header .traverse-pos', { timeout: 30000 } );
	// The far end is at its widest once the graph is in front and the wiki has said who this is.
	await page.waitForSelector( reader ? '.rh-account-name' : '.rh-account.signed-out', { timeout: 30000 } );
	await page.waitForSelector( '#rh-bar-faq', { timeout: 30000 } ).catch( () => {} );
	if ( listening ) {
		await page.waitForSelector( '.rh-here-btn', { timeout: 30000 } );
	}
	await page.evaluate( () => document.fonts.ready );

	const who = ( reader || 'signed out' ) + ( listening ? `, ${ listening } listening` : '' );
	let before = 0;
	const row = [];
	for ( const width of WIDTHS ) {
		await page.setViewportSize( { width, height: 700 } );
		await page.waitForTimeout( 100 );
		const m = await page.evaluate( measure );
		const at = `${ who }, ${ width } wide`;
		const shown = m.pieces.filter( ( p ) => p.shown ).map( ( p ) => p.text );
		const first = NAME.length - shown.length;

		check( `nothing runs past the window: ${ at }`, m.past <= 0.5, `${ m.past.toFixed( 1 ) }px past` );
		check( `the name's pieces are the name's: ${ at }`, m.pieces.map( ( p ) => p.text ).join( '|' ) === NAME.join( '|' ) );
		check( `the name shows its last pieces, "Bacon" among them: ${ at }`,
			shown.length > 0 && shown.join( '|' ) === NAME.slice( first ).join( '|' ), `shows "${ shown.join( ' ' ) }"` );
		if ( first > 0 && shown.length > 0 ) {
			const used = m.pieces.slice( first ).reduce( ( sum, p ) => sum + p.width, 0 ) + m.gap * shown.length;
			check( `the name shows as many pieces as fit: ${ at }`, used + m.pieces[ first - 1 ].width > m.nameWidth - 0.5,
				`"${ m.pieces[ first - 1 ].text }" had room: ${ ( used + m.pieces[ first - 1 ].width ).toFixed( 1 ) } of ${ m.nameWidth.toFixed( 1 ) }px` );
		}
		// Where the rocker takes a wider form (words at 360, whole names at 761) the name's room steps down.
		check( `the name never loses a piece as the bar widens: ${ at }`, shown.length >= before || WIDER_ROCKER.includes( width ), `${ before } then ${ shown.length }` );
		before = shown.length;

		const want = width > 760 ? 'whole' : ( width >= 360 ? 'last word' : 'pictures' );
		check( `the rocker reads as its width asks: ${ at }`, m.rocker === want, `${ m.rocker }, wanted ${ want }` );
		if ( want !== 'pictures' ) {
			const words = want === 'whole' ? 'bacon graphs|off|pickipedia pages' : 'graphs|off|pages';
			check( `the rocker's words: ${ at }`, m.words.join( '|' ) === words, m.words.join( ' / ' ) );
		}
		if ( listening ) {
			const chip = await page.locator( '.rh-here-btn' ).boundingBox();
			check( `how many are listening is there: ${ at }`, chip && chip.width > 20, JSON.stringify( chip ) );
		}
		row.push( `${ width }: ${ shown.join( ' ' ) || '(nothing)' }${ m.account && m.account.whole > m.account.width + 0.5 ? ' [their name cut]' : '' }` );
	}
	console.log( `  ${ who }\n    ${ row.join( '\n    ' ) }` );
	await context.close();
} ) );

await browser.close();
console.log( failures ? `${ failures } failed` : 'All hold.' );
process.exit( failures ? 1 : 0 );
