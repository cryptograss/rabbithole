/**
 * A show's menu: the full show, the rest of it from the song on now, and each of its songs, every one with now,
 * next and chase (components/ShowMenu.vue). Justin, #connectome, 17 Dec 2026, 04:50Z: "for full shows, wherever they
 * appear, let's have a dropdown menu. In it, you'll have "full show" at the top, and then all the tracks, and each
 * option (the full show or any song) having a "now, next, chase" menu", and for "ooo I like this show, keep playing
 * this show to the end": the rest of the show, next. Opened by a show's play on a bacon graph (wiki/queue.js
 * playWay) and by the show's name over the ensemble while a song of it plays (components/Ensemble.vue).
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { archiveItem, archiveName, archiveParts, tapeSongs, tracksOf } from '../wiki/archive.js';

export const useShowMenuStore = defineStore( 'showmenu', () => {
	/** The show being offered: { item, title, songs: [{ cid, title }], loading, failed } or null. */
	const menu = ref( null );
	/** What the last answer did, for the menu to say before it closes (a chase that found nothing). */
	const said = ref( '' );
	/** Which opening is the newest: an answer for an older one, or for a menu since closed, is dropped. */
	let opening = 0;

	/**
	 * Open a tape's menu. `name`: the tape (archive.org/<item>) or any song of it; `title`: what to call the show
	 * while archive.org is asked (its own title replaces it).
	 */
	async function open( name, { title = null } = {} ) {
		const { item } = archiveParts( name );
		if ( ! item ) {
			return false;
		}
		const asked = { item, title, songs: [], loading: true, failed: false };
		const mine = ++opening;
		menu.value = asked;
		said.value = '';
		try {
			const answer = await archiveItem( item );
			if ( mine !== opening || ! menu.value ) {
				return true;                                         // closed, or another show opened meanwhile
			}
			const songs = tapeSongs( tracksOf( answer ) ).map( ( t ) => ( { cid: archiveName( item, t.file ), title: t.title } ) );
			const own = answer && answer.metadata && answer.metadata.title;
			menu.value = { ...asked, title: ( Array.isArray( own ) ? own[ 0 ] : own ) || title, songs, loading: false };
		} catch ( err ) {
			console.warn( 'archive.org will not list this show:', item, err );
			if ( mine === opening && menu.value ) {
				menu.value = { ...asked, loading: false, failed: true };
			}
		}
		return true;
	}

	function close() {
		opening++;
		menu.value = null;
		said.value = '';
	}

	return { menu, said, open, close };
} );
