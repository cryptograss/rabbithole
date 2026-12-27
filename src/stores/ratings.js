/**
 * What this listener has said of the tracks they hear (ratings.js), and what it is worth when the rabbithole picks.
 *
 * A tap counts at once, and is kept in this browser until it is on the wiki: a few seconds after the last tap, all of
 * them in one edit, onto the page as it stands then. Signed out it stays in the browser, and goes to the wiki the
 * next time they are signed in here; so does one the wiki would not take, or that the tab closed on.
 */

import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';

import { archiveName } from '../wiki/archive.js';
import { afterTaps, fetchRatings, putRatings } from '../wiki/ratings.js';
import { DIALS, MOST, disliked, readRatings, rateable, ratingsPath, tapeWeights, trackWeight, weightedOrder, writeRatings } from '../ratings.js';
import { loginHref } from '../wiki/urls.js';
import { useAccountStore } from './account.js';

const KEY = 'rabbithole-ratings-unsaved';
/** How long after the last tap the page is written: both dials, and a change of mind, are one edit. */
export const SAVE_AFTER = 5000;

/** What this browser holds that the wiki does not yet: { [track]: {sound, awesome, title, by, who} }. */
function readUnsaved() {
	try {
		const kept = JSON.parse( window.localStorage.getItem( KEY ) || '{}' );
		return kept && typeof kept === 'object' && ! Array.isArray( kept ) ? kept : {};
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
	/** 'saving', 'saved', 'login' (kept here until they sign in), 'error', or null: nothing to say. */
	const state = ref( null );
	const trouble = ref( null );

	// Those of nobody signed in are whoever's signs in; somebody else's wait for them.
	const theirs = ( r ) => !! r && ( ! r.who || ! account.name || r.who === account.name );
	const ownUnsaved = () => Object.fromEntries( Object.entries( unsaved.value ).filter( ( [ , r ] ) => theirs( r ) ) );
	const mine = computed( () => ( { ...page.value, ...ownUnsaved() } ) );
	const tapes = computed( () => tapeWeights( mine.value ) );
	/** Whether there is anything to steer by. With nothing rated, the rabbithole picks as it always has. */
	const any = computed( () => Object.values( mine.value ).some( ( r ) => r.sound || r.awesome ) );

	const of = ( track ) => mine.value[ track ] || null;

	const write = afterTaps( () => save(), SAVE_AFTER );
	let busy = null;

	/** One dial of a track, set; the same answer again takes it back. */
	function rate( { track, title, by }, dial, n ) {
		if ( ! rateable( track ) || ! DIALS.some( ( d ) => d.key === dial ) || ! ( Number.isInteger( n ) && n >= 1 && n <= MOST ) ) {
			return;
		}
		const was = of( track ) || {};
		const now = {
			sound: was.sound || null, awesome: was.awesome || null, title: title || '', by: by || '', who: account.name || null,
			[ dial ]: was[ dial ] === n ? null : n,
		};
		// (read again: another tab of this browser may hold some of its own)
		unsaved.value = { ...readUnsaved(), ...unsaved.value, [ track ]: now };
		writeUnsaved( unsaved.value );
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
	 */
	function endOf( track ) {
		const said = of( track ) || {};
		if ( account.name === null && ( said.sound || said.awesome ) ) {
			return { end: 'signin', href: loginHref( { track } ) };
		}
		if ( state.value === 'error' ) {
			return { end: 'retry', href: null };
		}
		if ( account.name && any.value ) {
			return { end: 'mine', href: ratingsPath( account.name ) };
		}
		return { end: null, href: null };
	}

	/** What the graph is told of the song on now, to draw its dials by (graph-frame.js walkMessage `rate`); null: none to draw. */
	function forGraph( song ) {
		const track = song && rateable( song._trackCid ) ? song._trackCid : null;
		if ( ! track ) {
			return null;
		}
		const said = of( track ) || {};
		return { track, sound: said.sound || 0, awesome: said.awesome || 0, ...endOf( track ) };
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
				summary: tracks.length === 1 ? sayOne( changes[ tracks[ 0 ] ] ) : `Rated ${ tracks.length } tracks, from Rabbithole`,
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
		const left = { ...readUnsaved(), ...unsaved.value };
		for ( const track of tracks ) {
			if ( JSON.stringify( left[ track ] ) === JSON.stringify( changes[ track ] ) ) {
				delete left[ track ];
			}
		}
		unsaved.value = left;
		writeUnsaved( left );
		state.value = Object.keys( ownUnsaved() ).length ? 'saving' : 'saved';
		trouble.value = null;
	}

	const sayOne = ( r ) => {
		const marks = DIALS.filter( ( d ) => r[ d.key ] ).map( ( d ) => `${ d.mark } ${ r[ d.key ] }` ).join( ', ' );
		return `${ marks ? 'Rated' : 'Took back the rating of' } ${ r.title || 'a track' }${ marks ? ': ' + marks : '' }, from Rabbithole`;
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
