/**
 * A key typed into a field is the field's, and nobody else's.
 *
 * Webamp listens for its keys on the document (L opens a file, X plays, C
 * pauses, V stops, B and Z change the track), and so does the timeline
 * editor (src/editor/keyboard-shortcuts.js). Each lets a key go by when it
 * was typed into a field -- by asking what the event's target is. The pane
 * is a shadow root, and outside one an event's target is the root's host,
 * not the field: so every letter typed into a field in the pane was taken
 * for a key of theirs as well. Justin, #rabbithole, 15 Dec 2026, 22:29Z:
 * "if I type "l" into the search box, the upload dialogue pops up" (and
 * "bill" there went on to the next track, and opened it twice).
 *
 * So the pane keeps such keys to itself (WikiPane.vue): typed into a field,
 * a key is heard by the field and by what is around it in the pane, and
 * goes no further.
 */

/** Is this where typing goes: a field, a box of text, a list to choose from, a page being edited? */
export function isField( el ) {
	if ( ! el || ! el.tagName ) {
		return false;
	}
	const tag = el.tagName.toLowerCase();
	return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
}

/** The kinds of event a key makes. */
export const KEY_EVENTS = [ 'keydown', 'keypress', 'keyup' ];

/**
 * Keys typed into fields under `root` (a shadow root) go no further than it.
 *
 * @param {ShadowRoot|Element} root
 * @return {Function} Takes it back.
 */
export function keepTypingIn( root ) {
	const keep = ( e ) => {
		// Where it was really typed: outside a shadow root, e.target is only its host.
		if ( isField( e.composedPath()[ 0 ] ) ) {
			e.stopPropagation();
		}
	};
	KEY_EVENTS.forEach( ( type ) => root.addEventListener( type, keep ) );
	return () => KEY_EVENTS.forEach( ( type ) => root.removeEventListener( type, keep ) );
}
