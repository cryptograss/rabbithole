/**
 * Who is listening, and to what: what the relay's answer (server/together.py, Here) is read as.
 *
 * Justin, #connectome, 29 Dec 2026, 01:12Z: "I'd like for rabbithole to be a little more multiplayer-by-default. For
 * example, if others are listening, I'd like to see what they're listening to. And I'd like to show how many total
 * people are listening."
 *
 * They are listed by dig (30 Dec, 02:39Z: "I think that's the model: a playlist is a rabbithole, and a dig is the
 * activity of one or more people / devices playing that rabbithole"): the relay says who is in one together.
 *
 * And paused ones with them, saying so (02:56Z the same night: "Why paused digs not listed? Why don't we just list them
 * as paused?"), each with the way it came: "Why only see what's next? Isn't the whole point to share the rabbithole,
 * including the experience of digging it?" The whole of it is drawn when asked for (DigView.vue, along.js walkFrom).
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
import { nameOk } from './together.js';

const ROWS = 40;

const key = ( k ) => ( typeof k === 'string' && /^[a-z0-9]{6,40}$/.test( k ) ? k : null );

const names = ( who ) => ( Array.isArray( who ) ? who : [] ).filter( ( p ) => p && typeof p.name === 'string' && p.name )
	.map( ( p ) => ( { name: p.name, on: Number.isInteger( p.on ) && p.on > 1 ? p.on : 1 } ) );
const songOf = ( r ) => ( { cid: r.cid, song: typeof r.song === 'string' ? r.song : null } );
const isSong = ( r ) => !! r && typeof r.cid === 'string' && !! r.cid;

/**
 * The relay's answer, or null where it isn't one: {listening, going, resting, digs, now, dig, along, hears, call}.
 * `digs`: [{id, name: what its rabbithole is called, or null, cid, song, n, rest, who, along, by, together, songs, came, next}], the song it is on, how many in it are
 * listening and how many have it paused, those who show their name but this listener ([{name, on: devices}]), the key to
 * dig along with it by and whose name that is, whether it is a shared rabbithole, how many songs in it is, the one it
 * came by ({cid, song, mark}: who was followed from there, and why), and those lined up in it; `going` and `resting`:
 * how many digs there are, listed or not, that somebody is listening in, and that are paused; `dig`: this listener's own. `now`: the songs on, [{cid, song, n, who}]. `along`: how many are along with this listener.
 * `hears`: whoever would hear this listener say something now (talk.js): {n, who, digs: the other digs they are in, meets: those
 * of them whose path this one crosses just now, on the same song: [{id, who}]}; null where they are not counted themselves.
 * `call`: the name this listener's own rabbithole is given, where they said it had none.
 */
export function hereSaid( answer ) {
	const count = ( n ) => Number.isInteger( n ) && n >= 0;
	if ( ! answer || ! count( answer.listening ) || ! Array.isArray( answer.now ) ) {
		return null;
	}
	const rest = ( r ) => ( count( r.rest ) ? r.rest : 0 );
	const fit = ( rows ) => ( Array.isArray( rows ) ? rows : [] ).filter( ( r ) => isSong( r ) && count( r.n ) && r.n + rest( r ) > 0 ).slice( 0, ROWS );
	const digs = fit( answer.digs ).filter( ( d ) => key( d.id ) ).map( ( d ) => ( { id: d.id, name: nameOk( d.name ) ? d.name : null, ...songOf( d ), n: d.n, rest: rest( d ), who: names( d.who ), along: key( d.along ),
		by: typeof d.by === 'string' && d.by ? d.by : null, together: d.together === true, songs: count( d.songs ) ? d.songs : 0,
		came: isSong( d.came ) ? { ...songOf( d.came ), mark: d.came.mark || null } : null, next: ( Array.isArray( d.next ) ? d.next : [] ).filter( isSong ).map( songOf ) } ) );
	const listed = ( are ) => digs.filter( are ).length, told = ( n ) => ( count( n ) ? n : 0 );
	const hears = answer.hears && count( answer.hears.n ) ? answer.hears : null, some = ( rows ) => ( Array.isArray( rows ) ? rows : [] );
	return { hears: hears && { n: hears.n, who: names( hears.who ), digs: some( hears.digs ).filter( key ), meets: some( hears.meets ).filter( ( m ) => m && key( m.id ) ).map( ( m ) => ( { id: m.id, who: names( m.who ) } ) ) },
		listening: answer.listening, going: Math.max( listed( ( d ) => d.n > 0 ), told( answer.going ) ), resting: Math.max( listed( ( d ) => ! d.n ), told( answer.resting ) ), digs,
		now: fit( answer.now ).map( ( r ) => ( { ...songOf( r ), n: r.n, who: names( r.who ) } ) ), dig: key( answer.dig ), along: count( answer.along ) ? answer.along : 0,
		call: nameOk( answer.call ) ? answer.call : null };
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
 * How a dig came to the song it is on, in words: "from Victory by way of Jake Stargel", "after Victory"; '' where it
 * began there, or our files don't know the song. Pure.
 */
export function cameBy( came, files ) {
	const what = came ? named( came, files ) : null;
	if ( ! what || ( isArchiveTrack( came.cid ) && ! what.song ) ) {
		return '';
	}
	const mark = came.mark || {}, people = ( files && files.graph && files.graph.people ) || [];
	const name = typeof mark.name === 'string' && people.some( ( p ) => p && p[ 0 ] === mark.name ) ? mark.name : null;
	return name ? 'from ' + what.title + ( mark.why === 'warp' ? ', warped to ' : ' by way of ' ) + name : 'after ' + what.title;
}

/**
 * What the panel lists: the digs, others' first, one that is only you after them and paused ones last; and how many
 * people are on songs our files don't know. Pure.
 *
 * @param {?Object} said hereSaid's.
 * @param {Object} files named's.
 * @param {?string} [with_] The key of whoever this listener is along with, who may not be counted themselves.
 * @return {{rows: Array<{id, name: ?string, cid, title, line, graph, came: string, next: string[], songs: number, n: number, who: string, paused: boolean, you: boolean, folk: Array, others: number, along: ?string, key: ?string, by: ?string, together: boolean}>, more: number}}
 *   `along`: the key, where there is any digging along with it to offer, and `key` whether there is or not, for looking at
 *   it by; `others`: how many in it show no name; `who`: all in it, listening or paused; `paused`: nobody is listening.
 */
export function digsOn( said, files, with_ = null ) {
	if ( ! said ) {
		return { rows: [], more: 0 };
	}
	const rows = said.digs.map( ( d ) => {
		const what = named( d, files );
		const you = d.id === said.dig;
		const all = d.n + d.rest;
		return what && { ...what, id: d.id, name: d.name, cid: d.cid, n: d.n, you, who: whoIs( all, you ), all, paused: ! d.n, folk: d.who, together: d.together, by: d.by,
			songs: d.songs, came: cameBy( d.came, files ), key: d.along,
			others: Math.max( 0, all - ( you ? 1 : 0 ) - d.who.reduce( ( sum, p ) => sum + p.on, 0 ) ),
			next: d.next.map( ( q ) => ( { ...named( q, files ), tape: isArchiveTrack( q.cid ) } ) ).filter( ( q ) => q.title && ( q.song || ! q.tape ) ).map( ( q ) => q.title ),
			along: you || ( with_ && [ d.id, d.along ].includes( with_ ) ) ? null : d.along };
	} ).filter( Boolean );
	const last = ( r ) => ( r.paused ? 2 : 0 ) + ( r.you && r.all === 1 ? 1 : 0 );
	rows.sort( ( a, b ) => last( a ) - last( b ) );
	return { rows, more: Math.max( 0, said.listening - rows.reduce( ( sum, r ) => sum + r.n, 0 ) ) };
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
					paused ? ( n ? n + ' has' : 'They have' ) + ' it paused: it goes on here when they press play' :
						'Digging along' + ( n ? ' with ' + n : '' );
	}
	if ( parted && parted.how === 'over' ) {
		return 'That dig is over. Here’s who is digging now';
	}
	if ( parted ) {
		return ( parted.how === 'gone' ? ( parted.name || 'They' ) + ' stopped listening: ' : '' ) + ( parted.how === 'gone' ? 'you’re' : 'You’re' ) + ' on your own way again';
	}
	return '';
}

export const people = ( n ) => n + ( n === 1 ? ' person' : ' people' );

/** Who is in a dig: "you", "you + 2", "1 person", "3 people". Pure. */
export function whoIs( n, you = false ) {
	return you ? ( n > 1 ? 'you + ' + ( n - 1 ) : 'you' ) : people( n );
}

/**
 * What the graphs in the pane are told of the others: each song somebody else is on, how many are, which of them show
 * their name (Justin, #connectome, 29 Dec 2026, 03:59Z: "if you get to a node that is a song that someone else is
 * hearing, I want there to be an orbiting sensation with their name if available"), and in which digs, since a name
 * pressed there shows that dig, and those in this listener's own are drawn as one small mote (31 Dec, 20:11Z: "the
 * orbiting username for the Dig Together interface is too intense"). This listener is in none of it. A song of a tape
 * goes by our own files' name for it, or by none (named), and `night` is what the graph calls its show, whichever tape
 * of that night it is; a cut the graph names itself.
 *
 * @param {?{digs: Array, dig: ?string, now: Array}} said hereSaid's.
 * @param {boolean} on Is this listener counted as listening now?
 * @param {Object} files named's.
 * @param {?string} [with_] The key of whoever this listener is along with, who may not be counted themselves.
 * @return {{rabbithole: 'heard', now: Array<{cid: string, song: ?string, night: ?string, n: number, who: string[], digs: Array<{id: string, n: number, who: string[], yours: ?string}>}>}}
 *   `yours`: 'together' or 'along', on the one this listener is in.
 */
export function heardSaid( said, on, files = {}, with_ = null ) {
	const songs = new Map(), listening = new Set( said ? said.now.flatMap( ( r ) => r.who.map( ( p ) => p.name ) ) : [] );
	for ( const d of said ? said.digs : [] ) {
		const counted = d.id === said.dig, yours = counted || ( !! with_ && [ d.id, d.along ].includes( with_ ) );
		// (just paused here, the relay may still have this listener among those listening, or have them among the paused)
		const n = ! counted ? d.n : on ? d.n - 1 : Math.min( d.n, d.n + d.rest - 1 );
		if ( n > 0 ) {
			const who = d.who.map( ( p ) => p.name ).filter( ( name ) => listening.has( name ) ).slice( 0, n );      // (a dig has its paused ones' names too)
			songs.set( d.cid, [ ...( songs.get( d.cid ) || [] ), { id: d.id, n, who, yours: yours ? ( d.together ? 'together' : 'along' ) : null, song: d.song } ] );
		}
	}
	return { rabbithole: 'heard', now: [ ...songs ].map( ( [ cid, on ] ) => {
		const tape = isArchiveTrack( cid ), what = tape ? named( { cid, song: on[ 0 ].song }, files ) : null;
		return { cid, song: what && what.song ? what.title : null, night: what && what.graph ? new URLSearchParams( what.graph.slice( 1 ) ).get( 'm' ) : null,
			n: on.reduce( ( sum, d ) => sum + d.n, 0 ), who: on.flatMap( ( d ) => d.who ), digs: on.map( ( { song, ...d } ) => d ) };
	} ) };
}

const digs = ( n ) => n + ( n === 1 ? ' dig' : ' digs' );

/** How many are listening, and in how many digs, in words, over the list; and how many more are paused. Pure. */
export function headline( listening, counted, going = 0, resting = 0 ) {
	const also = resting ? '; ' + digs( resting ) + ' paused' : '';
	if ( ! listening ) {
		return 'Nobody is listening just now' + also;
	}
	if ( counted && listening === 1 ) {
		return 'Just you listening, right now' + also;
	}
	return ( going ? digs( going ) + ' going, ' : '' ) + people( listening ) + ' listening' + ( counted ? ', you among them' : '' ) + also;
}

/**
 * A dig looked at, in words (DigView.vue): what its rabbithole is called, who stands where "you are here" would be, and
 * a line on who is in it and whom they chase. Pure.
 *
 * @param {?Object} row digsOn's, or null where it is no longer listed.
 * @param {?string} name Whose it was when it was opened.
 * @param {?string} chasing
 * @param {boolean} [paused] As it was last heard, which is sooner than the list has it.
 * @param {?string} [called] The rabbithole's own name.
 */
export function lookSays( row, name = null, chasing = null, paused = !! row && row.paused, called = null ) {
	const who = ( row && row.by ) || name, many = !! row && row.together && row.all > 1;
	const whose = who ? who + '’s rabbithole' : 'Somebody’s rabbithole';
	return { title: called || whose, here: many ? 'they are here' : ( who || 'somebody' ) + ' is here',
		line: ! row ? '' : [ called ? whose : '', row.who + ( row.together && row.all > 1 ? ' digging together' : '' ), paused ? 'paused' : '', chasing ? 'chasing ' + chasing : '' ].filter( Boolean ).join( ' · ' ) };
}
