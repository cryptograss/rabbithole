/**
 * The dials are drawn in the graph and pressed there (Justin, #connectome, 26 Dec 2026, 18:04Z: "let's move the ratings
 * ... over to there, right under the song in the middle of the graph"), and there is still one way a press counts.
 * Guards on the wiring, read as text (as product.test.js does): what each piece computes has its own tests
 * (tests/ratings.test.js rateWord, tests/components/rate-song.test.js, tests/wiki/graph-frame.test.js).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const read = ( p ) => readFileSync( resolve( __dirname, '../..', p ), 'utf8' );

describe( 'the dials in the graph', () => {
	const pane = read( 'src/components/WikiPane.vue' );

	it( 'are told to the pane\'s graphs with the rest of the player, and again when what was said changes', () => {
		const told = pane.slice( pane.indexOf( 'function tellGraphs()' ), pane.indexOf( 'function heardFromTraverse' ) );
		expect( told ).toContain( 'rate: ratings.forGraph( player.song )' );
		const watched = pane.slice( pane.indexOf( '() => nextTick( tellGraphs )' ) - 400, pane.indexOf( '() => nextTick( tellGraphs )' ) );
		expect( watched ).toContain( 'ratings.forGraph( player.song )' );
	} );

	it( 'are not told to the walk\'s small frame, which draws none', () => {
		expect( read( 'src/components/WalkTrail.vue' ) ).not.toMatch( /\brate:/ );
	} );

	it( 'are heard from the pane\'s own graph only, through the one sanitizer', () => {
		const heard = pane.slice( pane.indexOf( 'const rated = rateWord( e.data, now )' ) );
		expect( heard.indexOf( 'const rated = rateWord( e.data, now )' ) ).toBe( 0 );
		const mine = heard.slice( 0, heard.indexOf( 'return;' ) );
		expect( mine ).toMatch( /own && own\.contentWindow === e\.source/ );
		expect( mine ).toContain( 'ratings.heardDials( rated.dials, now )' );
		expect( mine ).toContain( 'ratings.tap( player.song, rated.rate.dial, rated.rate.n )' );
		expect( mine ).toContain( 'ratings.save()' );
		// before the drawer's words are read: drawerDoes knows none of these, and would drop them
		expect( pane.indexOf( 'const rated = rateWord( e.data, now )' ) ).toBeLessThan( pane.indexOf( 'const does = drawerDoes( e.data )' ) );
	} );

	it( 'count a press one way, in the drawer and in the graph', () => {
		const drawer = read( 'src/components/RateSong.vue' );
		expect( drawer ).toContain( 'ratings.tap( player.song, d.key, n )' );
		expect( drawer ).not.toMatch( /ratings\.rate\(/ );
		expect( pane ).not.toMatch( /ratings\.rate\(/ );
	} );
} );
