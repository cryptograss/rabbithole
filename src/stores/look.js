/**
 * Somebody else's rabbithole, looked at as they dig it (DigView.vue): the songs it came by and who was followed from each
 * to the next, where they are in it, and what is ahead, moving as they move.
 *
 * Justin, #connectome, 30 Dec 2026, 02:56Z: "Why only see what's next? Isn't the whole point to share the rabbithole,
 * including the experience of digging it?" Looking plays nothing here, and moves nothing there: the same line as digging
 * along (stores/together.js follow), only heard, and said to be a look, so they are not told somebody has come along.
 */
import { defineStore } from 'pinia';
import { computed, ref, shallowRef, watch } from 'vue';
import { useHereStore } from './here.js';
import { useSongStore } from './song.js';
import { relayBase } from './together.js';
import { link } from '../together-link.js';
import { heardAlong } from '../along.js';
import { digsOn } from '../here.js';
import { searchFiles } from '../wiki/search.js';

export const useLookStore = defineStore( 'look', () => {
	const here = useHereStore();
	const songs = useSongStore();
	/** The dig looked at: { id, key, name }, its listeners' own being by `key`; null for none. */
	const at = ref( null );
	/** The last heard of it (along.js heardAlong), kept once it is over. */
	const heard = shallowRef( null );
	/** Is it over: whoever's it was has shut it? */
	const over = ref( false );
	const files = shallowRef( null );
	let line = null;

	const known = computed( () => ( { ...files.value, charted: songs.charted } ) );
	/** Its line in the list of digs, as it is now; null where it is no longer there. */
	const row = computed( () => ( at.value && files.value ? digsOn( here.said, known.value ).rows.find( ( r ) => r.id === at.value.id ) || null : null ) );

	function listen() {
		const { key } = at.value;
		if ( line ) {
			line.close();
		}
		over.value = false;
		line = link( relayBase() + '/along/' + key + '/events?look=1', { onSaying: ( data ) => hear( key, data ).catch( ( err ) => console.warn( 'Could not read that rabbithole:', err ) ) } );
	}
	async function hear( key, data ) {
		const said = JSON.parse( data );
		[ files.value ] = await Promise.all( [ searchFiles(), songs.chartedList() ] );
		if ( ! at.value || at.value.key !== key ) {
			return;
		}
		const s = heardAlong( said, known.value );
		if ( s && s.gone ) {
			over.value = true;
			line.close();
			here.look();                                                    // a shared one may go on by another's hand (below)
		} else if ( s && s.rabbithole ) {
			heard.value = s;                                                // one on a song none of our files know stands as it was
		}
	}
	// A shared rabbithole goes by whoever picked last, and one of them may go: heard from whoever it goes by now.
	watch( () => row.value && row.value.key, ( key ) => {
		if ( at.value && key && key !== at.value.key ) {
			at.value = { ...at.value, key };
			listen();
		}
	} );

	/** Look at one of the digs (here.js digsOn). */
	function open( r ) {
		at.value = { id: r.id, key: r.key, name: r.by };
		heard.value = null;
		listen();
	}
	/**
	 * A dig by its id, as a graph has it of a listener whose name was pressed (WikiPane.vue): its whole rabbithole, where
	 * it can be heard; where it can't, or is over, the list of those there are. Justin, #connectome, 31 Dec 2026, 20:11Z:
	 * "if I click on an orbiting name, it seems to start an entirely new rabbithole there, rather than showing me the
	 * rabbithole of the dig-in-progress."
	 */
	function show( id ) {
		const d = here.said && here.said.digs.find( ( x ) => x.id === id );
		if ( d && d.along ) {
			open( { id, key: d.along, by: d.by } );
		} else {
			here.listed = true;
		}
	}
	function close() {
		if ( line ) {
			line.close();
		}
		line = at.value = heard.value = null;
	}

	return { at, heard, over, row, open, show, close };
} );
