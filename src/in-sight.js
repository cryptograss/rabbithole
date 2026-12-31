/**
 * So long, and only while somebody can see: for words that stand over the graph a while and go (DigTalk.vue). What is said
 * to a page out of sight waits there until it is looked at, and stands its whole time from then.
 *
 * A clock because nothing else says that a line has been read; it is kept here, out of the components, which wait for
 * state (tests/shell/product.test.js).
 */
export function inSight( ms, done, { doc = globalThis.document, clock = globalThis } = {} ) {
	let alarm = null, wanted = false;

	function set() {
		clock.clearTimeout( alarm );
		alarm = wanted && ! doc.hidden ? clock.setTimeout( () => {
			wanted = false;
			done();
		}, ms ) : null;
	}
	doc.addEventListener( 'visibilitychange', set );

	return {
		/** From now, whole again; or not at all. */
		start( yes = true ) {
			wanted = yes;
			set();
		},
		close() {
			wanted = false;
			set();
			doc.removeEventListener( 'visibilitychange', set );
		},
	};
}
