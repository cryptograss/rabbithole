/**
 * A CID, said short.
 *
 * Justin, #rabbithole, 15 Dec 2026, 22:29Z: "urls by default are
 * outrageously long, including two full UUIDs. What can we do?" The default
 * address was /bacon?s=August&cut=<46 characters>&track=<the same 46>, 119
 * characters, and it was one name written twice. His answer to the pick put
 * to him, 22:51Z: "sounds good to take truncated UUIDs for uris. And we need
 * a way to harvest them for sharing too."
 *
 * So, of every address the app writes (shortAddress, which every one of them
 * goes through: shell.js shellAddress, wiki/urls.js paneAddress, the song
 * store's own):
 *
 *   - a CID is its first 12 characters, as git takes the beginning of a
 *     hash (16 of a bafy… one, whose first seven are the same in all of
 *     them);
 *   - what the pane is on is named only where it is not the track playing:
 *     `&cut`, `&playing` and `&v` alone are "the track's own".
 *
 * /bacon?s=August&track=QmS3QEZFa1c7&cut, 38 characters.
 *
 * Read, a beginning is looked up among the wiki's Release pages
 * (wiki/api.js resolveTrack), and the graph's frame looks up its own among
 * the cuts it holds (pickipedia, assets/connectome). A whole CID is still an
 * address, so every link already written stands. Inside the app a CID is
 * always whole: the short form is the address's alone.
 */

/** The shape of an IPFS CID: base58 Qm…, or base32 bafy…. */
export const CID_SHAPE = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,})$/;

/** The beginning of one, long enough to look up: what an address may say in place of the whole. */
const CID_START = /^(Qm[1-9A-HJ-NP-Za-km-z]{6,43}|baf[a-z2-7]{9,})$/;

/** How much of a CID an address says. */
const SHORT = { Q: 12, b: 16 };

/** In an address: one CID each, a list of them, and those that may be the track's own and then say nothing. */
const CID_KEYS = [ 'track', 'record', 'cut', 'playing', 'v' ];
const TRACKS_OWN = [ 'cut', 'playing', 'v' ];

/** A CID as an address says it; anything else (a readable name, a tape on archive.org) as it is. Pure. */
export function shortCid( name ) {
	return CID_SHAPE.test( name || '' ) ? name.slice( 0, SHORT[ name[ 0 ] ] ) : name;
}

/** Is this the beginning of a CID, and not the whole of one? Pure. */
export function isCidStart( name ) {
	return ! CID_SHAPE.test( name || '' ) && CID_START.test( name || '' );
}

/** Do the two name one CID: the same, or one the beginning of the other? Any other names, only if the same. Pure. */
export function sameCid( a, b ) {
	if ( ! a || ! b ) {
		return false;
	}
	const cid = ( x ) => CID_SHAPE.test( x ) || CID_START.test( x );
	return a === b || ( cid( a ) && cid( b ) && ( a.startsWith( b ) || b.startsWith( a ) ) );
}

/**
 * The CID a beginning names, out of those there are: the one that begins so, or null where none does or more
 * than one do (as git refuses a short hash two commits share). Pure.
 *
 * @param {string} start
 * @param {string[]} cids
 * @return {?string}
 */
export function cidFrom( start, cids ) {
	const found = [ ...new Set( ( cids || [] ).filter( ( c ) => c.startsWith( start ) ) ) ];
	return found.length === 1 ? found[ 0 ] : null;
}

/**
 * An address as the app writes it: every CID short, and the pane's named only where it is not the track's. Pure.
 *
 * @param {string} address A path and its query, like "/bacon?s=August&cut=Qm…&track=Qm…".
 * @return {string}
 */
export function shortAddress( address ) {
	const url = new URL( address, 'https://pickipedia.xyz' );
	const q = url.searchParams;
	for ( const key of CID_KEYS ) {
		if ( q.get( key ) ) {
			q.set( key, shortCid( q.get( key ) ) );
		}
	}
	if ( q.get( 'tracks' ) ) {
		q.set( 'tracks', q.get( 'tracks' ).split( '|' ).map( ( name ) => shortCid( name.trim() ) ).join( '|' ) );
	}
	for ( const key of TRACKS_OWN ) {
		if ( sameCid( q.get( key ), q.get( 'track' ) ) ) {
			q.set( key, '' );
		}
	}
	const query = q.toString().replace( /(^|&)(cut|playing|v)=(?=&|$)/g, '$1$2' );
	return url.pathname + ( query ? '?' + query : '' ) + url.hash;
}

/**
 * An address with nothing left unsaid: `&cut`, `&playing` and `&v` alone say the track beside them, as it is
 * written there. What reads an address, or changes the track in one, starts from this: left as it was, `&cut`
 * would come to mean the new track's graph. Pure.
 *
 * @param {string} href
 * @return {URL}
 */
export function wholeAddress( href ) {
	const url = new URL( href, 'https://pickipedia.xyz' );
	const track = url.searchParams.get( 'track' );
	for ( const key of TRACKS_OWN ) {
		if ( track && url.searchParams.has( key ) && ! url.searchParams.get( key ) ) {
			url.searchParams.set( key, track );
		}
	}
	return url;
}
