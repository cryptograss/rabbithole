/**
 * A shared rabbithole's line to its relay: the room's sayings as they come (Server-Sent Events), and the line opened
 * again whenever it falls.
 *
 * EventSource tries again by itself after a network error, but never after an answer that isn't a 200 event stream:
 * a 502 from the proxy while the relay restarts closes it for good (magent, #connectome, 17 Dec 2026, 02:06Z, seen in
 * Chromium and Firefox). So a line closed that way is opened again here: at once when the browser comes back online
 * or the page is shown again, else after a wait that doubles from a second to half a minute, and is a second again
 * once a line holds. It waits on a clock because nothing else says the relay is back. That is the shared rabbithole's
 * one clock, and it is kept out of the stores, which wait for state (tests/shell/product.test.js).
 */

/**
 * Open a line to url. onOpen: the line holds (each time it comes back too). onSaying(data): an event's data.
 * onDown: the line fell, for now. Returns { close() }.
 */
export function link( url, { onOpen = () => {}, onSaying = () => {}, onDown = () => {} } = {},
	{ Source = globalThis.EventSource, win = globalThis.window, clock = globalThis, first = 1000, most = 30000 } = {} ) {
	let es = null, alarm = null, wait = first, shut = false;

	function open() {
		alarm = null;
		if ( shut ) {
			return;
		}
		const mine = new Source( url );
		es = mine;
		mine.onopen = () => {
			wait = first;
			onOpen();
		};
		mine.onmessage = ( e ) => onSaying( e.data );
		mine.onerror = () => {
			onDown();
			if ( mine.readyState === Source.CLOSED ) {
				fell();                                                // CONNECTING: the browser is trying again itself
			}
		};
	}

	function drop() {
		if ( es ) {
			es.onopen = es.onmessage = es.onerror = null;
			es.close();
			es = null;
		}
	}

	function fell() {
		drop();
		if ( shut || alarm ) {
			return;
		}
		alarm = clock.setTimeout( open, wait );
		wait = Math.min( most, wait * 2 );
	}

	// Back online, or the page shown again: a fallen line tries at once, not at the end of its wait.
	function now() {
		if ( shut || es || ( win && win.document && win.document.hidden ) ) {
			return;
		}
		if ( alarm ) {
			clock.clearTimeout( alarm );
		}
		open();
	}

	if ( win && win.addEventListener ) {
		win.addEventListener( 'online', now );
		if ( win.document ) {
			win.document.addEventListener( 'visibilitychange', now );
		}
	}
	open();

	return {
		close() {
			shut = true;
			if ( alarm ) {
				clock.clearTimeout( alarm );
				alarm = null;
			}
			drop();
			if ( win && win.removeEventListener ) {
				win.removeEventListener( 'online', now );
				if ( win.document ) {
					win.document.removeEventListener( 'visibilitychange', now );
				}
			}
		},
	};
}
