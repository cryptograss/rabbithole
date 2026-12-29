/**
 * What this listener has said of the tracks they hear (ratings.js), and what it is worth when the rabbithole picks.
 *
 * A tap counts at once, and is kept in this browser until it is on the wiki: two seconds after the last tap, all of
 * them in one edit, onto the page as it stands then. Signed out it stays in the browser, and goes to the wiki the
 * next time they are signed in here; so does one the wiki would not take, or that the tab closed on.
 */

import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';

import { archiveName } from '../wiki/archive.js';
import { afterTaps, fetchRatings, putRatings } from '../wiki/ratings.js';
import { DIALS, MOST, WHOLE_TAPE, byTape, disliked, onTapes, readRatings, rateable, ratingsPath, saidOf, tapeOf, tapeWeights, trackWeight, weightedOrder, writeRatings } from '../ratings.js';
import { loginHref } from '../wiki/urls.js';
import { useAccountStore } from './account.js';

const KEY = 'rabbithole-ratings-unsaved';
/** How long after the last tap the page is written: both dials, and a change of mind, are one edit. The dials say "saving…" all that while. */
export const SAVE_AFTER = 2000;

/** What this browser holds that the wiki does not yet: { [track or tape]: {sound, awesome, title, by, who} }. */
function readUnsaved() {
	try {
		const kept = JSON.parse( window.localStorage.getItem( KEY ) || '{}' );
		return kept && typeof kept === 'object' && ! Array.isArray( kept ) ? onTapes( kept ) : {};
	} catch ( err ) {
		return {};
	}
}

function writeUnsaved( rows ) {
	try {
		window.localStorage.setItem( KEY, JSON.stringify( rows ) );
	} catch ( err ) {
		// No storage: they last as long as the tab does.
	}
}

export const useRatingsStore = defineStore( 'ratings', () => {
	const account = useAccountStore();

	/** The wiki's page of them, as last read or written. */
	const page = ref( {} );
	const unsaved = ref( readUnsaved() );
	/**
	 * What was said in this tab, until it is on the wiki. The rest of `unsaved` is other tabs' to change and to save, so
	 * it is read again each time and never written over: a tab that had seen 🔥 3 said in another put the 3 back over
	 * the 5 it was changed to, and said "saving…" for good over what was the other's to save (found 29 Dec 2026).
	 */
	let here = {};
	const gather = () => ( { ...readUnsaved(), ...here } );
	/** 'saving', 'saved', 'login' (kept here until they sign in), 'error', or null: nothing to say. */
	const state = ref( null );
	const trouble = ref( null );
	/** The track whose dials were tapped last: the one that says how its saving goes. */
	const tapped = ref( null );

	// Those of nobody signed in are whoever's signs in; somebody else's wait for them.
	const theirs = ( r ) => !! r && ( ! r.who || ! account.name || r.who === account.name );
	const ownUnsaved = () => Object.fromEntries( Object.entries( unsaved.value ).filter( ( [ , r ] ) => theirs( r ) ) );
	const mine = computed( () => ( { ...byTape( page.value ), ...ownUnsaved() } ) );
	const tapes = computed( () => tapeWeights( mine.value ) );
	/** Whether there is anything to steer by. With nothing rated, the rabbithole picks as it always has. */
	const any = computed( () => Object.values( mine.value ).some( ( r ) => r.sound || r.awesome ) );

	/** What they said of a track: its tape's sound, whichever song of it that was said on, and its own awesome. */
	const of = ( track ) => saidOf( mine.value, track );

	const write = afterTaps( () => save(), SAVE_AFTER );
	let busy = null;

	/** One dial of a track, set, the sound for its whole tape; the same answer again takes it back. */
	function rate( { track, title, by }, dial, n ) {
		if ( ! rateable( track ) || ! DIALS.some( ( d ) => d.key === dial ) || ! ( Number.isInteger( n ) && n >= 1 && n <= MOST ) ) {
			return;
		}
		const key = ( dial === 'sound' && tapeOf( track ) ) || track;
		const was = mine.value[ key ] || {};
		const now = {
			sound: was.sound || null, awesome: was.awesome || null, title: ( key === track ? title : WHOLE_TAPE ) || '', by: by || '', who: account.name || null,
			[ dial ]: was[ dial ] === n ? null : n,
		};
		here[ key ] = now;
		unsaved.value = gather();
		writeUnsaved( unsaved.value );
		tapped.value = track;
		write.drop();
		if ( account.name === null ) {
			state.value = 'login';
			return;
		}
		state.value = 'saving';
		write.soon();
	}

	/**
	 * A dot pressed on the song that is playing: under Webamp (RateSong.vue), or under the song's name in the graph
	 * (WikiPane.vue hears the frame). One way in for both, so a press is worth the same wherever it lands.
	 */
	function tap( song, dial, n ) {
		if ( ! song ) {
			return;
		}
		const tape = song._archive;
		rate( {
			track: song._trackCid,
			title: song.title,
			by: [ song.artist, tape && tape.date ].filter( Boolean ).join( ', ' ),
		}, dial, n );
	}

	/**
	 * How the dials' line ends for a track: the sign-in, for a listener nobody knows with something to keep; a way
	 * to try again, where the wiki did not take it; or the way to their own page. The drawer's dials and the
	 * graph's end the same way.
	 *
	 * `sign`: how the saving of what was just tapped here goes, 'saving' and then 'saved', which stays until another
	 * song is on (Justin, #connectome, 29 Dec 2026, 04:33Z: "when the user clicks the ratings, there needs to be some
	 * indication that they've saved / updated"). Said only when the wiki has said so; null where nothing was tapped.
	 */
	function endOf( track ) {
		const said = of( track ) || {};
		if ( account.name === null && ( said.sound || said.awesome ) ) {
			return { end: 'signin', href: loginHref( { track } ), sign: null };
		}
		if ( state.value === 'error' ) {
			return { end: 'retry', href: null, sign: null };
		}
		const sign = tapped.value === track && ( state.value === 'saving' || state.value === 'saved' ) ? state.value : null;
		if ( account.name && any.value ) {
			return { end: 'mine', href: ratingsPath( account.name ), sign };
		}
		return { end: null, href: null, sign };
	}

	/** What the graph is told of the song on now, to draw its dials by (graph-frame.js walkMessage `rate`); null: none to draw. */
	function forGraph( song ) {
		const track = song && rateable( song._trackCid ) ? song._trackCid : null;
		if ( ! track ) {
			return null;
		}
		const said = of( track ) || {};
		return { track, sound: said.sound || 0, awesome: said.awesome || 0, whole: true, ...endOf( track ) };
	}

	/*
	 * Whose dials the pane's graph says it has on screen, and which track was on when it said so. The drawer's own
	 * are put away while the graph has them (RateSong.vue). A graph that had the last song's is taken to have the
	 * next one's until it says: else the drawer's would come out and go back in at every song of a show. One that
	 * has never said (an explorer from before this) leaves the drawer's where they were.
	 */
	const graphDials = ref( null );
	function heardDials( track, now ) {
		graphDials.value = { track: track || null, of: now || null };
	}
	const inGraph = ( track ) => {
		const g = graphDials.value;
		return !! track && !! g && ( g.track === track || ( g.track !== null && g.of !== track ) );
	};

	/** Put what the wiki does not have yet on it. */
	function save() {
		write.drop();
		busy = ( busy || Promise.resolve() ).then( saveNow ).catch( ( err ) => {
			state.value = 'error';
			trouble.value = String( ( err && err.message ) || err );
		} );
		return busy;
	}

	async function saveNow() {
		const user = account.name;
		unsaved.value = gather();
		const changes = ownUnsaved();
		const tracks = Object.keys( changes );
		if ( ! tracks.length ) {
			return;
		}
		if ( ! user ) {
			state.value = user === null ? 'login' : 'error';
			trouble.value = user === null ? null : 'PickiPedia has not said who is signed in';
			return;
		}
		state.value = 'saving';
		let said = null;
		let text = '';
		for ( let tries = 0; tries < 3; tries++ ) {
			const now = await fetchRatings( user );
			text = writeRatings( now.text, changes );
			said = text === now.text ? { kind: 'unchanged' } : await putRatings( user, text, {
				revision: now.revision,
				summary: sayAll( changes ),
			} );
			if ( said.kind !== 'conflict' ) {
				break;
			}
		}
		if ( said.kind === 'login' ) {
			state.value = 'login';
			account.refresh();
			return;
		}
		if ( said.kind !== 'saved' && said.kind !== 'unchanged' ) {
			state.value = 'error';
			trouble.value = said.message || 'the page was being edited';
			return;
		}
		if ( account.name === user ) {
			page.value = readRatings( text );
		}
		// What was tapped while this was going stays, for the save its own tap has set.
		const left = gather();
		for ( const track of tracks ) {
			if ( JSON.stringify( left[ track ] ) === JSON.stringify( changes[ track ] ) ) {
				delete left[ track ];
				delete here[ track ];
			}
		}
		unsaved.value = left;
		writeUnsaved( left );
		state.value = Object.values( here ).some( theirs ) ? 'saving' : 'saved';
		trouble.value = null;
	}

	const marksOf = ( r ) => DIALS.filter( ( d ) => r[ d.key ] ).map( ( d ) => `${ d.mark } ${ r[ d.key ] }` ).join( ', ' );
	const nameOf = ( r ) => ( r.title === WHOLE_TAPE ? 'the whole tape' + ( r.by ? ' of ' + r.by : '' ) : r.title || 'a track' );
	/** What an edit of the page says it did: a rating or two in full, more than that by how many. */
	const sayAll = ( changes ) => {
		const all = Object.values( changes );
		const said = all.length > 2 ? `rated ${ all.length } tracks and tapes` :
			all.map( ( r ) => ( marksOf( r ) ? `rated ${ nameOf( r ) }: ${ marksOf( r ) }` : `took back the rating of ${ nameOf( r ) }` ) ).join( '; ' );
		return said.charAt( 0 ).toUpperCase() + said.slice( 1 ) + ', from Rabbithole';
	};

	// Whoever is signed in, their page; and what this browser kept for them goes onto it.
	watch( () => account.name, async ( user ) => {
		page.value = {};
		state.value = null;
		if ( ! user ) {
			return;
		}
		if ( Object.keys( ownUnsaved() ).length ) {
			await save();
		}
		try {
			const now = await fetchRatings( user );
			if ( account.name === user ) {
				page.value = readRatings( now.text );
			}
		} catch ( err ) {
			console.warn( 'Your ratings did not load:', err );       // the rabbithole picks as if there were none
		}
	}, { immediate: true } );

	/* ---- what it is worth when the rabbithole picks ---- */

	const weight = ( track ) => trackWeight( of( track ) );
	const passedOver = ( track ) => disliked( of( track ) );
	/** One of a list of tracks, the better liked likelier. */
	const choose = ( list ) => weightedOrder( list, ( t ) => weight( t.cid ) )[ 0 ];
	/** One of a tape's songs, and the order tapes are tried in (wiki/live.js: liveFor's `choose` and `shuffle`). */
	const live = {
		choose: ( list, item ) => weightedOrder( list, ( t ) => weight( archiveName( item, t.file ) ) )[ 0 ],
		shuffle: ( list ) => weightedOrder( list, ( t ) => tapes.value[ t.item ] ?? 1 ),
	};

	return { mine, any, state, trouble, of, rate, tap, endOf, forGraph, heardDials, inGraph, save, weight, passedOver, choose, live };
} );
