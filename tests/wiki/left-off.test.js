/**
 * A cut its Song page leaves off Rabbithole (Justin, #connectome, 21 Dec 2026, 02:10Z: "I'd like to omit the version
 * of Bank Run from the Nanny State Fiddler single entirely. Can we have an omit_on_rabbithole setting?"): its track is
 * never in the rabbithole's list, whatever its state, and no Song page plays it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { chartedTracks, cutReleases } from '../../src/wiki/api.js';

const META = 'state: production\ntimeline:\n  "0": a\n  "1": b\n';
function wiki() {
	return vi.fn( async ( url ) => {
		const q = new URL( url, 'https://pickipedia.xyz' ).searchParams;
		let body = {};
		if ( q.get( 'list' ) === 'allpages' ) {
			body = { query: { allpages: [ { title: 'Release:QmLeftOff/Metadata' }, { title: 'Release:QmKept/Metadata' } ] } };
		} else if ( q.get( 'action' ) === 'ask' ) {
			body = { query: { results: {
				'Song:Bank Run#nsf': { printouts: { 'Has release': [ { fulltext: 'Release:QmLeftOff' } ], 'Omit on Rabbithole': [ true ] } },
				'Song:Bank Run#vs': { printouts: { 'Has release': [ { fulltext: 'Release:QmKept' } ], 'Omit on Rabbithole': [] } },
			} } };
		} else if ( q.get( 'prop' ) === 'revisions' ) {
			const pages = q.get( 'titles' ).split( '|' ).map( ( title ) => ( { title, revisions: [ { slots: { main: {
				'*': title.endsWith( '/Metadata' ) ? META : 'title: ' + title.replace( 'Release:', '' ) + '\n' } } } ] } ) );
			body = { query: { pages: Object.fromEntries( pages.map( ( p, i ) => [ i, p ] ) ) } };
		}
		return { ok: true, json: async () => body };
	} );
}

describe( 'a cut left off Rabbithole', () => {
	afterEach( () => vi.unstubAllGlobals() );
	it( 'is not in the list, though its track is in production', async () => {
		vi.stubGlobal( 'fetch', wiki() );
		expect( ( await chartedTracks() ).map( ( t ) => t.cid ) ).toEqual( [ 'QmKept' ] );
	} );
	it( 'is not a track a Song page plays', async () => {
		vi.stubGlobal( 'fetch', wiki() );
		expect( [ ...( await cutReleases() ) ] ).toEqual( [ 'QmKept' ] );
	} );
} );
