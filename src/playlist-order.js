/**
 * A playlist, from ?tracks=<name>|<name>|…: what plays first and what follows.
 *
 * Justin, #general, 11 Dec 2026, of delivery-kid's front end: "be able to
 * use that interface to populate a rabbit hole playlist." Somebody picks
 * songs there, and the link it makes brings them here, in the order they
 * were picked. The first plays and the rest line up after it in Webamp's
 * playlist, as a record's do (record-order.js).
 *
 * The app writes ?track= as it goes. While the address still carries the
 * list, a reload picks it up at the song that was playing. Once the pane
 * has gone to a graph, the address is the graph's and names only the track
 * (shell.js, shellAddress), so a reload plays that song alone: what a
 * record link does there too.
 *
 * A name is what ?track= takes: a CID, or a readable alias, which is a wiki
 * page's title ("Reuben's Train (Immutable Strings, Funkhaus 2024)"). So the
 * names are parted by |, the one mark a title can never hold, as the wiki's
 * own API parts a list of titles. The address is the playlist: it can be
 * bookmarked, or sent to someone.
 */

/** More than this in one address is somebody's mistake, or somebody's mischief. */
import { sameCid } from './cid.js';

export const PLAYLIST_MOST = 200;

/**
 * The playlist's songs in order, starting at `from` if the list holds it.
 *
 * `from` named and not on the list means the listener has since gone
 * somewhere else: the address still carries the list they came with, but
 * the song they are on is not one of its songs, and a reload must not jump
 * back to the top of a list they left. Then there is no playlist to play,
 * and the song the address names plays alone.
 *
 * @param {?string} tracks The ?tracks= value: names, parted by |.
 * @param {?string} from The ?track= value, if the address has one.
 * @return {string[]} Each name once, in the order given. Empty for no playlist.
 */
export function playlistFrom( tracks, from = null ) {
	const names = [];
	for ( const part of String( tracks || '' ).split( '|' ) ) {
		const name = part.trim();
		if ( name && ! names.includes( name ) && names.length < PLAYLIST_MOST ) {
			names.push( name );
		}
	}
	if ( ! from ) {
		return names;
	}
	// The address says a CID short (cid.js), and a link made elsewhere says it whole: either is the same song.
	const start = names.findIndex( ( name ) => sameCid( name, from ) );
	return start < 0 ? [] : names.slice( start );
}
