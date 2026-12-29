/**
 * Who is listening, and to what: what the relay's answer (server/together.py, Here) is read as.
 *
 * Justin, #connectome, 29 Dec 2026, 01:12Z: "I'd like for rabbithole to be a little more multiplayer-by-default. For
 * example, if others are listening, I'd like to see what they're listening to. And I'd like to show how many total
 * people are listening."
 *
 * The relay passes on what anybody says to it, so nothing it says is shown as it was said. A song is named here only
 * from our own files: a cut by the graph's songcast or the wiki's charted list, a song of a tape by the songs' index,
 * where the tape has a song by the name that was said; else by its show. What none of them know is counted and not
 * named. A person's name is shown as the relay says it, since the relay has it of the wiki they are signed in to and
 * of nobody else (server/together.py, Wiki): theirs to show or not (Justin, 01:46Z the same night: "let's definitely
 * give people the option to show their names, and to listening along"; along.js is the other half).
 *
 * The rules here are pure; stores/here.js does them, and here-line.js keeps the line.
 */
import { archiveParts, isArchiveTrack, nightOf, titleKey } from './wiki/archive.js';

const ROWS = 40;

const key = ( k ) => ( typeof k === 'string' && /^[a-z0-9]{6,40}$/.test( k ) ? k : null );

/**
 * The relay's answer, or null where it isn't one: {listening, now: [{cid, song, n, who: [{name, along}]}], you, along}.
 * `who`: those on it who show their name or can be listened along with (`along`, the key to do it by), but this one;
 * `you`: this listener's own key; `along`: how many are along with them.
 */
export function hereSaid( answer ) {
	const count = ( n ) => Number.isInteger( n ) && n >= 0;
	if ( ! answer || ! count( answer.listening ) || ! Array.isArray( answer.now ) ) {
		return null;
	}
	const now = answer.now.filter( ( r ) => r && typeof r.cid === 'string' && r.cid && count( r.n ) && r.n > 0 )
		.map( ( r ) => ( { cid: r.cid, song: typeof r.song === 'string' ? r.song : null, n: r.n,
			who: ( Array.isArray( r.who ) ? r.who : [] ).filter( ( p ) => p && typeof p === 'object' )
				.map( ( p ) => ( { name: typeof p.name === 'string' && p.name ? p.name : null, along: key( p.along ) } ) ) } ) );
	return { listening: answer.listening, now: now.slice( 0, ROWS ), you: key( answer.you ), along: count( answer.along ) ? answer.along : 0 };
}

const joined = ( parts ) => parts.filter( Boolean ).join( ' · ' );

/** A song of a tape by the tape's own list of songs, as the taper wrote it; null where the tape has none by that name. */
function songOn( tape, said ) {
	const key = titleKey( said );
	return ( key && ( ( tape && tape[ 2 ] ) || [] ).find( ( t ) => titleKey( t ) === key ) ) || null;
}

/**
 * A song somebody is on, by our own files: {title, line, graph}, `graph` its bacon graph's address or null where it
 * has none, and `song` where a tape's title is the song's and not only its show's. Null where none of them know it.
 *
 * @param {{cid: string, song: ?string}} row The relay's.
 * @param {Object} files
 * @param {?Object} files.graph graph.json.
 * @param {?Object} files.index songs-index.json.
 * @param {Array<{cid: string, title: string, album: ?string}>} [files.charted] The wiki's (stores/song.js).
 */
export function named( { cid, song }, { graph = null, index = null, charted = [] } = {} ) {
	const music = ( graph && graph.music ) || [];
	const at = ( id ) => music.findIndex( ( m ) => m && m[ 0 ] === id );
	const m = ( id ) => '?' + new URLSearchParams( { m: id } );
	const where = ( row ) => ( Array.isArray( row[ 9 ] ) ? row[ 9 ].slice( 1 ) : [] ).filter( Boolean ).join( ', ' );

	if ( isArchiveTrack( cid ) ) {
		const { item } = archiveParts( cid );
		const side = music[ at( '78:' + item ) ];
		if ( side ) {
			return { title: side[ 4 ], line: joined( [ side[ 2 ], side[ 3 ] ] ), graph: m( side[ 0 ] ) };
		}
		const tape = ( ( index && index.tapes ) || [] ).find( ( t ) => t && t[ 0 ] === item ) || null;
		const [ , , , artist, date, venue, city ] = tape || [];
		const night = music[ nightOf( graph, item, { artist, date } )[ 0 ] ] || null;
		if ( ! tape && ! night ) {
			return null;
		}
		const by = night ? night[ 2 ] : artist;
		const day = night ? night[ 3 ] : date;
		const place = night ? where( night ) : [ venue, city ].filter( Boolean ).join( ', ' );
		const title = songOn( tape, song );
		const show = night ? night[ 4 ] : [ by, venue && 'Live at ' + venue, day && 'on ' + day ].filter( Boolean ).join( ' ' );
		return { ...( title ? { song: true } : {} ), title: title || show || item, line: title ? joined( [ by, day, place ] ) : 'a song of this show', graph: night ? m( night[ 0 ] ) : null };
	}
	const cut = graph && graph.songcast && Object.hasOwn( graph.songcast, cid ) ? graph.songcast[ cid ] : null;
	if ( cut ) {
		const on = music[ ( cut.on || [] )[ 0 ] ] || [];
		return { title: cut.song, line: joined( [ on[ 2 ], on[ 4 ] ] ), graph: '?' + new URLSearchParams( { cut: cid } ) };
	}
	const video = music[ at( 'video:' + cid ) ];
	if ( video ) {
		return { title: video[ 4 ], line: joined( [ video[ 2 ], where( video ) ] ), graph: m( video[ 0 ] ) };
	}
	const known = ( charted || [] ).find( ( t ) => t && t.cid === cid );
	return known ? { title: known.title, line: known.album || '', graph: null } : null;
}

/**
 * What the panel lists: others' songs in the relay's order, then the one only you are on; and how many are on songs
 * our files don't know.
 *
 * @param {?{listening: number, now: Array}} said hereSaid's.
 * @param {?string} mine The song this listener is on, where they are counted.
 * @param {Object} files named's.
 * @param {?string} [with_] The key of whoever this listener is along with already.
 * @return {{rows: Array<{cid, title, line, graph, n: number, who: string, you: boolean, folk: Array}>, more: number}}
 */
export function onNow( said, mine, files, with_ = null ) {
	if ( ! said ) {
		return { rows: [], more: 0 };
	}
	const rows = said.now.map( ( r ) => {
		const what = named( r, files );
		const you = r.cid === mine;
		return what && { ...what, cid: r.cid, n: r.n, you, who: whoIs( r.n, you ), folk: folkOn( r.who, said.you, with_ ) };
	} ).filter( Boolean );
	const alone = ( r ) => ( r.you && r.n === 1 ? 1 : 0 );
	rows.sort( ( a, b ) => alone( a ) - alone( b ) );
	return { rows, more: Math.max( 0, said.listening - rows.reduce( ( sum, r ) => sum + r.n, 0 ) ) };
}

/**
 * Those told of on a song, as the list has them: each who shows their name, with a way to listen along where there is
 * one; and one way more where only people with no name shown can be listened along with, one of them being as good as
 * another. Nobody is offered twice (a listener along with somebody is listened along with by going to them), nor
 * yourself, nor whoever you are along with already. Pure.
 *
 * @return {Array<{name: ?string, along: ?string, with: ?string}>} `with`: 'you', where they are along with you.
 */
export function folkOn( who, you = null, with_ = null ) {
	const offered = new Set( [ you, with_ ].filter( Boolean ) );
	const out = [];
	let stranger = false;
	for ( const p of who || [] ) {
		const along = p.along && ! offered.has( p.along ) && ( p.name || ! stranger ) ? p.along : null;
		if ( ! p.name && ! along ) {
			continue;
		}
		if ( along ) {
			offered.add( along );
			stranger = stranger || ! p.name;
		}
		out.push( { name: p.name, along, with: you && p.along === you ? 'you' : null } );
	}
	return out;
}

/**
 * How it stands with whoever this listener is along with, or has just parted from, in words; '' for neither. Pure.
 *
 * @param {Object} how along: {name}|null; is: stores/together.js alongIs; paused: theirs is; parted: {name, how}|null.
 */
export function alongSays( { along, is, paused, parted } ) {
	if ( along ) {
		const n = along.name;
		return is === 'coming' ? 'Catching up' + ( n ? ' with ' + n : '' ) + '…' :
			is === 'held' ? 'Paused. Press play and you catch up' + ( n ? ' with ' + n : '' ) :
				is === 'lost' ? ( n ? n + ' is' : 'They’re' ) + ' on something the bacon graphs don’t know: you’re with them again at the next song' :
					paused ? ( n ? n + ' has' : 'They have' ) + ' it paused' :
						'Listening along' + ( n ? ' with ' + n : '' );
	}
	if ( parted ) {
		return ( parted.how === 'gone' ? ( parted.name || 'They' ) + ' stopped listening: ' : '' ) + ( parted.how === 'gone' ? 'you’re' : 'You’re' ) + ' on your own way again';
	}
	return '';
}

export const people = ( n ) => n + ( n === 1 ? ' person' : ' people' );

/** Who is on a song: "you", "you + 2", "1 person", "3 people". Pure. */
export function whoIs( n, you = false ) {
	return you ? ( n > 1 ? 'you + ' + ( n - 1 ) : 'you' ) : people( n );
}

/**
 * What the graphs in the pane are told of the others: each song somebody else is on, how many are and which of them
 * show their name (Justin, #connectome, 29 Dec 2026, 03:59Z: "if you get to a node that is a song that someone else is
 * hearing, I want there to be an orbiting sensation with their name if available"). This listener is in none of it. A
 * song of a tape goes by our own files' name for it, or by none (named), and `night` is what the graph calls its show,
 * whichever tape of that night it is; a cut the graph names itself.
 *
 * @param {?{now: Array}} said hereSaid's.
 * @param {?string} mine The song this listener is counted on.
 * @param {Object} files named's.
 * @return {{rabbithole: 'heard', now: Array<{cid: string, song: ?string, night: ?string, n: number, who: string[]}>}}
 */
export function heardSaid( said, mine, files = {} ) {
	return { rabbithole: 'heard', now: ( said ? said.now : [] ).map( ( r ) => {
		const tape = isArchiveTrack( r.cid ), what = tape ? named( r, files ) : null;
		return { cid: r.cid, song: what && what.song ? what.title : null, night: what && what.graph ? new URLSearchParams( what.graph.slice( 1 ) ).get( 'm' ) : null,
			n: r.n - ( r.cid === mine ? 1 : 0 ), who: r.who.map( ( p ) => p.name ).filter( Boolean ) };
	} ).filter( ( r ) => r.n > 0 ) };
}

/** How many are listening, in words, over the list. Pure. */
export function headline( listening, counted ) {
	if ( ! listening ) {
		return 'Nobody is listening just now';
	}
	if ( counted && listening === 1 ) {
		return 'Just you listening, right now';
	}
	return people( listening ) + ' listening right now' + ( counted ? ', you among them' : '' );
}
