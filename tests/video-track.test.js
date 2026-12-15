/**
 * A video as a track (src/wiki/video.js), its picture kept to the clock (src/player/picture.js), and the
 * addresses the deliveries have in the app (src/wiki/urls.js).
 */
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import jsyaml from 'js-yaml';

import { castOfVideo, isVideo, nightId, nightsIn, noteVideo, soundAddress, soundOf, videoHeld, videoOf } from '../src/wiki/video.js';
import { clockFace, follow, hlsPath, FAR, NEAR } from '../src/player/picture.js';
import { baconAddress } from '../src/traverse.js';
import { feedAddress, paneAddress, releaseAddress } from '../src/wiki/urls.js';
import { shortCid } from '../src/cid.js';

const kept = JSON.parse( readFileSync( new URL( './fixtures/release-pages.json', import.meta.url ), 'utf8' ) );
const yamlOf = ( cid ) => jsyaml.load( kept.pages.find( ( p ) => p.title === 'Release:' + cid ).text );
const JAM = 'QmUdQW5KDBQ1wezXRXMRWukWosxi9wDD5zWyQTQ7CEfPwZ';

describe( 'a video, as a track', () => {
	test( 'a laddered video streams from its ladder and has no file of its own', () => {
		const video = videoOf( JAM, yamlOf( JAM ) );
		expect( video.hls ).toBe( 'https://ipfs.delivery-kid.pickipedia.xyz/ipfs/' + JAM + '/master.m3u8' );
		expect( video.file ).toBe( null );
		expect( video.poster ).toBe( 'https://ipfs.delivery-kid.pickipedia.xyz/ipfs/' + JAM + '/poster.jpg' );
		expect( video.duration ).toBeGreaterThan( 70 );
		expect( video.item.performers ).toContain( 'Lindsay Lou' );
	} );

	test( 'a video sent as one MP4 and never laddered is its own picture and its own sound', async () => {
		const cid = 'QmXoaiDm7dEVNStTEFakMMtQhzczzdMCPTcQDnxsbMHC7X';
		const video = videoOf( cid, { file_type: 'video/mp4', ipfs_cid: cid, title: 'Drowsy Maggie (video MP4)' } );
		expect( video.hls ).toBe( null );
		expect( video.file ).toBe( 'https://ipfs.delivery-kid.pickipedia.xyz/ipfs/' + cid );
		expect( await soundOf( cid, video, { fetcher: () => {
			throw new Error( 'nothing is fetched' );
		} } ) ).toBe( video.file );
	} );

	test( 'a song is no video', () => {
		expect( videoOf( 'QmSPw4cKQrCpeqzok2U8FAUEzZnwjr6FwjCDTcHYJb9Vgt', { release_type: 'track', file_type: 'audio/flac', title: 'Drowsy Maggie' } ) ).toBe( null );
		expect( videoOf( JAM, null ) ).toBe( null );
	} );

	test( 'a laddered video\'s sound is asked of delivery-kid whole, once, and not kept when it fails', async () => {
		let asks = 0;
		const blob = { size: 3 };
		const made = [];
		const real = URL.createObjectURL;
		URL.createObjectURL = ( b ) => {
			made.push( b );
			return 'blob:sound-' + made.length;
		};
		try {
			const video = videoOf( JAM, yamlOf( JAM ) );
			const fetcher = async ( url ) => {
				asks++;
				expect( url ).toBe( soundAddress( JAM ) );
				return asks === 1 ? { ok: false, status: 502 } : { ok: true, blob: async () => blob };
			};
			await expect( soundOf( JAM, video, { fetcher } ) ).rejects.toThrow( /502/ );
			expect( await soundOf( JAM, video, { fetcher } ) ).toBe( 'blob:sound-1' );
			expect( await soundOf( JAM, video, { fetcher } ) ).toBe( 'blob:sound-1' );
			expect( asks ).toBe( 2 );
			expect( made ).toEqual( [ blob ] );
		} finally {
			URL.createObjectURL = real;
		}
	} );

	test( 'its ensemble, uncharted, is its performers with no instrument said', () => {
		expect( castOfVideo( [ 'Lindsay Lou', 'Kyle Tuttle' ] ) ).toEqual( { 'Lindsay Lou': [], 'Kyle Tuttle': [] } );
		expect( castOfVideo( null ) ).toEqual( {} );
	} );

	test( 'the graph holds a video as a night, and says how many pickers it has', () => {
		const graph = { music: [ [ 'arthel:4masks' ], [ nightId( JAM ) ], [ 'lma:x' ] ], cast: [ [ [ 1, '' ] ], [ [ 1, '' ], [ 2, '' ], [ 3, '' ] ], [] ] };
		expect( nightsIn( graph ) ).toEqual( { [ JAM ]: 3 } );
		expect( nightsIn( null ) ).toEqual( {} );
	} );

	test( 'its graph is its night where the graph holds one; a soloist\'s is their own', () => {
		expect( baconAddress( 'QmHeldVideo' ) ).toBe( '?cut=QmHeldVideo' );      // nothing has said it is a video
		noteVideo( 'QmHeldVideo', true );
		noteVideo( 'QmLoneVideo', false );
		expect( isVideo( 'QmHeldVideo' ) ).toBe( true );
		expect( videoHeld( 'QmLoneVideo' ) ).toBe( false );
		expect( baconAddress( 'QmHeldVideo' ) ).toBe( '?m=video%3AQmHeldVideo' );
		expect( baconAddress( 'QmLoneVideo' ) ).toBe( null );
		expect( baconAddress( 'QmHeldVideo', 'Kyle Tuttle' ) ).toBe( '?p=Kyle+Tuttle' );
	} );
} );

describe( 'the picture keeps to the clock', () => {
	test( 'near enough, it is left alone', () => {
		expect( follow( { clock: 10, picture: 10 + NEAR / 2, playing: true } ) ).toEqual( { seek: null, rate: 1 } );
	} );
	test( 'a little off, it runs a touch faster or slower', () => {
		expect( follow( { clock: 10, picture: 9.7, playing: true } ).rate ).toBeGreaterThan( 1 );
		expect( follow( { clock: 10, picture: 10.3, playing: true } ).rate ).toBeLessThan( 1 );
		expect( follow( { clock: 10, picture: 10.3, playing: true } ).seek ).toBe( null );
	} );
	test( 'far off, it jumps; unless it is already on its way', () => {
		expect( follow( { clock: 60, picture: 10, playing: true } ) ).toEqual( { seek: 60, rate: 1 } );
		expect( follow( { clock: 60, picture: 60 + FAR + 0.1, playing: true, seeking: true } ) ).toEqual( { seek: null, rate: 1 } );
	} );
	test( 'standing still, it shows the frame of that moment', () => {
		expect( follow( { clock: 42.5, picture: 42, playing: false } ) ).toEqual( { seek: 42.5, rate: 1 } );
		expect( follow( { clock: 42.5, picture: 42.51, playing: false } ) ).toEqual( { seek: null, rate: 1 } );
	} );
	test( 'which way a browser plays a ladder', () => {
		const Hls = { isSupported: () => true };
		expect( hlsPath( { Hls, MediaSource() {} }, () => true ) ).toBe( 'hls.js' );
		expect( hlsPath( { Hls }, ( t ) => t === 'application/vnd.apple.mpegurl' ) ).toBe( 'native' );   // an iPhone
		expect( hlsPath( {}, () => false ) ).toBe( 'direct' );
	} );
	test( 'the clock\'s face', () => {
		expect( clockFace( 78.5 ) ).toBe( '1:18' );
		expect( clockFace( 3725 ) ).toBe( '1:02:05' );
		expect( clockFace( NaN ) ).toBe( '0:00' );
	} );
} );

describe( 'the pane\'s places in the address', () => {
	// The app's own path: /rabbithole/ as it is built, / under the tests.
	const BASE = import.meta.env.BASE_URL || '/';
	const from = 'https://pickipedia.xyz/rabbithole/?track=QmSong&page=Kyle+Tuttle';
	// A CID is said short in an address (src/cid.js; tests/short-addresses.test.js).
	const SHORT = shortCid( JAM );
	test( 'one release, and the track stays', () => {
		expect( releaseAddress( JAM, from ) ).toBe( BASE + '?track=QmSong&v=' + SHORT );
	} );
	test( 'the deliveries, at their own address, on a shelf; a page takes them out again', () => {
		expect( feedAddress( 'video', 'https://pickipedia.xyz/rabbithole/?v=' + JAM ) ).toBe( '/delivery-kid?feed=video' );
		expect( paneAddress( 'page', 'Lindsay Lou', 'https://pickipedia.xyz/rabbithole/?feed=all&track=QmSong' ) ).toBe( BASE + '?track=QmSong&page=Lindsay+Lou' );
		expect( paneAddress( 'page', 'Lindsay Lou', 'https://pickipedia.xyz/delivery-kid?feed=video&track=QmSong' ) ).toBe( BASE + '?track=QmSong&page=Lindsay+Lou' );
	} );
	test( 'from the graph\'s address, what said where the graph was stays behind', () => {
		expect( releaseAddress( JAM, 'https://pickipedia.xyz/bacon?p=Kyle+Tuttle&track=QmSong&play=1' ) ).toBe( BASE + '?track=QmSong&v=' + SHORT );
	} );
} );
