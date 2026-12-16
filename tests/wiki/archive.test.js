/**
 * A tape on archive.org, as Rabbithole plays it (src/wiki/archive.js).
 *
 * Justin, #rabbithole, 1 Dec 2026: "playing songs from archive.org in
 * Rabbithole ... I'd really like that to work now. So just wanna play,
 * you know, individual tracks."
 *
 * The files below are as archive.org lists them for two tapes read on 1
 * Dec 2026: the Sam Grisman Project at Tico Time (2025-05-18), whose
 * originals are 24-bit FLAC with an MP3 derived from each, and Yonder
 * Mountain at Horning's Hideout (2006-08-26), which has an Ogg too.
 */
import { describe, it, expect } from 'vitest';

import {
	tapeSongs,
	archiveName, archiveParts, castOf, downloadUrl, isArchiveTrack, metadataTitleOf, secondsOf, songOfTape, titleKey, tracksOf,
} from '../../src/wiki/archive.js';

const file = ( name, source, format, more = {} ) => ( { name, source, format, ...more } );
const TICO = { files: [
	file( 'peterrowan&samgrisman2025-05-18-t-02.flac', 'original', '24bit Flac', { title: 'Pig in a Pen', track: '2', length: '163.03' } ),
	file( 'peterrowan&samgrisman2025-05-18-t-02.mp3', 'derivative', 'VBR MP3', { original: 'peterrowan&samgrisman2025-05-18-t-02.flac', title: 'Pig in a Pen', track: '2', length: '02:43' } ),
	file( 'peterrowan&samgrisman2025-05-18-t-02.png', 'derivative', 'PNG', { original: 'peterrowan&samgrisman2025-05-18-t-02.flac' } ),
	file( 'peterrowan&samgrisman2025-05-18-t-01.flac', 'original', '24bit Flac', { title: 'Patty Storen Introduction', track: '1', length: '101.32' } ),
	file( 'peterrowan&samgrisman2025-05-18-t-01.mp3', 'derivative', 'VBR MP3', { original: 'peterrowan&samgrisman2025-05-18-t-01.flac', length: '01:41' } ),
	file( 'peterrowan&samgrisman2025-05-18-t-06.flac', 'original', '24bit Flac', { title: 'When I Was A Cowboy', track: '6', length: '312.5' } ),
	file( 'peterrowan&samgrisman2025-05-18-t-06.mp3', 'derivative', 'VBR MP3', { original: 'peterrowan&samgrisman2025-05-18-t-06.flac', length: '05:12' } ),
	file( 'SGP2025-05-18.flac16-schoepsmk41_meta.xml', 'original', 'Metadata' ),
	file( 'info.txt', 'original', 'Text' ),
] };

describe( 'a track name that says where it is', () => {
	it( 'is told from a CID and from an alias', () => {
		expect( isArchiveTrack( 'archive.org/sgp2025' ) ).toBe( true );
		expect( isArchiveTrack( 'archive.org/' ) ).toBe( false );
		expect( isArchiveTrack( 'QmS3QEZFa1c75BBa9vwNEsXkS6GBmS75Cs6RyDJBXqRx8a' ) ).toBe( false );
		expect( isArchiveTrack( null ) ).toBe( false );
	} );

	it( 'names a tape, or a song of one', () => {
		expect( archiveParts( 'archive.org/sgp2025' ) ).toEqual( { item: 'sgp2025', file: null } );
		expect( archiveParts( 'archive.org/22-true-life-blues/01 King of the Hill' ) ).toEqual( { item: '22-true-life-blues', file: '01 King of the Hill' } );
		expect( archiveParts( archiveName( 'tape', 'disc1/t01' ) ) ).toEqual( { item: 'tape', file: 'disc1/t01' } );
	} );

	it( 'is where the file is, with what a URL cannot hold escaped', () => {
		expect( downloadUrl( 'SGP2025-05-18.flac16-schoepsmk41', 'peterrowan&samgrisman2025-05-18-t-02.mp3' ) )
			.toBe( 'https://archive.org/download/SGP2025-05-18.flac16-schoepsmk41/peterrowan%26samgrisman2025-05-18-t-02.mp3' );
		expect( downloadUrl( 'tape', 'disc 1/01 King of the Hill.mp3' ) ).toBe( 'https://archive.org/download/tape/disc%201/01%20King%20of%20the%20Hill.mp3' );
	} );

	it( 'has a /Metadata page of its own, unless its name is one no page can have', () => {
		expect( metadataTitleOf( 'tape', 't01' ) ).toBe( 'Release:Archive.org/tape/t01/Metadata' );
		expect( metadataTitleOf( 'tape', 'song #3' ) ).toBe( null );
	} );
} );

describe( 'the songs of a tape', () => {
	it( 'are its original audio files in running order, each played from the MP3 derived from it', () => {
		expect( tracksOf( TICO ) ).toEqual( [
			{ file: 'peterrowan&samgrisman2025-05-18-t-01', plays: 'peterrowan&samgrisman2025-05-18-t-01.mp3', title: 'Patty Storen Introduction', number: 1, seconds: 101.32 },
			{ file: 'peterrowan&samgrisman2025-05-18-t-02', plays: 'peterrowan&samgrisman2025-05-18-t-02.mp3', title: 'Pig in a Pen', number: 2, seconds: 163.03 },
			{ file: 'peterrowan&samgrisman2025-05-18-t-06', plays: 'peterrowan&samgrisman2025-05-18-t-06.mp3', title: 'When I Was A Cowboy', number: 6, seconds: 312.5 },
		] );
	} );

	it( 'play from an Ogg where there is no MP3, and from the original where a browser plays that', () => {
		const tape = { files: [
			file( 'a.flac', 'original', 'Flac', { track: '1' } ), file( 'a.ogg', 'derivative', 'Ogg Vorbis', { original: 'a.flac', length: '244.87' } ),
			file( 'b.mp3', 'original', 'VBR MP3', { track: '2', length: '3:10' } ),
			file( 'c.flac', 'original', 'Flac', { track: '3' } ),
			file( 'd.shn', 'original', 'Shorten', { track: '4' } ),
		] };
		expect( tracksOf( tape ).map( ( t ) => [ t.file, t.plays, t.seconds ] ) ).toEqual( [ [ 'a', 'a.ogg', 244.87 ], [ 'b', 'b.mp3', 190 ], [ 'c', 'c.flac', 0 ] ] );
	} );

	it( 'are none where archive.org lists no files', () => {
		expect( tracksOf( {} ) ).toEqual( [] );
		expect( tracksOf( null ) ).toEqual( [] );
	} );

	it( 'have lengths in either of the ways archive.org writes one', () => {
		expect( secondsOf( '248.41' ) ).toBe( 248.41 );
		expect( secondsOf( '04:08' ) ).toBe( 248 );
		expect( secondsOf( '1:02:03' ) ).toBe( 3723 );
		expect( secondsOf( undefined ) ).toBe( 0 );
	} );
} );

describe( 'the song of a tape to play', () => {
	const tracks = tracksOf( TICO );

	it( 'is the one asked for, as ragged as the taper wrote it in the notes', () => {
		// the bacon graph's own word for the song Tim O'Brien sat in on, from the tape's description
		expect( songOfTape( tracks, { song: '06. *^When I Was A Cowboy' } ).title ).toBe( 'When I Was A Cowboy' );
		expect( titleKey( '21: Uncle Pen# (Bill Monroe and the Bluegrass boys cover)' ) ).toBe( 'uncle pen' );
		expect( titleKey( "06 Bonaparte's Retreat" ) ).toBe( 'bonaparte s retreat' );
	} );

	it( 'is a song, not the introductions, where none is asked for or the one asked for is not on it', () => {
		const offered = [];
		const choose = ( list ) => {
			offered.push( list.map( ( t ) => t.title ) );
			return list[ 0 ];
		};
		expect( songOfTape( tracks, { choose } ).title ).toBe( 'Pig in a Pen' );
		expect( songOfTape( tracks, { song: 'LINEAGE: SD Card > Computer hard drive', choose } ).title ).toBe( 'Pig in a Pen' );
		expect( offered[ 0 ] ).toEqual( [ 'Pig in a Pen', 'When I Was A Cowboy' ] );
	} );

	it( 'is whatever there is, on a tape of nothing but short ones; and none on a tape of nothing', () => {
		expect( songOfTape( tracks.slice( 0, 1 ), { choose: ( list ) => list[ 0 ] } ).title ).toBe( 'Patty Storen Introduction' );
		expect( songOfTape( [] ) ).toBe( null );
	} );
} );

describe( 'who the bacon graph says is on a tape', () => {
	const graph = {
		people: [ [ 'Sam Grisman', 1, 'bass' ], [ "Tim O'Brien", 1, 'mandolin' ], [ 'Nobody Else', 0, '' ] ],
		music: [ [ 'discogs:9', 'record' ], [ 'lma:SGP2025-05-18.flac16-schoepsmk41', 'show' ] ],
		cast: [ [ [ 2, '' ] ], [ [ 0, '' ], [ 1, 'mandolin, vocals' ] ] ],
	};

	it( 'is each picker by name, with what the source wrote they played and nothing it did not', () => {
		expect( castOf( graph, 'SGP2025-05-18.flac16-schoepsmk41' ) ).toEqual( { 'Sam Grisman': [], "Tim O'Brien": [ 'mandolin', 'vocals' ] } );
	} );

	it( 'is nothing to say about a tape the graph does not hold', () => {
		expect( castOf( graph, 'gd1977-05-08' ) ).toBe( null );
		expect( castOf( null, 'gd1977-05-08' ) ).toBe( null );
	} );
} );

describe( 'a tape played whole', () => {
	// Justin, #connectome, 15 Dec 2026, 23:12Z: a show's bacon graph needs a play button
	const t = ( title, seconds ) => ( { file: title, plays: title + '.mp3', title, number: 1, seconds } );
	it( 'is every song of it in order, less the short tuning, crowd and introductions', () => {
		const tracks = [ t( 'Intro', 40 ), t( 'Pig in a Pen', 300 ), t( 'Tuning', 70 ), t( 'Banter / Old Joe Clark', 420 ), t( 'Crowd', 0 ), t( 'Shady Grove', 280 ) ];
		expect( tapeSongs( tracks ).map( ( x ) => x.title ) ).toEqual( [ 'Pig in a Pen', 'Banter / Old Joe Clark', 'Shady Grove' ] );
	} );
	it( 'is nothing of nothing', () => {
		expect( tapeSongs( null ) ).toEqual( [] );
	} );
} );
