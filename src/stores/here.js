/**
 * Who is listening, everywhere, and to what (here.js says what for; Justin, #connectome, 29 Dec 2026, 01:12Z:
 * "multiplayer-by-default").
 *
 * Everybody with a song playing is counted, by its song: what goes to the relay is a random name of this tab's own,
 * which it tells nobody. Whoever is counted can be dug along with (along.js): others hear where this rabbithole stands,
 * and cannot move it. (There was a box of its own for that: Justin, 16:38Z the same day, "I think "let others dig
 * along" doesn't even need to be an option, it's just how it is, no?") Two boxes in the panel (WhosListening.vue) say
 * the rest, and this browser keeps them (01:46Z: "let's definitely give people the option to show their names"):
 *
 *   counted   on until unticked. Off, nothing is said of this listener at all.
 *
 * What is said is the rabbithole whole: the way it came, where it stands, what is lined up; and paused, it is said still
 * (Justin, 30 Dec 2026, 02:56Z: "Why paused digs not listed? Why don't we just list them as paused?" and "Isn't the whole
 * point to share the rabbithole, including the experience of digging it?").
 *
 *   shows     off until ticked: their PickiPedia name, beside the song. It is kept as the name that was ticked, so
 *             another person signed in at this browser isn't shown on the first one's say.
 */
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { usePlayerStore } from './player.js';
import { useAccountStore } from './account.js';
import { useSignInStore } from './signin.js';
import { relayBase, useTogetherStore } from './together.js';
import { nameOf, standsAt } from '../together.js';
import { hereSaid } from '../here.js';
import { hereLine } from '../here-line.js';

const ALONE = 'rabbithole-not-counted';
const NAMED = 'rabbithole-shows-name';

function kept( what ) {
	try {
		return window.localStorage.getItem( what );
	} catch ( e ) {
		return null;
	}
}
function keep( what, value ) {
	try {
		if ( value === null ) {
			window.localStorage.removeItem( what );
		} else {
			window.localStorage.setItem( what, value );
		}
	} catch ( e ) {
		// a browser that keeps nothing: for this visit, then
	}
}

export const useHereStore = defineStore( 'here', () => {
	const player = usePlayerStore();
	const account = useAccountStore();
	const signin = useSignInStore();
	const together = useTogetherStore();
	let by = nameOf( 16 );
	let seq = 0;
	const said = ref( null );
	/** Is the list of digs open, under the headphones (WhosListening.vue)? */
	const listed = ref( false );
	/** Is this listener to be counted, and their song shown? */
	const counted = ref( kept( ALONE ) !== '1' );
	const ticked = ref( kept( NAMED ) );
	/** Is their name to be shown with it? */
	const shows = computed( () => !! account.name && ticked.value === account.name );
	/** What this listener is heard to have on; a song the browser is keeping quiet until a press is not on yet;
	 *  one still loading is. */
	const mine = computed( () => {
		const song = player.song;
		return counted.value && ( player.playing || player.coming ) && ! player.held && song && song._trackCid ?
			{ cid: song._trackCid, song: song.title || null } : null;
	} );
	/** Has a song been heard here since the page was opened? One that only stands ready, as on arriving, is no dig. */
	const began = ref( false );
	watch( () => player.playing && ! player.held, ( now ) => {
		began.value = began.value || !! now;
	}, { immediate: true, flush: 'sync' } );
	/** The song they have paused, or have come to the end of: still a dig, and listed so. */
	const rested = computed( () => {
		const song = player.song;
		return counted.value && began.value && ! player.playing && ! player.coming && song && song._trackCid ? { cid: song._trackCid, song: song.title || null } : null;
	} );
	/** How many are listening; null where the relay has not said. */
	const listening = computed( () => ( said.value ? said.value.listening : null ) );
	/** How many are digging along with this listener. */
	const along = computed( () => ( mine.value && said.value ? said.value.along : 0 ) );

	let word = null;                                                    // the last said of where this rabbithole stands
	/**
	 * Where this rabbithole stands, for whoever digs along; not while it is itself following somebody's.
	 *
	 * While a song is on its way there is nothing new to hear, so the last word is said over, its clock moved on. A song
	 * put on was said as paused at its top until it loaded, and everybody along was put out for playing it; one the
	 * rabbit came to was said as at its top on every beat, and they were thrown back to it (seen 29 Dec 2026).
	 */
	function stands() {
		if ( ! counted.value || together.along ) {
			word = null;
			return {};
		}
		if ( player.coming ) {
			return word ? { stands: { ...word, now: { ...word.now, t: Math.round( standsAt( word ) * 10 ) / 10 } } } : {};
		}
		const { now, queue, walk } = together.standing();
		word = now ? { seq: ++seq, now, queue, ...( walk ? { walk } : {} ) } : null;
		return word ? { stands: word } : {};
	}

	/** What the relay is told: the song on, or while the next is on its way, the one their word still stands in. */
	function saying() {
		const song = mine.value || rested.value;
		if ( ! song ) {
			return null;
		}
		const at = stands();
		const on = at.stands ? { cid: at.stands.now.cid, song: at.stands.now.song } : song;
		return { by, ...on, ...( mine.value ? {} : { paused: true } ), ...( shows.value ? { named: true } : {} ), ...( together.along ? { with: together.along.key } : together.room ? { in: together.room } : {} ), ...at };
	}

	/** Whoever wants what comes down the line (stores/talk.js). */
	const ears = [];
	const hearing = ( ear ) => ears.push( ear );
	/** Something to say to whoever hears this listener (server/together.py, hear_said): the relay's answer to it. */
	const speak = ( text ) => fetch( relayBase() + '/here/say', { method: 'POST', body: JSON.stringify( { by, text } ) } );

	let line = null;
	/** Begin: App.vue's, once. */
	function start() {
		line = line || hereLine( relayBase() + '/here', {
			by,
			saying,
			rest: () => ( { by, cid: null, ...stands() } ),
			onHeard: ( answer ) => {
				said.value = hereSaid( answer );
			},
			onLost: () => {
				said.value = null;
			},
			onSaid: ( data ) => ears.forEach( ( ear ) => ear( data ) ),
		} );
	}
	/** Ask now: what is on has changed, or somebody is looking. */
	function look() {
		if ( line ) {
			line.tell();
		}
	}
	// Whatever is said of this listener, said again when it changes: the song, their boxes, and while it plays whatever
	// one digging along would have to do the same: a seek, a song that took a while to sound, what comes next.
	watch( () => ( mine.value || rested.value ? [ ( mine.value || rested.value ).cid, !! mine.value, shows.value, together.along && together.along.key, together.room,
		! together.along ? [ together.jumps, !! player.coming, ( player.upNext || [] ).map( ( s ) => s._trackCid ), together.where ] : null ] : null ),
	( now, was ) => {
		if ( JSON.stringify( now ) !== JSON.stringify( was ) ) {
			look();
		}
	}, { flush: 'post' } );

	function count( yes ) {
		counted.value = !! yes;
		keep( ALONE, yes ? null : '1' );
	}

	/** Signing in to show it: ticked once they have (showName), and not if they think better of it. */
	let wants = false;
	/** Show this listener's name, or no longer. Signed in as nobody, the sign-in is asked for first. */
	function showName( yes ) {
		wants = !! yes && ! account.name;
		if ( wants ) {
			signin.open( 'name' );
			return;
		}
		ticked.value = yes ? account.name : null;
		keep( NAMED, ticked.value );
	}
	/*
	 * Their name off (unticked, or signed out), they are nobody again: gone from the relay, and back by another random
	 * name. By the same one they were still, to anybody who had looked, whoever had been read beside it, and could be
	 * followed as them.
	 */
	watch( shows, ( now ) => {
		if ( ! now && line ) {
			line.close();
			line = null;
			by = nameOf( 16 );
			word = null;
			start();
		}
	}, { flush: 'sync' } );
	watch( () => [ account.name, signin.asking ], ( [ name, asking ] ) => {
		if ( wants && name ) {
			showName( true );
		} else if ( ! asking ) {
			wants = false;
		}
	} );

	return { said, listed, listening, along, counted, shows, mine, start, look, count, showName, hearing, speak };
} );
