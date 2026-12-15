// @vitest-environment happy-dom
/*
 * Short addresses (Justin, #rabbithole, 15 Dec 2026, 22:29Z: "urls by default are outrageously long, including
 * two full UUIDs"; 22:51Z: "sounds good to take truncated UUIDs for uris. And we need a way to harvest them for
 * sharing too"). The default address was 119 characters, one CID written twice.
 *
 * What holds: every address the app writes says a CID by its beginning, and says the pane's only where it is not
 * the track's; every address it reads may say the whole, the beginning, or (of the track's own) nothing; and
 * inside the app a CID is whole. And the deliveries have an address of their own, /delivery-kid.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

import { shortCid, isCidStart, sameCid, cidFrom, shortAddress, wholeAddress } from '../src/cid.js';
import { graphAt, shellAddress, wholeAt, isSongsOwnGraph, isFeedAddress } from '../src/shell.js';
import { feedAddress, releaseAddress, releaseLink, appAddress } from '../src/wiki/urls.js';
import { playlistFrom } from '../src/playlist-order.js';
import { resolveTrack, cidFromStart } from '../src/wiki/api.js';

const AUGUST = 'QmS3QEZFa1c75BBa9vwNEsXkS6GBmS75Cs6RyDJBXqRx8a';
const PAINT = 'QmcBuh5HCvVCCdCz6KqWf891QkXeKc3T7QBaToYE8mSLtS';
const VIDEO = 'bafybeiavz2kvaf4rfv7q46hxse4fk2tcqpzm4mgr67jbdqa2wpdarcie5y';
const BASE = import.meta.env.BASE_URL || '/';

describe( 'a CID, said short', () => {
	it( 'is its first 12 characters; 16 of a bafy… one, whose first seven every one of them shares', () => {
		expect( shortCid( AUGUST ) ).toBe( 'QmS3QEZFa1c7' );
		expect( shortCid( VIDEO ) ).toBe( 'bafybeiavz2kvaf4' );
	} );
	it( 'leaves anything else as it is: a short one, a readable name, a tape on archive.org', () => {
		expect( shortCid( 'QmS3QEZFa1c7' ) ).toBe( 'QmS3QEZFa1c7' );
		expect( shortCid( 'Reuben\'s Train (Immutable Strings, Funkhaus 2024)' ) ).toBe( 'Reuben\'s Train (Immutable Strings, Funkhaus 2024)' );
		expect( shortCid( 'archive.org/sgp2024-05-04/t03.mp3' ) ).toBe( 'archive.org/sgp2024-05-04/t03.mp3' );
		expect( shortCid( null ) ).toBeNull();
	} );
	it( 'is known for a beginning, where a whole one and a name are not', () => {
		expect( isCidStart( 'QmS3QEZFa1c7' ) ).toBe( true );
		expect( isCidStart( 'bafybeiavz2kvaf4' ) ).toBe( true );
		expect( isCidStart( AUGUST ) ).toBe( false );
		expect( isCidStart( 'August' ) ).toBe( false );
		expect( isCidStart( 'bluegrassbreakdown' ) ).toBe( false );
		expect( isCidStart( 'Qm' ) ).toBe( false );
	} );
	it( 'names the same thing as the whole of it, and nothing else does', () => {
		expect( sameCid( 'QmS3QEZFa1c7', AUGUST ) ).toBe( true );
		expect( sameCid( AUGUST, 'QmS3QEZFa1c7' ) ).toBe( true );
		expect( sameCid( AUGUST, AUGUST ) ).toBe( true );
		expect( sameCid( 'QmS3QEZFa1c7', PAINT ) ).toBe( false );
		expect( sameCid( 'August', 'Augustine' ) ).toBe( false );      // names are not beginnings of each other
		expect( sameCid( 'August', 'August' ) ).toBe( true );
		expect( sameCid( '', AUGUST ) ).toBe( false );
		expect( sameCid( null, null ) ).toBe( false );
	} );
	it( 'is found among those there are, unless none begins so or two do', () => {
		expect( cidFrom( 'QmS3QEZFa1c7', [ PAINT, AUGUST, AUGUST ] ) ).toBe( AUGUST );
		expect( cidFrom( 'QmZZZZZZZZZZ', [ PAINT, AUGUST ] ) ).toBeNull();
		expect( cidFrom( 'Qm', [ PAINT, AUGUST ] ) ).toBeNull();
	} );
} );

describe( 'an address the app writes', () => {
	it( 'says the default song in 38 characters, where it took 119', () => {
		const long = '/bacon?s=August&cut=' + AUGUST + '&track=' + AUGUST;
		expect( long ).toHaveLength( 119 );
		expect( shortAddress( long ) ).toBe( '/bacon?s=August&cut&track=QmS3QEZFa1c7' );
		expect( shortAddress( long ) ).toHaveLength( 38 );
		expect( shellAddress( '/bacon?s=August&cut=' + AUGUST, AUGUST ) ).toBe( '/bacon?s=August&cut&track=QmS3QEZFa1c7' );
	} );
	it( 'says a soloist\'s graph of the track on now without the track twice', () => {
		expect( shellAddress( '/bacon?p=Cory+Walker&playing=' + AUGUST, AUGUST ) ).toBe( '/bacon?p=Cory+Walker&playing&track=QmS3QEZFa1c7' );
	} );
	it( 'says another song\'s graph by its own beginning', () => {
		expect( shellAddress( '/bacon?s=Paint+Exchange&cut=' + PAINT, AUGUST ) ).toBe( '/bacon?s=Paint+Exchange&cut=QmcBuh5HCvVC&track=QmS3QEZFa1c7' );
		expect( shellAddress( '/bacon?s=Paint+Exchange&cut=' + PAINT, null ) ).toBe( '/bacon?s=Paint+Exchange&cut=QmcBuh5HCvVC' );
	} );
	it( 'says a video playing on its own page as the track and `v`', () => {
		expect( releaseAddress( VIDEO, 'https://pickipedia.xyz/rabbithole/?track=' + VIDEO ) ).toBe( BASE + '?track=bafybeiavz2kvaf4&v' );
		expect( releaseAddress( VIDEO, 'https://pickipedia.xyz/rabbithole/?track=' + AUGUST ) ).toBe( BASE + '?track=QmS3QEZFa1c7&v=bafybeiavz2kvaf4' );
	} );
	it( 'keeps a readable name, a tape\'s, and every other word as they were', () => {
		expect( shortAddress( '/rabbithole/?track=Reuben%27s+Train&page=Kyle+Tuttle' ) ).toBe( '/rabbithole/?track=Reuben%27s+Train&page=Kyle+Tuttle' );
		expect( appAddress( 'Kyle Tuttle', 'https://pickipedia.xyz/rabbithole/?track=' + AUGUST ) ).toBe( BASE + '?track=QmS3QEZFa1c7&page=Kyle+Tuttle' );
		expect( shortAddress( '/bacon' ) ).toBe( '/bacon' );
		expect( shortAddress( '/bacon/c0123456789?track=' + AUGUST ) ).toBe( '/bacon/c0123456789?track=QmS3QEZFa1c7' );
	} );
	it( 'says a record and each song of a playlist short too', () => {
		expect( shortAddress( '/rabbithole/?record=' + PAINT + '&track=' + AUGUST ) ).toBe( '/rabbithole/?record=QmcBuh5HCvVC&track=QmS3QEZFa1c7' );
		expect( new URLSearchParams( shortAddress( '/rabbithole/?tracks=' + AUGUST + '|' + PAINT ).split( '?' )[ 1 ] ).get( 'tracks' ) )
			.toBe( 'QmS3QEZFa1c7|QmcBuh5HCvVC' );
	} );
	it( 'is the same address written again: shortening a short one changes nothing', () => {
		const short = shortAddress( '/bacon?s=August&cut=' + AUGUST + '&track=' + AUGUST );
		expect( shortAddress( short ) ).toBe( short );
	} );
	it( 'hands out a release\'s link short, to share', () => {
		expect( releaseLink( VIDEO ) ).toBe( 'https://pickipedia.xyz/rabbithole/?v=bafybeiavz2kvaf4' );
	} );
} );

describe( 'an address the app reads', () => {
	it( 'takes `&cut` alone for the track\'s own graph, said as the track is', () => {
		expect( wholeAddress( 'https://pickipedia.xyz/bacon?s=August&cut&track=QmS3QEZFa1c7' ).searchParams.get( 'cut' ) ).toBe( 'QmS3QEZFa1c7' );
		expect( graphAt( 'https://pickipedia.xyz/bacon?s=August&cut&track=QmS3QEZFa1c7' ) ).toBe( '/bacon?s=August&cut=QmS3QEZFa1c7' );
		expect( graphAt( 'https://pickipedia.xyz/bacon?p=Cory+Walker&playing&track=QmS3QEZFa1c7' ) ).toBe( '/bacon?p=Cory+Walker&playing=QmS3QEZFa1c7' );
	} );
	it( 'gives the frame the whole CID once the track is known, and leaves another song\'s cut to the frame', () => {
		expect( wholeAt( '/bacon?s=August&cut=QmS3QEZFa1c7', AUGUST ) ).toBe( '/bacon?s=August&cut=' + AUGUST );
		expect( wholeAt( '/bacon?p=Cory+Walker&playing=QmS3QEZFa1c7', AUGUST ) ).toBe( '/bacon?p=Cory+Walker&playing=' + AUGUST );
		expect( wholeAt( '/bacon?s=Paint+Exchange&cut=QmcBuh5HCvVC', AUGUST ) ).toBe( '/bacon?s=Paint+Exchange&cut=QmcBuh5HCvVC' );
		expect( wholeAt( '/bacon?p=Cory+Walker', AUGUST ) ).toBe( '/bacon?p=Cory+Walker' );
		expect( wholeAt( '/bacon?s=August&cut=QmS3QEZFa1c7', null ) ).toBe( '/bacon?s=August&cut=QmS3QEZFa1c7' );
	} );
	it( 'knows the song\'s own graph however the address said it: whole, short, or not at all', () => {
		expect( isSongsOwnGraph( '/bacon?s=August&cut=' + AUGUST, AUGUST ) ).toBe( true );
		expect( isSongsOwnGraph( '/bacon?s=August&cut=QmS3QEZFa1c7', 'QmS3QEZFa1c7' ) ).toBe( true );
		expect( isSongsOwnGraph( graphAt( 'https://pickipedia.xyz/bacon?s=August&cut&track=QmS3QEZFa1c7' ), 'QmS3QEZFa1c7' ) ).toBe( true );
		expect( isSongsOwnGraph( '/bacon?s=Paint+Exchange&cut=QmcBuh5HCvVC', 'QmS3QEZFa1c7' ) ).toBe( false );
		expect( isSongsOwnGraph( '/bacon?p=Cory+Walker&cut=QmS3QEZFa1c7', 'QmS3QEZFa1c7' ) ).toBe( false );
	} );
	it( 'still takes every link written before: whole CIDs, said twice', () => {
		const old = 'https://pickipedia.xyz/bacon?s=August&cut=' + AUGUST + '&track=' + AUGUST;
		expect( graphAt( old ) ).toBe( '/bacon?s=August&cut=' + AUGUST );
		expect( wholeAt( graphAt( old ), AUGUST ) ).toBe( '/bacon?s=August&cut=' + AUGUST );
	} );
	it( 'finds a playlist\'s place by a short track among whole names, and the other way about', () => {
		expect( playlistFrom( AUGUST + '|' + PAINT, 'QmcBuh5HCvVC' ) ).toEqual( [ PAINT ] );
		expect( playlistFrom( 'QmS3QEZFa1c7|QmcBuh5HCvVC', PAINT ) ).toEqual( [ 'QmcBuh5HCvVC' ] );
	} );
} );

describe( 'the whole CID a short one names, asked of the wiki', () => {
	let asked;
	const pages = ( ...titles ) => ( { ok: true, json: async () => ( { query: { allpages: titles.map( ( title ) => ( { title } ) ) } } ) } );
	beforeEach( () => {
		asked = [];
	} );
	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'is the one Release page that begins so, its /Metadata page beside it notwithstanding', async () => {
		globalThis.fetch = vi.fn( async ( url ) => {
			asked.push( String( url ) );
			return pages( 'Release:' + AUGUST, 'Release:' + AUGUST + '/Metadata' );
		} );
		expect( await resolveTrack( 'QmS3QEZFa1c7' ) ).toEqual( { cid: AUGUST, alias: null } );
		expect( asked ).toHaveLength( 1 );
		expect( asked[ 0 ] ).toContain( 'apprefix=QmS3QEZFa1c7' );
		expect( asked[ 0 ] ).toContain( 'apnamespace=3004' );
		// A CID names one thing for good: asked once.
		expect( await resolveTrack( 'QmS3QEZFa1c7' ) ).toEqual( { cid: AUGUST, alias: null } );
		expect( asked ).toHaveLength( 1 );
	} );
	it( 'puts a bafy… one back in its own letters, which the wiki\'s title capitalises', async () => {
		globalThis.fetch = vi.fn( async () => pages( 'Release:B' + VIDEO.slice( 1 ) ) );
		expect( await cidFromStart( 'bafybeiavz2kvaf4' ) ).toBe( VIDEO );
	} );
	it( 'is nobody where two releases begin so, as git refuses a hash two commits share', async () => {
		globalThis.fetch = vi.fn( async () => pages( 'Release:QmAbCdEf1234' + 'a'.repeat( 34 ), 'Release:QmAbCdEf1234' + 'b'.repeat( 34 ) ) );
		expect( await cidFromStart( 'QmAbCdEf1234' ) ).toBeNull();
	} );
	it( 'goes on to ask for a readable name where no release begins so', async () => {
		globalThis.fetch = vi.fn( async ( url ) => {
			asked.push( String( url ) );
			return String( url ).includes( 'allpages' ) ? pages()
				: { ok: true, json: async () => ( { query: { redirects: [ { from: 'QmNobodysStart', to: 'Release:' + PAINT } ] } } ) };
		} );
		expect( await resolveTrack( 'QmNobodysStart' ) ).toEqual( { cid: PAINT, alias: 'QmNobodysStart' } );
		expect( asked ).toHaveLength( 2 );
	} );
	it( 'asks nothing about a whole CID', async () => {
		globalThis.fetch = vi.fn();
		expect( await resolveTrack( AUGUST ) ).toEqual( { cid: AUGUST, alias: null } );
		expect( globalThis.fetch ).not.toHaveBeenCalled();
	} );
} );

describe( 'the address, when the song changes under it', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
	} );
	it( 'keeps the graph it was on: `&cut` alone was the old track\'s, and does not become the new one\'s', async () => {
		window.history.replaceState( null, '', '/bacon?s=August&cut&track=QmS3QEZFa1c7' );
		const { useSongStore } = await import( '../src/stores/song.js' );
		const { usePlayerStore } = await import( '../src/stores/player.js' );
		useSongStore();
		usePlayerStore().model = { state: { song: { _trackCid: PAINT, title: 'Paint Exchange', _video: { poster: null } } } };
		await new Promise( ( r ) => setTimeout( r, 0 ) );
		expect( window.location.pathname + window.location.search ).toBe( '/bacon?s=August&cut=QmS3QEZFa1c7&track=QmcBuh5HCvVC' );
	} );
	it( 'says the track once where the graph is its own', async () => {
		window.history.replaceState( null, '', '/bacon?s=August&cut=' + AUGUST );
		const { useSongStore } = await import( '../src/stores/song.js' );
		const { usePlayerStore } = await import( '../src/stores/player.js' );
		useSongStore();
		usePlayerStore().model = { state: { song: { _trackCid: AUGUST, title: 'August', _video: { poster: null } } } };
		await new Promise( ( r ) => setTimeout( r, 0 ) );
		expect( window.location.pathname + window.location.search ).toBe( '/bacon?s=August&cut&track=QmS3QEZFa1c7' );
	} );
} );

describe( 'the deliveries\' own address', () => {
	it( 'is /delivery-kid, with or without its last stroke, and nothing under it', () => {
		expect( isFeedAddress( '/delivery-kid' ) ).toBe( true );
		expect( isFeedAddress( '/delivery-kid/' ) ).toBe( true );
		expect( isFeedAddress( '/delivery-kid/else' ) ).toBe( false );
		expect( isFeedAddress( '/rabbithole/' ) ).toBe( false );
	} );
	it( 'is what the app writes for the front of them, from wherever it is, the track kept', () => {
		expect( feedAddress( 'all', 'https://pickipedia.xyz/rabbithole/?feed=video' ) ).toBe( '/delivery-kid' );
		expect( feedAddress( 'all', 'https://pickipedia.xyz/bacon?s=August&cut&track=QmS3QEZFa1c7' ) ).toBe( '/delivery-kid?track=QmS3QEZFa1c7' );
		expect( feedAddress( 'video', 'https://pickipedia.xyz/delivery-kid' ) ).toBe( '/delivery-kid?feed=video' );
		expect( feedAddress( 'all', 'https://pickipedia.xyz/delivery-kid?feed=video' ) ).toBe( '/delivery-kid' );
	} );
	it( 'is left for the app\'s own when the pane goes to a release', () => {
		expect( releaseAddress( VIDEO, 'https://pickipedia.xyz/delivery-kid' ) ).toBe( BASE + '?v=bafybeiavz2kvaf4' );
	} );
} );
