/*
 * Webamp, as the vendored UMD bundle left it on window.
 *
 * webamp 1.5.0 ships only `built/webamp.bundle.js`, a webpack UMD with no
 * "module" field, and jsDelivr's +esm transform of it served JavaScript that
 * did not parse: `import Webamp from 'webamp'` threw and the player sat on
 * "Loading player..." in production, silently (October 2026). So the bundle
 * lives in public/vendor/ and index.html loads it as a classic script, which
 * is what a UMD wrapper is for; this module is the one place the app reads
 * the global it leaves.
 *
 * It is 435 KB on the wire, and until 2 Jan 2027 nothing of the app ran before
 * it had come, a bacon graph with no song on included. Now it comes beside the
 * app, and the player waits for it.
 */

/** Webamp, for one whose script has run; throws where it isn't there. */
function webampHere() {
	if ( typeof window === 'undefined' || typeof window.Webamp !== 'function' ) {
		throw new Error(
			'window.Webamp is missing: vendor/webamp.bundle.js did not load. ' +
			'It has to be a plain <script> in <head>.'
		);
	}
	return window.Webamp;
}

/**
 * Webamp, once its script has run: now, where it has. index.html writes on the script's own tag whether it came, so one
 * that had failed before anybody waited is known to have, and this throws.
 *
 * @return {Promise<Function>}
 */
export default async function webampClass( doc = globalThis.document ) {
	const script = doc && doc.querySelector( 'script[src*="webamp.bundle"]' );
	if ( script && typeof window.Webamp !== 'function' && ! script.dataset.came ) {
		await new Promise( ( done ) => {
			script.addEventListener( 'load', done, { once: true } );
			script.addEventListener( 'error', done, { once: true } );
		} );
	}
	return webampHere();
}
