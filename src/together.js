/**
 * A shared rabbithole ("Dig together"): two listeners or more in one, its procession of songs the same for all (Justin,
 * #connectome, 17 Dec 2026, 01:23Z: "I want "Share this rabbithole", and then it will sync with another listener -
 * the procession of songs will stay consistent, and any change that any of them makes (chase to here, etc) will
 * reflect on everyone else's").
 *
 * Each listener says where the rabbithole stands -- the song on now, how far in, whether it plays, and what is queued
 * after it, each with why (the walk's mark) -- whenever any of that changes by their own hand, and hears everyone
 * else say it, through a relay that only carries (server/together.py). The newest saying stands: the higher `seq`, a
 * tie to the higher `by`, decided alike by every listener, so they all come to the same rabbithole whatever order the
 * sayings arrive in. The rules here are pure; stores/together.js does them.
 */

/** A room's name, or a listener's: letters and digits, random. */
export function nameOf( n = 10, rand = Math.random ) {
	const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
	let out = '';
	for ( let i = 0; i < n; i++ ) {
		out += abc[ Math.floor( rand() * abc.length ) ];
	}
	return out;
}

/** Is a room's name one the relay takes? */
export const roomOk = ( room ) => typeof room === 'string' && /^[a-z0-9]{6,40}$/.test( room );

/** Is this what a rabbithole may be called? Three words, as the relay gives them (server/together.py, Names). */
export const nameOk = ( name ) => typeof name === 'string' && name.length < 60 && /^[A-Z][a-z]+( [A-Z][a-z]+){2}$/.test( name );

/** Is saying a newer than saying b (null: anything is)? As the relay decides it. */
export function newer( a, b ) {
	if ( ! b ) {
		return true;
	}
	if ( ( a.seq || 0 ) !== ( b.seq || 0 ) ) {
		return ( a.seq || 0 ) > ( b.seq || 0 );
	}
	return String( a.by || '' ) > String( b.by || '' );
}

/** How many of the songs behind are said, the last of them; the relay takes no more (MOST_BEHIND). */
export const BEHIND = 100;

/**
 * The way a rabbithole came, as it travels: the songs of the walk, oldest first, each with who was followed to it and
 * why; which of them it stands on; who is chased; and what it is called. Null for a walk not begun. (Justin, #connectome, 30 Dec 2026,
 * 02:56Z: "Isn't the whole point to share the rabbithole, including the experience of digging it?") Pure.
 */
export function walkOut( { hops = [], at = -1, chasing = null, mode = null, name = null } = {} ) {
	if ( ! hops.length ) {
		return null;
	}
	const stand = at >= 0 && at < hops.length ? at : hops.length - 1;
	const from = Math.max( 0, Math.min( hops.length - BEHIND, stand ) );
	return { hops: hops.slice( from, from + BEHIND ).map( ( h ) => ( { cid: h.cid, song: h.song || null, mark: markOut( { ...h.via, why: h.why } ) } ) ),
		at: stand - from, chasing: chasing || null, mode: mode || null, ...( name ? { name } : {} ) };
}

/** A mark as it travels: who was followed and why, nothing else (a step of one listener's walk is theirs alone). */
function markOut( m ) {
	if ( ! m || typeof m.step === 'number' ) {
		return null;
	}
	const out = {};
	if ( typeof m.name === 'string' && m.name ) {
		out.name = m.name;
		out.instrument = typeof m.instrument === 'string' ? m.instrument : null;
	}
	if ( typeof m.why === 'string' && m.why ) {
		out.why = m.why;
	}
	return Object.keys( out ).length ? out : null;
}

/**
 * What a listener says: where the rabbithole stands now. `host`: the one who shared it. The rabbit's own picks
 * (quest, wander) are said by the host alone: every listener's rabbit picks the next song by itself, at random, and
 * two rabbits saying theirs in turn would never stop; the others hear the host's.
 *
 * @return {Object} { seq, by, now: { cid, song, t, playing, when, mark }, queue: [{ cid, song, mark }], walk: walkOut's, if any }
 */
export function saying( { seq, by, cid, song = null, t = 0, playing = false, when = Date.now(), mark = null, upNext = [], markOf = () => null, host = false, walk = null } ) {
	const queue = [];
	for ( const s of upNext || [] ) {
		const c = s && s._trackCid;
		if ( ! c ) {
			continue;
		}
		const m = markOf( c );
		if ( m && typeof m.step === 'number' ) {
			continue;
		}
		if ( ! host && m && ( m.why === 'quest' || m.why === 'wander' ) ) {
			continue;
		}
		queue.push( { cid: c, song: s.title || null, mark: markOut( m ) } );
	}
	return { seq, by, now: cid ? { cid, song, t: Math.round( ( t || 0 ) * 10 ) / 10, playing: !! playing, when, mark: markOut( mark ) } : null,
		queue: queue.slice( 0, 40 ), ...( walk ? { walk } : {} ) };
}

/** What two sayings agree on, so a listener says nothing when nothing of theirs has changed: the song, playing or not, the queue. */
export function gist( s ) {
	return s ? JSON.stringify( [ s.now && s.now.cid, s.now && s.now.playing, ( s.queue || [] ).map( ( q ) => q.cid ) ] ) : '';
}

/** Seconds two listeners may be apart and be left so. */
export const SLACK = 4;

/** How far into the song on now a saying stands, by now: where it said, and the time since, while it plays. */
export function standsAt( s, now = Date.now() ) {
	if ( ! s || ! s.now ) {
		return 0;
	}
	return ( s.now.t || 0 ) + ( s.now.playing ? Math.max( 0, ( now - ( s.now.when || now ) ) / 1000 ) : 0 );
}

/**
 * What a listener does to stand where a saying stands. here: { cid, t, playing, queue: [cids] } as they are now.
 * Returns { play: cid | null, seek: seconds | null, playing: bool | null, queue: [{ cid, mark }] | null }: a song to
 * put on, where to go in it, whether to play or pause, and the queue to have after it (null: theirs is right).
 */
export function toStand( here, s, now = Date.now(), slack = SLACK ) {
	const out = { play: null, seek: null, playing: null, queue: null };
	if ( ! s || ! s.now ) {
		return out;
	}
	const at = standsAt( s, now );
	if ( s.now.cid !== here.cid ) {
		out.play = s.now.cid;
		out.seek = at > 1 ? at : null;
	} else if ( Math.abs( ( here.t || 0 ) - at ) > slack ) {
		out.seek = at;
	}
	if ( !! s.now.playing !== !! here.playing ) {
		out.playing = !! s.now.playing;
	}
	const want = ( s.queue || [] ).map( ( q ) => q.cid );
	if ( JSON.stringify( want ) !== JSON.stringify( ( here.queue || [] ).slice( 0, want.length ) ) || ( here.queue || [] ).length < want.length ) {
		out.queue = ( s.queue || [] ).map( ( q ) => ( { cid: q.cid, mark: q.mark || null } ) );
	}
	return out;
}
