import { archiveParts, isArchiveTrack } from './wiki/archive.js';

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
 * @return {?string} The graph's address, or null with no track.
 */
export function baconAddress( cid, solo = null ) {
	if ( ! cid ) {
		return null;
	}
	if ( isArchiveTrack( cid ) ) {
		// A song of a tape on archive.org is no cut the graph holds; the graph has the tape, as the show it is of.
		return '?' + new URLSearchParams( { m: 'lma:' + archiveParts( cid ).item } );
	}
	return '?' + new URLSearchParams( solo ? { p: solo, playing: cid } : { cut: cid } );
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

/*
 * The rocker says why traverse mode stopped, and how to get back.
 *
 * Justin, by voice in #ramp, 11 Dec 2026, 22:08Z: "when you leave traverse
 * mode, it'd be nice if it showed you, like, why. And if you take an action
 * that switches you from a Pickipedia view to a Bacon graph view ... somehow
 * draw a little bit of attention to the rocker to show you that you can click
 * to there if you wanna keep traversing ... this might be a good way, without
 * needing a tool tip, to start to help the user intuit that they can use the
 * rocker to get back to, to following."
 *
 * How others do it, looked up at his ask. A maps app in navigation: pan the
 * map and it stops following, and the one control that follows again (Google's
 * "Re-center") is there for exactly as long as it is not following. A live
 * chat: scroll up and it stops, under a line that says why, "Chat paused due
 * to scroll", with the way back beside it. And Nielsen Norman's finding on
 * hints: one tied to what the reader just did is read, one pushed at them is
 * not, and motion that will not stop is resented. So here: the cue comes at
 * the reader's own act and at no other time; what it points at stays marked
 * for as long as it is true; it moves once; and its words name the act and
 * the press.
 */

/** What the pane holds when it is a page of the wiki's, or on the way to one. */
const PAGE_KINDS = [ 'article', 'loading', 'nopage', 'failed', 'search' ];

/**
 * Does what just happened want the reader's eye on the rocker, and on which
 * of its positions?
 *
 * Two things do. Traverse mode let go because the reader went somewhere
 * (`resume` holds what it was): the position that brings them back. And the
 * reader turned the pane from a page to a graph with traverse mode off, by
 * whatever way: the same position, or bacon graphs if it was set off by hand,
 * since a graph is what they are looking at. One act that is both is one cue.
 * The music moving the pane is neither, nor is a press on the rocker itself.
 * Pure.
 *
 * @param {Object} act
 * @param {boolean} act.stopped Traverse mode let go in this act (the layout store counts those: `letGo`).
 * @param {string} act.traverse The rocker, after it.
 * @param {?string} act.resume What traverse mode comes back on as, if it let go.
 * @param {?string} act.from What the pane held before: its view's kind.
 * @param {?string} act.to What it holds now.
 * @param {?string} [act.reason] What the act was, where the one who stopped traverse mode said (BECAUSE's names).
 * @return {?Object} { mode, stopped, why }, or null for no cue.
 */
export function rockerCue( { stopped = false, traverse, resume = null, from = null, to = null, reason = null } = {} ) {
	if ( traverse !== 'off' ) {
		return null;
	}
	const comesBackAs = TRAVERSE_MODES.includes( resume ) && resume !== 'off' ? resume : null;
	const letGo = stopped && !! comesBackAs;
	const toGraph = PAGE_KINDS.includes( from ) && to === 'graph';
	if ( ! letGo && ! toGraph ) {
		return null;
	}
	return { mode: comesBackAs || 'bacon', stopped: letGo, why: ( letGo && reason ) || ( toGraph ? 'graph' : null ) };
}

/** What the reader did, as the line begins. */
const BECAUSE = {
	page: 'You opened a page',
	graph: 'You opened a graph',
	moved: 'You moved the graph',
	back: 'You went back',
	search: 'You searched',
	front: 'You went to the Oracle\'s front page',
};

/**
 * The cue's words, either side of the position it points at, which is drawn
 * between them as the rocker draws it: "You opened a page, so the pane
 * stopped following the music. Press [bacon graphs] to follow it again."
 * Pure.
 *
 * @param {Object} cue From rockerCue().
 * @return {{before: string, after: string}}
 */
export function cueWords( cue ) {
	if ( cue.why === 'nopage' ) {
		// Pages, pressed on a graph that is about no page (the bare graph, a tape's): App.vue.
		return { before: 'This graph has no page of its own, so the pane stays here. ', after: ' starts when a song does.' };
	}
	if ( ! cue.stopped ) {
		return { before: 'You opened a graph. Press ', after: ' and the pane follows the music.' };
	}
	return { before: ( BECAUSE[ cue.why ] || 'You went your own way' ) + ', so the pane stopped following the music. Press ', after: ' to follow it again.' };
}
