/**
 * The flac to keep (wiki/download.js).
 *
 * Justin, #connectome, 8 Dec 2026, 07:06Z: "if you're listening to an ogg
 * track on rabbithole, we need a "Download this track (flac)" button, and a
 * "Download this whole dang record (flac)" button".
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import {
	fileName, sizeSaid, trackFlac, recordFlac, hasFlacFolder, flacSizeOf, recordFlacBytes, forgetDownloads,
} from '../../src/wiki/download.js';

const GATE = 'https://ipfs.delivery-kid.cryptograss.live/ipfs/';
const VICTORY = {
	title: 'Victory', _trackNumber: 10,
	_flac: { cid: 'QmZunwcFkZfUc3LS6XxSpXdCSUGzJEdumxBQxjushdGjqQ', size: 23574754 },
};
const MASKS = {
	cid: 'QmUWtV7fG1K9pM5TQSf5c38vmh9MtU6p3VNQuzaxvYr6ep', title: 'Justin Myles Holmes - 4masks (RC1)',
	tracks: [ { cid: 'QmA', title: 'Silver 44', track_number: 1 }, { cid: 'QmB', title: 'Victory', track_number: 10 } ],
};

describe( 'a file\'s name', () => {
	it( 'keeps an ordinary title', () => {
		expect( fileName( 'Swords to Ploughshares' ) ).toBe( 'Swords to Ploughshares' );
	} );
	it( 'takes out what a filesystem refuses, and any path', () => {
		expect( fileName( 'AC/DC: "Who?" <live> | a\\b*' ) ).toBe( 'AC-DC- -Who-- -live- - a-b-' );
		expect( fileName( '../../etc/passwd' ) ).toBe( '-..-etc-passwd' );
	} );
	it( 'has no dots or spaces at its ends, and one space where there were several', () => {
		expect( fileName( '  ..Silver   .44. ' ) ).toBe( 'Silver .44' );
		expect( fileName( 'a\n\tb' ) ).toBe( 'a b' );
	} );
	it( 'falls back when nothing is left', () => {
		expect( fileName( '' ) ).toBe( 'track' );
		expect( fileName( null ) ).toBe( 'track' );
		expect( fileName( ' . ', 'record' ) ).toBe( 'record' );
	} );
	it( 'stops at 120 characters', () => {
		expect( fileName( 'x'.repeat( 300 ) ) ).toHaveLength( 120 );
	} );
} );

describe( 'a size, said', () => {
	it( 'says megabytes and gigabytes', () => {
		expect( sizeSaid( 23574754 ) ).toBe( '24 MB' );
		expect( sizeSaid( 298296320 ) ).toBe( '298 MB' );
		expect( sizeSaid( 1250000000 ) ).toBe( '1.3 GB' );
		expect( sizeSaid( 4000 ) ).toBe( '4 kB' );
	} );
	it( 'says nothing for none', () => {
		expect( sizeSaid( null ) ).toBe( '' );
		expect( sizeSaid( 0 ) ).toBe( '' );
		expect( sizeSaid( 'lots' ) ).toBe( '' );
	} );
} );

describe( 'a track\'s flac', () => {
	it( 'is the flac\'s own CID on the gateway, as an attachment under the name it has on its record', () => {
		const d = trackFlac( VICTORY );
		expect( d.name ).toBe( '10-Victory.flac' );
		expect( d.href ).toBe( GATE + VICTORY._flac.cid + '?filename=10-Victory.flac&download=true' );
		expect( d.size ).toBe( 23574754 );
	} );
	it( 'pads a low number, and does without one', () => {
		expect( trackFlac( { ...VICTORY, title: 'Silver 44', _trackNumber: 1 } ).name ).toBe( '01-Silver 44.flac' );
		expect( trackFlac( { ...VICTORY, _trackNumber: null } ).name ).toBe( 'Victory.flac' );
	} );
	it( 'escapes the name in the address', () => {
		const d = trackFlac( { ...VICTORY, title: 'Swords & Ploughshares?', _trackNumber: 8 } );
		expect( d.name ).toBe( '08-Swords & Ploughshares-.flac' );
		expect( new URL( d.href ).searchParams.get( 'filename' ) ).toBe( d.name );
		expect( new URL( d.href ).searchParams.get( 'download' ) ).toBe( 'true' );
	} );
	it( 'is nothing for a song with no flac: a tape\'s, a lone upload, no song', () => {
		expect( trackFlac( { title: 'Brandy Station', _flac: null } ) ).toBe( null );
		expect( trackFlac( { title: 'Reuben\'s Train' } ) ).toBe( null );
		expect( trackFlac( null ) ).toBe( null );
	} );
} );

describe( 'a record\'s flacs', () => {
	it( 'are its flac folder as one tar, under the record\'s name', () => {
		const d = recordFlac( MASKS );
		expect( d.name ).toBe( 'Justin Myles Holmes - 4masks (RC1) (flac).tar' );
		const u = new URL( d.href );
		expect( u.origin + u.pathname ).toBe( GATE + MASKS.cid + '/flac' );
		expect( u.searchParams.get( 'format' ) ).toBe( 'tar' );
		expect( u.searchParams.get( 'filename' ) ).toBe( d.name );
		expect( u.searchParams.get( 'download' ) ).toBe( 'true' );
		expect( d.tracks ).toBe( 2 );
	} );
	it( 'are nothing with no record, or a record with no tracks', () => {
		expect( recordFlac( null ) ).toBe( null );
		expect( recordFlac( { cid: 'QmX', title: 'x', tracks: [] } ) ).toBe( null );
		expect( recordFlac( { title: 'x', tracks: [ {} ] } ) ).toBe( null );
	} );
} );

describe( 'whether the record has a folder of flacs', () => {
	beforeEach( forgetDownloads );
	it( 'asks the gateway for the folder, with HEAD, once a record', async () => {
		const fetcher = vi.fn( async () => ( { ok: true } ) );
		expect( await hasFlacFolder( MASKS.cid, { fetcher } ) ).toBe( true );
		expect( await hasFlacFolder( MASKS.cid, { fetcher } ) ).toBe( true );
		expect( fetcher ).toHaveBeenCalledTimes( 1 );
		expect( fetcher ).toHaveBeenCalledWith( GATE + MASKS.cid + '/flac/', { method: 'HEAD' } );
	} );
	it( 'says no for a 404, and for a gateway that does not answer', async () => {
		expect( await hasFlacFolder( 'QmNone', { fetcher: async () => ( { ok: false } ) } ) ).toBe( false );
		expect( await hasFlacFolder( 'QmDown', { fetcher: async () => { throw new Error( 'down' ); } } ) ).toBe( false );
		expect( await hasFlacFolder( '', { fetcher: async () => ( { ok: true } ) } ) ).toBe( false );
	} );
} );

describe( 'what a record\'s flacs come to', () => {
	beforeEach( forgetDownloads );
	it( 'reads a Release page\'s flac size', () => {
		expect( flacSizeOf( 'encoding_sizes:\n  flac: 23574754\n  ogg: 6201709\n' ) ).toBe( 23574754 );
		expect( flacSizeOf( 'title: Victory\n' ) ).toBe( null );
		expect( flacSizeOf( ': : :\n  - [' ) ).toBe( null );
	} );
	it( 'is the sum over its tracks, asked in one go', async () => {
		const texts = vi.fn( async () => ( {
			'Release:QmA': 'encoding_sizes:\n  flac: 100\n', 'Release:QmB': 'encoding_sizes:\n  flac: 250\n',
		} ) );
		expect( await recordFlacBytes( MASKS, { texts } ) ).toBe( 350 );
		expect( await recordFlacBytes( MASKS, { texts } ) ).toBe( 350 );
		expect( texts ).toHaveBeenCalledTimes( 1 );
		expect( texts ).toHaveBeenCalledWith( [ 'Release:QmA', 'Release:QmB' ] );
	} );
	it( 'is not said at all when one track does not say its own', async () => {
		expect( await recordFlacBytes( MASKS, { texts: async () => ( { 'Release:QmA': 'encoding_sizes:\n  flac: 100\n', 'Release:QmB': 'title: Victory\n' } ) } ) ).toBe( null );
		forgetDownloads();
		expect( await recordFlacBytes( MASKS, { texts: async () => ( { 'Release:QmA': 'encoding_sizes:\n  flac: 100\n' } ) } ) ).toBe( null );
		forgetDownloads();
		expect( await recordFlacBytes( MASKS, { texts: async () => { throw new Error( 'no wiki' ); } } ) ).toBe( null );
		expect( await recordFlacBytes( null ) ).toBe( null );
	} );
} );

describe( 'a loaded track knows its flac', () => {
	const PAGES = {
		'Release:QmVictory': 'title: Victory\ntrack_number: 10\nparent_release: QmMasks\nencodings:\n  flac: QmFlac\n  ogg: QmOgg\nencoding_sizes:\n  flac: 23574754\n  ogg: 6201709\n',
		'Release:QmVictory/Metadata': 'ensemble: {}\n',
		'Release:QmLone': 'title: Lone\nencodings:\n  ogg: QmOgg2\n',
	};
	beforeEach( () => {
		vi.stubGlobal( 'fetch', vi.fn( async ( url ) => {
			const title = new URL( String( url ), 'https://pickipedia.xyz' ).searchParams.get( 'titles' );
			const text = PAGES[ title ];
			const page = text === undefined ? { title, missing: '' } : { title, revisions: [ { slots: { main: { '*': text } } } ] };
			return { ok: true, status: 200, json: async () => ( { query: { pages: { 1: page } } } ) };
		} ) );
	} );
	afterEach( () => vi.unstubAllGlobals() );
	it( 'by the Release\'s flac encoding, its size and its place on the record, whatever plays', async () => {
		const { loadTrack } = await import( '../../src/wiki/api.js' );
		const song = await loadTrack( 'QmVictory', { forcedEncoding: 'ogg' } );
		expect( song.audioFile ).toContain( '/ipfs/QmOgg' );
		expect( song._flac ).toEqual( { cid: 'QmFlac', size: 23574754 } );
		expect( song._trackNumber ).toBe( 10 );
		expect( trackFlac( song ).name ).toBe( '10-Victory.flac' );
	} );
	it( 'and has none where the Release has none', async () => {
		const { loadTrack } = await import( '../../src/wiki/api.js' );
		const song = await loadTrack( 'QmLone', { forcedEncoding: 'ogg' } );
		expect( song._flac ).toBe( null );
		expect( song._trackNumber ).toBe( null );
		expect( trackFlac( song ) ).toBe( null );
	} );
} );
