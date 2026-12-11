// @vitest-environment happy-dom
/*
 * The rocker with no song standing (Skyler, #rabbithole, 2 Dec 2026, on a phone at /bacon?p=Kyle+Tuttle: "the
 * picki pages aren't working on my phone - it just reverts back to default"). There is no music to travel with,
 * so the rocker is the reader's way between the graph and the page of whoever the graph is on: what it needs of
 * the shell and of the pane.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { pageOfGraph } from '../../src/shell.js';
import { usePaneStore } from '../../src/stores/pane.js';
import { forgetParsed } from '../../src/wiki/api.js';

describe( 'the page a place in the graph is about', () => {
	it( 'is whoever is in the middle', () => {
		expect( pageOfGraph( '/bacon?p=Kyle+Tuttle' ) ).toBe( 'Kyle Tuttle' );
		expect( pageOfGraph( '/bacon?p=Sam+Bush&keep=Kyle+Tuttle' ) ).toBe( 'Sam Bush' );
	} );
	it( 'or the wiki page the graph was drawn for', () => {
		expect( pageOfGraph( '/bacon?m=wiki%3AShow%3AKyleTuttle-26482267&card=0' ) ).toBe( 'Show:KyleTuttle-26482267' );
		expect( pageOfGraph( '/bacon?page=Cory+Walker' ) ).toBe( 'Cory Walker' );
	} );
	it( 'and nothing for a cut\'s graph, a tape\'s, or the bare graph', () => {
		expect( pageOfGraph( '/bacon?cut=QmS3QEZFa1c75BBa9vwNEsXkS6GBmS75Cs6RyDJBXqRx8a' ) ).toBe( null );
		expect( pageOfGraph( '/bacon?m=lma%3Apns2024-06-29.Audience' ) ).toBe( null );
		expect( pageOfGraph( '/bacon' ) ).toBe( null );
		expect( pageOfGraph( null ) ).toBe( null );
	} );
} );

// A wiki with one page, Kyle Tuttle's.
function wiki() {
	globalThis.fetch = vi.fn( async ( url ) => {
		const page = new URL( url, 'http://x' ).searchParams.get( 'page' );
		return {
			ok: true,
			json: async () => ( page === 'Kyle Tuttle'
				? { parse: { text: '<p>banjo</p>', displaytitle: page } }
				: { error: { code: 'missingtitle', info: 'The page you specified doesn\'t exist.' } } ),
		};
	} );
}

describe( 'the pane, between the graph and the page of whoever it is on', () => {
	let pane;
	beforeEach( () => {
		setActivePinia( createPinia() );
		forgetParsed();
		wiki();
		history.replaceState( null, '', '/bacon?p=Kyle+Tuttle' );
		pane = usePaneStore();
		pane.openGraph( '/bacon?p=Kyle+Tuttle' );
	} );

	it( 'knows the page the graph is on, and follows the graph as it says where it is', () => {
		expect( pane.graphPage() ).toBe( 'Kyle Tuttle' );
		pane.heardGraphAt( { at: '/bacon?p=Sam+Bush&keep=Kyle+Tuttle', step: true, n: 2, s: 'x' } );
		expect( pane.graphPage() ).toBe( 'Sam Bush' );
	} );

	it( 'opens that page in an entry of its own, and comes back to the graph where it was', async () => {
		const before = history.length;
		await pane.open( pane.graphPage() );
		expect( pane.view ).toMatchObject( { kind: 'article', title: 'Kyle Tuttle' } );
		expect( history.state ).toEqual( { wikiTitle: 'Kyle Tuttle' } );
		expect( history.length ).toBe( before + 1 );
		// Over an article the graph is not what the pane holds: there is no page of it to go to.
		expect( pane.graphPage() ).toBe( null );

		expect( pane.backToGraph() ).toBe( true );
		expect( pane.view.kind ).toBe( 'graph' );
		expect( history.state.graph ).toBe( '/bacon?p=Kyle+Tuttle' );
		expect( location.pathname + location.search ).toBe( '/bacon?p=Kyle+Tuttle' );
		expect( history.length ).toBe( before + 2 );
	} );

	it( 'stays put when the graph is what it already holds', () => {
		const before = history.length;
		expect( pane.backToGraph() ).toBe( false );
		expect( history.length ).toBe( before );
	} );

	it( 'says so where nobody has written the page, with Back still back to the graph', async () => {
		pane.heardGraphAt( { at: '/bacon?p=Sam+Bush&keep=Kyle+Tuttle', step: true, n: 2, s: 'x' } );
		const before = history.length;
		await pane.open( pane.graphPage() );
		expect( pane.view ).toEqual( { kind: 'nopage', title: 'Sam Bush' } );
		expect( history.state ).toEqual( { wikiTitle: 'Sam Bush' } );
		expect( history.length ).toBe( before + 1 );
	} );
} );
