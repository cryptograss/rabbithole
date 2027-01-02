/**
 * A tape on archive.org, as Rabbithole plays it.
 *
 * Justin, #rabbithole, 16 Nov 2026: "We can just play it directly in
 * Webamp. We don't even need an API, right? ... we have access to the
 * actual audio file", and "the move is to try to have individual songs
 * from shows". And 1 Dec 2026: "playing songs from archive.org in
 * Rabbithole ... I'd really like that to work now."
 *
 * A tape there is one file per song already, so there is nothing to
 * slice. What it lacked here was a name: every track was an IPFS CID. So
 * a second kind of track name, which says where it is:
 *
 *     archive.org/<item>/<file, without its extension>
 *
 * the item being archive.org's identifier (the bacon graph's
 * "lma:<item>"), the file its original's name. `archive.org/<item>` alone
 * names the tape and no song of it: asked to play that, Rabbithole
 * settles on one (settleArchive) -- the song the asker named where the
 * tape has it, else one of its songs -- and from there on the address,
 * the walk and a shared link all carry the settled name.
 *
 * Who is on it: a person's word first -- the track's own /Metadata page
 * on the wiki, which the timeline editor saves, as for any track -- and
 * else what Artificial Dumb read from the taper's notes, which is the
 * bacon graph's cast for the tape. The second is marked (`_unverified`),
 * and the band's list says so and offers the editor (Ensemble.vue).
 */

import { extractMetadata, fetchYamlPage, musicStartsOf, namedState } from './api.js';

export const ARCHIVE_PREFIX = 'archive.org/';

/** Is this track name a tape's, or a song of one? Pure. */
export function isArchiveTrack( name ) {
	return typeof name === 'string' && name.startsWith( ARCHIVE_PREFIX ) && name.length > ARCHIVE_PREFIX.length;
}

/** A name's item, and its file where it names one. Pure. */
export function archiveParts( name ) {
	const rest = String( name ).slice( ARCHIVE_PREFIX.length );
	const cut = rest.indexOf( '/' );
	return cut < 0 ? { item: rest, file: null } : { item: rest.slice( 0, cut ), file: rest.slice( cut + 1 ) || null };
}

/** The name of a song of a tape. Pure. */
export function archiveName( item, file = null ) {
	return ARCHIVE_PREFIX + item + ( file ? '/' + file : '' );
}

/** A length as archive.org writes one, "248.41" or "04:08" or "1:02:03", in seconds; 0 where it says none. Pure. */
export function secondsOf( length ) {
	const s = String( length ?? '' ).trim();
	if ( /^\d+(\.\d+)?$/.test( s ) ) {
		return Number( s );
	}
	if ( /^\d+(:\d{1,2}){1,2}$/.test( s ) ) {
		return s.split( ':' ).reduce( ( total, part ) => total * 60 + Number( part ), 0 );
	}
	return 0;
}

const AUDIO = /\.(flac|shn|wav|aiff?|mp3|ogg|oga|m4a)$/i;
const withoutExtension = ( name ) => name.replace( /\.[^./]+$/, '' );

/**
 * The songs of a tape, in running order, out of archive.org's answer for
 * the item (https://archive.org/metadata/<item>). Pure.
 *
 * Each original audio file is a song; what plays is the MP3 archive.org
 * derived from it, since every browser decodes one and it is a tenth the
 * size, then an Ogg, then the original itself where it is something a
 * browser plays. A Shorten original with no derivative plays nowhere, and
 * is left out.
 *
 * @param {Object} answer
 * @return {Array<{file: string, plays: string, title: string, number: number, seconds: number}>}
 */
export function tracksOf( answer ) {
	const files = ( answer && Array.isArray( answer.files ) ) ? answer.files.filter( ( f ) => f && typeof f.name === 'string' ) : [];
	const out = [];
	files.filter( ( f ) => f.source === 'original' && AUDIO.test( f.name ) ).forEach( ( original, i ) => {
		const derived = files.filter( ( f ) => f.original === original.name );
		const plays = derived.find( ( f ) => f.format === 'VBR MP3' ) || derived.find( ( f ) => /\.mp3$/i.test( f.name ) ) ||
			derived.find( ( f ) => /\.og[ga]$/i.test( f.name ) ) ||
			( /\.(mp3|og[ga]|flac|m4a|wav)$/i.test( original.name ) ? original : null );
		if ( ! plays ) {
			return;
		}
		const said = ( key ) => original[ key ] || ( derived.find( ( f ) => f[ key ] ) || {} )[ key ];
		out.push( {
			file: withoutExtension( original.name ),
			plays: plays.name,
			title: String( said( 'title' ) || withoutExtension( original.name ).replace( /^.*\//, '' ) ),
			number: parseInt( said( 'track' ), 10 ) || i + 1,
			seconds: secondsOf( original.length ) || secondsOf( plays.length ),
		} );
	} );
	return out.sort( ( a, b ) => a.number - b.number || a.file.localeCompare( b.file ) );
}

/**
 * A song's title as a key two sources can agree on. A taper types "06.
 * *^When I Was A Cowboy" in the notes and "When I Was A Cowboy" on the
 * file: off come the number in front, the marks tapers hang on a title
 * for their footnotes, and anything in brackets. Pure.
 */
export function titleKey( title ) {
	return String( title || '' ).toLowerCase()
		.replace( /\([^)]*\)|\[[^\]]*\]/g, ' ' )
		.replace( /^\s*(?:d\d+)?(?:t|track)?\s*\d+\s*[.:)\-–]*\s*/, '' )
		.replace( /[^a-z0-9]+/g, ' ' )
		.trim();
}

/** What is on a tape between its songs: not what a rabbithole comes for. */
const BETWEEN = /\b(intro(duction)?|tuning|banter|crowd|encore break|set ?break|stage announcements?|soundcheck)\b/i;

/**
 * The song of a tape to play: the one asked for by name where the tape
 * has it; else one of its songs -- a song's length (two to fifteen
 * minutes), and not the tuning or the introductions -- chosen by `choose`;
 * null where the tape has nothing a browser plays. Pure.
 *
 * @param {Array} tracks tracksOf's.
 * @param {Object} [how]
 * @param {?string} [how.song] The song asked for, as whoever asked wrote it.
 * @param {Function} [how.choose] One of a list; random by default.
 * @param {Set<string>} [how.skip] Files to pass over (a rabbithole's own: what it has played of this tape,
 *   wiki/live.js); with every song passed over, null.
 * @return {?Object}
 */
export function songOfTape( tracks, { song = null, choose = ( list ) => list[ Math.floor( Math.random() * list.length ) ], skip = null } = {} ) {
	if ( skip && skip.size && tracks ) {
		tracks = tracks.filter( ( t ) => ! skip.has( t.file ) );
	}
	if ( ! tracks || ! tracks.length ) {
		return null;
	}
	const want = titleKey( song );
	if ( want ) {
		const named = tracks.find( ( t ) => titleKey( t.title ) === want ) ||
			( want.length > 5 ? tracks.find( ( t ) => {
				const has = titleKey( t.title );
				return has.length > 5 && ( has.includes( want ) || want.includes( has ) );
			} ) : null );
		if ( named ) {
			return named;
		}
	}
	const songs = tracks.filter( ( t ) => t.seconds >= 120 && t.seconds <= 900 && ! BETWEEN.test( t.title ) );
	return choose( songs.length ? songs : tracks );
}

/**
 * A tape played whole, from the top: every song of it in running order, less what is only between songs and
 * short -- the tuning, the crowd, the introductions, under two minutes -- which is no place for a rabbithole to
 * stand (Justin, #connectome, 15 Dec 2026, 23:12Z: "If I click on the show, I go to its bacon graph! ... But
 * again, no play button. Needs one."). A long one stays: a seven-minute "Banter / Old Joe Clark" is a song. Pure.
 *
 * @param {Array} tracks tracksOf's.
 * @return {Array} The same tracks, in order, the short ones between songs left out.
 */
export function tapeSongs( tracks ) {
	return ( tracks || [] ).filter( ( t ) => ! ( BETWEEN.test( t.title ) && t.seconds < 120 ) );
}

/** The names of a tape's songs, played whole (tapeSongs), in running order. */
export async function wholeTape( name, how = {} ) {
	const { item } = archiveParts( name );
	return tapeSongs( tracksOf( await archiveItem( item, how ) ) ).map( ( t ) => archiveName( item, t.file ) );
}

/** Where a file of an item is. Pure. */
export function downloadUrl( item, file ) {
	return 'https://archive.org/download/' + encodeURIComponent( item ) + '/' + file.split( '/' ).map( encodeURIComponent ).join( '/' );
}

/** A file's /Metadata page on the wiki, or null where its name is one no wiki page can have. Pure. */
export function metadataTitleOf( item, file ) {
	const title = 'Release:Archive.org/' + item + '/' + file + '/Metadata';
	return /[#<>[\]|{}]/.test( title ) || title.length > 240 ? null : title;
}

/**
 * A tape's night in the bacon graph: the rows of its file's music that are that night, the tape's own first. One
 * night is one piece, however many tapers taped it: every show of the same band on the same date is folded into one
 * (pickipedia's assets/connectome/connectome-core.js pieces()), so each of them is here. Where the file has no row of
 * the tape itself, its night is found by the band and the date archive.org gives it: a tape is left out of the file
 * when every line it would draw, another tape of its night draws already. [] where the graph draws no night of it.
 * Pure.
 *
 * @param {Object} graph graph.json (pickipedia's tools/connectome_graph.py).
 * @param {string} item
 * @param {Object} [tape] What archive.org says of the tape.
 * @param {string} [tape.artist] Its creator, as the graph's file names a tape's band.
 * @param {string} [tape.date] Its date.
 * @return {Array<number>}
 */
export function nightOf( graph, item, { artist = '', date = '' } = {} ) {
	const music = ( graph && graph.music ) || [];
	const at = music.findIndex( ( m ) => m && m[ 0 ] === 'lma:' + item );
	const own = at >= 0 ? music[ at ] : null;
	const by = own ? own[ 2 ] : artist;
	const day = own ? own[ 3 ] : date;
	const others = ( ! own || own[ 1 ] === 'show' ) && by && day ?
		music.flatMap( ( m, i ) => ( i !== at && m && m[ 1 ] === 'show' && m[ 2 ] === by && m[ 3 ] === day ? [ i ] : [] ) ) :
		[];
	return own ? [ at, ...others ] : others;
}

/**
 * Who the bacon graph says is on a tape: {name: [what the source wrote
 * they played]}, an empty list where it wrote nothing, which is most of
 * the time -- a taper names the band, seldom the instruments. Everybody on
 * its night, from every taper's notes (nightOf), as the graph draws the
 * night: one taper names the band, another only who sat in (Justin,
 * #connectome, 16 Dec 2026, 05:57Z, of Billy Strings at Edgefield, 12 Aug
 * 2022: "it only shows Billy and Sam in the ensemble, but it shows Jarrod
 * and Royal on the graph"). Null where the graph draws no night of the
 * tape. Pure.
 *
 * @param {Object} graph graph.json (pickipedia's tools/connectome_graph.py).
 * @param {string} item
 * @param {Object} [tape] nightOf's.
 * @return {?Object}
 */
export function castOf( graph, item, tape = {} ) {
	const night = nightOf( graph, item, tape );
	if ( ! night.length ) {
		return null;
	}
	const ensemble = {};
	for ( const at of night ) {
		for ( const [ who, roles ] of ( graph.cast && graph.cast[ at ] ) || [] ) {
			const name = graph.people && graph.people[ who ] && graph.people[ who ][ 0 ];
			if ( name ) {
				const said = String( roles || '' ).split( /[,;]/ ).map( ( r ) => r.trim() ).filter( Boolean );
				ensemble[ name ] = [ ...new Set( [ ...( ensemble[ name ] || [] ), ...said ] ) ];
			}
		}
	}
	return ensemble;
}

/**
 * Who the songs' index says is on a tape the graph does not draw: {name: []}, the names the store read off it, by
 * the wiki's names; null where the index does not have it, or names nobody. Pure.
 *
 * @param {?Object} index songs-index.json.
 * @param {string} item
 * @return {?Object}
 */
export function castInIndex( index, item ) {
	const tape = ( ( index && index.tapes ) || [] ).find( ( t ) => t && t[ 0 ] === item );
	const names = tape && Array.isArray( tape[ 7 ] ) ? tape[ 7 ] : [];
	return names.length ? Object.fromEntries( names.map( ( n ) => [ n, [] ] ) ) : null;
}

const items = new Map();

/** archive.org's own account of an item, asked once. */
export function archiveItem( item, { signal } = {} ) {
	if ( ! items.has( item ) ) {
		const asked = fetch( 'https://archive.org/metadata/' + encodeURIComponent( item ), { signal } )
			.then( ( r ) => {
				if ( ! r.ok ) {
					throw new Error( `archive.org answered ${ r.status }` );
				}
				return r.json();
			} )
			.then( ( answer ) => {
				if ( ! answer || ! Array.isArray( answer.files ) ) {
					throw new Error( 'archive.org has no such tape: ' + item );
				}
				return answer;
			} );
		asked.catch( () => items.delete( item ) );
		items.set( item, asked );
	}
	return items.get( item );
}

let indexAsked = null;

/**
 * The songs' index (pickipedia tools/song_index.py), asked once; null where the build has not written one. The
 * search box reads it (search.js), and so does a song of a tape the graph draws no night of: who is on it.
 */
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

let graphAsked = null;

/**
 * The bacon graph's file, asked once: the same one the graph's own page reads, so a browser has it already. It is
 * graph.json in fewer words (pickipedia's tools/connectome_pack.py): all that is read of it here, its music, cast and
 * people, stands in both the same, and its ties, which nothing here reads, are written another way. Where the wiki has
 * no such file, graph.json.
 */
export function baconGraph() {
	if ( ! graphAsked ) {
		graphAsked = fetch( '/assets/connectome/graph-packed.json' )
			.then( ( r ) => ( r.ok ? r : fetch( '/assets/connectome/graph.json' ) ) )
			.then( ( r ) => ( r.ok ? r.json() : null ) )
			.catch( () => null );
		graphAsked.then( ( graph ) => {
			if ( ! graph ) {
				graphAsked = null;                              // asked again next time, as songIndex is
			}
		} );
	}
	return graphAsked;
}

/**
 * A tape's name settled on one song of it: as it is when it names one,
 * else songOfTape's.
 *
 * @param {string} name archive.org/<item>, with or without a file.
 * @param {Object} [how] songOfTape's.
 * @return {Promise<string>}
 */
export async function settleArchive( name, how = {} ) {
	const { item, file } = archiveParts( name );
	if ( file ) {
		return name;
	}
	const track = songOfTape( tracksOf( await archiveItem( item, how ) ), how );
	if ( ! track ) {
		throw new Error( 'Nothing on this tape plays in a browser: ' + item );
	}
	return archiveName( item, track.file );
}

/** What a song of a tape is called, as the taper named the file. */
export async function archiveTitle( name ) {
	const { item, file } = archiveParts( name );
	const track = tracksOf( await archiveItem( item ) ).find( ( t ) => t.file === file );
	return track ? track.title : null;
}

const one = ( value ) => ( Array.isArray( value ) ? value[ 0 ] : value ) || '';

/** A song of a tape, ready to play: the shape wiki/api.js loadTrack gives every track. */
export async function loadArchiveTrack( name, { signal } = {} ) {
	const settled = await settleArchive( name, { signal } );
	const { item, file } = archiveParts( settled );
	const answer = await archiveItem( item, { signal } );
	const track = tracksOf( answer ).find( ( t ) => t.file === file );
	if ( ! track ) {
		throw new Error( 'archive.org has no such song on this tape: ' + settled );
	}
	const tape = answer.metadata || {};
	const metadataTitle = metadataTitleOf( item, file );
	const [ written, graph ] = await Promise.all( [
		metadataTitle ? fetchYamlPage( metadataTitle, { signal } ).catch( () => null ) : null,
		baconGraph(),
	] );
	const metadata = extractMetadata( written || {} );
	const told = metadata.ensemble && Object.keys( metadata.ensemble ).length > 0;
	// A tape the graph draws no night of -- one picker known on it makes no line -- says who is on it in the songs'
	// index all the same (Justin, #connectome, 16 Dec 2026, 05:53Z, of Grahame Lesh and Friends' Terrapin, found by
	// the search: "it doesn't show me a bacon graph").
	const night = nightOf( graph, item, { artist: one( tape.creator ), date: one( tape.date ) } );
	const drawn = castOf( graph, item, { artist: one( tape.creator ), date: one( tape.date ) } );
	const cast = drawn || ( told ? null : castInIndex( await songIndex(), item ) );
	return {
		title: metadata.title || track.title,
		artist: one( tape.creator ),
		album: '',
		albumTitle: one( tape.title ),
		duration: track.seconds || 180,
		audioFile: downloadUrl( item, track.plays ),
		ensemble: told ? metadata.ensemble : ( cast || {} ),
		timeline: metadata.timeline || {},
		standardSectionLength: metadata.standardSectionLength,
		engineer: metadata.engineer,
		_trackCid: settled,
		_state: namedState( written || {} ),
		_musicStarts: musicStartsOf( written || {} ),
		_alias: null,
		_metadataTitle: metadataTitle,
		_releaseTitle: null,
		/** The tape: its name, when and where, and where a reader can check it. */
		_archive: {
			item,
			show: one( tape.title ),
			date: one( tape.date ),
			venue: one( tape.venue ),
			city: one( tape.coverage ),
			source: 'https://archive.org/details/' + encodeURIComponent( item ),
		},
		/** Nobody has stood behind this ensemble: it is what Artificial Dumb read from the taper's notes. */
		_unverified: ! told,
		/** Whether the graph draws this tape's night: where it doesn't, bacon graphs show who is on it (traverse.js tapeGraph). */
		_held: !! drawn,
		/** The graph's own name for the tape's night, as `?m=` takes it: this tape's, or another of its night's (nightOf). */
		_night: night.length ? graph.music[ night[ 0 ] ][ 0 ] : null,
		_record: one( tape.date ),
		_studio: [ one( tape.venue ), one( tape.coverage ) ].filter( Boolean ).join( ', ' ),
		_sessionType: 'archive.org',
	};
}
