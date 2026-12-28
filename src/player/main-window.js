/**
 * Webamp's main window is always there: nothing inside Webamp can take it away.
 *
 * It is the page's only player, and Webamp has no way back from closing it. Justin, #rabbithole, 28 Dec 2026,
 * 11:54Z: "it's possible to close webamp with the 'x' and then the app is in an unusuable state." Four things
 * closed it: the x, Exit in its menu, "Main Window" in the same menu, and Alt+W. Every one of them is an action in
 * Webamp's store, so they are met there: none goes through, and each is an ask to put the player away.
 *
 * @param {Function} putAway What to do instead (WebampDock.vue).
 * @return {Function} Redux middleware, for Webamp's `__customMiddlewares`.
 */
export function mainWindowStays( putAway ) {
	return () => ( next ) => ( action ) => {
		if ( action.type === 'CLOSE_REQUESTED' ) {
			action.cancel();                              // Webamp's own way to say no: it neither stops nor closes
			putAway();
			return action;
		}
		if ( ( action.type === 'TOGGLE_WINDOW' || action.type === 'CLOSE_WINDOW' ) && action.windowId === 'main' ) {
			putAway();
			return action;
		}
		return next( action );
	};
}
