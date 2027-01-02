/**
 * Listening along: hearing what somebody in the list of who is listening (here.js) hears, song after song.
 * On the screen it is "Dig along" (Justin, #connectome, 29 Dec 2026, 16:38Z: "Oh dig along is good!").
 *
 * Justin, #connectome, 29 Dec 2026, 01:46Z: "let's definitely give people the option to show their names, and to
 * listening along". It is a shared rabbithole (together.js) with one side only: whoever is followed says where their
 * rabbithole stands, with the song they are on (stores/here.js), and whoever follows does the same here
 * (stores/together.js), by the same rules, and is never heard back. So anybody may be followed by a stranger, and no
 * stranger moves their music.
 *
 * Whoever follows is free: a song of their own put on, or next pressed, and they are on their own way again. A pause
 * is only a pause: played again, it catches up. The rules here are pure.
 */
import { named } from './here.js';
import { BEHIND, nameOk } from './together.js';

/** How many of the songs to come whoever listens along lines up; all of them are drawn (heardAlong's `ahead`). */
export const AHEAD = 3;

/** Why a song comes next, as far as a stranger's word for it is taken: the walk's own words (stores/walk.js). */
const WHYS = new Set( [ 'quest', 'wander', 'chase', 'warp', 'next', 'now', 'record', 'show', 'followed', 'trail', 'road' ] );

/** A mark that came from a stranger: a picker the graph knows, a reason the walk knows, and nothing else it says. */
function markFrom( mark, graph ) {
	const out = {};
	if ( mark && typeof mark.name === 'string' && ( ( graph && graph.people ) || [] ).some( ( p ) => p && p[ 0 ] === mark.name ) ) {
		out.name = mark.name;
		out.instrument = null;
	}
	if ( mark && WHYS.has( mark.why ) ) {
		out.why = mark.why;
	}
	return Object.keys( out ).length ? out : null;
}

/** What a song none of our files know is called, where it has a place between two others and can't be left out. */
const UNKNOWN = 'a song the bacon graphs don’t know';

/** A song somebody came by, or has lined up, as it is drawn: named by our own files, reached by whoever the graph knows. */
function hopFrom( h, files ) {
	const what = named( { cid: h.cid, song: h.song }, files ), mark = markFrom( h.mark, files && files.graph ) || {};
	return { cid: h.cid, song: what ? what.title : UNKNOWN, via: mark.name ? { name: mark.name, instrument: null } : null, why: mark.why || null, at: null };
}

/**
 * The rabbithole somebody else says is theirs, as it is drawn (Justin, #connectome, 30 Dec 2026, 02:56Z: "Isn't the whole
 * point to share the rabbithole, including the experience of digging it?"): the songs it came by, which of them it stands
 * on, who is chased, and all that is ahead. Nothing in it is as they wrote it (hopFrom). Pure.
 *
 * @param {Object} said { now, queue, walk }, the relay's or a room's.
 * @return {?{hops: Array, at: number, chasing: ?string, mode: ?string, name: ?string, ahead: Array}} null where they say none, or none
 *   that stands on the song they are on (it is on its way still).
 */
export function walkFrom( said, files ) {
	const walk = said && said.walk;
	const songs = ( list, most ) => ( Array.isArray( list ) ? list : [] ).slice( 0, most ).filter( ( h ) => h && typeof h.cid === 'string' && h.cid );
	const hops = songs( walk && walk.hops, BEHIND );
	if ( ! hops.length || hops.length !== walk.hops.length || ! hops[ walk.at ] || ! said.now || hops[ walk.at ].cid !== said.now.cid ) {
		return null;
	}
	const graph = files && files.graph;
	return { hops: hops.map( ( h ) => hopFrom( h, files ) ), at: walk.at, name: nameOk( walk.name ) ? walk.name : null, mode: [ 'quest', 'chase', 'wander' ].includes( walk.mode ) ? walk.mode : null,
		chasing: ( markFrom( { name: walk.chasing }, graph ) || {} ).name || null, ahead: songs( said.queue, 40 ).map( ( h ) => hopFrom( h, files ) ) };
}

/**
 * What the relay says of whoever is followed, as a saying of a shared rabbithole's (together.js), told by this
 * listener's own clock: the relay says how long ago it heard it.
 *
 * Only songs our own files know are played on a stranger's word (here.js, named): one they don't leaves `lost`.
 *
 * @return {?Object} null: no saying; { gone: true }; { lost: true }; or { seq, by, now, queue, rabbithole: walkFrom's }.
 */
export function heardAlong( data, files, now = Date.now() ) {
	if ( data && data.gone === true ) {
		return { gone: true };
	}
	const on = data && data.now;
	if ( ! on || typeof on.cid !== 'string' || ! Number.isFinite( data.seq ) || ! Number.isFinite( on.t ) || on.t < 0 ) {
		return null;
	}
	const known = ( s ) => !! s && typeof s.cid === 'string' && !! named( { cid: s.cid, song: s.song }, files );
	if ( ! known( on ) ) {
		return { lost: true };
	}
	const ago = Number.isFinite( data.ago ) ? Math.max( 0, data.ago ) : 0;
	const graph = files && files.graph;
	return {
		seq: data.seq, by: String( data.by || '' ),
		now: { cid: on.cid, song: null, t: on.t, playing: on.playing === true, when: now - ago * 1000, mark: markFrom( on.mark, graph ) },
		queue: ( Array.isArray( data.queue ) ? data.queue : [] ).slice( 0, AHEAD ).filter( known )
			.map( ( q ) => ( { cid: q.cid, song: null, mark: markFrom( q.mark, graph ) } ) ),
		rabbithole: walkFrom( data, files ),
	};
}

/**
 * What a listener who is following has just done, by where their player is and where the one they follow stands:
 *
 *   'with'  still along (or gone on to the next song a moment before the word came, theirs having ended: `over`)
 *   'held'  paused by their own hand: left be until they play, wherever the other goes meanwhile
 *   'back'  playing again after that: catch up
 *   'left'  something else put on, or next pressed, or played on where the other has paused: on their own way
 *
 * @param {{cid: ?string, status: string, over: boolean, held: ?string}} here Webamp's word for the status; `held`,
 *   the song they paused, while it is.
 */
export function alongDoes( { cid, status, over, held }, s ) {
	if ( ! s || ! s.now ) {
		return 'with';
	}
	if ( held ) {
		return cid !== held ? 'left' : status === 'PLAYING' ? 'back' : 'held';
	}
	if ( cid !== s.now.cid ) {
		return over ? 'with' : 'left';
	}
	if ( status === 'PLAYING' ) {
		return s.now.playing ? 'with' : 'left';
	}
	return s.now.playing && ! over ? 'held' : 'with';
}

/** Was the song about at its end? What comes on then came by itself. */
export const ending = ( t, length ) => length > 0 && t >= length - 5;
