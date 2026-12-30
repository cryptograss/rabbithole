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

import { buildGraph, findTrail, trailSongs, widened } from '../trail.js';
import * as wiki from './api.js';
import { archiveItem, archiveName, archiveParts, archiveTitle, baconGraph, isArchiveTrack, settleArchive, songOfTape, tracksOf, wholeTape } from './archive.js';
import { isTalkTrack, talkTitle } from './talks.js';

/** What a track with no page of its own is called: a tape's song as its taper called it, a talk as its episode is. */
const calledOf = async ( cid ) => ( isArchiveTrack( cid ) ? archiveTitle( cid ).catch( () => null ) : isTalkTrack( cid ) ? talkTitle( cid ) : null );
import { greenNodes } from './live.js';
import { useSongStore } from '../stores/song.js';
import { usePaneStore } from '../stores/pane.js';
import { useLayoutStore } from '../stores/layout.js';
import { useListenStore } from '../stores/listen.js';
import { usePlayerStore } from '../stores/player.js';
import { useShowMenuStore } from '../stores/showmenu.js';
import { useWalkStore, WHOLE_WHY } from '../stores/walk.js';
// The picker store imports this module in turn, for the performer graph.
// Both sides reach for the other only inside a function, by which time
// each module has finished loading.
import { usePickerStore } from '../stores/picker.js';
import { useRatingsStore } from '../stores/ratings.js';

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
 * @param {Function} [choose] One of a list; by default at random, the ones the listener rates likelier (ratings.js).
 * @return {Promise<?string>} The track it played, or null where none is ready.
 */
export async function playSomething( choose = useRatingsStore().choose ) {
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
 * A tape on archive.org named whole, with a song of it, is settled on that
 * song first (wiki/archive.js). With no song said it is the show that was
 * asked for, and its list opens, on or not on (Justin, #connectome, 30 Dec
 * 2026, 16:24Z: "if I come across a show on a graph, and I click the play
 * button, I'd rather have it bring up the show list and let me 'now, next,
 * chase' it instead of just assuming I want the first track").
 *
 * @param {string} cid The recording asked for.
 * @param {?Object} via Who was followed to it, where that is known.
 * @param {?string} song The song asked for, where the name is a whole tape's.
 * @param {Object} [how]
 * @param {boolean} [how.menu] False: a show plays without its list (a visit by its link, WikiPane.vue).
 */
export async function askOrPlay( cid, via = null, song = null, { menu = true } = {} ) {
	if ( menu && ! song && isArchiveTrack( cid ) && ! archiveParts( cid ).file ) {
		await useShowMenuStore().open( cid, { via } );
		return;
	}
	cid = await settled( cid, song );
	const listen = useListenStore();
	if ( interrupts( cid ) ) {
		// A song of a tape has no page to be called by: it is called what the taper called it.
		await listen.ask( cid, await calledOf( cid ), via );
		return;
	}
	const player = usePlayerStore();
	if ( player.song && player.song._trackCid === cid && linedUp().length ) {
		player.model.seekToTime( 0 );                                // the song on now: from its top, what is lined up still behind it
		player.model.play();
		return;
	}
	if ( via ) {
		useWalkStore().mark( cid, via );
	}
	await playTrackInDock( cid );
}

/**
 * Whether playing this now would cut something off: a track is on, and it
 * is not this one. The one test every play button answers to, so that no
 * door plays over a song without asking.
 *
 * Paused, it would too, where a rabbithole is being made: with songs lined
 * up by hand a play took all of them away, without a word (Justin,
 * #connectome, 30 Dec 2026, 17:50Z: "thinking of _authoring_ a rabbithole,
 * I need an easier / more obvious way to hop around and add steps").
 */
export function interrupts( cid ) {
	const player = usePlayerStore();
	return ( !! player.playing || ( !! player.song && linedUp().length > 0 ) ) && cid !== ( player.song && player.song._trackCid );
}

/**
 * A play pressed in the deliveries: put the question where it would cut
 * something off, and say so. The deliveries played whatever was pressed,
 * at once, over the song that was on, and the rabbithole ended there
 * (Justin, #rabbithole, 17 Dec 2026, 01:33Z: "instead of immediately ending
 * the old rabbithole and starting a new one, it needs to pop up the "now",
 * "next", "chase" menu").
 *
 * @param {string} cid What was pressed: a video, a song, or a record's first song.
 * @param {Object} [what]
 * @param {?string} [what.name] What the deliveries call it, since most of it has no Song page to be called by.
 * @param {string[]} [what.rest] The rest of its record, to follow it whichever answer is given.
 * @return {boolean} True where the question was put, and nothing is to be played yet.
 */
export function askFirst( cid, { name = null, rest = [] } = {} ) {
	if ( ! interrupts( cid ) ) {
		return false;
	}
	useListenStore().ask( cid, name, null, rest );
	return true;
}

/**
 * The rest of a record, lined up behind its first song in the record's own
 * order. Each is reached by being next on the record, and the walk is told
 * so, or it would read them as played cold. One that will not load is skipped.
 *
 * @param {string[]} cids In the order they play.
 * @param {string} [why] What joins each to the one before it.
 * @param {Object} [how]
 * @param {?string} [how.after] The recording they go straight after, one behind the other (null: the song on now);
 *   left out, behind everything waiting.
 */
export async function queueBehind( cids, why = 'record', { after } = {} ) {
	const songs = useSongStore();
	const walk = useWalkStore();
	for ( const cid of cids || [] ) {
		walk.mark( cid, { why } );
		try {
			await songs.queueCid( cid, after === undefined ? {} : { after } );
			after = after === undefined ? after : cid;
		} catch ( err ) {
			walk.forget( cid );
			console.warn( 'Skipping a song that will not load:', cid, err );
		}
	}
}

/**
 * This song now, in the place of the one on: the rabbithole comes here from the song before that one, and that one is
 * out of it, not to be handed out again (Justin, #connectome, 30 Dec 2026, 16:24Z: "There are times when I just don't
 * like (and don't want the rabbithole dug to) a song that gets chosen. I want to be able to "instead" a different song,
 * and not only have it play now, but also direct the rabbithole to this song instead, and not include the one that had
 * been selected at all"). It was a fourth answer beside "Play now", which emptied the queue and began a rabbithole of its
 * own; it is what now does since 17:50Z the same day ("I don't need "now" - I really only ever want "instead". So let's
 * just make the "now" button perform the "instead" function and get rid of "instead""). A rabbithole of one's own begins
 * from the drawer, "start a new one".
 *
 * On the walk it is jumped to from the song before the one sent away, and how those two join is said by who is on them. What a person lined up stays, behind it. The rabbithole's own pick, reached from
 * the song sent away, stands aside, and another is chosen from this one as it comes on (stores/picker.js).
 *
 * @param {string} cid The recording.
 * @param {Object} [how]
 * @param {function(?Object): string} [how.why] What joins it to the hop before it (stores/walk.js before): now, or the
 *   show or the record both are of.
 * @param {string[]} [how.rest] What follows it, a show or a record asked for whole. @param {string} [how.restWhy] What joins them.
 * @param {?Object} [how.rabbit] The picker whose play button asked, { name, pick }: the chase of them, from this song.
 * @return {Promise<boolean>} Whether it plays; where it won't load, the song on now stays, and stays in the walk.
 */
export async function playInstead( cid, { why = () => 'now', rest = [], restWhy = 'record', rabbit = null } = {} ) {
	const player = usePlayerStore(), songs = useSongStore(), walk = useWalkStore(), picker = usePickerStore();
	const on = player.song;
	let lined = true;
	useLayoutStore().openDock();
	songs.asking++;
	try {
		if ( rabbit ) {
			await picker.chase( rabbit.name, null, { pick: rabbit.pick } );
		} else {
			// (asked once the song is read: until then nothing has changed, and where it won't load nothing does)
			lined = await songs.queueCid( cid, { after: null, still: () => {
				picker.giveWay();
				return true;
			} } );
		}
	} catch ( err ) {
		console.warn( 'Could not play', cid, 'instead', err );
		return false;
	} finally {
		songs.asking--;
	}
	// (by the name the player has it by: what was asked for may be another name for it)
	const [ next, then ] = songs.queuedCids;
	if ( ! lined || ! next ) {
		return false;
	}
	const before = walk.before( on._trackCid );
	walk.mark( next, ! before ? null : rabbit ? { ...walk.markOf( next ), why: 'chase' } : { why: why( before ) } );
	fromHere( then );
	walk.drop( on._trackCid, on.title );
	player.model.playNext();
	player.model.dropBehind( on._trackCid );
	await queueBehind( rest, restWhy, { after: next } );
	return true;
}

/** A song of a trail that another has come in front of: whoever its trail named was on the song before it then, and may
 *  not be on this one. It is said as somebody followed, which a graph holds against who is on the two (K.stepJoins). */
function fromHere( cid ) {
	const walk = useWalkStore(), said = cid ? walk.markOf( cid ) : null;
	if ( said && said.why === 'trail' ) {
		walk.mark( cid, { ...said, why: 'followed' } );
	}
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

/** How many songs one press may line up, a tape played whole being many: a long night is thirty. */
const WHOLE_CAP = 60;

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
 * A show or a record played whole comes the same way (Justin, #connectome, 15 Dec 2026, 23:12Z: a play button on
 * a show's bacon graph, and full records "that are anthologies and might not have a common picker from one track
 * to the next"): its tracks in running order, a tape named `whole` being every song of it (archive.js wholeTape),
 * and each after the first joined to the one before by `why`, the record or the night, not by a picker.
 *
 * @param {Array<{play: string, song: ?string, via: ?Object, whole: ?boolean}>} plays walk.js drawerDoes's `way`.
 * @param {Object} [how]
 * @param {?string} [how.why] What joins each song to the one before it, played whole: 'record' or 'show'
 *   (walk.js WHOLE_WHY); without it, the way walked ('trail').
 * @param {boolean} [how.menu] A show's or a record's menu may open; false, it plays (a visit by its link, WikiPane.vue).
 * @param {?string} [how.title] What the graph calls it, for a record's menu to say.
 * @return {Promise<?{played: string, queued: number}>} Null when none of it would play. A show or a record played
 *   whole over a song that is on is asked about instead: {asked: cid, queued: 0}; a show's tape opens its menu: {menu: item, queued: 0},
 *   as a record of more than one track does: {menu: title, queued: 0}.
 */
export async function playWay( plays, { why = null, menu = true, title = null } = {} ) {
	const songs = useSongStore();
	const walk = useWalkStore();
	// A record played whole (or a show with no tape to list), while a song is on: the question first, as every other play button puts it,
	// the rest of it to follow its first song whichever answer is given (ListenChoice). It played at once, cold, and
	// the rabbithole ended there (Justin, #connectome, 17 Dec 2026, 03:57Z: "I clicked the big play button at the
	// center node, and it immediately deleted my old rabbithole and started a new one, instead of bringing up the
	// "now, next, chase" menu"). A way walked through the graph ("Play this rabbithole") is its own asking.
	// A show: its menu, the full show, the rest of it and each song, each with now, next and chase (Justin,
	// #connectome, 17 Dec 2026, 04:50Z: "for full shows, wherever they appear, let's have a dropdown menu";
	// components/ShowMenu.vue). With nothing on, its rows only play.
	const tape = menu && why === 'show' ? ( plays || [] ).find( ( s ) => s && s.whole && isArchiveTrack( s.play ) && ! archiveParts( s.play ).file ) : null;
	if ( tape ) {
		await useShowMenuStore().open( tape.play );
		return { menu: archiveParts( tape.play ).item, queued: 0 };
	}
	// A record: the same menu, its tracks as the graph sent them, a song on or not (Justin, #connectome, 29 Dec 2026,
	// 03:59Z: "rather than just playing right away, it makes more sense to show the track list with now/next/chase,
	// like we do for a show"). A record with one track that plays is a song, and asked for as one.
	if ( menu && why === 'record' ) {
		const all = await wholeOf( plays );
		if ( all.length > 1 ) {
			const songsOn = await Promise.all( all.map( async ( t ) => ( { cid: t.cid, title: t.song || await calledOf( t.cid ) } ) ) );
			useShowMenuStore().openRecord( { title, songs: songsOn } );
			return { menu: title || 'record', queued: 0 };
		}
	}
	if ( why && WHOLE_WHY.includes( why ) && ( usePlayerStore().playing || linedUp().length ) ) {
		const all = await wholeOf( plays );
		if ( all.length && interrupts( all[ 0 ].cid ) ) {
			const [ head, ...rest ] = all;
			const name = head.song || await calledOf( head.cid );
			const after = rest.length ? 'and the ' + ( rest.length === 1 ? 'song' : rest.length + ' songs' ) + ' after it '
				+ ( why === 'show' ? 'that night' : 'on the record' ) : null;
			await useListenStore().ask( head.cid, name, head.via || null, rest.map( ( r ) => r.cid ), why, after );
			return { asked: head.cid, queued: 0 };
		}
	}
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
			if ( step && step.whole && isArchiveTrack( step.play ) && ! archiveParts( step.play ).file ) {
				let songsOf = [];
				try {
					songsOf = await wholeTape( step.play );
				} catch ( err ) {
					console.warn( 'Passing over a tape that archive.org will not list:', step.play, err );
				}
				for ( const name of songsOf.slice( 0, WHOLE_CAP - names.length ) ) {
					await one( { play: name, song: null, via: step.via } );
				}
			} else if ( names.length < WHOLE_CAP ) {
				await one( step );
			}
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
				walk.mark( cid, { ...( step.via || {} ), why: why || 'trail' } );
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
 * A show's or a record's songs, settled, in running order, as playWay would play them: a tape named whole is every
 * song of it; one that won't list or settle is passed over, and none comes twice. At most WHOLE_CAP.
 *
 * @return {Promise<Array<{cid: string, song: ?string, via: ?Object}>>}
 */
async function wholeOf( plays ) {
	const out = [];
	const add = async ( play, song, via ) => {
		if ( out.length >= WHOLE_CAP ) {
			return;
		}
		try {
			const cid = await settled( play, song );
			if ( cid && ! out.some( ( o ) => o.cid === cid ) ) {
				out.push( { cid, song: song || null, via: via || null } );
			}
		} catch ( err ) {
			console.warn( 'Passing over a song that will not settle:', play, err );
		}
	};
	for ( const step of plays || [] ) {
		if ( ! step ) {
			continue;
		}
		if ( step.whole && isArchiveTrack( step.play ) && ! archiveParts( step.play ).file ) {
			let songsOf = [];
			try {
				songsOf = await wholeTape( step.play );
			} catch ( err ) {
				console.warn( 'Passing over a tape that archive.org will not list:', step.play, err );
			}
			for ( const name of songsOf ) {
				await add( name, null, step.via );
			}
		} else {
			await add( step.play, step.song, step.via );
		}
	}
	return out;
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
 * What is lined up behind the song on now, by a person's asking: the rest of a show or a record, songs asked for next,
 * a trail. The rabbithole's own pick is none of it: that stands aside for whatever is asked for. A chase goes behind all
 * of it, and while there is any can be sent straight after this song instead (components/WhereNext.vue).
 *
 * @return {string[]} The recordings, in the order they play.
 */
export function linedUp() {
	const ours = usePickerStore().ours, walk = useWalkStore();
	return ( useSongStore().queuedCids || [] ).filter( ( cid ) => {
		const mark = walk.markOf( cid );
		return cid !== ours && ! ( mark && typeof mark.step === 'number' );
	} );
}

/**
 * Listen next.
 *
 * Next means next: whatever the rabbithole lined up by itself stands
 * aside first, so the song a person asked for is the one that plays when
 * this one ends. It landed second, behind the quest's pick (re,
 * #rabbithole, 15 Nov 2026); and behind the rest of a show, which it goes
 * ahead of now (Justin, #connectome, 30 Dec 2026, 05:03Z: "it will play
 * immediately after instead of playing the fifth song").
 *
 * @param {string} cid The recording.
 * @param {?HTMLElement} [button] What was pressed, to say so on.
 * @return {Promise<boolean>} Whether it is lined up; false where it would not load.
 */
export async function queueTrack( cid, button ) {
	const songs = useSongStore();
	flashButton( button, 'queuing…' );
	usePickerStore().giveWay();
	// Queued next is how it connects to what is playing (Justin, 15 Nov
	// 2026): the walk says so, or the song would read as played cold and
	// close the rabbithole.
	useWalkStore().mark( cid, { why: 'next' } );
	try {
		await songs.queueCid( cid, { after: null } );
	} catch ( err ) {
		console.warn( 'Could not queue', cid, err );
		useWalkStore().forget( cid );
		flashButton( button, 'could not load that track' );
		return false;
	}
	fromHere( songs.queuedCids[ 1 ] );
	flashButton( button, 'queued — plays next' );
	return true;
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
		const hops = findTrail( graph, from, to, { avoidSongs, shortest: true } );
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
 * Where a trail starts: the song on now, as a place in the graph. A studio song is its Song page, where the
 * performer graph has it; anything else -- a song of a tape, a track with no page -- is a place of its own, its
 * band who the player says is on it. Pure.
 *
 * @param {Object} graph The performer graph.
 * @param {?Object} song The song on now (songs.current).
 * @param {?string} [songPage] Its Song page, where the wiki says one: a track's title is not always its page's
 *   ("Barlows" is Song:Barlow's Jig).
 * @return {?{key: string, name: string, places: Object}} Null where nothing is on, or nobody is known on it.
 */
export function trailStart( graph, song, songPage = null ) {
	if ( ! song ) {
		return null;
	}
	const cid = song._trackCid || null;
	const page = songPage || ( song.title ? 'Song:' + song.title : null );
	if ( page && ! isArchiveTrack( cid ) && ! isTalkTrack( cid ) && graph.band && graph.band[ page ] ) {
		return { key: page, name: song.title, places: {} };
	}
	const band = bandOf( song.ensemble );
	return cid && Object.keys( band ).length ? { key: cid, name: song.title || cid, places: { [ cid ]: band } } : null;
}

/** A track's ensemble as a place's band: { name: [what they play] }, names only where it says nothing more. Pure. */
export function bandOf( ensemble ) {
	const band = {};
	for ( const [ name, roles ] of Object.entries( ensemble || {} ) ) {
		if ( name && name.trim() ) {
			band[ name.trim() ] = Array.isArray( roles ) ? roles.filter( ( r ) => typeof r === 'string' ) : [];
		}
	}
	return band;
}

/**
 * The recording a place on a trail plays: a Song page's track; a song of a tape named whole that this rabbithole
 * has not heard (`skip`), a song's length where it has one; or the place itself, a track named by its own name.
 *
 * @return {Promise<?{cid: string, name: ?string}>}
 */
async function stopOf( key, skip ) {
	if ( key.startsWith( 'Song:' ) ) {
		const cid = await songCid( key );
		return cid ? { cid, name: key.replace( /^Song:/, '' ) } : null;
	}
	if ( isArchiveTrack( key ) && ! archiveParts( key ).file ) {
		const { item } = archiveParts( key );
		const heard = new Set( [ ...skip ].filter( isArchiveTrack ).map( archiveParts ).filter( ( p ) => p.item === item && p.file ).map( ( p ) => p.file ) );
		const track = songOfTape( tracksOf( await archiveItem( item ) ), { skip: heard } );
		return track ? { cid: archiveName( item, track.file ), name: track.title } : null;
	}
	return { cid: key, name: null };
}

/**
 * Find me a rabbithole from what is playing to a song, through the people
 * who played on both, and queue the songs along the way.
 *
 * The way may pass through the green lines as well as the studio songs --
 * a tape whose licence lets anyone host it, a song of it played -- and may
 * start on one, and end on a track with no Song page at all, given as a
 * place of its own (Justin, #connectome, 15 Dec 2026, 23:12Z: "even if
 * there's no _song_ page, we can still craft a rabbithole to get there").
 *
 * @param {?string} target The song's page, e.g. "Song:Barlows"; or a track's own name, with `place`.
 * @param {Function} say Called with each thing worth saying as it happens.
 * @param {Object} [how]
 * @param {?Object} [how.place] The target's band, where it is no Song page: { name: [instruments] }.
 * @param {?string} [how.name] What the target is called, where it is no Song page.
 * @param {?string} [how.cut] The recording that was pressed, where it was one: its page may play another.
 * @param {boolean} [how.last] On the end of the rabbithole: from the last song lined up, and behind it, which is how a
 *   chase goes unless it is told otherwise (Justin, #connectome, 30 Dec 2026, 17:50Z: ""chase" puts the song (and
 *   whatever songs are needed to chase to it) right after the current playing song, rather than at the end of the
 *   rabbithole. I think that by default, it needs to go at the end"). False: straight after the song on now.
 * @return {?{hops: number, queued: number, end: ?string, warp: ?boolean}} Null when nothing was lined up. `end`: the last
 *   recording of it, for what follows to go after. `warp`: nothing playable joins the two, and the song goes there all the
 *   same, the walk saying so, as the rabbit's do (stores/picker.js sentVia): a step asked for is a step made.
 */
export async function queueTrail( target, say = () => {}, { place = null, name = null, last = true, cut = null } = {} ) {
	const songs = useSongStore();
	const pane = usePaneStore();

	if ( ! songs.current ) {
		say( 'nothing playing to start from' );
		return null;
	}

	say( 'looking…' );
	const waiting = last ? linedUp().at( -1 ) : null;
	const from = ( waiting && usePlayerStore().upNext.find( ( s ) => s._trackCid === waiting ) ) || songs.current;
	const cid = ! target ? null : cut ? cut : target.startsWith( 'Song:' ) ? await songCid( target ).catch( () => null ) : target;
	if ( cid && last && linedUp().includes( cid ) ) {
		say( cid === waiting ? 'it is the last song lined up already' : 'it is lined up already' );
		return null;
	}
	const [ performers, bacon, here ] = await whereFrom( from );
	const known = ( performers.band || {} )[ target ];
	if ( cid && target !== cid && ( ! known || ( cut && cut !== await songCid( target ).catch( () => null ) ) ) ) {
		// Its Song page says nothing of who is on it (Song:Reuben's Train, a traditional), or is of another recording of it
		// than the one asked for (Barlow's Jig is on Vowel Sounds and on 4masks): who is on the recording itself.
		const track = await wiki.loadTrack( cid ).catch( () => null ), band = bandOf( track && track.ensemble );
		place = Object.keys( band ).length ? band : known || {};
		name = name || ( track && track.title ) || target.replace( /^Song:/, '' );
		target = cid;
	}
	if ( ! target || ( here && here.key === target ) ) {
		say( 'you are already here' );
		return null;
	}
	if ( ! here ) {
		return warpTo( cid, say, last );
	}
	// The tapes a rabbithole may pass through; not the one it starts on or the one it ends on, by another song of it.
	const tapes = greenNodes( bacon );
	for ( const end of [ here.key, target ] ) {
		if ( isArchiveTrack( end ) ) {
			delete tapes[ archiveName( archiveParts( end ).item ) ];
		}
	}
	const graph = widened( performers, { ...tapes, ...here.places, ...( place ? { [ target ]: place } : {} ) } );
	// A song lined up already can't be lined up again between two others, so the way goes round it, where there is one.
	const round = ( on ) => readyTrail( graph, here.key, target, async ( key ) => isArchiveTrack( key ) ||
		( ! on.includes( await songCid( key ) ) && await songs.isReady( await songCid( key ) ) ) );
	const hops = await round( last ? songs.queuedCids : [] ) || ( last ? await round( [] ) : null );
	if ( ! hops ) {
		return warpTo( cid, say, last );
	}

	// The trail is the way to the song you asked for: the rabbithole's own
	// pick stands aside so the first hop plays next.
	usePickerStore().giveWay();

	const walk = useWalkStore();
	const skip = new Set( [ ...walk.hops, ...( walk.cut || [] ) ].map( ( hop ) => hop.cid ).concat( songs.queuedCids ) );
	const queued = [];
	const shown = [];
	// Each straight after the one before it, the first after the song on now: whatever was lined up comes after the
	// song asked for. It went behind all of it, by a way worked out from the song on now, so no two of them met.
	let after = null;
	for ( const [ i, key ] of trailSongs( here.key, hops ).slice( 1 ).entries() ) {
		let stop = null;
		try {
			stop = await stopOf( key, skip );
		} catch ( err ) {
			console.warn( 'No song to play at', key, err );
		}
		shown.push( { ...hops[ i ], to: ( stop && stop.name ) || ( key === target ? name : null ) || key } );
		if ( ! stop || ! stop.cid || ( last && songs.queuedCids.includes( stop.cid ) ) ) {
			continue;
		}
		skip.add( stop.cid );
		// Each song on the trail is reached through the person its hop names.
		walk.mark( stop.cid, { name: hops[ i ].via, instrument: hops[ i ].instrument || null, why: 'trail' } );
		try {
			if ( await songs.queueCid( stop.cid, last ? {} : { after } ) ) {
				queued.push( stop.cid );
				after = stop.cid;
			}
		} catch ( err ) {
			console.warn( 'Could not queue', key, err );
		}
	}
	pane.trail = { from: here.name, hops: shown };
	tellLined( queued, last );
	say( hops.length + ' hop' + ( hops.length === 1 ? '' : 's' ) + ', ' + queued.length + ' queued' );
	return { hops: hops.length, queued: queued.length, end: queued.at( -1 ) || null };
}

/** What a chase lined up, said under the player (components/RabbitMoved.vue): the question is gone by then, and on a
 *  graph nothing else shows that it took. */
function tellLined( cids, last, warp = false ) {
	const coming = usePlayerStore().upNext || [];
	const names = cids.map( ( cid ) => ( coming.find( ( s ) => s._trackCid === cid ) || {} ).title ).filter( Boolean );
	if ( names.length ) {
		usePickerStore().moved = { lined: names, last: last && linedUp().length > cids.length, warp };
	}
}

/** A song nothing playable joins to the one it follows, lined up there all the same, and said on the walk to be a warp. */
async function warpTo( cid, say, last ) {
	const songs = useSongStore(), walk = useWalkStore();
	if ( ! cid ) {
		say( 'no way there from here' );
		return null;
	}
	usePickerStore().giveWay();
	walk.mark( cid, { why: 'warp' } );
	try {
		await songs.queueCid( cid, last ? {} : { after: null } );
	} catch ( err ) {
		console.warn( 'Could not queue', cid, err );
		walk.forget( cid );
		say( 'could not load that track' );
		return null;
	}
	tellLined( [ cid ], last, true );
	say( 'nothing playable joins them, so the rabbit warps' );
	return { hops: 0, queued: 1, end: cid, warp: true };
}

/** The performer graph, graph.json, and where a trail from this song starts (trailStart). */
async function whereFrom( song ) {
	const on = song && song._trackCid;
	const [ performers, bacon, page ] = await Promise.all( [ performerGraph(), baconGraph(),
		on && ! isArchiveTrack( on ) && ! isTalkTrack( on ) ? wiki.songPageOf( on, null ).catch( () => null ) : null ] );
	return [ performers, bacon, trailStart( performers, song, page ) ];
}

/**
 * The next song on the shortest way from the song on now to a picker who isn't on it and shares no playable song with
 * anybody who is: the first of the songs between, reached through one of this song's band. A chase that has further to
 * go than one song asks again from each it comes to (stores/picker.js reachFor).
 *
 * @param {string} name The picker, as their page is called.
 * @param {Object} [how]
 * @param {boolean} [how.records] The way may go through studio songs. @param {boolean} [how.shows] And through tapes.
 * @return {Promise<?{song: string, cid: string, with: string, hops: number}>} `with`: whom it is reached through.
 *   Null where there is no way, or where they are on this song.
 */
export async function towards( name, { records = true, shows = true } = {} ) {
	const songs = useSongStore(), walk = useWalkStore();
	if ( ! songs.current || ! ( records || shows ) ) {
		return null;
	}
	const [ performers, bacon, here ] = await whereFrom( songs.current );
	if ( ! here ) {
		return null;
	}
	const heard = new Set( [ ...walk.hops, ...( walk.cut || [] ) ].map( ( hop ) => hop.cid ).concat( songs.queuedCids, songs.current._trackCid || [] ) );
	const tapes = shows ? greenNodes( bacon ) : {};
	if ( isArchiveTrack( here.key ) ) {
		delete tapes[ archiveName( archiveParts( here.key ).item ) ];
	}
	// The picker as a place of their own, with nobody else in it: the way to it ends on a song of theirs.
	const goal = 'picker:' + name;
	const graph = widened( performers, { ...tapes, ...here.places, [ goal ]: { [ name ]: [] } } );
	const hops = await readyTrail( graph, here.key, goal, async ( key ) => {
		if ( isArchiveTrack( key ) ) {
			return true;
		}
		const cid = records ? await songCid( key ) : null;
		return !! cid && ! heard.has( cid ) && await songs.isReady( cid );
	} );
	if ( ! hops || hops.length < 2 ) {
		return null;
	}
	try {
		const stop = await stopOf( hops[ 0 ].to, heard );
		// (a studio song by its page, as the picker store knows its songs; a tape's by what the taper called it)
		return stop && stop.cid ? { song: hops[ 0 ].to.startsWith( 'Song:' ) ? hops[ 0 ].to : stop.name || hops[ 0 ].to, cid: stop.cid,
			with: hops[ 0 ].via, hops: hops.length - 1 } : null;
	} catch ( err ) {
		console.warn( 'No song to play at', hops[ 0 ].to, err );
		return null;
	}
}

/** The trail button on a song's page: a rabbithole to the page on screen. */
export async function trailToHere( button ) {
	const pane = usePaneStore();
	return queueTrail( pane.shownSongTitle, ( message ) => flashButton( button, message ) );
}

/**
 * "Chase to here" in the dialogue: a rabbithole from what is playing to the
 * track that was clicked, wherever its link was (Justin's item 15). A track
 * with a Song page is that page; one without -- a song of a tape, most of
 * the time -- is a place of its own, who is on it what the player would say
 * (Justin, #connectome, 15 Dec 2026, 23:12Z: "If I find a song from the show
 * and click play, and then "Chase to Here", I get "no song page for that
 * track to trail to". OK, but even if there's no _song_ page, we can still
 * craft a rabbithole to get there").
 */
export async function trailToTrack( cid, say = () => {}, { last = true } = {} ) {
	const page = await wiki.songPageOf( cid, null ).catch( () => null );
	if ( page ) {
		return queueTrail( page, say, { last, cut: cid } );
	}
	say( 'looking…' );
	let track = null;
	try {
		track = await wiki.loadTrack( cid );
	} catch ( err ) {
		console.warn( 'Could not read who is on', cid, err );
	}
	const place = bandOf( track && track.ensemble );
	return queueTrail( cid, say, { place, name: track.title || null, last } );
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
