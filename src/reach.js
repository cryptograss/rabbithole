/**
 * Where the rabbithole reaches for its next song: records, shows, or both.
 *
 * Justin, #connectome, 23 Dec 2026, 01:05Z: "I'd also like a rocker,
 * "records / shows / both", that will direct track selection".
 *
 * Records are studio recordings, the ones with a chart in production; shows
 * are the green lines, live recordings anyone may host (wiki/live.js). Both
 * is what it did before there was a rocker, and is where it starts: a
 * picker's studio work first, then their shows (Justin, 7 Dec 2026, 22:01Z).
 *
 * It steers what the rabbithole picks by itself: a chase, a quest, where the
 * rabbit moves, and the floor under them. A song a person asks for by name
 * plays whatever it is.
 */

/**
 * The rocker, left to right: both between the two it takes in, and where it starts until it is pressed (Justin,
 * #connectome, 23 Dec 2026, 16:01Z: "It oughta be "both" by default (and let's put "both" in the middle)").
 */
export const REACHES = [ 'records', 'both', 'shows' ];

const KEY = 'rabbitholeReach';

/** Does this setting reach for studio recordings? Pure. */
export function reachesRecords( reach ) {
	return reach !== 'shows';
}

/** Does this setting reach for live ones? Pure. */
export function reachesShows( reach ) {
	return reach !== 'records';
}

/** The setting as this browser kept it. */
export function readReach() {
	try {
		const v = window.localStorage.getItem( KEY );
		return REACHES.includes( v ) ? v : 'both';
	} catch ( e ) {
		return 'both';
	}
}

export function writeReach( reach ) {
	try {
		window.localStorage.setItem( KEY, reach );
	} catch ( e ) {
		// Private mode, or storage full: the choice holds for this page.
	}
}
