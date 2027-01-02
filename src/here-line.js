/**
 * The line to the relay about who is listening: this listener's song said while it plays, and everybody's heard back
 * (here.js; server/together.py, Here).
 *
 * It is asked again on a clock, since a listener is counted only for as long as they go on saying so: a browser that
 * fell off its wifi says nothing at all. Every BEAT while a song plays here; every LOOK while nothing
 * does and the page is looked at; every QUIET with one paused out of sight, which is still a dig (Justin, #connectome, 30
 * Dec 2026, 02:56Z: "Why don't we just list them as paused?"); and not at all while it is none of these. A relay that
 * isn't there is asked less and less often.
 *
 * And from the first song said, a stream is held open beside it. What is said to this listener comes down it (talk.js),
 * and a word to look when somebody has come to their song or their dig; and it falls when the page is shut
 * and so says it is gone however it went. The goodbye below is sooner, and is lost now and then: a private window of
 * Firefox's, shut, was still listed ten minutes on (Justin, 30 Dec, 16:19Z: "I closed the tab like 10 minutes ago and
 * it's still showing"; here, one shut in four after Dig together was pressed). The clock is kept out of the stores, which wait for state (tests/shell/product.test.js).
 */

import { link } from './together-link.js';

const BEAT = 25000;
const LOOK = 45000;
/** Two of them, and some, within the time a paused one is kept (server/together.py, RESTS); a browser gives a page out of
 *  sight no more than one a minute. */
const QUIET = 60000;
const MOST = 300000;
/** Somebody has come (server/together.py, Here.come). */
const LOOK_NOW = '{"look":true}';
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
 * @param {Function} [how.onSaid] What came down the stream, as it was sent, but for a word to look, which is looked at here.
 * @return {{tell: Function, close: Function}} tell(): what is on has changed, or somebody is looking: ask now.
 */
export function hereLine( url, { saying, by, rest: resting = () => ( { by, cid: null } ), onHeard, onLost = () => {}, onSaid = () => {} },
	{ win = globalThis.window, clock = globalThis, ask = ( ...a ) => globalThis.fetch( ...a ), hold = globalThis.EventSource && link } = {} ) {
	const doc = win.document;
	let alarm = null, asking = false, again = false, shut = false;
	let counted = false;                                                   // the relay has this listener down as on a song
	let missed = 0;
	let held = null;                                                       // the stream that is there to fall
	let away = false;                                                      // the page has been left: nothing is said of it

	/** Held, or let go. Open again after a fall, all there is to say is said: the relay may be a new one. */
	function holding( yes ) {
		if ( yes && ! held && hold && ! shut ) {
			let fell = false;
			held = hold( url + '/' + by + '/events', { onDown: () => {
				fell = true;
			}, onOpen: () => {
				if ( fell ) {
					fell = false;
					tell();
				}
			}, onSaying: ( data ) => {
				if ( data === LOOK_NOW ) {
					tell();
				} else {
					onSaid( data );
				}
			} } );
		} else if ( ! yes && held ) {
			held.close();
			held = null;
		}
	}

	function rest( ms ) {
		clock.clearTimeout( alarm );
		alarm = shut || ms === null ? null : clock.setTimeout( tell, ms );
	}

	async function tell() {
		if ( shut || away ) {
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
			if ( said ) {
				holding( !! ( mine || said.stands ) && ! away );
			}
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

	/** The page is going: said by a beacon, which is sent though the page is gone. left: they are not to be counted any
	 *  more, and it isn't a page that may be back in a moment, loaded again (server/together.py, Here.leaves). */
	function gone( left ) {
		if ( counted && win.navigator && win.navigator.sendBeacon ) {
			win.navigator.sendBeacon( url, JSON.stringify( { by, cid: null, ...( left === true ? { left } : {} ) } ) );
			counted = false;
		}
		away = true;
		holding( false );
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
		away = false;
		if ( e.persisted ) {
			tell();
		}
	}
	tell();

	return {
		tell,
		close() {
			gone( true );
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
