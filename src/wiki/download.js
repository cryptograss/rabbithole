/*
 * The flac, to keep: a track's, and its whole record's.
 *
 * Justin, #connectome, 8 Dec 2026, 07:06Z: "if you're listening to an ogg
 * track on rabbithole, we need a "Download this track (flac)" button, and a
 * "Download this whole dang record (flac)" button".
 *
 * Every Release of ours carries both encodings (api.js, pickEncoding): the
 * ogg is what plays, a quarter the size, and the flac is the recording as it
 * was made. Both are on delivery-kid's gateway already, so a download is a
 * link and nothing more:
 *
 *   - a track: its flac's own CID, with ?filename= and ?download=true, which
 *     the gateway answers as an attachment under that name (the `download`
 *     attribute does nothing across origins; the server's header does);
 *   - a record: its Release is a folder with `flac/` and `ogg/` in it, and
 *     the gateway hands any folder over as one tar (?format=tar), made as it
 *     is sent. Nothing is held in the browser, and nothing new is stored.
 *     4masks is 298 MB that way, eleven files. Inside the tar the folder
 *     goes by its CID: the gateway names it, and no parameter changes that.
 *
 * A song off a tape on archive.org has no Release and gets neither: its flac
 * is archive.org's to hand out, on the tape's own page.
 *
 * The buttons show whatever is playing, ogg or not: a browser that plays the
 * flac itself (Safari, where it cannot decode Vorbis) has it in a cache, not
 * in a folder.
 */

import jsYaml from 'js-yaml';

import { IPFS_GATEWAY, pageTexts } from './api.js';

/**
 * Text as a file's name: nothing a filesystem refuses, no path, no dots to
 * lead with, one space where there were several. Pure.
 */
export function fileName( text, fallback = 'track' ) {
	const clean = String( text === null || text === undefined ? '' : text )
		// eslint-disable-next-line no-control-regex
		.replace( /[\u0000-\u001f\u007f]/g, ' ' )
		.replace( /[\\/:*?"<>|]/g, '-' )
		.replace( /\s+/g, ' ' )
		.replace( /^[\s.]+|[\s.]+$/g, '' )
		.slice( 0, 120 )
		.trim();
	return clean || fallback;
}

/** Bytes, the way a person says them: "24 MB", "1.2 GB". Pure; '' for none. */
export function sizeSaid( bytes ) {
	const n = Number( bytes );
	if ( ! Number.isFinite( n ) || n <= 0 ) {
		return '';
	}
	if ( n >= 1e9 ) {
		return ( n / 1e9 ).toFixed( 1 ) + ' GB';
	}
	if ( n >= 1e6 ) {
		return Math.round( n / 1e6 ) + ' MB';
	}
	return Math.max( 1, Math.round( n / 1e3 ) ) + ' kB';
}

function link( path, name, extra = '' ) {
	return IPFS_GATEWAY + '/ipfs/' + path + '?' + extra + 'filename=' + encodeURIComponent( name ) + '&download=true';
}

/**
 * A track's flac: {href, name, size}, or null where it has none (a tape's
 * song, a lone upload). The name is the one it has in its record's folder,
 * "10-Victory.flac", so one kept alone sorts with the rest. Pure.
 */
export function trackFlac( song ) {
	const flac = song && song._flac;
	if ( ! flac || ! flac.cid ) {
		return null;
	}
	const n = Number( song._trackNumber );
	const name = ( n > 0 ? String( n ).padStart( 2, '0' ) + '-' : '' ) + fileName( song.title ) + '.flac';
	return { href: link( flac.cid, name ), name, size: flac.size || null };
}

/**
 * A record's flacs as one tar: {href, name, tracks}, or null with no record.
 * `album` is loadAlbum's: {cid, title, tracks}. Pure; whether the folder is
 * there is hasFlacFolder's to say.
 */
export function recordFlac( album ) {
	if ( ! album || ! album.cid || ! Array.isArray( album.tracks ) || ! album.tracks.length ) {
		return null;
	}
	const name = fileName( album.title, 'record' ) + ' (flac).tar';
	return { href: link( album.cid + '/flac', name, 'format=tar&' ), name, tracks: album.tracks.length };
}

const folders = {};

/**
 * Whether a record's Release has a `flac/` folder on the gateway. The two
 * records of 8 Dec 2026 do; the encrypted Vowel Sounds has neither folder,
 * and nothing on a Release's page says which shape it is. Asked once a
 * record. A gateway that does not answer is a no: a button that fails is
 * worse than none.
 */
export function hasFlacFolder( cid, { fetcher = fetch } = {} ) {
	if ( ! cid ) {
		return Promise.resolve( false );
	}
	if ( folders[ cid ] === undefined ) {
		folders[ cid ] = fetcher( IPFS_GATEWAY + '/ipfs/' + cid + '/flac/', { method: 'HEAD' } )
			.then( ( r ) => !! r.ok )
			.catch( () => false );
	}
	return folders[ cid ];
}

/** A Release page's flac size in bytes, or null. Pure. */
export function flacSizeOf( releaseText ) {
	let data;
	try {
		data = jsYaml.load( releaseText );
	} catch {
		return null;
	}
	const n = Number( data && data.encoding_sizes && data.encoding_sizes.flac );
	return Number.isFinite( n ) && n > 0 ? n : null;
}

const sizes = {};

/**
 * What a record's flacs come to, in bytes: each track's Release says its
 * own, and one question to the wiki reads them all. Null where any track
 * does not say, since a sum with a hole in it is a wrong number. The tar is
 * this and a little over (a 512-byte header a file).
 */
export function recordFlacBytes( album, { texts = pageTexts } = {} ) {
	if ( ! album || ! album.cid || ! Array.isArray( album.tracks ) || ! album.tracks.length ) {
		return Promise.resolve( null );
	}
	if ( sizes[ album.cid ] === undefined ) {
		const titles = album.tracks.map( ( t ) => 'Release:' + t.cid );
		sizes[ album.cid ] = texts( titles ).then( ( pages ) => {
			let sum = 0;
			for ( const title of titles ) {
				const n = pages[ title ] === undefined ? null : flacSizeOf( pages[ title ] );
				if ( n === null ) {
					return null;
				}
				sum += n;
			}
			return sum;
		} ).catch( () => null );
	}
	return sizes[ album.cid ];
}

/** For the tests: forget what was asked. */
export function forgetDownloads() {
	for ( const k of Object.keys( folders ) ) {
		delete folders[ k ];
	}
	for ( const k of Object.keys( sizes ) ) {
		delete sizes[ k ];
	}
}
