/**
 * A show's menu: the full show, the rest of it from the song on now, and each of its songs, every one with now,
 * next and chase (components/ShowMenu.vue). Justin, #connectome, 17 Dec 2026, 04:50Z: "for full shows, wherever they
 * appear, let's have a dropdown menu. In it, you'll have "full show" at the top, and then all the tracks, and each
 * option (the full show or any song) having a "now, next, chase" menu", and for "ooo I like this show, keep playing
 * this show to the end": the rest of the show, next. Opened by a show's play on a bacon graph (wiki/queue.js
 * playWay), by the play of a show met anywhere on one (askOrPlay: Justin, #connectome, 30 Dec 2026, 16:24Z), and by the
 * show's name over the ensemble while a song of it plays (components/Ensemble.vue).
 *
 * A record's menu is the same one (Justin, #connectome, 29 Dec 2026, 03:59Z: "when you get to a record and click its
 * play button, rather than just playing right away, it makes more sense to show the track list with now/next/chase,
 * like we do for a show"): its tracks as the graph sent them, joined by the record where a show's are by the night.
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { archiveItem, archiveName, archiveParts, tapeSongs, tracksOf } from '../wiki/archive.js';
import { songPageOf } from '../wiki/api.js';

export const useShowMenuStore = defineStore( 'showmenu', () => {
	/** The show or the record being offered: { item, title, songs: [{ cid, title }], loading, failed } or null; `record` for a record, which has no item. */
	const menu = ref( null );
	/** What the last answer did, for the menu to say before it closes (a chase that found nothing). */
	const said = ref( '' );
	/** Which opening is the newest: an answer for an older one, or for a menu since closed, is dropped. */
	let opening = 0;

	/**
	 * Open a tape's menu. `name`: the tape (archive.org/<item>) or any song of it; `title`: what to call the show
	 * while archive.org is asked (its own title replaces it); `via`: who was followed to it, for the song played of it.
	 */
	async function open( name, { title = null, via = null } = {} ) {
		const { item } = archiveParts( name );
		if ( ! item ) {
			return false;
		}
		const asked = { item, title, via, songs: [], loading: true, failed: false };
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

	/**
	 * Open a record's menu. `songs`: its tracks in running order, [{ cid, title }]; `title`: whose and what the record
	 * is, as the graph says it. A track that came with no name is called what its song's page is.
	 */
	async function openRecord( { title = null, songs = [] } = {} ) {
		if ( ! songs.length ) {
			return false;
		}
		const mine = ++opening;
		menu.value = { record: true, item: null, title, songs: songs.map( ( t ) => ( { cid: t.cid, title: t.title || null } ) ), loading: false, failed: false };
		said.value = '';
		await Promise.all( songs.map( async ( t, i ) => {
			if ( t.title ) {
				return;
			}
			const page = await songPageOf( t.cid, null ).catch( () => null );
			if ( page && mine === opening && menu.value ) {
				menu.value.songs[ i ].title = page.replace( /^Song:/, '' ).replace( /_/g, ' ' );
			}
		} ) );
		return true;
	}

	function close() {
		opening++;
		menu.value = null;
		said.value = '';
	}

	return { menu, said, open, openRecord, close };
} );
