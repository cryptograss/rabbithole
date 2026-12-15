/**
 * Keeping a video's picture to the player's clock. Pure, so it is tested without a browser.
 *
 * The sound is Webamp's and so is the time (wiki/video.js); the picture is
 * a muted <video> that follows. Two clocks drift, and a stream stalls, so
 * the picture is corrected, by the least that will do: nothing while it is
 * within a twelfth of a second (nobody sees that), a touch faster or slower
 * while it is within a second (a muted picture at 7% off speed shows
 * nothing), and a jump only past that, which is a seek or a stall.
 */

/** Close enough that nothing is done. */
export const NEAR = 0.08;
/** Past this, the picture jumps. */
export const FAR = 1;
/** How much faster or slower the picture runs to catch the clock. */
export const NUDGE = 0.07;

/**
 * @param {Object} now
 * @param {number} now.clock The player's time, seconds.
 * @param {number} now.picture The video element's time, seconds.
 * @param {boolean} now.playing
 * @param {boolean} [now.seeking] The element is already on its way somewhere.
 * @return {{seek: ?number, rate: number}} Where to jump to, if anywhere, and the speed to run at.
 */
export function follow( { clock, picture, playing, seeking = false } ) {
	const ahead = picture - clock;
	const off = Math.abs( ahead );
	if ( ! playing ) {
		// Standing still, the frame shown is the frame of that moment: scrubbing a paused video shows where you are.
		return { seek: off > 0.04 && ! seeking ? Math.max( 0, clock ) : null, rate: 1 };
	}
	if ( off > FAR ) {
		return { seek: seeking ? null : Math.max( 0, clock ), rate: 1 };
	}
	if ( off > NEAR ) {
		return { seek: null, rate: ahead > 0 ? 1 - NUDGE : 1 + NUDGE };
	}
	return { seek: null, rate: 1 };
}

/**
 * How this browser plays an HLS stream: 'hls.js' where it has classic MediaSource, else 'native' where it
 * plays HLS itself (an iPhone, which has ManagedMediaSource instead and showed black through hls.js:
 * Skyler's iPhone 17, 8 Nov 2026; delivery-kid's own player has the same rule), else 'direct'.
 *
 * @param {Object} win window, or what stands for it.
 * @param {Function} canPlay ( type ) => boolean
 * @return {string}
 */
export function hlsPath( win, canPlay ) {
	if ( win.Hls && 'MediaSource' in win && win.Hls.isSupported() ) {
		return 'hls.js';
	}
	return canPlay( 'application/vnd.apple.mpegurl' ) ? 'native' : 'direct';
}

/** m:ss, or h:mm:ss. */
export function clockFace( seconds ) {
	const s = Math.max( 0, Math.floor( Number( seconds ) || 0 ) );
	const m = Math.floor( s / 60 ) % 60;
	const h = Math.floor( s / 3600 );
	const two = ( n ) => String( n ).padStart( 2, '0' );
	return h ? `${ h }:${ two( m ) }:${ two( s % 60 ) }` : `${ m }:${ two( s % 60 ) }`;
}
