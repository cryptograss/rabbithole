/**
 * The line to the relay about who is listening: this listener's song said while it plays, and everybody's heard back
 * (here.js; server/together.py, Here).
 *
 * It is asked again on a clock, since a listener is counted only for as long as they go on saying so: a browser that
 * was shut, or fell off its wifi, says nothing at all. Every BEAT while a song plays here; every LOOK while nothing
 * does and the page is looked at; every QUIET with one paused out of sight, which is still a dig (Justin, #connectome, 30
 * Dec 2026, 02:56Z: "Why don't we just list them as paused?"); and not at all while it is none of these. A relay that
 * isn't there is asked less and less often. The clock is kept out of the stores, which wait for state (tests/shell/product.test.js).
 */

const BEAT = 25000;
const LOOK = 45000;
/** Two of them, and some, within the ten minutes a paused one is kept (server/together.py, RESTS). */
const QUIET = 240000;
const MOST = 300000;
/** Answers missed in a row before the count is taken down: one may be the relay starting again. */
const MISSED = 2;

/**
 * @param {string} url
 * @param {Object} how
 * @param {Function} how.saying What this listener has on now, {by, cid, song, paused}, or null: nothing, or not to be counted.
 * @param {string} how.by This listener's name, for saying they have gone.
 * @param {Function} [how.rest] What is said once when what was on is on no longer: that, and where it rests.
 * @param {Function} how.onHeard Given the relay's answer.
 * @param {Function} how.onLost The relay has stopped answering.
 * @return {{tell: Function, close: Function}} tell(): what is on has changed, or somebody is looking: ask now.
 */
export function hereLine( url, { saying, by, rest: resting = () => ( { by, cid: null } ), onHeard, onLost = () => {} },
	{ win = globalThis.window, clock = globalThis, ask = ( ...a ) => globalThis.fetch( ...a ) } = {} ) {
	const doc = win.document;
	let alarm = null, asking = false, again = false, shut = false;
	let counted = false;                                                   // the relay has this listener down as on a song
	let missed = 0;

	function rest( ms ) {
		clock.clearTimeout( alarm );
		alarm = shut || ms === null ? null : clock.setTimeout( tell, ms );
	}

	async function tell() {
		if ( shut ) {
			return;
		}
		if ( asking ) {
			again = true;
			return;
		}
		const mine = saying();
		if ( ! mine && ! counted && doc.hidden ) {
			rest( null );                                                  // until the page is looked at (seen, below)
			return;
		}
		asking = true;
		again = false;
		const said = mine || ( counted ? resting() : null );
		try {
			const r = await ask( url, said ? { method: 'POST', body: JSON.stringify( said ) } : { cache: 'no-store' } );
			if ( ! r.ok ) {
				throw new Error( 'the relay answered ' + r.status );
			}
			const answer = await r.json();
			counted = !! mine;
			missed = 0;
			if ( ! shut ) {
				onHeard( answer );
			}
		} catch ( e ) {
			if ( ++missed === MISSED && ! shut ) {
				onLost();
			}
		}
		asking = false;
		if ( again && ! missed ) {
			tell();
		} else {
			rest( Math.min( MOST, ( ! mine || mine.paused ? ( mine && doc.hidden ? QUIET : LOOK ) : BEAT ) * 2 ** Math.max( 0, missed - 1 ) ) );
		}
	}

	function seen() {
		if ( ! doc.hidden ) {
			tell();
		}
	}

	/** The page is going: said by a beacon, which is sent though the page is gone. */
	function gone() {
		if ( counted && win.navigator && win.navigator.sendBeacon ) {
			win.navigator.sendBeacon( url, JSON.stringify( { by, cid: null } ) );
			counted = false;
		}
	}

	/**
	 * And once more, if the first was cut off. Shutting a tab, Firefox stops the first pagehide listener it finds running
	 * and lets the rest go on: with one, a tab shut after a click left its listener counted for another 75 seconds, five
	 * times in seven (Playwright's Firefox, 29 Dec 2026).
	 */
	const stillGone = () => gone();

	doc.addEventListener( 'visibilitychange', seen );
	win.addEventListener( 'online', tell );
	win.addEventListener( 'pagehide', gone );
	win.addEventListener( 'pagehide', stillGone );
	win.addEventListener( 'pageshow', back );
	/** Back to a page the browser kept, with its song still on. */
	function back( e ) {
		if ( e.persisted ) {
			tell();
		}
	}
	tell();

	return {
		tell,
		close() {
			gone();
			shut = true;
			rest( null );
			doc.removeEventListener( 'visibilitychange', seen );
			win.removeEventListener( 'online', tell );
			win.removeEventListener( 'pagehide', gone );
			win.removeEventListener( 'pagehide', stillGone );
			win.removeEventListener( 'pageshow', back );
		},
	};
}
