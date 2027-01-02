/**
 * The walk: where you have been, and how you got here.
 *
 * Justin, 11 Nov 2026: "reliably shows the user where they've been and how
 * they got where they are." The rabbithole you walked is a chain of
 * recordings, each hop saying who you followed to reach it. Following a
 * picker (stores/picker.js) and trail-to-here (wiki/queue.js) each mark
 * their hops before the song starts; this store records the hop when the
 * recording actually plays, and keeps the whole walk in localStorage, so a
 * refresh shows the same rabbithole instead of forgetting it (Justin: the
 * played list only lived in the page, and a refresh wiped it).
 *
 * The walk records who, not what they played: the instrument for the line's
 * colour is read from the performer graph where the trail is drawn, so a
 * stored walk never goes stale against the wiki.
 *
 * A rabbithole is a chain of connected songs, not everything ever heard
 * (Justin, 15 Nov 2026: "42 songs - what is that, everything I've ever
 * listened to?"). A song played with no connection to the one before it —
 * a Listen link played cold, a track opened by hand — is not another step
 * of the same walk: it closes the walk that was (kept in `past`, so a
 * walked-out rabbithole is not lost — the Oracle's training data) and
 * starts a new one. Every line between two songs says why it connects:
 * the hop carries `via` (who you followed) and `why` (chase, quest, trail,
 * next, record, road) — Justin, 15 Nov 2026: "show _why_ it connected from
 * one song to the next, every single line".
 *
 * And each has a name of its own, "Barely Crooked Badger" (Justin, 1 Jan 2027,
 * 21:38Z: "I'd rather have them be completely unique"): the relay gives them
 * out, since it alone can say that nobody has had one (server/together.py,
 * Names; stores/here.js asks). Cut, stepped back in, or looked at again, it is
 * the same rabbithole; begun again, or gone on with after digging along with
 * somebody, it is another, and is given another. One that is not counted as
 * listening asks nobody for a name, and has none.
 */

import { defineStore } from 'pinia';
import { ref, reactive, computed, watch } from 'vue';

import { useLayoutStore } from './layout.js';
import { usePlayerStore } from './player.js';
import { useSongStore } from './song.js';
import { nameOk } from '../together.js';

const KEY = 'rabbithole-walk';
/** A refresh keeps the whole rabbithole; a cap keeps it from growing forever. */
const CAP = 200;
/** The rabbitholes walked out before this one, kept beside the walk of now. */
const PAST_CAP = 8;

/**
 * The walk with one more hop appended.
 *
 * Pure. A hop whose recording is already the last one adds nothing: the
 * same recording replayed or re-seeked is not a new place in the walk. A
 * hop for a recording heard earlier and returned to does add one, because
 * the walk is where you have been, in the order you were there.
 *
 * @param {Array} walk The walk so far.
 * @param {Object} entry {cid, song, via, at}: the recording, the page that
 *   names it, who you followed (null where you came in), and when.
 * @return {Array} The walk with the hop, or the same array when nothing changed.
 */
export function pushed( walk, entry ) {
	if ( ! entry || ! entry.cid ) {
		return walk;
	}
	const last = walk[ walk.length - 1 ];
	if ( last && last.cid === entry.cid ) {
		return walk;
	}
	return walk.concat( [ entry ] );
}

/** A walk's name, to be carried from one state of it to the next: nothing, where it has none. */
const nameIn = ( walk ) => ( walk && nameOk( walk.name ) ? { name: walk.name } : {} );

/**
 * Whether a hop says how it was reached: the word, or who you followed.
 *
 * Pure. A hop with neither is a song played cold — Justin's rule: that is
 * not a step of the walk you are on, it is the start of a new one.
 *
 * @param {Object} entry A hop: {cid, song, via, why, at}.
 * @return {boolean} Whether it connects to the song before it.
 */
export function connected( entry ) {
	return !!( entry && ( entry.why || entry.via ) );
}

/**
 * The walk with one more hop, or a new walk where the old one closed.
 *
 * Pure. A hop whose recording is already the last one adds nothing, heard
 * again howsoever it was: the same recording replayed or re-seeked is not
 * a new place in the walk, and not a new rabbithole either. A hop for a
 * recording heard earlier and returned to does add one, because the walk
 * is where you have been, in the order you were there.
 *
 * A hop with no connection (no `why`, no `via`) after the walk has begun
 * closes that walk into `past` and starts a new one with the hop (Justin,
 * 15 Nov 2026). The walk of now is `current`; the ones before it are
 * `past`, oldest first, capped at PAST_CAP.
 *
 * @param {Object} state The walk: {current, past}, and its name, if it has one.
 * @param {Object} entry The hop being added: {cid, song, via, why, at}.
 * @return {Object} The walk after the hop: {current, past}. The same
 *   object where nothing changed.
 */
export function advanced( state, entry ) {
	if ( ! entry || ! entry.cid || ! Array.isArray( state.current ) ) {
		return state;
	}
	const current = state.current;
	const last = current[ current.length - 1 ];
	if ( last && last.cid === entry.cid ) {
		return state;
	}
	if ( current.length && ! connected( entry ) ) {
		return {
			current: [ entry ],
			past: state.past.concat( [ { hops: current, closedAt: entry.at || null, ...nameIn( state ) } ] ).slice( -PAST_CAP ),
		};
	}
	return { current: pushed( current, entry ), past: state.past, ...nameIn( state ) };
}

/**
 * The walk cut off where you are standing, with what came after kept.
 *
 * Pure. Going somewhere new from the middle of a rabbithole -- you walked
 * back three songs and then followed somebody else -- means the chain you
 * are on ends where you stand. What came after was a walk of its own, so
 * it is kept rather than thrown away (re, #rabbithole, 16 Nov 2026). It
 * is kept marked `cut`: it was not another rabbithole, it is the far end
 * of this one, and cutFrom() reads the mark.
 *
 * @param {Object} state The walk: {current, past}.
 * @param {number} at Where you are standing, an index into current.
 * @param {number} now When the cut happened.
 * @return {Object} The walk, cut; the same object where nothing changed.
 */
export function trimmed( state, at, now = 0 ) {
	const current = state.current;
	if ( ! Array.isArray( current ) || at < 0 || at >= current.length - 1 ) {
		return state;
	}
	return {
		...nameIn( state ),
		current: current.slice( 0, at + 1 ),
		past: state.past.concat( [ { hops: current.slice( at + 1 ), closedAt: now || null, cut: true } ] ).slice( -PAST_CAP ),
	};
}

/**
 * The walk without the song on now, for another to stand in its place (Justin, #connectome, 30 Dec 2026, 16:24Z: "I
 * want to be able to "instead" a different song, and not only have it play now, but also direct the rabbithole to this
 * song instead, and not include the one that had been selected at all").
 *
 * Pure. It goes off the chain, and what came after it with it (standing back in the walk, that was reached through it):
 * the song that plays instead follows the one before. It is kept as cut (trimmed), which is what keeps the rabbithole
 * from handing it out again (cutFrom, setAside).
 *
 * @param {Object} state The walk: {current, past}.
 * @param {number} at Where in current the song stands.
 * @param {{cid: string, song: ?string}} away The song. Not at `at`, it never sounded and is no hop: it is kept from
 *   being handed out all the same.
 * @param {number} now When.
 * @return {Object} The walk without it.
 */
export function without( state, at, away, now = 0 ) {
	const hop = state.current[ at ];
	const on = !! hop && hop.cid === away.cid;
	const hops = on ? state.current.slice( at ) : [ { cid: away.cid, song: away.song || null, via: null, why: null, at: now || null } ];
	return { ...nameIn( state ), current: on ? state.current.slice( 0, at ) : state.current, past: setAside( state.past, hops, now ) };
}

/** `past`, these hops of the walk of now cut: with the cut before them where there is one, so that song after song sent
 *  away doesn't push the walks before out of it, nor the first of them back into reach. Pure. */
function setAside( past, hops, now ) {
	const last = past.at( -1 );
	return last && last.cut === true ? past.slice( 0, -1 ).concat( [ { ...last, hops: last.hops.concat( hops ).slice( -CAP ) } ] ) :
		past.concat( [ { hops, closedAt: now || null, cut: true } ] ).slice( -PAST_CAP );
}

/**
 * What has been cut from the walk of now: the songs you heard in this
 * rabbithole that are no longer on its chain.
 *
 * Pure. A rabbithole has played its walk and whatever was cut from it:
 * the picker read the walk alone, so after a cut the quest could hand
 * you a song you had heard minutes before (re, #rabbithole, 16 Nov 2026).
 * A walk closed the other way, by a song played cold, was another
 * rabbithole, and what had been cut from it went with it. `past` is in
 * the order things happened, so the cuts of this rabbithole are the ones
 * at its end, back to the last walk that closed.
 *
 * @param {Object} state The walk: {current, past}.
 * @return {Array} The hops cut from this rabbithole, the latest cut first.
 */
export function cutFrom( state ) {
	const past = state && Array.isArray( state.past ) ? state.past : [];
	const hops = [];
	for ( let i = past.length - 1; i >= 0 && past[ i ] && past[ i ].cut === true; i-- ) {
		hops.push( ...past[ i ].hops );
	}
	return hops;
}

/**
 * The recording that counts as heard: the one loaded, once it plays.
 *
 * Pure. Null while nothing is loaded, or while what is loaded is still
 * waiting for its first note.
 *
 * Webamp says PLAYING from the moment it is asked, the file or no file,
 * and a song skipped while it was still coming was counted as heard:
 * Reuben's Train sat in the walk that nobody heard a note of (Justin,
 * #connectome, 15 Dec 2026, 23:13Z: "Reuben's never played"). So where the
 * player says it has no sound yet (`sounding` false: model.js _watchAudio)
 * it is not heard yet; a player that says nothing of it is taken at its
 * word.
 *
 * @param {string|null} cid The recording loaded.
 * @param {boolean} playing Whether the player is playing.
 * @param {?boolean} [sounding] Whether it can be heard yet, where the player says.
 * @return {string|null} The recording heard, or null.
 */
export function heard( cid, playing, sounding = null ) {
	return cid && playing && sounding !== false ? cid : null;
}

/** Which tab wrote the walk of now: kept in sessionStorage, which a reload keeps and a new tab begins without. */
const TAB = 'rabbithole-tab';

/**
 * The walk as a tab opens on it.
 *
 * Pure. A rabbithole "is only contiguous if it's connected by the 'next' button, metaphorically speaking": close a
 * tab and open a new one, "with no connection, it's a different rabbithole" (Justin, #connectome, 16 Dec 2026,
 * 00:25Z). So the walk of now goes on only in the tab that wrote it, a reload being the same tab; any other tab
 * begins with no walk, and the one it found is kept in `past`. This replaces a half-hour rule of 15 Dec, which let
 * a new tab carry the old walk on when its first song was the one that walk ended on (his August, then Paint
 * Exchange, from earlier in the day).
 *
 * @param {Object} state The walk as stored: {current, past, tab}, `tab` naming the tab that wrote it.
 * @param {?string} tab This tab, or null where the browser can't say.
 * @param {number} now When the tab opened.
 * @return {Object} The walk of this tab: {current, past}.
 */
export function opened( state, tab, now = 0 ) {
	const current = state.current;
	const past = state.past;
	if ( tab && state.tab === tab ) {
		return { current, past, ...nameIn( state ) };
	}
	if ( ! current.length ) {
		return { current, past };
	}
	return { current: [], past: past.concat( [ { hops: current, closedAt: now || null, ...nameIn( state ) } ] ).slice( -PAST_CAP ) };
}

/** This tab's name, made the first time it is asked for; null where the browser keeps nothing. */
function thisTab() {
	try {
		let tab = window.sessionStorage.getItem( TAB );
		if ( ! tab ) {
			tab = Date.now().toString( 36 ) + Math.random().toString( 36 ).slice( 2, 10 );
			window.sessionStorage.setItem( TAB, tab );
		}
		return tab;
	} catch ( e ) {
		return null;
	}
}

/**
 * Who was followed, as the graph in the drawer says it: a road not taken from
 * the song on now, taken there (Justin, 15 Nov 2026: "showing other unused but
 * potential connections and allowing the user to explore those").
 *
 * Pure. The word comes from a frame, so it is checked like anything stored:
 * a name, and an instrument if there is one; anything else is no one.
 *
 * @param {*} via What the frame sent.
 * @return {Object|null} {name, instrument}, or null.
 */
export function followedVia( via ) {
	if ( ! via || typeof via.name !== 'string' || ! via.name.trim() ) {
		return null;
	}
	return { name: via.name.trim().slice( 0, 200 ), instrument: typeof via.instrument === 'string' && via.instrument ? via.instrument.slice( 0, 100 ) : null };
}

/** How long before a song ends the way ahead starts to come up on the graphs, in seconds. Ten at first (Justin, 28 Dec 2026: "the
 *  last 10 seconds of the song"); thirty since 29 Dec 2026, 04:31Z: "10 seconds is way too little time ... let's make it 30". */
export const LEAD_S = 30;

/**
 * How much of the song on now is left, once that is LEAD_S or less: what a graph draws the way ahead by. Null before
 * then, and for a song whose length the player does not know (a stream; the first moments of a load): a graph draws
 * the way ahead quickly when such a song changes, as it does when next is pressed. Pure.
 *
 * @param {number} time Seconds played.
 * @param {number} duration The song's length in seconds, 0 where it is not known.
 * @param {number} [lead] How many seconds before the end it starts.
 * @return {?number} Seconds left, or null.
 */
export function leadLeft( time, duration, lead = LEAD_S ) {
	if ( ! ( duration > 0 ) || ! ( time >= 0 ) ) {
		return null;
	}
	const left = duration - time;
	return left <= lead ? Math.max( 0, left ) : null;
}

/** The most of the queue a walk's drawing is told of: a record played whole is a dozen, a long playlist more. */
export const AHEAD_CAP = 40;

/**
 * What is ahead of the song on now: the songs queued after it, in the order they will play, each with what the
 * walk was told of how it is reached (mark): who is followed to it and why, a warp among them (Justin,
 * #connectome, 17 Dec 2026, 00:19Z: "The past is behind you, make it super clear where you are, and then ahead,
 * where you're going, including of course where warps have happened and will happen based on current queue").
 *
 * A song queued as a step of the walk itself ({ step }: standing back, the walk lines up its own next hop) is no
 * song ahead: the walk has it already, and draws it where it is. A song queued with no word is ahead all the same,
 * with nothing said of it.
 *
 * Pure.
 *
 * @param {Array<Object>} upNext The player's queue: songs, each with its `_trackCid` and `title`.
 * @param {function(string): ?Object} markOf What the walk was told of a recording (mark), or null.
 * @param {?string} [ours] The recording the rabbithole lined up on its own account (stores/picker.js `ours`): a
 *   quest's or a chase's next song. It is said `own`, and a graph draws the way to it only as the song on now ends
 *   (Justin, #connectome, 28 Dec 2026, 00:44Z: "If I'm just questing or chasing, I'd like to see the path ahead of me
 *   animate and come to life for the last 10 seconds of the song"; thirty now, LEAD_S); a playlist's songs are ahead all along.
 * @return {Array<Object>} [{ cid, song, via: {name, instrument} | null, why, own? }], at most AHEAD_CAP.
 */
export function aheadOf( upNext, markOf, ours = null ) {
	const out = [];
	for ( const s of upNext || [] ) {
		const cid = s && s._trackCid;
		if ( ! cid || typeof cid !== 'string' ) {
			continue;
		}
		const m = markOf( cid ) || null;
		if ( m && typeof m.step === 'number' ) {
			continue;
		}
		const via = followedVia( m );
		out.push( { cid, song: typeof s.title === 'string' && s.title ? s.title : null, via,
			why: m && typeof m.why === 'string' && m.why ? m.why : ( via ? 'followed' : null ),
			...( ours && cid === ours ? { own: true } : {} ) } );
		if ( out.length >= AHEAD_CAP ) {
			break;
		}
	}
	return out;
}


/**
 * What the drawer does at a word from the graph in it.
 *
 * Pure. The word comes from a frame, so only what it names is done: open;
 * close (Escape inside the frame); play a recording, following someone to it
 * where it says who, and saying which step of the walk it is when the graph
 * says so (a song already in the walk played from its step — the graph sends
 * `{ play, step }`, and what is done with that — going back in the
 * rabbithole, keeping the mode and the picker — is the player's to decide);
 * open a page in the pane, shutting the drawer; or close the walk of now,
 * which shuts the drawer too (re, 15 Nov 2026: left open, the drawer, gone
 * with the empty walk, came back open by itself when the next song played).
 * A new rabbithole starts by itself now — a song played with no connection
 * closes the walk (Justin, 15 Nov 2026) — so the word closes the one you are
 * on and keeps it in `past`.
 *
 * @param {*} d What the frame sent.
 * And the rabbit, sent to a picker from their card on a bacon graph, or set free there (Justin, #connectome, 7 Dec
 * 2026, 22:01Z: "in the upper-right of a picker's card on the bacon graphs, let's have a rabbit that you can click
 * to move the rabbit to that picker"): `{ rabbit: name }`, with `auto` where the white rabbit was pressed.
 *
 * @return {Object|null} What to do: {open}, {close}, {play, via, song, step}, {way, why}, {rabbit, auto, now}, {page, close}
 *   or {clear, close}; null for anything else.
 */
/** How many songs one "Play this rabbithole" may line up: a frame's word is not to be trusted with the whole queue. */
const WAY_CAP = 40;
/**
 * What may join one song of a whole thing played to the next, whoever is on them: the record they are both on
 * ("next on the record"), or the night ("next that night"). An anthology's tracks may share no picker at all, and
 * still they go together (Justin, #connectome, 15 Dec 2026, 23:12Z: "We want for people to be able to play full
 * records that are anthologies and might not have a common picker from one track to the next. That needs to be
 * in the model somehow").
 */
export const WHOLE_WHY = [ 'record', 'show' ];

export function drawerDoes( d ) {
	if ( d && d.connectome === 'close' ) {
		return { close: true };
	}
	if ( ! d || d.connectome !== true ) {
		return null;
	}
	if ( d.open ) {
		return { open: true };
	}
	if ( Array.isArray( d.way ) ) {
		// "Play this rabbithole": the songs along the way the reader clicked, in order (queue.js playWay). Or a
		// show or a record played whole, from the top (Justin, #connectome, 15 Dec 2026, 23:12Z): its tracks, a
		// tape named `whole` being every song of it, and `why` what joins each to the one before it -- the record
		// or the night, whoever is on them (WHOLE_WHY).
		const way = d.way.filter( ( p ) => p && typeof p.play === 'string' && p.play ).slice( 0, WAY_CAP )
			.map( ( p ) => ( { play: p.play, song: typeof p.song === 'string' && p.song ? p.song.slice( 0, 300 ) : null, via: followedVia( p.via ),
				...( p.whole === true ? { whole: true } : {} ) } ) );
		// (`title`: what the graph calls the record or the show, for the menu it opens: queue.js playWay)
		return way.length ? { way, ...( WHOLE_WHY.includes( d.why ) ? { why: d.why } : {} ),
			...( typeof d.title === 'string' && d.title.trim() ? { title: d.title.trim().slice( 0, 200 ) } : {} ) } : null;
	}
	if ( typeof d.rabbit === 'string' && d.rabbit.trim() ) {
		// `now`: the play button on a picker's own graph, their music, the rabbit on them (Justin, #connectome,
		// 15 Dec 2026, 23:12Z: "I see a bunch of green lines! ... OK, but there's no play button"): at once with
		// nothing on, and asked about first where a song is playing (stores/picker.js play).
		return { rabbit: d.rabbit.trim().slice( 0, 200 ), auto: d.auto === true, ...( d.now === true ? { now: true } : {} ) };
	}
	if ( typeof d.look === 'string' && d.look ) {
		// A listener's name going round a song, pressed: the dig they are in (stores/look.js show)
		return { look: d.look.slice( 0, 40 ) };
	}
	if ( d.digs === true ) {
		return { digs: true };                                           // a tag for several, in different digs: the list of them
	}
	if ( d.play ) {
		return { play: String( d.play ), via: followedVia( d.via ),
			// the song asked for, where what is named is a whole tape (archive.js settleArchive)
			...( typeof d.song === 'string' && d.song ? { song: d.song.slice( 0, 300 ) } : {} ),
			step: typeof d.step === 'number' && d.step >= 0 ? d.step : null };
	}
	if ( d.page ) {
		return { page: String( d.page ), close: true };
	}
	if ( d.clear ) {
		return { clear: true, close: true };
	}
	return null;
}

/**
 * The hops worth keeping out of whatever a walk was stored as.
 *
 * Pure. Junk in a hop is dropped; a hop that says only who it followed
 * (the older shape) gains the word "followed", so every line the drawer
 * draws can say why it connects.
 *
 * @param {Array} list The hops as they were stored.
 * @return {Array} The hops worth keeping, oldest first.
 */
function hopsOf( list ) {
	const hops = [];
	for ( const entry of Array.isArray( list ) ? list : [] ) {
		if ( ! entry || typeof entry.cid !== 'string' || ! entry.cid ) {
			continue;
		}
		const via = entry.via && typeof entry.via.name === 'string' && entry.via.name
			? { name: entry.via.name, instrument: typeof entry.via.instrument === 'string' ? entry.via.instrument : null }
			: null;
		hops.push( {
			cid: entry.cid,
			song: typeof entry.song === 'string' ? entry.song : null,
			via,
			why: typeof entry.why === 'string' && entry.why ? entry.why : ( via ? 'followed' : null ),
			at: typeof entry.at === 'number' ? entry.at : null,
		} );
	}
	return hops.slice( -CAP );
}

/**
 * A walk as it was stored, junk tolerated.
 *
 * Pure. localStorage can hold anything a browser felt like keeping: a
 * hand-edited value, an older shape, a string where an array belongs. A
 * walk that cannot be trusted is an empty one, never an error. The older
 * shape — a bare array of hops, what was stored before walks closed —
 * comes back as the one walk you are on, nothing behind it.
 *
 * @param {string} raw What localStorage held.
 * @return {Object} {current, past}: the walk of now, and the ones before it; and `tab`, the tab that wrote it,
 *   where it says (opened).
 */
export function revive( raw ) {
	let value;
	try {
		value = JSON.parse( raw );
	} catch ( e ) {
		return { current: [], past: [] };
	}
	if ( Array.isArray( value ) ) {
		value = { current: value, past: [] };
	}
	if ( ! value || ! Array.isArray( value.current ) ) {
		return { current: [], past: [] };
	}
	return {
		...( typeof value.tab === 'string' && value.tab ? { tab: value.tab } : {} ),
		...nameIn( value ),
		current: hopsOf( value.current ),
		past: ( Array.isArray( value.past ) ? value.past : [] )
			.slice( -PAST_CAP )
			.map( ( walk ) => ( {
				hops: hopsOf( walk && walk.hops ),
				closedAt: walk && typeof walk.closedAt === 'number' ? walk.closedAt : null,
				...( walk && walk.cut === true ? { cut: true } : {} ),
				...nameIn( walk ),
			} ) )
			.filter( ( walk ) => walk.hops.length ),
	};
}

/**
 * The walk as it is stored: JSON, oldest first, capped.
 *
 * Pure, so the cap is testable without a browser. A bare array (the older
 * shape, and what the store's tests hold) is the walk of now, nothing
 * behind it.
 *
 * @param {Object|Array} walk The walk: {current, past}, or a bare array.
 * @param {?string} [tab] The tab writing it (opened).
 * @return {string} What goes into localStorage.
 */
export function stored( walk, tab = null ) {
	let state = Array.isArray( walk ) ? { current: walk, past: [] } : walk;
	if ( ! state || ! Array.isArray( state.current ) ) {
		state = { current: [], past: [] };
	}
	return JSON.stringify( {
		...( tab ? { tab } : {} ),
		...nameIn( state ),
		current: state.current.slice( -CAP ),
		past: ( Array.isArray( state.past ) ? state.past : [] ).slice( -PAST_CAP ).map( ( closed ) => ( {
			hops: ( closed && Array.isArray( closed.hops ) ? closed.hops : [] ).slice( -CAP ),
			closedAt: closed ? closed.closedAt : null,
			...( closed && closed.cut === true ? { cut: true } : {} ),
			...nameIn( closed ),
		} ) ),
	} );
}

export const useWalkStore = defineStore( 'walk', () => {
	const player = usePlayerStore();
	const songs = useSongStore();

	/** This tab: the walk of now goes on only in the tab that wrote it (opened). */
	const tab = thisTab();
	/** The walk of now, and the rabbitholes walked out before it. */
	const state = ref( opened( revive( window.localStorage.getItem( KEY ) ), tab, Date.now() ) );
	/** The walk of now: every recording of it that has been on, oldest first. */
	const hops = computed( () => state.value.current );
	/** What it is called; null where it has not been given a name. */
	const name = computed( () => state.value.name || null );
	/**
	 * Where in the walk the rabbithole is standing: an index into `hops`,
	 * -1 before anything has played.
	 *
	 * Stepping back and forward moves along the chain; it does not add to
	 * it. Without this, "the song before this one" was found by looking up
	 * the recording playing, and a step back that wrote a hop of its own
	 * left the next step back on the song just left: August > Silver 44 >
	 * Swords > Silver 44 > Swords, bouncing (re, #rabbithole, 16 Nov
	 * 2026). Where you are is a place, not a song.
	 */
	const at = ref( state.value.current.length - 1 );
	/** The walks closed before this one, oldest first. */
	const past = computed( () => state.value.past );
	/** What was cut from this rabbithole: heard in it, and off its chain (cutFrom). */
	const cut = computed( () => cutFrom( state.value ) );

	/**
	 * Hops waiting for their recording to start: cid -> via. Reactive, since the songs queued are drawn ahead of
	 * the song on now with what is said of them here (aheadOf).
	 */
	const pending = reactive( new Map() );

	function persist() {
		try {
			window.localStorage.setItem( KEY, stored( state.value, tab ) );
		} catch ( e ) {
			/* A full or blocked store is not a broken walk. */
		}
	}

	/**
	 * Say how a recording about to play was reached: who you followed and
	 * why (the word: chase, quest, trail, next, record, road, wander), or
	 * nothing when it is played cold. Called before the song starts, so
	 * the hop carries its connection when the watcher sees it.
	 *
	 * `{ step: n }` says something else: this recording is the walk's own
	 * hop n, being gone back to or forward to. Nothing is added then --
	 * the chain is the same chain -- and `at` moves to n.
	 */
	function mark( cid, via ) {
		if ( cid ) {
			pending.set( cid, via || null );
		}
	}

	/**
	 * Take back what was said of a recording that no longer comes next: the rabbithole's own pick, withdrawn
	 * (stores/picker.js giveWay). Left, the word waited for that recording however it came on later, and gave it
	 * a way there it was never reached by.
	 */
	function forget( cid ) {
		pending.delete( cid );
	}

	/** It is called this from now; null, and it is to be given a name of its own. */
	function call( as ) {
		if ( as !== name.value ) {
			const { name: was, ...rest } = state.value;
			state.value = { ...rest, ...nameIn( { name: as } ) };
			persist();
		}
	}

	/**
	 * Another's rabbithole, taken up as it stands: whoever digs with somebody is in the one they are in, the songs before
	 * they came and all (Justin, #connectome, 30 Dec 2026, 02:56Z: "Isn't the whole point to share the rabbithole,
	 * including the experience of digging it?"). It had been their own walk with the other's song on the end, joined to it
	 * by whoever the other had followed there. A hop they had already stays as they had it, with its time; a walk of their
	 * own that is no part of this one is kept, as one closed by a song played cold is.
	 *
	 * @param {Array} theirs The hops (along.js walkFrom). @param {number} stand Which of them it stands on.
	 * @param {?string} [theirsIs] What it is called, where they say.
	 */
	function takeUp( theirs, stand, theirsIs = null ) {
		const was = state.value.current, list = hopsOf( theirs );
		if ( ! list[ stand ] ) {
			return;
		}
		const same = ( a, b ) => !! a && a.cid === b.cid && a.why === b.why && ( a.via && a.via.name ) === ( b.via && b.via.name );
		// (the last of theirs, or the one before it: the other may have put a song in the place of the last, `drop`)
		const another = was.length > 0 && ! was.slice( -2 ).some( ( w ) => list.some( ( h ) => h.cid === w.cid ) );
		const as = theirsIs || ( another ? null : name.value );
		// a song of it they sent away is kept from being handed out here too
		const gone = another ? [] : was.filter( ( w ) => ! list.some( ( h ) => h.cid === w.cid ) );
		if ( was.length !== list.length || ! list.every( ( h, i ) => same( was[ i ], h ) ) ) {
			state.value = {
				current: list.map( ( h, i ) => ( same( was[ i ], h ) ? was[ i ] : h ) ),
				past: another ? state.value.past.concat( [ { hops: was, closedAt: Date.now(), ...nameIn( state.value ) } ] ).slice( -PAST_CAP ) :
					gone.length ? setAside( state.value.past, gone, Date.now() ) : state.value.past,
				...nameIn( { name: as } ),
			};
			persist();
		}
		call( as );
		at.value = stand;
		if ( another || ! was.length ) {
			useLayoutStore().startTraversing();
		}
	}

	/** The hop a song put in the place of the one on now comes after (drop): null where that one began the walk. */
	function before( cid ) {
		const on = state.value.current[ at.value ];
		return ( on && on.cid === cid ? state.value.current[ at.value - 1 ] : on ) || null;
	}

	/** The song on now, off the walk, for another to stand in its place (without). */
	function drop( cid, song = null ) {
		if ( ! cid ) {
			return;
		}
		pending.delete( cid );
		const next = without( state.value, at.value, { cid, song }, Date.now() );
		const gone = next.current !== state.value.current;
		state.value = next;
		if ( gone ) {
			at.value = next.current.length - 1;
		}
		persist();
	}

	/** What was said of a recording not yet on (mark): who is followed to it and why, or a step; null if nothing. */
	function markOf( cid ) {
		return pending.get( cid ) || null;
	}

	/**
	 * Close the walk of now, whatever there is of it, and keep it in
	 * `past`: a rabbithole walked out is not lost (the Oracle's training
	 * data). The drawer's "start a new rabbithole" asks for this.
	 */
	function close() {
		const current = state.value.current;
		if ( ! current.length ) {
			return;
		}
		state.value = {
			current: [],
			past: state.value.past.concat( [ { hops: current, closedAt: Date.now(), ...nameIn( state.value ) } ] ).slice( -PAST_CAP ),
		};
		at.value = -1;
		persist();
		useLayoutStore().startTraversing();
	}

	function clear() {
		pending.clear();
		state.value = { current: [], past: [] };
		at.value = -1;
		persist();
	}

	// The recording that is on now joins the walk once it plays, with the via
	// marked for it if there was one. The first recording of a visit is where
	// you came in: it has no via. Loading isn't hearing (Justin, 15 Nov 2026:
	// "32 hops ... I certainly haven't let it play for 32 tracks"): every visit
	// loads a song, and it counted whether or not a note of it played.
	watch( () => heard( player.song && player.song._trackCid, player.playing,
		player.model && player.model.state ? player.model.state.sounding : null ), ( cid ) => {
		if ( ! cid ) {
			return;
		}
		const marked = pending.get( cid ) || null;
		pending.delete( cid );
		// A step along the walk: where you are changes, what you have
		// walked does not.
		if ( marked && typeof marked.step === 'number' ) {
			const hop = state.value.current[ marked.step ];
			if ( hop && hop.cid === cid ) {
				at.value = marked.step;
				return;
			}
		}
		// Somewhere new from the middle: the walk ends where you stand, and
		// what came after it is kept as a walk of its own.
		const base = trimmed( state.value, at.value, Date.now() );
		const next = advanced( base, {
			cid,
			song: ( songs.current && songs.current.title ) || null,
			via: marked && marked.name ? { name: marked.name, instrument: marked.instrument || null } : null,
			why: marked && typeof marked.why === 'string' && marked.why ? marked.why : null,
			at: Date.now(),
		} );
		if ( next.current !== state.value.current || next.past !== state.value.past ) {
			// (the first song in a tab is one too: the walk it found was kept in `past` as the tab opened)
			const fresh = next.past !== base.past || ! base.current.length;
			state.value = next;
			persist();
			// A new rabbithole travels with the track: the one thing that
			// has just become true is that you are listening rather than
			// reading (Justin, 15 Nov 2026, item 32).
			if ( fresh ) {
				useLayoutStore().startTraversing();
			}
		}
		// A song reached any other way is the end of the walk, whether it
		// was added or was already the last hop (a replay).
		at.value = state.value.current.length - 1;
	}, { immediate: true } );

	return { hops, name, call, past, cut, at, mark, forget, markOf, takeUp, before, drop, close, clear };
} );
