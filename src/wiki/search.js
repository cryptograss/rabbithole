/**
 * Finding a song, a picker, a show or a record by its name: the search box in
 * the bar (BarSearch.vue).
 *
 * Justin, #connectome, 16 Dec 2026, 03:10Z: "if I'm listening on rabbithole,
 * and I suddenly have a hankering for Terrapin Station ... how can I reliably
 * find it in order to chase there? Maybe we need a search box." And 03:51Z:
 * "yes want it." The pane's own search reads wiki pages, and no page names
 * the songs of a tape; graph.json names the tape and never its songs. So the
 * graph's build writes one more file, songs-index.json (pickipedia,
 * tools/song_index.py): every tape's songs by title, and for a tape the graph
 * doesn't draw -- one that names a single picker makes no line -- who made
 * it, when, where, and who is on it. It is fetched the first time the box is
 * used, not before.
 *
 * A song of a tape is asked for by its tape and its title
 * (`archive.org/<item>` and the song's name): settleArchive finds the file by
 * titleKey, the same key the index was written with.
 */

import { titleKey } from './archive.js';

let indexAsked = null;

/** The songs' index, asked once; null where the build has not written one. */
export function songIndex() {
	if ( ! indexAsked ) {
		indexAsked = fetch( '/assets/connectome/songs-index.json' )
			.then( ( r ) => ( r.ok ? r.json() : null ) )
			.catch( () => null );
		indexAsked.then( ( index ) => {
			if ( ! index ) {
				indexAsked = null;                              // asked again next time
			}
		} );
	}
	return indexAsked;
}

/** The words of a name as the box compares them: lower case, no accents, no apostrophes, nothing but letters and digits. Pure. */
export function words( text ) {
	return String( text || '' ).normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' ).toLowerCase()
		.replace( /['’]/g, '' ).split( /[^a-z0-9]+/ ).filter( Boolean );
}

/**
 * How well a name answers what was typed: 0, not at all -- some word typed
 * begins none of its words -- then 1 to 4, closer: every word in it
 * somewhere, the words typed together in it, it begins with them, it is
 * them. Pure.
 *
 * @param {string[]} asked words() of what was typed.
 * @param {string} name
 * @return {number}
 */
export function score( asked, name ) {
	const has = words( name );
	if ( ! asked.length || ! has.length || ! asked.every( ( w ) => has.some( ( h ) => h.startsWith( w ) ) ) ) {
		return 0;
	}
	const a = asked.join( ' ' );
	const h = has.join( ' ' );
	return h === a ? 4 : h.startsWith( a ) ? 3 : ( ' ' + h ).includes( ' ' + a ) ? 2 : 1;
}

const KIND_ORDER = { picker: 0, song: 1, show: 2, record: 3 };

/**
 * What answers what was typed, best first, at most `limit`: songs (a studio
 * cut, then the songs of tapes), pickers, shows and records.
 *
 * A song is { kind: 'song', title, by, date, place, play, song, tier, cast },
 * where `play` and `song` are what playWay is given (a tape's
 * `archive.org/<item>` and the song's title, or a studio cut's CID and
 * null), and `cast` the names on a tape the graph does not draw, null for
 * one it does (the graph says who is on it). A picker is { kind, title };
 * a show or a record { kind, title, by, date, key }, `key` the graph's
 * own, as `?m=` takes it. Pure.
 *
 * @param {string} typed
 * @param {Object} data
 * @param {?Object} data.graph graph.json.
 * @param {?Object} data.index songs-index.json.
 * @param {number} [limit]
 * @return {Array<Object>}
 */
export function find( typed, { graph = null, index = null } = {}, limit = 40 ) {
	const asked = words( typed );
	if ( ! asked.length ) {
		return [];
	}
	const music = ( graph && graph.music ) || [];
	const people = ( graph && graph.people ) || [];
	const out = [];
	const drawn = new Map();
	music.forEach( ( row, at ) => {
		const tape = row && /^lma:(.+)$/.exec( String( row[ 0 ] || '' ) );
		if ( tape ) {
			drawn.set( tape[ 1 ], at );
		}
	} );
	const where = ( row ) => ( row && Array.isArray( row[ 9 ] ) ? [ row[ 9 ][ 1 ], row[ 9 ][ 2 ] ].filter( Boolean ).join( ', ' ) : '' );

	// The studio's cuts the graph knows by name: ours, and first among songs.
	for ( const [ cid, cut ] of Object.entries( ( graph && graph.songcast ) || {} ) ) {
		const s = cut && score( asked, cut.song );
		if ( s && /^Qm|^ba/.test( cid ) ) {
			const row = music[ ( cut.on || [] )[ 0 ] ];
			out.push( { kind: 'song', title: cut.song, by: ( row && row[ 2 ] ) || '', date: cut.recorded || ( row && row[ 3 ] ) || '',
				place: row ? row[ 4 ] : '', play: cid, song: null, tier: row ? row[ 5 ] : 0, cast: null, s, rank: 0 } );
		}
	}
	for ( const tape of ( index && index.tapes ) || [] ) {
		const [ item, tier, titles ] = tape;
		for ( const title of titles || [] ) {
			const s = score( asked, titleKey( title ) ) || score( asked, title );
			if ( ! s ) {
				continue;
			}
			const at = drawn.get( item );
			const row = at === undefined ? null : music[ at ];
			out.push( row ? { kind: 'song', title, by: row[ 2 ], date: row[ 3 ], place: where( row ), play: 'archive.org/' + item, song: title,
				tier, cast: null, s, rank: 1 } : { kind: 'song', title, by: tape[ 3 ] || '', date: tape[ 4 ] || '',
				place: [ tape[ 5 ], tape[ 6 ] ].filter( Boolean ).join( ', ' ), play: 'archive.org/' + item, song: title, tier,
				cast: tape[ 7 ] || [], s, rank: 2 } );
		}
	}
	people.forEach( ( p ) => {
		const s = p && score( asked, p[ 0 ] );
		if ( s ) {
			out.push( { kind: 'picker', title: p[ 0 ], s, rank: 0 } );
		}
	} );
	music.forEach( ( row ) => {
		if ( ! row || ( row[ 1 ] !== 'show' && row[ 1 ] !== 'record' ) ) {
			return;
		}
		const s = score( asked, row[ 4 ] ) || ( row[ 1 ] === 'show' ? score( asked, where( row ) ) && 1 : 0 );
		if ( s ) {
			out.push( { kind: row[ 1 ], title: row[ 4 ], by: row[ 2 ], date: row[ 3 ], key: row[ 0 ], s, rank: 0 } );
		}
	} );
	return out.sort( ( a, b ) => b.s - a.s || KIND_ORDER[ a.kind ] - KIND_ORDER[ b.kind ] || a.rank - b.rank ||
		( b.tier || 0 ) - ( a.tier || 0 ) || String( b.date || '' ).localeCompare( String( a.date || '' ) ) ||
		a.title.localeCompare( b.title ) ).slice( 0, limit );
}
