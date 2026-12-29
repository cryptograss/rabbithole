/**
 * Who is listening, everywhere, and to what (here.js says what for; Justin, #connectome, 29 Dec 2026, 01:12Z:
 * "multiplayer-by-default").
 *
 * Everybody with a song playing is counted, by its song and by nothing else: no name goes to the relay but a random
 * one of this tab's own, which it tells nobody. Whoever would rather not be says so in the panel (WhosListening.vue),
 * and nothing is said of them from then on; this browser keeps that.
 */
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { usePlayerStore } from './player.js';
import { relayBase } from './together.js';
import { nameOf } from '../together.js';
import { hereSaid } from '../here.js';
import { hereLine } from '../here-line.js';

const ALONE = 'rabbithole-not-counted';

function kept() {
	try {
		return window.localStorage.getItem( ALONE ) !== '1';
	} catch ( e ) {
		return true;
	}
}

export const useHereStore = defineStore( 'here', () => {
	const player = usePlayerStore();
	const by = nameOf( 16 );
	const said = ref( null );
	/** Is this listener to be counted, and their song shown? */
	const counted = ref( kept() );
	/** What this listener is heard to have on; a song the browser is keeping quiet until a press is not on yet. */
	const mine = computed( () => {
		const song = player.song;
		return counted.value && player.playing && ! player.held && song && song._trackCid ?
			{ by, cid: song._trackCid, song: song.title || null } : null;
	} );
	/** How many are listening; null where the relay has not said. */
	const listening = computed( () => ( said.value ? said.value.listening : null ) );

	let line = null;
	/** Begin: App.vue's, once. */
	function start() {
		line = line || hereLine( relayBase() + '/here', {
			by,
			saying: () => mine.value,
			onHeard: ( answer ) => {
				said.value = hereSaid( answer );
			},
			onLost: () => {
				said.value = null;
			},
		} );
	}
	/** Ask now: what is on has changed, or somebody is looking. */
	function look() {
		if ( line ) {
			line.tell();
		}
	}
	watch( () => mine.value && mine.value.cid, look );

	function count( yes ) {
		counted.value = !! yes;
		try {
			if ( yes ) {
				window.localStorage.removeItem( ALONE );
			} else {
				window.localStorage.setItem( ALONE, '1' );
			}
		} catch ( e ) {
			// a browser that keeps nothing: for this visit, then
		}
	}

	return { said, listening, counted, mine, start, look, count };
} );
