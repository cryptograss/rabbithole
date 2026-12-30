/**
 * What is loaded, where it came from, and the record it belongs to.
 *
 * The current song is the player's: once the model exists, its state.song
 * is the truth, and this store derives the title, the album row, the cover
 * and the URL from it. Before the model exists (the first load, which has
 * to fetch the track before Webamp can be built) `initial` holds the song
 * the dock will start with.
 */

import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';

import { INITIAL_PARAMS } from '../initial-params.js';
import { runningOrderFrom } from '../record-order.js';
import { playlistFrom } from '../playlist-order.js';
import * as wiki from '../wiki/api.js';
import { DEFAULT_TRACK, defaultColorScheme } from '../wiki/demo-songs.js';
import { isArchiveTrack, wholeTape } from '../wiki/archive.js';
import { soundcheck } from '../soundcheck.js';
import { usePlayerStore } from './player.js';
import { QUIET_START } from '../shell.js';
import { shortAddress, wholeAddress } from '../cid.js';
import { useWalkStore } from './walk.js';

/**
 * A record's running order, as the rabbithole hands it out: the tracks in
 * production, in order. The track the address names starts it whatever
 * its state -- somebody named it. And a record with nothing in production
 * still plays its first track, alone: the record was asked for by name,
 * and a link to it that played nothing would be a dead link. Pure.
 *
 * @param {string[]} order The record's track CIDs, from where it starts.
 * @param {?string} named The track the address names, if it names one.
 * @param {string[]} ready The CIDs in production.
 * @return {string[]}
 */
export function handedFrom( order, named, ready ) {
	const handed = order.filter( ( cid, i ) => ready.includes( cid ) || ( i === 0 && cid === named ) );
	return handed.length ? handed : order.slice( 0, 1 );
}

/**
 * A record's tracks as the header's selector lists them: those in
 * production, in running order, and the one that stands now whatever its
 * state, so the selector shows what is playing. The list is an offer, and
 * the rabbithole offers only what is ready (Justin, 20 Nov 2026: "which
 * songs appear as rabbithole candidates and which don't"). Pure.
 *
 * @param {Array<{cid: string, track_number?: number}>} tracks The record's.
 * @param {string[]} ready The CIDs in production.
 * @param {?string} standing The track loaded now.
 * @return {Array}
 */
export function listedOf( tracks, ready, standing = null ) {
	return ( tracks || [] )
		.filter( ( t ) => t && t.cid && ( ready.includes( t.cid ) || t.cid === standing ) )
		.sort( ( a, b ) => ( a.track_number || 0 ) - ( b.track_number || 0 ) );
}

export const useSongStore = defineStore( 'song', () => {
	const player = usePlayerStore();

	const trackParam = INITIAL_PARAMS.get( 'track' );
	/** ?record=<cid>: a whole record, played in running order. */
	const recordParam = INITIAL_PARAMS.get( 'record' );
	/** ?tracks=<name>|<name>|…: a playlist made somewhere else, played in the order given (playlist-order.js). */
	const tracksParam = INITIAL_PARAMS.get( 'tracks' );
	/**
	 * ?rabbit=<picker>: a picker's music, the rabbit on them, from a play button on their bacon graph where the
	 * graph is not inside Rabbithole (Justin, #connectome, 15 Dec 2026, 23:12Z). Nothing loads for itself: the
	 * chase plays their first song (App.vue, stores/picker.js chase).
	 */
	const rabbitParam = INITIAL_PARAMS.get( 'rabbit' );
	/** The record's tracks, or the playlist's songs, still to line up once the player stands. */
	const recordRest = ref( [] );
	/** Why each of them follows the one before it, as the walk says it: next on the record, or queued next. */
	let restWhy = 'record';
	/**
	 * A way is being lined up (wiki/queue.js playWay): its songs arrive one at a time, each fetched first, and
	 * the rabbithole's own pick stays out from between them meanwhile (picker.js lineUpSomething).
	 */
	const wayComing = ref( false );
	/**
	 * How many songs asked to play are still being fetched: their pages read, before the player has anything to
	 * show (PlayerWait.vue). A press used to seem to do nothing for as long as that took (Justin, #connectome, 15 Dec
	 * 2026, 21:13Z: "it first appears to thud, as it takes some 8 seconds or so for the webamp pane to load and
	 * appear. We need a loading graphic for this situation").
	 */
	const asking = ref( 0 );
	async function asked( work ) {
		asking.value++;
		try {
			return await work();
		} finally {
			asking.value--;
		}
	}
	const forcedEncoding = INITIAL_PARAMS.get( 'enc' );

	const initial = ref( null );
	/**
	 * The recording this visit loaded for itself on arriving: the one the
	 * address names, or the default. Any other that comes to stand was
	 * asked for, and is a new song starting (traverse.js, aSongStarts).
	 */
	const booted = ref( null );
	/**
	 * The release whose page the address asked for (?v=), by its whole CID: the address may say its beginning, or
	 * `&v` alone for the track's own (cid.js). Null where it asked for none.
	 */
	const startRelease = ref( null );

	/** Settle startRelease, once the track the address named is known. Never throws: a page is not worth the song. */
	async function settleRelease( track = null ) {
		if ( ! INITIAL_PARAMS.has( 'v' ) ) {
			return;
		}
		const said = INITIAL_PARAMS.get( 'v' );
		try {
			startRelease.value = said ? ( await wiki.resolveTrack( said ) ).cid : track;
		} catch ( err ) {
			console.warn( 'Could not look up the release the address names:', said, err );
			startRelease.value = said || track;
		}
	}
	const loading = ref( true );
	const loadError = ref( null );
	/**
	 * Every track with a chart on the wiki, each with its state; the part
	 * of it in production (`ready`, below) is the song selector's list, and
	 * what the rabbithole falls back to when a chase and a quest have both
	 * run out (Justin's item 28). It used to be fetched only when the
	 * address named no track, since only the selector wanted it; on a
	 * visit from a Listen link the list was empty and the fallback had
	 * nothing to reach for (re, #rabbithole, 15 Nov 2026).
	 */
	const charted = ref( [] );
	let chartedPromise = null;

	/** The charted list, when it arrives. Asked of the wiki once. */
	function chartedList() {
		if ( ! chartedPromise ) {
			chartedPromise = wiki.chartedTracks().then( ( list ) => {
				charted.value = list;
				return list;
			} ).catch( ( err ) => {
				console.warn( 'Could not list the charted songs:', err );
				chartedPromise = null;
				return [];
			} );
		}
		return chartedPromise;
	}
	/**
	 * What the rabbithole may hand a listener: the charted tracks in
	 * production (wiki/api.js, STATES). The song selector's list, the
	 * floor's, and the gate a chase, a quest, a trail and a record's
	 * running order all ask at (Justin, 16 and 20 Nov 2026).
	 */
	const ready = computed( () => wiki.readyTracks( charted.value ) );

	/** The ready list, when it arrives. */
	function readyList() {
		return chartedList().then( ( list ) => wiki.readyTracks( list ) );
	}

	/** May the rabbithole hand this recording out? A track nobody can vouch for, it may not. */
	async function isReady( cid ) {
		return !! cid && ( await readyList() ).some( ( t ) => t.cid === cid );
	}

	/** Locked to one track by ?track=, one record by ?record=, or a playlist by ?tracks=: the song selector stays hidden. */
	const lockedToTrack = computed( () => !! trackParam || !! recordParam || !! tracksParam );

	const current = computed( () => player.song || initial.value );

	// The record: title, running order, cover, and the page it goes by.
	const album = ref( null );
	/** The record's own page on the wiki ([[4masks]]), the way back to it. */
	const recordPage = ref( null );
	const artUrl = ref( null );
	const artFailed = ref( false );
	const notice = ref( '' );

	const metadataParts = computed( () => {
		const s = current.value;
		if ( ! s ) {
			return [];
		}
		const parts = [];
		if ( s._record ) {
			parts.push( 'Recorded ' + s._record );
		}
		if ( s._studio ) {
			parts.push( s._studio );
		}
		if ( s._sessionType ) {
			parts.push( s._sessionType );
		}
		if ( s._engineer ) {
			parts.push( 'Engineer: ' + s._engineer );
		}
		return parts;
	} );

	let playWhenReady = false;
	watch( () => player.ready, ( ready ) => {
		if ( ready && playWhenReady ) {
			playWhenReady = false;
			player.model.play();
		}
	} );

	/** Load the track named in the URL, or the default song. */
	async function boot() {
		if ( ( QUIET_START || rabbitParam ) && ! trackParam && ! recordParam && ! tracksParam ) {
			// Come by /bacon, or to the deliveries, with no track named (shell.js): nothing stands until something is asked for.
			chartedList();
			await settleRelease();
			loading.value = false;
			return;
		}
		loading.value = true;
		// However the visit arrived, the rabbithole needs to know what it
		// can play; the track loads without waiting for the answer.
		chartedList();
		loadError.value = null;
		try {
			// A playlist the address names, from where ?track= says it had got to (playlist-order.js).
			const list = recordParam ? [] : playlistFrom( tracksParam, trackParam );
			if ( recordParam ) {
				initial.value = await bootRecord();
			} else if ( list.length ) {
				initial.value = await bootPlaylist( list );
			} else if ( trackParam ) {
				// ?track= is a CID, or a readable alias: a Release: redirect to one.
				// A tape named whole comes with the song of it asked for (?song=, the bacon graph's play of a tape).
				const { cid, alias } = await wiki.resolveTrack( trackParam, { song: INITIAL_PARAMS.get( 'song' ) } );
				const song = await wiki.loadTrack( cid, { forcedEncoding } );
				song.colorScheme = defaultColorScheme;
				song._alias = alias;
				initial.value = song;
			} else {
				initial.value = await fetchTrack( DEFAULT_TRACK );
			}
		} catch ( err ) {
			console.error( 'Failed to load the track:', err );
			loadError.value = err.message;
			// The default song still plays, so the page is not empty.
			try {
				initial.value = await fetchTrack( DEFAULT_TRACK );
			} catch ( inner ) {
				console.error( 'Could not resolve the default track either:', inner );
			}
		} finally {
			// ?soundcheck, where the app is being developed: every effect
			// in fifty seconds, laid over this song (soundcheck.js).
			if ( import.meta.env.DEV && INITIAL_PARAMS.has( 'soundcheck' ) && initial.value ) {
				soundcheck( initial.value );
			}
			booted.value = ( initial.value && initial.value._trackCid ) || null;
			await settleRelease( booted.value );
			loading.value = false;
		}
	}

	/**
	 * The record ?record= names: its first playable track (or the one a
	 * reload names) to start with; the rest wait in recordRest for
	 * queueRecordRest, since Webamp's playlist exists only once it stands.
	 */
	async function bootRecord() {
		if ( isArchiveTrack( recordParam ) ) {
			return bootTape();
		}
		const { cid } = await wiki.resolveTrack( recordParam );
		const record = await wiki.loadAlbum( cid );
		if ( ! record ) {
			throw new Error( 'Record Release page not found, or it lists no tracks: ' + recordParam );
		}
		const from = trackParam ? ( await wiki.resolveTrack( trackParam ) ).cid : null;
		const order = handedFrom( runningOrderFrom( record.tracks, from ), from, ( await readyList() ).map( ( t ) => t.cid ) );
		for ( let i = 0; i < order.length; i++ ) {
			try {
				const song = await fetchTrack( order[ i ] );
				recordRest.value = order.slice( i + 1 );
				return song;
			} catch ( err ) {
				console.warn( 'Skipping a track of the record that will not load:', order[ i ], err );
			}
		}
		throw new Error( 'No track of this record will play: ' + recordParam );
	}

	/**
	 * ?record=archive.org/<item>: a show's tape played whole, from the top, or from the song of it a reload names
	 * (Justin, #connectome, 15 Dec 2026, 23:12Z: a show's bacon graph needs a play button). Each song after the
	 * first follows as the next that night, whoever is on it.
	 */
	async function bootTape() {
		const order = await wholeTape( recordParam );
		const at = trackParam ? order.indexOf( trackParam ) : -1;
		const from = at > 0 ? order.slice( at ) : order;
		restWhy = 'show';
		for ( let i = 0; i < from.length; i++ ) {
			try {
				const song = await fetchTrack( from[ i ] );
				recordRest.value = from.slice( i + 1 );
				return song;
			} catch ( err ) {
				console.warn( 'Skipping a song of the tape that will not load:', from[ i ], err );
			}
		}
		throw new Error( 'Nothing on this tape will play: ' + recordParam );
	}

	/**
	 * The playlist ?tracks= names: its first song that will load to start with; the rest wait in
	 * recordRest for queueRecordRest, as a record's do. Every song of it plays whatever its state:
	 * somebody put each one on the list by name, as ?track= names one (handedFrom, above).
	 *
	 * @param {string[]} order The playlist from where it starts (playlistFrom).
	 */
	async function bootPlaylist( order ) {
		for ( let i = 0; i < order.length; i++ ) {
			try {
				const { cid, alias } = await wiki.resolveTrack( order[ i ] );
				const song = await fetchTrack( cid );
				song._alias = alias;
				recordRest.value = order.slice( i + 1 );
				// Each was queued after the one before it by the person who made the list; or, a record played whole
				// from its bacon graph (&whole=record), each is the next on the record, whoever is on it (Justin,
				// #connectome, 15 Dec 2026, 23:12Z: full records "that are anthologies").
				restWhy = INITIAL_PARAMS.get( 'whole' ) === 'record' ? 'record' : 'next';
				return song;
			} catch ( err ) {
				console.warn( 'Skipping a song of the playlist that will not load:', order[ i ], err );
			}
		}
		throw new Error( 'No song of this playlist will play: ' + tracksParam );
	}

	/** Line up the rest of the record, or of the playlist, in order. One that will not load is skipped. */
	async function queueRecordRest() {
		const rest = recordRest.value;
		recordRest.value = [];
		const walk = useWalkStore();
		for ( const name of rest ) {
			try {
				// A record's are CIDs already, and come back as they are; a playlist may name a song by its alias.
				const { cid } = await wiki.resolveTrack( name );
				// Next on the record, or queued next, is how each connects to the one before it;
				// unmarked, the walk would read them as songs played cold.
				walk.mark( cid, { why: restWhy } );
				await queueCid( cid );
			} catch ( err ) {
				console.warn( 'Skipping a song that will not load:', name, err );
			}
		}
	}

	/** The song selector: load (not play) a charted track. */
	async function pickTrack( cid ) {
		notice.value = '';
		try {
			const song = await fetchTrack( cid );
			if ( player.model ) {
				player.model.loadSong( song );
			} else {
				initial.value = song;
			}
		} catch ( err ) {
			console.error( 'Could not resolve audio for', cid, err );
			notice.value = 'no audio for this track';
		}
	}

	/** Fetch a track from the wiki, ready for the player. */
	async function fetchTrack( cid ) {
		const song = await wiki.loadTrack( cid, { forcedEncoding } );
		song.colorScheme = defaultColorScheme;
		return song;
	}

	/**
	 * Play this track now, replacing the playlist.
	 *
	 * `play` starts it whatever was happening before: a Listen button is a
	 * request to hear something, so it plays rather than sitting loaded
	 * (Justin's item 14).
	 *
	 * `still`: asked once the song is read, where it was somebody else's doing (stores/together.js): no longer wanted,
	 * it is not put on.
	 */
	async function playCid( cid, { play = false, still = null } = {} ) {
		const song = await asked( () => fetchTrack( cid ) );
		if ( still && ! still() ) {
			return null;
		}
		if ( player.model ) {
			player.model.loadSong( song, { play } );
		} else {
			// No player yet: this song is what it is made with (WebampDock), and it plays once the player stands.
			// Until one shell (shell.js) there was always a player by the time anything was asked for.
			initial.value = song;
			playWhenReady = playWhenReady || play;
		}
		return song;
	}

	/** Line this track up behind everything waiting; or, with `after`, straight after that recording (null: the song on
	 *  now), wherever it stood before (player/model.js enqueue). False if it was already there. */
	async function queueCid( cid, { still = null, after } = {} ) {
		const song = await fetchTrack( cid );
		if ( still && ! still() ) {
			return false;
		}
		return player.model ? player.model.enqueue( song, { after } ) : false;
	}

	/** The CIDs lined up after the current track. */
	const queuedCids = computed( () => player.upNext.map( ( s ) => s._trackCid ) );

	/** Changing track in the album list is a navigation: the whole app keys off ?track=. */
	function goToTrack( cid ) {
		const url = new URL( window.location.href );
		url.pathname = new URL( import.meta.env.BASE_URL, window.location.origin ).pathname;
		url.search = '';
		url.searchParams.set( 'track', cid );
		window.location.href = url.toString();
	}

	// The rest of the page catches up with whatever song the player shows:
	// the record, the cover, the URL and the tab's title.
	watch( current, async ( song ) => {
		if ( ! song ) {
			return;
		}
		document.title = song.title ? `${ song.title } · Rabbithole` : 'Rabbithole';

		if ( song._trackCid ) {
			// The address names the track by the readable alias it came with,
			// else by its CID.
			// Said whole first: `&cut` alone was the old track's graph, and is not to become this one's (cid.js).
			const url = wholeAddress( window.location.href );
			url.searchParams.set( 'track', song._alias || song._trackCid );
			url.searchParams.delete( 'song' );                       // the song asked of a tape: the track's name says it now
			history.replaceState( { ...history.state, track: song._trackCid }, '', shortAddress( url.pathname + url.search ) );
		}

		album.value = null;
		recordPage.value = null;
		// A video's still is its face, where a record's cover is a song's.
		artUrl.value = ( song._video && song._video.poster ) || null;
		artFailed.value = false;
		if ( song._video ) {
			return;
		}
		try {
			const a = await wiki.loadAlbum( song.album );
			if ( current.value !== song ) {
				return;
			}
			album.value = a;
			if ( a ) {
				const [ page, art ] = await Promise.all( [ wiki.recordPageOf( a.cid ), wiki.findAlbumArt( a.cid ) ] );
				if ( current.value === song ) {
					recordPage.value = page;
					artUrl.value = art;
				}
			}
		} catch ( err ) {
			console.warn( 'Could not build the album row:', err );
		}
	}, { immediate: true } );

	return {
		initial, booted, startRelease, loading, loadError, charted, ready, lockedToTrack, current,
		album, recordPage, artUrl, artFailed, notice, metadataParts, queuedCids, recordRest, wayComing, asking, asked,
		boot, pickTrack, fetchTrack, playCid, queueCid, queueRecordRest, goToTrack, chartedList, readyList, isReady,
	};
} );
