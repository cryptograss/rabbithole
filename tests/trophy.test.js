/**
 * ⭐ keep's line: what Module:Trophy (pickipedia's lua/pickipedia/trophy.lua) reads back as a card.
 *
 * Skyler, #general, 18 Dec 2026: a trophy page for rabbitholes, shared and viewed whenever.
 */
import { describe, it, expect } from 'vitest';
import { trophyLine, playLink, clean, suggestedTitle, shelfOf, shelfFace } from '../src/trophy.js';

const hops = [
	{ cid: 'QmAAA', song: 'Paint Exchange (4masks)', via: null },
	{ cid: 'QmBBB', song: 'Jerusalem Ridge', via: { name: 'Billy Strings', instrument: 'guitar' } },
	{ cid: 'QmCCC', song: null, via: { name: 'Ronnie McCoury' } },
];

describe( 'a kept rabbithole\'s line', () => {
	it( 'names its songs in order, and who led to each after the first', () => {
		const line = trophyLine( { hops, by: 'SkymanJenkins', title: 'Down the Station Inn', saved: '2026-12-18' } );
		expect( line ).toBe( '{{Trophy|kind=rabbithole|title=Down the Station Inn|by=SkymanJenkins|saved=2026-12-18'
			+ '|song1=Paint Exchange (4masks)|song2=Jerusalem Ridge|via2=Billy Strings|song3=QmCCC|via3=Ronnie McCoury'
			+ '|play=/rabbithole/?tracks=QmAAA%7CQmBBB%7CQmCCC}}' );
	} );

	it( 'holds none of the marks that would end the card early', () => {
		const line = trophyLine( { hops: [ { cid: 'QmA', song: 'A {{b}} | [[c]] <d>' } ], by: 'x', note: 'one}} two|three' } );
		const inner = line.slice( 2, -2 );
		expect( inner ).not.toMatch( /[{}[\]<>]/ );
		expect( inner.split( '|' ).length ).toBe( 6 );  // Trophy, kind, by, song1, note, play: no | of the note's own
	} );

	it( 'leaves out a title nobody gave, and a date that isn\'t one', () => {
		const line = trophyLine( { hops, by: 'x', saved: 'yesterday' } );
		expect( line ).not.toContain( 'title=' );
		expect( line ).not.toContain( 'saved=' );
	} );
} );

describe( 'the pieces', () => {
	it( 'plays the songs again in the order walked, with | written so an address can hold it', () => {
		expect( playLink( hops ) ).toBe( '/rabbithole/?tracks=QmAAA%7CQmBBB%7CQmCCC' );
	} );

	it( 'keeps a long value a card\'s length', () => {
		expect( clean( 'x'.repeat( 200 ), 10 ) ).toHaveLength( 10 );
	} );

	it( 'suggests a title from where it started and where it ended up, without the record in brackets', () => {
		expect( suggestedTitle( hops.slice( 0, 2 ) ) ).toBe( 'Paint Exchange to Jerusalem Ridge' );
		expect( suggestedTitle( hops.slice( 0, 1 ) ) ).toBe( 'Paint Exchange' );
	} );

	it( 'puts each person\'s lines on their own shelf, with the cards in front', () => {
		expect( shelfOf( 'SkymanJenkins' ) ).toBe( 'User:SkymanJenkins/Rabbitholes' );
		expect( shelfFace( 'User:SkymanJenkins/Rabbitholes' ) ).toBe( '{{Trophy case|from=User:SkymanJenkins/Rabbitholes/shelf}}\n' );
	} );
} );
