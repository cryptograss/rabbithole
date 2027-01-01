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
import { useWalkStore } from './walk.js';
import { again, relayBase, useTogetherStore } from './together.js';
import { nameOf, standsAt } from '../together.js';
import { hereSaid } from '../here.js';
import { hereLine } from '../here-line.js';

const ALONE = 'rabbithole-not-counted';
const NAMED = 'rabbithole-shows-name';
const GOING = 'rabbithole-here-going';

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

/** Whoever was along is told this listener has gone after this long (server/together.py, BACK). */
const BACK = 20000;

/**
 * Who this tab was to the relay, where its page is loaded again: { by, seq, word }, word where its rabbithole stood with
 * somebody along with it, if they may be still. By another name, whoever was along was following nobody, and was put out.
 *
 * Kept only from when the page goes until it is back, and taken, so that a tab made from this one (Duplicate), which has
 * all this one had kept, is somebody else.
 */
function wasHere() {
	try {
		const was = JSON.parse( window.sessionStorage.getItem( GOING ) || 'null' );
		window.sessionStorage.removeItem( GOING );
		if ( ! again() || ! was || ! /^[a-z0-9]{16}$/.test( was.by ) || ! Number.isSafeInteger( was.seq ) ) {
			return null;
		}
		return { by: was.by, seq: was.seq, word: was.word && was.word.now && Date.now() - was.when < BACK ? was.word : null };
	} catch ( e ) {
		return null;
	}
}

export const useHereStore = defineStore( 'here', () => {
	const player = usePlayerStore();
	const account = useAccountStore();
	const signin = useSignInStore();
	const together = useTogetherStore();
	const walk = useWalkStore();
	const was = wasHere();
	let by = was ? was.by : nameOf( 16 );
	let seq = was ? was.seq : 0;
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
	watch( () => player.playing && ! player.coming && ! player.held, ( now ) => {
		began.value = began.value || !! now;
	}, { immediate: true, flush: 'sync' } );
	/** The song they have paused, or have come to the end of, or that the browser keeps quiet until a press: still a dig,
	 *  and listed so. */
	const rested = computed( () => {
		const song = player.song, still = player.held || ( ! player.playing && ! player.coming );
		return counted.value && began.value && still && song && song._trackCid ? { cid: song._trackCid, song: song.title || null } : null;
	} );
	/** How many are listening; null where the relay has not said. */
	const listening = computed( () => ( said.value ? said.value.listening : null ) );
	/** How many are digging along with this listener. */
	const along = computed( () => ( mine.value && said.value ? said.value.along : 0 ) );

	let word = ( was && was.word ) || null;                              // the last said of where this rabbithole stands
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
		if ( player.coming && ! ( player.held && began.value ) ) {
			return word ? { stands: { ...word, now: { ...word.now, t: Math.round( standsAt( word ) * 10 ) / 10 } } } : {};
		}
		const { now, queue, walk } = together.standing();
		word = now ? { seq: ++seq, now: { ...now, playing: now.playing && ! player.held }, queue, ...( walk ? { walk } : {} ) } : null;
		return word ? { stands: word } : {};
	}

	/** Is this listener's rabbithole their own to name, and without a name? The relay gives it one (stores/walk.js). */
	const unnamed = computed( () => walk.hops.length > 0 && ! walk.name && ! together.along && ( ! together.room || together.host ) );

	/** What the relay is told: the song on, or while the next is on its way, the one their word still stands in. */
	function saying() {
		const song = mine.value || rested.value;
		if ( ! song ) {
			return null;
		}
		const at = stands();
		const on = at.stands ? { cid: at.stands.now.cid, song: at.stands.now.song } : song;
		return { by, ...on, ...( mine.value ? {} : { paused: true } ), ...( shows.value ? { named: true } : {} ), ...( together.along ? { with: together.along.key } : together.room ? { in: together.room } : {} ),
			...( unnamed.value ? { unnamed: true } : {} ), ...at };
	}

	/** Whoever wants what comes down the line (stores/talk.js). */
	const ears = [];
	const hearing = ( ear ) => ears.push( ear );
	/** Something to say to whoever hears this listener (server/together.py, hear_said): the relay's answer to it. */
	const speak = ( text, more = {} ) => fetch( relayBase() + '/here/say', { method: 'POST', body: JSON.stringify( { by, text, ...more } ) } );
	/** Yes to whoever asked to dig together: this listener's room, to them alone (server/together.py, hear_yes). */
	const letIn = ( ask, room ) => fetch( relayBase() + '/here/yes', { method: 'POST', body: JSON.stringify( { by, ask, room } ) } );

	/** The page is going, and may be only being loaded again: what wasHere() is to find. */
	function going() {
		const { stands: at } = said.value && said.value.along ? stands() : {};
		try {
			window.sessionStorage.setItem( GOING, JSON.stringify( { by, seq, when: Date.now(), ...( at ? { word: at } : {} ) } ) );
		} catch ( e ) {
			// then this browser is somebody new when it is back
		}
	}
	/** Back to a page the browser had kept whole: it is who it was. */
	const back = () => wasHere();

	let line = null;
	/** Begin: App.vue's, once. */
	function start() {
		if ( ! line ) {
			window.addEventListener( 'pagehide', going );
			window.addEventListener( 'pageshow', back );
		}
		line = line || hereLine( relayBase() + '/here', {
			by,
			saying,
			rest: () => ( { by, cid: null, ...stands() } ),
			onHeard: ( answer ) => {
				said.value = hereSaid( answer );
				if ( said.value && said.value.call && unnamed.value ) {
					walk.call( said.value.call );
				}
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
	// Loaded again with somebody along: on from where it stood, and not a word till it is (they'd be told it had stopped).
	// In a shared rabbithole, it is the room that says where (stores/together.js).
	if ( word && ! together.room ) {
		const { walk, ...from } = word;                                                // (the way it came, this browser has)
		together.resume( from ).then( () => {
			began.value = true;
		} );
	}

	// Whatever is said of this listener, said again when it changes: the song, their boxes, and while it plays whatever
	// one digging along would have to do the same: a seek, a song that took a while to sound, what comes next.
	watch( () => ( mine.value || rested.value ? [ ( mine.value || rested.value ).cid, !! mine.value, shows.value, together.along && together.along.key, together.room,
		! together.along ? [ together.jumps, unnamed.value, !! player.coming, ( player.upNext || [] ).map( ( s ) => s._trackCid ), together.where ] : null ] : null ),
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

	return { said, listed, listening, along, counted, shows, mine, start, look, count, showName, hearing, speak, letIn };
} );
