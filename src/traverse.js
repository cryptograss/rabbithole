import { archiveParts, isArchiveTrack } from './wiki/archive.js';
import { isTalkTrack } from './wiki/talks.js';
import { isVideo, nightId, videoHeld } from './wiki/video.js';

/**
 * Traverse mode: where the information pane belongs, moment by moment.
 *
 * The rule is one sentence -- the pane shows the page this moment of the
 * music is about -- and it is a pure function of four things, so it is
 * written here rather than inside a watcher.
 *
 * Whoever is taking it is what the moment is about; when nobody is, the
 * track itself is, so the pane goes back to the song's own page (Justin's
 * item 18, #rabbithole, 15 Nov 2026: "If there's a section in the song
 * where nobody is soloing, but traverse mode is on, then go back to the
 * Song page"). A paused song is about nothing: whoever is reading keeps
 * reading, which is why loading a song does not carry the pane off before
 * a note has played.
 *
 * @param {Object} moment
 * @param {boolean} moment.trackChanged A different recording than last time.
 * @param {boolean} moment.playing The audio is running.
 * @param {?string} moment.solo Who is taking it now, if anybody.
 * @param {?string} moment.lastSolo Who was taking it a moment ago.
 * @return {'song'|'person'|null} The song's page, the soloist's, or stay put.
 */
export function traverseTo( { trackChanged = false, playing = false, solo = null, lastSolo = null } = {} ) {
	if ( trackChanged ) {
		return 'song';
	}
	if ( ! playing ) {
		return null;
	}
	if ( solo ) {
		return 'person';
	}
	// Nobody is taking it. Worth a move only if somebody just was: an
	// intro that nobody solos is already on the song's page, and moving
	// there again would push a second entry onto the history.
	return lastSolo ? 'song' : null;
}

/**
 * Has a new song started: a different recording than the one that stood,
 * and not the one this visit opened with?
 *
 * Justin, #connectome, 21 Nov 2026, 01:56Z: "When exploring, if I click the
 * rabbithole play button, it starts the track which is good, but it still
 * doesn't kick it into bacon graph traverse. It seems to me that any time a
 * new song starts, it needs to go back to bacon traverse mode. And if the
 * user wants to keep doing what they were doing, they can just click
 * "back", right?"
 *
 * So whatever brought the song -- a play button on a graph, the list, a
 * chase, a quest, the end of the one before -- traverse mode comes on and
 * the pane goes to it, in an entry of its own (stores/pane.js, bacon), and
 * Back is back to what the reader was looking at. The song a visit opens
 * with is not a start: the address named it, or it is the default, and the
 * pane opens where the address says (App.vue, openPaneForStart). Nor is
 * the same recording paused and played again, or loaded again. Pure.
 *
 * @param {Object} now
 * @param {?string} now.cid The recording that stands now.
 * @param {?string} now.oldCid The one that stood a moment ago.
 * @param {?string} now.booted The one this visit loaded for itself on arriving, if it loaded one.
 * @return {boolean}
 */
export function aSongStarts( { cid = null, oldCid = null, booted = null } = {} ) {
	return !! cid && cid !== oldCid && ( !! oldCid || cid !== booted );
}

/** Traverse mode's rocker, left to right (Justin, #connectome, 18 Nov 2026): bacon graphs, off, PickiPedia pages. */
export const TRAVERSE_MODES = [ 'bacon', 'off', 'pages' ];

/**
 * Where traverse mode's bacon graph goes: the song on now, in its own graph; or whoever is taking it, in the
 * middle of theirs, with the song beside them (pickipedia:blu/bacon-traverse reads both). Pure.
 *
 * @param {?string} cid The track on now.
 * @param {?string} solo Who is taking it, if anybody.
 * @param {Object} [how]
 * @param {boolean} [how.held] For a song of a tape: whether the graph draws the tape's night (the track's `_held`).
 * @param {?string} [how.night] For a song of a tape: the graph's name for its night (the track's `_night`), where
 *     it is another tape's: the graph's file leaves out a tape whose every line another tape of its night draws.
 * @return {?string} The graph's address, or null with no track.
 */
export function baconAddress( cid, solo = null, { held = true, night = null } = {} ) {
	if ( ! cid ) {
		return null;
	}
	if ( isArchiveTrack( cid ) ) {
		// A song of a tape on archive.org is no cut the graph holds; the graph has the tape, as the show it is of.
		// One it draws no night of (`held` false: one picker known on it) is a picker on it, in their own graph.
		if ( ! held ) {
			return solo ? '?' + new URLSearchParams( { p: solo } ) : null;
		}
		return '?' + new URLSearchParams( { m: night || 'lma:' + archiveParts( cid ).item } );
	}
	if ( isTalkTrack( cid ) ) {
		// A talk is no cut and no night: whoever it is about, in their own graph (the track's cards; tapeGraph).
		return solo ? '?' + new URLSearchParams( { p: solo } ) : null;
	}
	if ( isVideo( cid ) ) {
		// A video is no cut of a record: the graph has it as a night, where it has two pickers or more
		// (video.js). Somebody taking a solo in it is in their own graph; with nobody, and no night, no graph.
		if ( solo ) {
			return '?' + new URLSearchParams( { p: solo } );
		}
		return videoHeld( cid ) ? '?' + new URLSearchParams( { m: nightId( cid ) } ) : null;
	}
	return '?' + new URLSearchParams( solo ? { p: solo, playing: cid } : { cut: cid } );
}

/**
 * Where bacon graphs take the pane for a song of a tape the graph draws no night of: whoever is known on it, first
 * of its band, in the middle of their own graph. Such a tape names one picker, so it makes no line; it is found by
 * the search box all the same, and played (Justin, #connectome, 16 Dec 2026, 05:53Z, of Grahame Lesh and Friends'
 * Terrapin: "it doesn't show me a bacon graph (I presume because nobody known is on it - so why is it appearing?)").
 * Null for any other song, in any other mode, or with nobody known: the pages, as before. Pure.
 *
 * @param {string} kind The rocker's mode.
 * @param {?Object} song The track on now (loadArchiveTrack's).
 * @return {?{solo: string}} What pane.bacon is given.
 */
export function tapeGraph( kind, song ) {
	if ( kind !== 'bacon' || ! song || ! ( isArchiveTrack( song._trackCid ) || isTalkTrack( song._trackCid ) ) || song._held !== false ) {
		return null;
	}
	const names = Object.keys( song.ensemble || {} );
	return names.length ? { solo: names[ 0 ] } : null;
}

/**
 * Where traverse mode takes the pane for a video while nobody takes a solo in it. In bacon graphs, its graph: its
 * night, where the graph holds one; else the one it knows in it, first of its band, in the middle of their own; the
 * picture goes to the pane's corner (VideoStage.vue), where it can be dragged or sent back to its page. In pages, or
 * with nobody in it the graph could draw, its own page, the picture large, as before.
 *
 * Its own page was where it went in bacon graphs too (magent, 15 Dec 2026, when videos became tracks), until
 * Justin, #connectome, 16 Dec 2026, 03:53Z: "if you're listening to something that happens to have a video, and
 * you click 'bacon graph' on the traverse rocker, it's jarring that it takes you back to the video page." Pure but
 * for what video.js has been told of the graph's nights (noteVideo).
 *
 * @param {string} kind The rocker's mode: 'bacon', 'off' or 'pages'.
 * @param {string} cid The video's track.
 * @param {?Object} ensemble Who is in it, {name: [instruments]}, as the player has it.
 * @return {?{solo: ?string}} What pane.bacon is given, the soloist's seat for the one picker; null for its own page.
 */
export function videoGraph( kind, cid, ensemble ) {
	if ( kind !== 'bacon' || ! cid ) {
		return null;
	}
	if ( videoHeld( cid ) ) {
		return { solo: null };
	}
	const names = Object.keys( ensemble || {} );
	return names.length ? { solo: names[ 0 ] } : null;
}

/**
 * The kind of traverse mode that wrote an entry of the music's, bacon graphs or pages (`kind`, written by the
 * pane store): what Back onto it brings traverse mode back on as. Null for an entry that is not the music's, or
 * one written before entries said (the mode it was going to come back on as stands). Pure.
 *
 * @param {?Object} state The entry's state.
 * @return {?string}
 */
export function musicKind( state ) {
	const kind = state && state.music ? state.kind : null;
	return kind && kind !== 'off' && TRAVERSE_MODES.includes( kind ) ? kind : null;
}

/**
 * Is Back or Forward onto this entry of the history coming back to where
 * the music had the pane?
 *
 * Justin, #connectome, 20 Nov 2026: "If someone turns traverse off by
 * navigating, but then uses 'back' to get all the way back to where they
 * were when traverse was on, it needs to turn back on, whether they're
 * going all the way back to the song node, or if they departed traverse on
 * a picker."
 *
 * An entry written while traverse mode was on is the music's, and says so
 * (`music`, written by the pane store). Coming onto one with traverse mode
 * off because the reader went somewhere (`resume` holds what it was) is
 * coming back: it turns on again as it was, and the pane goes where the
 * music is now. Set off on the rocker, there is nothing to resume, and it
 * stays off; already on, Back is the reader steering, as it was. Pure.
 *
 * @param {?Object} state The entry's state.
 * @param {Object} now
 * @param {string} now.traverse Traverse mode now.
 * @param {?string} now.resume What it was before the reader went somewhere, if they did.
 * @param {boolean} now.standing Whether a song stands for the pane to travel with.
 * @return {boolean}
 */
export function comesBackToTheMusic( state, { traverse, resume, standing } ) {
	return !! ( state && state.music ) && traverse === 'off' && TRAVERSE_MODES.includes( resume ) && resume !== 'off' && !! standing;
}
