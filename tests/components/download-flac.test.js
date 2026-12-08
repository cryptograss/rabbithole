// @vitest-environment happy-dom
/**
 * The two buttons under Webamp (DownloadFlac.vue).
 *
 * Justin, #connectome, 8 Dec 2026, 07:06Z: "we need a "Download this track
 * (flac)" button, and a "Download this whole dang record (flac)" button".
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { reactive } from 'vue';

const songs = reactive( { current: null, album: null } );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => songs } ) );

const asked = { folder: {}, bytes: 298296320 };
vi.mock( '../../src/wiki/download.js', async ( original ) => ( {
	...( await original() ),
	hasFlacFolder: vi.fn( async ( cid ) => asked.folder[ cid ] !== false ),
	recordFlacBytes: vi.fn( async () => asked.bytes ),
} ) );

import DownloadFlac from '../../src/components/DownloadFlac.vue';

const VICTORY = {
	title: 'Victory', _trackNumber: 10,
	_flac: { cid: 'QmZunwcFkZfUc3LS6XxSpXdCSUGzJEdumxBQxjushdGjqQ', size: 23574754 },
};
const MASKS = {
	cid: 'QmUWtV7fG1K9pM5TQSf5c38vmh9MtU6p3VNQuzaxvYr6ep', title: 'Justin Myles Holmes - 4masks (RC1)',
	tracks: [ { cid: 'QmA' }, { cid: 'QmB' } ],
};

describe( 'the flac to keep, under Webamp', () => {
	beforeEach( () => {
		songs.current = null;
		songs.album = null;
		asked.folder = {};
		asked.bytes = 298296320;
	} );

	it( 'is not there with no song on', async () => {
		const w = mount( DownloadFlac );
		await flushPromises();
		expect( w.find( '.rh-downloads' ).exists() ).toBe( false );
	} );
	it( 'offers the track and the record, in Justin\'s words, with their sizes', async () => {
		songs.current = VICTORY;
		songs.album = MASKS;
		const w = mount( DownloadFlac );
		await flushPromises();
		const t = w.find( '#rh-download-track' ), r = w.find( '#rh-download-record' );
		expect( t.find( '.rh-download-long' ).text() ).toBe( 'Download this track (flac)' );
		expect( t.attributes( 'href' ) ).toContain( '/ipfs/' + VICTORY._flac.cid + '?filename=10-Victory.flac&download=true' );
		expect( t.find( '.rh-download-size' ).text() ).toBe( '24 MB' );
		expect( r.find( '.rh-download-long' ).text() ).toBe( 'Download this whole dang record (flac)' );
		expect( r.attributes( 'href' ) ).toContain( '/ipfs/' + MASKS.cid + '/flac?format=tar&filename=' );
		expect( r.find( '.rh-download-size' ).text() ).toBe( '298 MB' );
		expect( r.attributes( 'title' ) ).toContain( '2 flac files in one .tar' );
	} );
	it( 'has no button for a record whose folder of flacs is not there', async () => {
		songs.current = VICTORY;
		songs.album = MASKS;
		asked.folder[ MASKS.cid ] = false;
		const w = mount( DownloadFlac );
		await flushPromises();
		expect( w.find( '#rh-download-track' ).exists() ).toBe( true );
		expect( w.find( '#rh-download-record' ).exists() ).toBe( false );
	} );
	it( 'has neither for a song off a tape', async () => {
		songs.current = { title: 'Brandy Station', _flac: null };
		const w = mount( DownloadFlac );
		await flushPromises();
		expect( w.find( '.rh-downloads' ).exists() ).toBe( false );
	} );
	it( 'follows the song: the next one\'s flac, and no record once there is none', async () => {
		songs.current = VICTORY;
		songs.album = MASKS;
		const w = mount( DownloadFlac );
		await flushPromises();
		songs.current = { title: 'Reuben\'s Train', _trackNumber: null, _flac: { cid: 'QmReuben', size: null } };
		songs.album = null;
		await flushPromises();
		expect( w.find( '#rh-download-track' ).attributes( 'href' ) ).toContain( '/ipfs/QmReuben?filename=' );
		expect( w.find( '#rh-download-track .rh-download-size' ).exists() ).toBe( false );
		expect( w.find( '#rh-download-record' ).exists() ).toBe( false );
	} );
	it( 'shows the record\'s button without its size when the size is not known', async () => {
		songs.current = VICTORY;
		songs.album = MASKS;
		asked.bytes = null;
		const w = mount( DownloadFlac );
		await flushPromises();
		expect( w.find( '#rh-download-record' ).exists() ).toBe( true );
		expect( w.find( '#rh-download-record .rh-download-size' ).exists() ).toBe( false );
	} );
} );
