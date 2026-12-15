/**
 * What a "Listen in Rabbithole" button inside the pane means.
 *
 * Justin, 18 Oct 2026: listen now, listen next, or find me a rabbithole
 * from here to there. Following the link would reload the app and throw
 * away the player, the queue and whatever is playing, the one thing a
 * dock exists to avoid. So the click is caught, the track CID is lifted
 * out of the href, and the running player is handed the song. The href
 * stays as it is: outside this app, following it is the right behaviour.
 *
 * The queue is Webamp's own playlist; the app keeps no copy. A trail is a
 * path through the performer graph (src/trail.js), queued song by song.
 */

import { watch } from 'vue';

import { buildGraph, findTrail, trailSongs } from '../trail.js';
import * as wiki from './api.js';
import { archiveTitle, isArchiveTrack, settleArchive } from './archive.js';
import { useSongStore } from '../stores/song.js';
import { usePaneStore } from '../stores/pane.js';
import { useLayoutStore } from '../stores/layout.js';
import { useListenStore } from '../stores/listen.js';
import { usePlayerStore } from '../stores/player.js';
import { useWalkStore } from '../stores/walk.js';
// The picker store imports this module in turn, for the performer graph.
// Both sides reach for the other only inside a function, by which time
// each module has finished loading.
import { usePickerStore } from '../stores/picker.js';

let graphPromise = null;

export function performerGraph() {
	if ( ! graphPromise ) {
		graphPromise = wiki.performerResults()
			.then( ( results ) => buildGraph( results ) )
			.catch( ( err ) => {
				console.warn( 'Could not read the performer graph', err );
				graphPromise = null;
				return { band: {}, plays: {} };
			} );
	}
	return graphPromise;
}

const cidForSong = {};

export async function songCid( songTitle ) {
	if ( cidForSong[ songTitle ] === undefined ) {
		cidForSong[ songTitle ] = await wiki.trackCidForSong( songTitle );
	}
	return cidForSong[ songTitle ];
}

/**
 * Say something happened, where the thing happened: the button says so
 * itself, briefly, then goes back to what it said. Queueing is invisible
 * by nature, since nothing about the page changes.
 */
export function flashButton( button, message ) {
	if ( ! button ) {
		return;
	}
	const label = button.querySelector( 'span' ) || button;
	if ( label.dataset.restLabel === undefined ) {
		label.dataset.restLabel = label.textContent;
	}
	clearTimeout( label._flashTimer );
	label.textContent = message;
	label._flashTimer = setTimeout( () => {
		label.textContent = label.dataset.restLabel;
	}, 2200 );
}

/**
 * Play this track in the dock, now. Opens the dock first, so a slow fetch
 * happens in front of the player.
 *
 * It plays: a button that says Listen is the consent (Justin's item 14).
 * Picking a song from a selector still only loads it.
 */
export async function playTrackInDock( cid ) {
	const layout = useLayoutStore();
	const songs = useSongStore();
	layout.openDock();
	try {
		await songs.playCid( cid, { play: true } );
	} catch ( err ) {
		console.warn( 'Could not play', cid, 'in the dock', err );
	}
}

/**
 * The carrot pressed with no song on (come by /bacon): one of the songs the
 * rabbithole may hand out, one this rabbithole hasn't heard where there is
 * one, chosen at random and played, and traverse mode on -- bacon graphs,
 * unless the reader chose the pages on the rocker (stores/layout.js, `kind`)
 * -- so the pane goes to the song. Back is back to where the reader was
 * exploring (Justin, #connectome, 22 Nov 2026, 00:14Z: "if there's no song
 * playing, let's have the play button on the carrot choose one automatically
 * and start playing it, and go into bacon traverse mode (of course they can
 * 'back' if they want to keep exploring from where they were)").
 *
 * @param {Function} [choose] One of a list; random by default.
 * @return {Promise<?string>} The track it played, or null where none is ready.
 */
export async function playSomething( choose = ( list ) => list[ Math.floor( Math.random() * list.length ) ] ) {
	const songs = useSongStore();
	const ready = ( await songs.readyList() ).filter( ( t ) => t && t.cid );
	if ( ! ready.length ) {
		return null;
	}
	const heard = new Set( useWalkStore().hops.map( ( hop ) => hop.cid ) );
	const fresh = ready.filter( ( t ) => ! heard.has( t.cid ) );
	const track = choose( fresh.length ? fresh : ready );
	useLayoutStore().startTraversing();
	await playTrackInDock( track.cid );
	return track.cid;
}

/**
 * A track asked for, from anywhere: the pane's buttons, a connectome in
 * the pane, the walk's own drawer.
 *
 * One rule, in one place: nothing playing, it plays; something playing,
 * the three answers are offered (Justin's item 15, and item 36 on 15 Nov
 * 2026: "I'm still not getting options when I click any of the 'listen in
 * rabbithole' buttons, on a page or in a bacon graph"). A graph used to
 * play its pick over whatever was on without asking.
 *
 * A tape on archive.org named whole is settled on one song of it first
 * (wiki/archive.js): the one `song` names where the tape has it.
 *
 * @param {string} cid The recording asked for.
 * @param {?Object} via Who was followed to it, where that is known.
 * @param {?string} song The song asked for, where the name is a whole tape's.
 */
export async function askOrPlay( cid, via = null, song = null ) {
	cid = await settled( cid, song );
	const player = usePlayerStore();
	const listen = useListenStore();
	const playing = player.song && player.song._trackCid;
	if ( player.playing && cid !== playing ) {
		// A song of a tape has no page to be called by: it is called what the taper called it.
		await listen.ask( cid, isArchiveTrack( cid ) ? await archiveTitle( cid ).catch( () => null ) : null, via );
		return;
	}
	if ( via ) {
		useWalkStore().mark( cid, via );
	}
	await playTrackInDock( cid );
}

/** A track's name, a whole tape's settled on one song of it (wiki/archive.js). */
function settled( cid, song = null ) {
	return isArchiveTrack( cid ) ? settleArchive( cid, { song } ) : cid;
}

/** Once the player stands. Until one shell there always was one; come by /bacon, the first play makes it. */
function playerStands() {
	const player = usePlayerStore();
	return new Promise( ( resolve ) => {
		if ( player.model ) {
			resolve();
			return;
		}
		const stop = watch( () => player.ready, ( ready ) => {
			if ( ready ) {
				stop();
				resolve();
			}
		} );
	} );
}

/**
 * "Play this rabbithole": the songs along a way the reader clicked through
 * the bacon graph, played in the order walked (Justin, #rabbithole, 1 Dec
 * 2026: "you just click, click, click ... and then after your third
 * click, let's have the bottom say, 'Play this rabbit hole'").
 *
 * The first plays now -- the button is the asking -- and is played cold,
 * so it starts a rabbithole of its own; each after it is lined up behind,
 * and the walk says whom it was reached through. The rabbithole's own
 * pick stands aside, as for a trail. A song that will not load is passed
 * over: the way goes on without it.
 *
 * @param {Array<{play: string, song: ?string, via: ?Object}>} plays walk.js drawerDoes's `way`.
 * @return {Promise<?{played: string, queued: number}>} Null when none of it would play.
 */
export async function playWay( plays ) {
	const songs = useSongStore();
	const walk = useWalkStore();
	const names = [];
	let first = null;
	let queued = 0;
	// The rabbithole's own pick stays out from between the way's songs while they arrive (song.js wayComing).
	songs.wayComing = true;
	// And the player says it's on its way from the press until the first of them plays (song.js asking): working
	// out which recording each step names comes before any of it is fetched.
	let waiting = true;
	songs.asking++;
	const arrived = () => {
		if ( waiting ) {
			waiting = false;
			songs.asking--;
		}
	};
	try {
		for ( const step of plays || [] ) {
			await one( step );
		}
	} finally {
		songs.wayComing = false;
		arrived();
	}
	return first === null ? null : { played: first, queued };

	async function one( step ) {
		let cid;
		try {
			cid = await settled( step.play, step.song );
		} catch ( err ) {
			console.warn( 'Passing over a song of the way that will not settle:', step.play, err );
			return;
		}
		if ( ! cid || names.includes( cid ) ) {
			return;
		}
		try {
			if ( first === null ) {
				usePickerStore().giveWay();
				useLayoutStore().openDock();
				await songs.playCid( cid, { play: true } );
				arrived();
				await playerStands();
				first = cid;
			} else {
				usePickerStore().giveWay();
				walk.mark( cid, { ...( step.via || {} ), why: 'trail' } );
				if ( await songs.queueCid( cid ) ) {
					queued++;
				}
			}
			names.push( cid );
		} catch ( err ) {
			console.warn( 'Passing over a song of the way that will not load:', cid, err );
		}
	}
}

/**
 * A track named somewhere that is about getting there rather than about
 * hearing it now: the record's own row of tracks, under a song.
 *
 * Justin's item 20, 15 Nov 2026: "Clicking that ought to change to that
 * page. It ought to only start playing that song if nothing is currently
 * playing." So the pane goes to the track's song page, and the music is
 * interrupted only when there is no music.
 */
export async function openTrack( cid ) {
	const layout = useLayoutStore();
	const pane = usePaneStore();
	const player = usePlayerStore();
	const songs = useSongStore();

	const page = await wiki.songPageOf( cid, null ).catch( () => null );
	if ( page ) {
		// Going somewhere yourself is the end of traverse mode, as every
		// other navigation in the pane is.
		layout.stopTraversing();
		pane.open( page );
	}
	if ( player.playing ) {
		return;
	}
	layout.openDock();
	try {
		await songs.playCid( cid, { play: true } );
	} catch ( err ) {
		console.warn( 'Could not play', cid, 'in the dock', err );
	}
}

/**
 * Listen next.
 *
 * Next means next: whatever the rabbithole lined up by itself stands
 * aside first, so the song a person asked for is the one that plays when
 * this one ends. It landed second, behind the quest's pick (re,
 * #rabbithole, 15 Nov 2026).
 */
export async function queueTrack( cid, button ) {
	const songs = useSongStore();
	if ( songs.queuedCids.includes( cid ) ) {
		flashButton( button, 'already queued' );
		return;
	}
	flashButton( button, 'queuing…' );
	usePickerStore().giveWay();
	// Queued next is how it connects to what is playing (Justin, 15 Nov
	// 2026): the walk says so, or the song would read as played cold and
	// close the rabbithole.
	useWalkStore().mark( cid, { why: 'next' } );
	try {
		await songs.queueCid( cid );
	} catch ( err ) {
		console.warn( 'Could not queue', cid, err );
		flashButton( button, 'could not load that track' );
		return;
	}
	const waiting = songs.queuedCids.length;
	flashButton( button, waiting === 1 ? 'queued — plays next' : 'queued — ' + waiting + ' waiting' );
}

/**
 * A trail whose songs along the way the rabbithole may hand out. The song
 * it ends on was asked for by name, so it plays whatever its state; a song
 * passed through on the way was not, so it has to be in production
 * (wiki/api.js, STATES). Found by asking again without each song that is
 * not: the graph is small, and only the songs a trail would use are asked
 * about.
 *
 * @param {Object} graph The performer graph.
 * @param {string} from The song page it starts on.
 * @param {string} to The song page asked for.
 * @param {Function} ready Async: may this song page's recording be handed out?
 * @return {Promise<?Array>} The hops, or null when there is no such way.
 */
export async function readyTrail( graph, from, to, ready ) {
	const avoidSongs = [];
	for ( ;; ) {
		const hops = findTrail( graph, from, to, { avoidSongs } );
		if ( ! hops ) {
			return null;
		}
		let clear = true;
		for ( const hop of hops ) {
			if ( hop.to !== to && ! await ready( hop.to ) ) {
				avoidSongs.push( hop.to );
				clear = false;
			}
		}
		if ( clear ) {
			return hops;
		}
	}
}

/**
 * Find me a rabbithole from what is playing to a song, through the people
 * who played on both, and queue the songs along the way.
 *
 * @param {?string} target The song's page, e.g. "Song:Barlows".
 * @param {Function} say Called with each thing worth saying as it happens.
 * @return {?{hops: number, queued: number}} Null when there was no trail.
 */
export async function queueTrail( target, say = () => {} ) {
	const songs = useSongStore();
	const pane = usePaneStore();

	const from = songs.current && songs.current.title ? 'Song:' + songs.current.title : null;

	if ( ! from ) {
		say( 'nothing playing to start from' );
		return null;
	}
	if ( ! target || from === target ) {
		say( 'you are already here' );
		return null;
	}

	say( 'looking…' );
	const graph = await performerGraph();
	const hops = await readyTrail( graph, from, target, async ( song ) => songs.isReady( await songCid( song ) ) );
	if ( ! hops ) {
		say( 'no way there from here' );
		return null;
	}

	pane.trail = { from, hops };

	// The trail is the way to the song you asked for: the rabbithole's own
	// pick stands aside so the first hop plays next.
	usePickerStore().giveWay();

	const walk = useWalkStore();
	const queued = [];
	for ( const [ i, song ] of trailSongs( from, hops ).slice( 1 ).entries() ) {
		const cid = await songCid( song );
		if ( ! cid || songs.queuedCids.includes( cid ) ) {
			continue;
		}
		// Each song on the trail is reached through the person its hop names.
		walk.mark( cid, { name: hops[ i ].via, instrument: hops[ i ].instrument || null, why: 'trail' } );
		try {
			if ( await songs.queueCid( cid ) ) {
				queued.push( song );
			}
		} catch ( err ) {
			console.warn( 'Could not queue', song, err );
		}
	}
	say( hops.length + ' hop' + ( hops.length === 1 ? '' : 's' ) + ', ' + queued.length + ' queued' );
	return { hops: hops.length, queued: queued.length };
}

/** The trail button on a song's page: a rabbithole to the page on screen. */
export async function trailToHere( button ) {
	const pane = usePaneStore();
	return queueTrail( pane.shownSongTitle, ( message ) => flashButton( button, message ) );
}

/**
 * "Chase to here" in the dialogue: a rabbithole from what is playing to the
 * track that was clicked, wherever its link was (Justin's item 15).
 */
export async function trailToTrack( cid, say = () => {} ) {
	const page = await wiki.songPageOf( cid, null ).catch( () => null );
	if ( ! page ) {
		say( 'no song page for that track to trail to' );
		return null;
	}
	return queueTrail( page, say );
}

/** What a Listen button's href asks for: {cid, action, song} or null; song, the one of a tape it names whole. */
export function listenRequest( href ) {
	try {
		const url = new URL( href, window.location.origin );
		if ( ! url.pathname.includes( '/rabbithole/' ) ) {
			return null;
		}
		const cid = url.searchParams.get( 'track' );
		if ( ! cid ) {
			return null;
		}
		return { cid, action: url.searchParams.get( 'action' ), song: url.searchParams.get( 'song' ) };
	} catch ( err ) {
		return null;
	}
}
