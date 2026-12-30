/**
 * Whether a newer Rabbithole is out than the one this page is (fresh.js says why, and what is done about it).
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { freshLine } from '../fresh.js';
import { useLayoutStore } from './layout.js';
import { usePlayerStore } from './player.js';

export const useFreshStore = defineStore( 'fresh', () => {
	const layout = useLayoutStore();
	const player = usePlayerStore();
	/** A newer one is out, and this page is still the old one. */
	const stale = ref( false );
	/** The new one is on its way. */
	const going = ref( false );
	let line = null;

	/** Has the listener begun anything? A song on, the editor open, words half typed, a press in the graph. A song still on
	 *  its way is not: a link that plays asks for it again as the page is loaded again. */
	function busy() {
		const at = document.activeElement;
		return player.playing || layout.editorOpen || !! ( at && /^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test( at.tagName ) );
	}

	/** Begin: App.vue's, once. */
	function start() {
		line = line || freshLine( { busy, onStale: () => {
			stale.value = true;
		} } );
	}
	function renew() {
		if ( line && ! going.value ) {
			going.value = true;
			line.renew();
		}
	}

	return { stale, going, start, renew };
} );
