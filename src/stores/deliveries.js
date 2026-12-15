/**
 * The deliveries: delivery-kid's catalog, for the pane.
 *
 * The catalog is PickiPedia's Release pages, read from the reader's own
 * browser (deliveries/wiki.js); what was read last time is shown first, so
 * the feed is there before the wiki answers. The bacon graph says which
 * videos it holds as nights, and how many pickers each has (video.js).
 */

import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';

import { shown, SHELVES } from '../deliveries/catalog.js';
import { MAGENTA } from '../deliveries/config.js';
import { keepCatalog, keptCatalog, loadCatalog } from '../deliveries/wiki.js';
import { baconGraph } from '../wiki/archive.js';
import { nightsIn } from '../wiki/video.js';
import { useLayoutStore } from './layout.js';
import { usePaneStore } from './pane.js';
import { usePlayerStore } from './player.js';

export const useDeliveriesStore = defineStore( 'deliveries', () => {
	const catalog = shallowRef( null );
	const failed = ref( null );
	const fresh = ref( false );
	const shelf = ref( 'all' );
	const q = ref( '' );
	/** {cid: how many pickers}: the videos the bacon graph holds as nights. */
	const nights = shallowRef( {} );

	let asked = null;

	/** The catalog: what was kept at once, then the wiki's own. Asked once per visit; `again` asks afresh. */
	function load( { again = false } = {} ) {
		if ( asked && ! again ) {
			return asked;
		}
		if ( ! catalog.value ) {
			catalog.value = keptCatalog();
		}
		failed.value = null;
		baconGraph().then( ( graph ) => {
			nights.value = nightsIn( graph );
		} );
		asked = loadCatalog().then( ( got ) => {
			catalog.value = got;
			fresh.value = true;
			keepCatalog( got );
		} ).catch( ( err ) => {
			console.warn( 'Could not read the deliveries:', err );
			failed.value = err.message || String( err );
			asked = null;
		} );
		return asked;
	}

	const items = computed( () => ( catalog.value ? shown( catalog.value.items, { shelf: shelf.value, q: q.value } ) : [] ) );
	const counts = computed( () => Object.fromEntries( SHELVES.map( ( s ) => [
		s.key, catalog.value ? catalog.value.items.filter( s.has ).length : 0,
	] ) ) );

	/** A release by its CID, or null until the catalog has it. */
	function byCid( cid ) {
		return ( catalog.value && catalog.value.byCid[ cid ] ) || null;
	}

	/*
	 * What was said of a release on Tidings, where it was shared there (magenta's /api/wiki/tiding/, open to
	 * any page): {cid: {tiding, score, comments, recent}}, or null for one asked about and not shared. A cid
	 * not here has not been answered yet. One answer for the release's own page and for the corner picture
	 * (Justin, #rabbithole, 15 Dec 2026, 19:34Z: "If you play a video from the DK front page or bacon graphs,
	 * it is easy to get to the tiding to see the comments?").
	 */
	const talks = ref( {} );
	const talkAsks = {};

	/** Ask magenta what was said of a release. Once per release; `again` asks afresh, as its own page does each time it opens. */
	function askTalk( cid, { again = false } = {} ) {
		if ( ! cid || ( talkAsks[ cid ] && ! again ) ) {
			return talkAsks[ cid ] || Promise.resolve();
		}
		const ask = talkAsks[ cid ] = fetch( MAGENTA + '/api/wiki/tiding/?' + new URLSearchParams( { title: 'Release:' + cid, recent: '12' } ) )
			.then( ( answer ) => ( answer.ok ? answer.json() : null ) )
			// magenta is down, or this browser may not ask it: the page stands without its talk.
			.catch( () => null )
			.then( ( said ) => {
				if ( talkAsks[ cid ] === ask ) {
					talks.value = { ...talks.value, [ cid ]: said && said.tiding ? said : null };
				}
			} );
		return ask;
	}

	/** The release whose page is to open at its talk, until the page has gone there (PaneRelease.vue). */
	const toTalk = ref( null );

	/*
	 * The reader goes to a release's page, or to the front of the deliveries, by their own hand. That is
	 * steering, so traverse mode lets go, as it does for any page they open (Justin, #connectome, 18 Nov
	 * 2026); unless it is the page of what is playing, which is coming back to the music.
	 *
	 * `talk`: to what was said of it there, not to its top.
	 */
	function open( cid, { talk = false } = {} ) {
		const layout = useLayoutStore();
		const song = usePlayerStore().song;
		if ( song && song._trackCid === cid ) {
			layout.resumeTraversing();
		} else {
			layout.stopTraversing();
		}
		toTalk.value = talk ? cid : null;
		usePaneStore().openRelease( cid );
	}

	function front( to = shelf.value ) {
		shelf.value = SHELVES.some( ( s ) => s.key === to ) ? to : 'all';
		useLayoutStore().stopTraversing();
		usePaneStore().openDeliveries( { shelf: shelf.value } );
	}

	/** Home: the front of everything, with no search standing (the chef, and the deliveries' own name). */
	function home() {
		q.value = '';
		front( 'all' );
	}

	return { catalog, failed, fresh, shelf, q, nights, items, counts, talks, toTalk, load, byCid, askTalk, open, front, home };
} );
