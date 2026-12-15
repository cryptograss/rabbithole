/**
 * The corner picture, moved by hand (VideoStage.vue).
 *
 * A small picture floating over the pane looks like a thing to pick up and
 * put somewhere else, and it was not one (Justin, #rabbithole, 15 Dec 2026,
 * 22:29Z: "it looks like I'd be able to drag it, but I can't"). It is now.
 * Where it is put is kept as how far it stands from its own corner, so the
 * corner is still where a new visit finds it.
 */

/** A press that moves less than this is a press, not a drag. */
export const SLOP = 5;

/**
 * Where a move leaves the picture: as far from its corner as asked, held so
 * that all of it stays inside what it floats over. Pure.
 *
 * @param {Object} how
 * @param {{left:number, top:number, right:number, bottom:number}} how.box The picture now, with `from` in it.
 * @param {{left:number, top:number, right:number, bottom:number}} how.within What it must stay inside.
 * @param {{x:number, y:number}} how.from How far from its corner it stands now.
 * @param {{x:number, y:number}} [how.by] How far the hand has moved it.
 * @return {{x:number, y:number}} How far from its corner it stands after.
 */
export function moved( { box, within, from, by = { x: 0, y: 0 } } ) {
	const hold = ( want, low, high ) => Math.round( Math.max( low, Math.min( high, want ) ) );
	return {
		// A picture wider than its room keeps its near edge in sight (low wins).
		x: hold( from.x + by.x, within.left - ( box.left - from.x ), within.right - ( box.right - from.x ) ),
		y: hold( from.y + by.y, within.top - ( box.top - from.y ), within.bottom - ( box.bottom - from.y ) ),
	};
}
