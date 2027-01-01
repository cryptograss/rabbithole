/**
 * Who the rabbithole follows to the next song: the picker you chose, or
 * the one the song chose for you.
 *
 * One setting, two states (Justin, #rabbithole, 15 Nov 2026, items 27
 * and 28):
 *
 * - A *chase* is aimed at a picker you picked. Their songs play, one after
 *   another, until you stop. Justin, 7 Nov 2026: "It's not obvious how to
 *   follow a picker, nor what song will play next if I do." So the offer
 *   is made where you meet a picker, on their page, and it names the song
 *   before you take it.
 * - A *quest* is the rest of the time, which is most of it: every song
 *   hands you one of its own band, somebody this rabbithole has not
 *   followed yet where there is one (questOrder), and that picker's next
 *   song is what plays when this one ends. A picker with nothing left to
 *   play is passed over.
 *
 * Either way one song is lined up behind what is playing, never more, so a
 * song that ends goes to the next song, no matter what (item 28). When
 * neither a chase nor a quest can name one -- a picker played out, a band
 * played out -- any charted track this rabbithole has not heard does.
 *
 * Those two states are the rabbit's two (Justin, #connectome, 7 Dec 2026,
 * 22:01Z: "we need two rabbit states - an automatic one (which can change
 * according to priority) and a specified one (which only changes when there
 * are no more tracks available for that picker)"). A quest is the automatic
 * rabbit, drawn in outline; a chase is the specified one, the white rabbit.
 * A specified rabbit that runs out moves to another of the band, and is
 * automatic from there: nobody specified them.
 *
 * What a picker has to play, in the order it is reached for (same message:
 * "we're prioritizing copyleft studio work ... if the rabbit is on a picker
 * who's only copyleft studio work has already been played in this
 * rabbithole, then move on to green lines (copyleft live recordings)"):
 * their studio recordings in production; then a song of a tape they are on
 * that is a Permanent Release (wiki/live.js). Which of the two a quest goes
 * to is drawn by lot (reach.js), and an automatic rabbit goes by what was
 * drawn: for a record, to somebody on the song who has studio work this
 * rabbithole has not played; for a show, to anybody on it with a tape.
 *
 * The studio songs come from the wiki's performer graph (Has performer), the same
 * one the rabbithole trail walks; the tapes from the bacon graph's file. What has played comes from the walk
 * (stores/walk.js): it is the record of this rabbithole, and it outlives a
 * refresh.
 */

import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';

import { recordsOn } from '../trail.js';
import { recordsOf, parsePage } from '../wiki/api.js';
import { cardOf } from '../wiki/infobox.js';
import { mixOf, reachOrder, reachesRecords, reachesShows, reachesTalks, readReach, sameMix, writeReach } from '../reach.js';
import { archiveParts, isArchiveTrack } from '../wiki/archive.js';
import { hasGreen, liveAny, liveFor } from '../wiki/live.js';
import { hasTalk, talkAny, talkFor } from '../wiki/talks.js';
import { interrupts, linedUp, performerGraph, songCid, towards } from '../wiki/queue.js';
import { useLayoutStore } from './layout.js';
import { useListenStore } from './listen.js';
import { usePlayerStore } from './player.js';
import { useRatingsStore } from './ratings.js';
import { useSongStore } from './song.js';
import { useWalkStore } from './walk.js';

/** A page title as the graph spells a person: spaces, not underscores. */
export function personName( title ) {
	return title ? title.replace( /_/g, ' ' ).trim() : null;
}

/**
 * How the walk says a hop was made by following someone: who, what they
 * played on the song they led to, as the performer graph has it, and the
 * word for why the two songs connect.
 *
 * The word is the difference between a picker you chose and one a song
 * chose for you, which is what the walk's every line has to say (Justin,
 * 15 Nov 2026: "show _why_ it connected from one song to the next, every
 * single line"). Pure.
 *
 * @param {Object} graph The performer graph.
 * @param {string} song The song page led to.
 * @param {string} name Who was followed.
 * @param {string} why 'chase' or 'quest'; or 'warp', where the rabbit was sent to
 *   a picker nothing playable connects the song on now to.
 */
export function viaPicker( graph, song, name, why ) {
	const instruments = ( ( graph && graph.band && graph.band[ song ] ) || {} )[ name ] || [];
	return { name, instrument: instruments[ 0 ] || null, why };
}

/**
 * The first of a picker's songs worth playing next: not the recording
 * playing, not one already played while following, not one already queued.
 * Pure: give it the songs and a way to find each one's recording.
 *
 * Recordings are compared by CID, never by title. The graph names a song
 * by its Song: page and the track by its own title, and the two differ:
 * "Barlow's Jig" is the track "Barlows". Compared by title, following
 * never saw that Barlows was already playing and queued it again behind
 * itself: "Up next: Barlows · Barlows" (Justin, 11 Nov 2026).
 *
 * And the recording has to be one the picker is on. A song is cut more than
 * once, with different bands: Harry Clark is on Barlow's Jig from Vowel
 * Sounds, and the recording the song's page plays is the one from 4masks,
 * which he is not on. Following him landed there (Justin, 11 Nov 2026).
 * So the names of the recording's record are held against the records the
 * picker's credits on the song are on; when either side is unknown, nothing
 * is ruled out.
 *
 * And the recording has to be one the rabbithole may hand out: in
 * production (wiki/api.js, STATES). A chase and a quest read the
 * performer graph, which holds every song with a credit, charted or not:
 * from August a chase of Harry Clark played Cicada Song, then Moon
 * Factory, which has no chart at all (re, #rabbithole, 16 Nov 2026).
 */
export async function firstPlayable( songsOf, {
	currentCid, playedCids, queuedCids, cidOf, recordsOf = async () => [], recordsOn = () => [], ready = async () => true,
	passed = () => {},
} ) {
	for ( const song of songsOf ) {
		const cid = await cidOf( song );
		if ( ! cid || cid === currentCid || playedCids.has( cid ) || queuedCids.includes( cid ) ) {
			continue;
		}
		if ( ! await ready( cid ) ) {
			continue;
		}
		const names = await recordsOf( cid );
		const theirs = recordsOn( song );
		if ( names.length && theirs.length && ! names.some( ( n ) => theirs.includes( n ) ) ) {
			// Said, not only skipped (blu, #connectome, 19 Dec 2026: Vowel Sounds' record page linked no Release, so
			// its names never met the credits', and a chase passed all ten songs over in silence; Justin ran dry).
			passed( { song, cid, record: names, credited: theirs } );
			continue;
		}
		return { song, cid };
	}
	return null;
}

/** One of them, at random: a quest is not a running order. */
export function anyOf( list ) {
	return list[ Math.floor( Math.random() * list.length ) ];
}

/** All of them, in any order. */
export function inAnyOrder( list ) {
	const out = list.slice();
	for ( let i = out.length - 1; i > 0; i-- ) {
		const j = Math.floor( Math.random() * ( i + 1 ) );
		[ out[ i ], out[ j ] ] = [ out[ j ], out[ i ] ];
	}
	return out;
}

/**
 * How a song the reader sent the rabbit to connects to the song on now, for
 * the walk to say (Justin, #connectome, 7 Dec 2026, 22:01Z: "If, by doing
 * this, you get to a state where there's no playable connection to that
 * picker, then just warp to them and note that on the rabbithole").
 *
 * The picker is on the song on now: it connects through them, a chase. They
 * are not, and the song found has one of this band on it too: it connects
 * through that one. Neither: nothing connects the two, and the walk says
 * the rabbit warped. Pure.
 *
 * @param {Object} graph The performer graph.
 * @param {string} name Who the rabbit was sent to.
 * @param {Object} found What plays next: { song, cid, with }.
 * @param {boolean} here Whether they are on the song on now.
 * @return {Object} viaPicker's.
 */
export function sentVia( graph, name, found, here ) {
	if ( here ) {
		return viaPicker( graph, found.song, name, 'chase' );
	}
	return found.with ? viaPicker( graph, found.song, found.with, 'chase' ) : viaPicker( graph, found.song, name, 'warp' );
}

/**
 * Who of a band a quest turns to first: the ones this rabbithole has not
 * followed anywhere yet, in any order, then the rest, whoever was followed
 * longest ago first.
 *
 * Justin, #connectome, 31 Dec 2026, 21:41Z: "I'm on quest mode and it
 * doesn't seem to be switching pickers. I just listened to like 10 SGP
 * songs in a row, with Sam as the questy-rabbit the whole time ... plenty
 * of his shows had other pickers we hadn't quested yet." A show was asked
 * first of whoever the rabbit was on already, and Sam has 160 tapes.
 *
 * Pure.
 *
 * @param {string[]} names The band.
 * @param {string[]} followed Who has been followed, oldest first (followedIn).
 * @param {Function} [shuffle] The order of the ones never followed; random by default.
 * @return {string[]}
 */
export function questOrder( names, followed = [], shuffle = inAnyOrder ) {
	const when = followed.map( ( name ) => name.toLowerCase() );
	const last = ( name ) => when.lastIndexOf( name.toLowerCase() );
	return shuffle( names ).sort( ( a, b ) => last( a ) - last( b ) );
}

/** Who a walk's hops were come to by following, oldest first. Pure. */
export function followedIn( hops ) {
	return hops.filter( ( hop ) => hop.via && hop.via.name ).map( ( hop ) => hop.via.name );
}

/**
 * Where the rabbit goes when the picker it was chasing has no song left
 * that the rabbithole may hand out and has not played: to another of the
 * band of the song on now who has one.
 *
 * Justin, #connectome, 21 Nov 2026, 01:56Z: "I just heard August and then
 * Paint Exchange, and the rabbit was on Harry. Then new next song. I'm
 * guessing that's because there isn't another Harry song? In that event,
 * the rabbit needs to change to another picker for whom a next song is
 * available."
 *
 * Which of them, when several have one: any, or as `choose` says (moveOn
 * goes by questOrder). Nobody but one with a song: where
 * none of the band has one the rabbit stays where it is, and the floor
 * (lineUpSomething) names the next song. Pure.
 *
 * @param {string[]} names The band of the song on now.
 * @param {Object} [options]
 * @param {?string} [options.from] Who the rabbit was on.
 * @param {Function} [options.hasNext] Has this picker a song to play next?
 * @param {Function} [options.choose] Which of the candidates; random by default.
 * @return {?string} The picker, or null when nobody else on the song has one.
 */
export function rabbitMovesTo( names, { from = null, hasNext = () => false, choose = anyOf } = {} ) {
	const able = ( names || [] ).filter( ( name ) => name !== from && hasNext( name ) );
	return able.length ? choose( able ) : null;
}

/**
 * Something to play after this one when nothing else can name it: a
 * track in production this rabbithole has not heard, else any other one
 * in production. The floor under item 28 -- "if you're listening to a song in
 * Rabbithole, and the song ends, it always, no matter what, needs to go
 * to the next song".
 *
 * Pure.
 *
 * @param {Array} tracks Every track that may be handed out: {cid, title, album}.
 * @param {Object} [options]
 * @param {?string} [options.currentCid] What is playing, which is not next.
 * @param {Set} [options.playedCids] What this rabbithole has played.
 * @param {Function} [options.choose] Which of the candidates; random by default.
 * @return {?Object} The track, or null when there is no other one.
 */
export function anotherTrack( tracks, { currentCid = null, playedCids = new Set(), choose = anyOf } = {} ) {
	const others = ( tracks || [] ).filter( ( t ) => t && t.cid && t.cid !== currentCid );
	const fresh = others.filter( ( t ) => ! playedCids.has( t.cid ) );
	const from = fresh.length ? fresh : others;
	return from.length ? choose( from ) : null;
}

export const usePickerStore = defineStore( 'picker', () => {
	const player = usePlayerStore();
	const songs = useSongStore();
	const walk = useWalkStore();
	/** What the listener has rated, which is what the rabbit goes by where it has a choice (ratings.js). */
	const ratings = useRatingsStore();

	/** 'chase' once you have chosen a picker, 'quest' the rest of the time. */
	const mode = ref( 'quest' );
	/** Where the next song may come from: the mix, six parts among records, shows and talks (reach.js; the slider and
	 *  its triangle, ReachSwitch.vue). */
	const reach = ref( readReach() );
	/** Who is being followed to the next song: your pick, or the song's. */
	const following = ref( null );
	/** What following them has queued: {song, cid}, or null. */
	const next = ref( null );
	/**
	 * The recording the rabbithole queued on its own account, by CID: a
	 * chase's next song, a quest's pick, or the charted track the floor
	 * reached for. One field, because what matters about all three is the
	 * same thing -- it is ours, so it is ours to withdraw when a person
	 * asks for a song by hand (re, #rabbithole, 15 Nov 2026: the floor's
	 * pick was not recorded, and Play next landed behind it).
	 */
	const ours = ref( null );
	/**
	 * What following the picker on screen would play next:
	 * {name, next: {song, cid} | null}, or null when the page is not a picker's.
	 */
	const offer = ref( null );
	/**
	 * The rabbit moved, or had nowhere to: the picker it was chasing has no
	 * song left, so it is on another of the band now, and the reader is told
	 * (RabbitMoved.vue): { from, to, song, cid }. With nobody on the song to
	 * go to, `to` is null, and `song` is what the rabbithole reached for
	 * itself, or null when nothing at all may be handed out. In a quest
	 * nobody ran out, the whole band did: `from` is null too.
	 *
	 * And where the reader sent the rabbit to a picker who is not on the song
	 * on now (`chosen`): { chosen, to, song, cid, warp, with }. `with` is
	 * the one of this band the next song has on it too; `warp`, that it has
	 * none of them, and nothing connects the two. `hops`: how many songs away
	 * they are, where the next one is only on the way to them.
	 */
	const moved = ref( null );
	/**
	 * The songs a picker's last look passed over because the recording's record is not the one their credit on
	 * it names (firstPlayable), by picker: [{ song, cid, record, credited }]. RabbitMoved says them when that
	 * picker runs out; the console says each as it happens.
	 */
	const passedOver = ref( {} );
	/**
	 * The card the rabbit moved to, where the chart calls them something
	 * other than their page does: { page, card }. A chart's "Justin Holmes"
	 * is the graph's "Justin Myles Holmes", and the chase is of the page's
	 * name, so the card has to be told it is theirs (Ensemble.vue).
	 */
	const onCard = ref( null );
	const rabbitCard = computed( () => ( onCard.value && onCard.value.page === following.value ? onCard.value.card : null ) );
	/** The recording a move was said for as the next button was pressed: it starts at once, and the word stays through it. */
	let saidAtNext = null;

	/**
	 * Every recording this rabbithole has played, by CID. The walk is the
	 * one record of that, so there is no second list to keep: it already
	 * holds every recording that has been on, the first one too, and it
	 * survives a refresh. That is its chain and what was cut from it: going
	 * somewhere new from the middle takes the songs after you off the
	 * chain, and they were heard all the same (re, #rabbithole, 16 Nov
	 * 2026: after a cut the quest could hand you one of them).
	 */
	const playedCids = computed( () => new Set( [ ...walk.hops, ...walk.cut ].map( ( hop ) => hop.cid ) ) );

	const currentCid = () => ( songs.current && songs.current._trackCid ) || null;

	/**
	 * A picker's next studio recording the rabbithole may hand out. With
	 * `featuring`, only one that one of those is on too, and `with` says who.
	 * `free`: a queued recording that counts as not queued, the rabbithole's
	 * own pick where it is about to stand aside (play()). `anyway`: the ones
	 * the listener called not awesome at all, too, which are passed over.
	 */
	async function studioFor( name, { featuring = null, free = null, anyway = false } = {} ) {
		if ( ! reachesRecords( reach.value ) ) {
			return null;
		}
		const graph = await performerGraph();
		const also = ( song ) => ( featuring ? featuring.find( ( f ) => f !== name && ( ( graph.band && graph.band[ song ] ) || {} )[ f ] ) : null );
		const passed = [];
		const found = await firstPlayable( await bestFirst( ( graph.plays[ name ] || [] ).filter( ( song ) => ! featuring || also( song ) ), anyway ), {
			currentCid: currentCid(), playedCids: playedCids.value, queuedCids: songs.queuedCids.filter( ( cid ) => cid !== free ), cidOf: songCid,
			recordsOf, recordsOn: ( song ) => recordsOn( graph, song, name ), ready: songs.isReady,
			passed: ( p ) => {
				passed.push( p );
				console.warn( `Passed over ${ p.song } for ${ name }: its recording is on ${ p.record.join( ' / ' ) }, and their credit is on ${ p.credited.join( ' / ' ) }.` );
			},
		} );
		if ( ! featuring ) {
			passedOver.value = { ...passedOver.value, [ name ]: passed };
		}
		return found && featuring ? { ...found, with: also( found.song ) || null } : found;
	}

	/** A picker's songs, the ones the listener rates higher first and the rest in the order they stood in. */
	async function bestFirst( list, anyway ) {
		if ( ! ratings.any ) {
			return list;
		}
		const found = [];
		for ( let i = 0; i < list.length; i += 6 ) {               // (a cold page asks the wiki for each song's track)
			found.push( ...await Promise.all( list.slice( i, i + 6 ).map( async ( song ) => ( { song, cid: await songCid( song ) } ) ) ) );
		}
		return found.filter( ( s ) => anyway || ! ratings.passedOver( s.cid ) )
			.sort( ( a, b ) => ratings.weight( b.cid ) - ratings.weight( a.cid ) ).map( ( s ) => s.song );
	}

	/** A song of one of a picker's tapes this rabbithole has not played: the green lines (wiki/live.js). */
	async function liveNext( name, { free = null, featuring = null } = {} ) {
		if ( ! reachesShows( reach.value ) ) {
			return null;
		}
		return liveFor( name, { skip: heardOrLinedUp( free ), featuring, ...ratings.live } ).catch( () => null );
	}

	/** A talk about a picker this rabbithole has not played: a podcast episode (wiki/talks.js). */
	async function talkNext( name, { free = null, featuring = null } = {} ) {
		if ( ! reachesTalks( reach.value ) ) {
			return null;
		}
		return talkFor( name, { skip: heardOrLinedUp( free ), featuring } ).catch( () => null );
	}

	/** What this rabbithole has played, plays now or has lined up; `free`, as studioFor's. */
	function heardOrLinedUp( free = null ) {
		return new Set( [ ...playedCids.value, currentCid(), ...songs.queuedCids.filter( ( cid ) => cid !== free ) ].filter( Boolean ) );
	}

	/** What a picker has to play next: their studio work, the green lines, a talk about them, reached for in the
	 *  order drawn this time (reach.js reachOrder: a kind's chance of coming first is its share of the mix, and one
	 *  with no share is never reached for; studioFor, liveNext and talkNext each stand aside where it has none). A
	 *  record the listener called not awesome at all is the last thing left. */
	async function nextFor( name, how = {} ) {
		const from = { records: studioFor, shows: liveNext, talks: talkNext };
		for ( const kind of reachOrder( reach.value ) ) {
			const found = await from[ kind ]( name, how );
			if ( found ) {
				return found;
			}
		}
		return ratings.any ? studioFor( name, { ...how, anyway: true } ) : null;
	}

	let asked = 0;
	/** The page on screen changed: if it is a picker's, work out the offer. */
	async function look( title ) {
		const name = personName( title );
		const mine = ++asked;
		const graph = await performerGraph();
		if ( mine !== asked ) {
			return;
		}
		if ( ! name || ( ! graph.plays[ name ] && ! await hasGreen( name ) && ! ( reachesTalks( reach.value ) && await hasTalk( name ) ) ) ) {
			if ( mine === asked ) {
				offer.value = null;
			}
			return;
		}
		if ( mine !== asked ) {
			return;
		}
		// Being chased, their page says so and offers to stop. Handed to you
		// by a quest, it still offers the chase, which is a different thing:
		// a quest moves on at the end of the song, a chase does not.
		if ( mode.value === 'chase' && following.value === name ) {
			offer.value = { name, next: next.value };
			return;
		}
		const n = await nextFor( name );
		if ( mine === asked ) {
			offer.value = { name, next: n };
		}
	}

	/**
	 * Queue a recording on the rabbithole's own account. Everything the
	 * app lines up goes through here, so there is one place that knows
	 * what is ours and one place that records it.
	 *
	 * `next`: straight after the song on now, ahead of anything lined up: a
	 * person has just asked for this picker (chase). Else it is for when
	 * nothing is lined up at all, and where a person's own songs came while it
	 * was being read, it is withdrawn: a show played from its menu had the
	 * rabbithole's pick land between its first song and its second.
	 */
	async function queueOurs( cid, stillWanted = () => true, { next: first = false } = {} ) {
		if ( ! await songs.queueCid( cid, first ? { after: null } : {} ) ) {
			return false;
		}
		// Loading a track is a fetch, and where you are standing can move
		// while it is in the air: the quest's pick landed in the queue
		// after a step back had asked for the walk's own next song instead,
		// and sat in front of it (seen on the preview, 16 Nov 2026). What
		// the state no longer wants is withdrawn rather than left there.
		const behind = ! first && songs.queuedCids.some( ( c ) => c !== cid && c !== ours.value );
		if ( behind || ! stillWanted() ) {
			if ( player.model ) {
				player.model.dropFromQueue( cid );
			}
			if ( walk.forget ) {
				walk.forget( cid );
			}
			return false;
		}
		ours.value = cid;
		return true;
	}

	/**
	 * Line up the followed picker's next song, and remember it. They need not
	 * be on the song on now: a song asked for next, or the end of a show, can
	 * come between a chase and its picker. Then the next song is one that
	 * connects this one to them, as it is when a chase begins (reachFor), and
	 * the walk says whom it came by. It took any song of theirs and said they
	 * had been followed to it (Justin, #connectome, 30 Dec 2026, 05:13Z, of
	 * August and then 16 Grapes on the Vine, chasing Michael Cleveland: "It
	 * didn't chase - it just skipped. Nobody from August is on Grapes o[n] the
	 * Vine, although there are many 1-hops it could've chosen").
	 *
	 * @return {Promise<boolean>} False where another picker or another song is on by the time it is worked out: then
	 *   this is no longer the question.
	 */
	async function queueNext() {
		const name = following.value, from = currentCid();
		const graph = await performerGraph();
		const { here, found } = await reachFor( name, graph );
		if ( following.value !== name || currentCid() !== from ) {
			return false;
		}
		next.value = found;
		if ( next.value ) {
			// Marked before it is queued, so however soon it starts, the
			// walk knows it came by following this picker.
			walk.mark( next.value.cid, sentVia( graph, name, next.value, here ) );
			if ( ! await queueOurs( next.value.cid ) ) {
				next.value = null;
			}
		}
		if ( offer.value && offer.value.name === following.value ) {
			offer.value = { name: following.value, next: next.value };
		}
		return true;
	}

	/**
	 * The chased picker has nothing left: the rabbit goes to another of the
	 * band of the song on now who has a song to play, and the chase is of
	 * them from here (rabbitMovesTo). Their next song is lined up, and the
	 * walk will say it came by chasing them.
	 *
	 * @return {Promise<boolean>} Whether the rabbit moved.
	 */
	/**
	 * Who is on the song on now: its cards. Or, where its chart names nobody, whoever its Song page credits on this
	 * recording: Moon Factory and Cork Board came on with no cards, so a quest had nobody to follow from either and the
	 * floor picked for it (31 Dec 2026).
	 */
	async function onNow( graph ) {
		const page = songs.current && songs.current.title ? 'Song:' + songs.current.title : null;
		if ( player.cards.length || ! page || isArchiveTrack( currentCid() ) || ! ( graph.band && graph.band[ page ] ) ) {
			return player.cards.map( ( card ) => card.name );
		}
		const names = await recordsOf( currentCid() );
		return Object.keys( graph.band[ page ] ).filter( ( name ) => {
			const theirs = recordsOn( graph, page, name );
			return ! names.length || ! theirs.length || names.some( ( n ) => theirs.includes( n ) );
		} );
	}

	/**
	 * The band of the song on now as the graph knows them, each with the
	 * card that is theirs: a card's name where the graph has it, else the
	 * name of the page that name comes to (the wiki follows the redirect;
	 * the cards' pages are in hand already, asked for the graph's lights).
	 * Only a picker the graph knows has anywhere to lead: one with studio
	 * work on the wiki, or on a tape that is a Permanent Release.
	 *
	 * Found on the live data, 21 Nov 2026: with Drowsy Maggie ready too,
	 * Harry Clark ran out on Paint Exchange and the rabbit did not go to
	 * Justin, who has it; his card there says "Justin Holmes".
	 */
	async function bandByPage( graph ) {
		const known = async ( name ) => !! name && ( ( graph.plays[ name ] || [] ).length > 0 || await hasGreen( name ) ||
			( reachesTalks( reach.value ) && await hasTalk( name ) ) );
		const band = new Map();
		for ( const name of await onNow( graph ) ) {
			let page = name;
			if ( ! await known( page ) ) {
				try {
					page = ( await cardOf( name, parsePage ) ).title;
				} catch ( err ) {
					page = null;
				}
			}
			if ( await known( page ) && ! band.has( page ) ) {
				band.set( page, name );
			}
		}
		return band;
	}

	async function moveOn() {
		const from = following.value;
		const graph = await performerGraph();
		const cardFor = await bandByPage( graph );
		const band = questOrder( [ ...cardFor.keys() ], followed() );
		const nexts = new Map();
		for ( const name of band ) {
			if ( name !== from ) {
				nexts.set( name, await studioFor( name ) );
			}
		}
		// Where things stand can move while the wiki is asked: the chase stopped, another picker chosen, a song
		// queued by hand, a step back along the walk. Then this is nobody's to decide any more.
		const still = () => mode.value === 'chase' && following.value === from && ! standingBack();
		if ( ! still() || songs.queuedCids.length ) {
			return false;
		}
		// The kinds in the order drawn for this move (reach.js): the first of them anybody else on the song has. A
		// record is whoever has studio work left; a show or a talk, whoever of them has one.
		const studio = rabbitMovesTo( band, { from, hasNext: ( name ) => !! nexts.get( name ), choose: ( able ) => able[ 0 ] } );
		let to = null;
		for ( const kind of reachOrder( reach.value ) ) {
			if ( kind === 'records' ) {
				to = studio;
			} else {
				for ( const name of band.filter( ( n ) => n !== from ) ) {
					const found = await ( kind === 'shows' ? liveNext( name ) : talkNext( name ) );
					if ( found ) {
						nexts.set( name, found );
						to = name;
						break;
					}
				}
			}
			if ( to ) {
				break;
			}
		}
		if ( ! still() || songs.queuedCids.length ) {
			return false;
		}
		if ( ! to ) {
			return false;
		}
		const theirs = nexts.get( to );
		// Nobody specified them: the rabbit is automatic from here, and the walk says the song chose (quest).
		walk.mark( theirs.cid, viaPicker( graph, theirs.song, to, 'quest' ) );
		if ( ! await queueOurs( theirs.cid, still ) ) {
			return false;
		}
		mode.value = 'quest';
		following.value = to;
		next.value = theirs;
		onCard.value = { page: to, card: cardFor.get( to ) };
		moved.value = { from, to, song: theirs.song, cid: theirs.cid };
		// The page on screen, if it is either's: the one says it is chased now, the other stops saying so.
		if ( offer.value && offer.value.name === to ) {
			offer.value = { name: to, next: theirs };
		} else if ( offer.value && offer.value.name === from ) {
			offer.value = { name: from, next: null };
		}
		return true;
	}

	/**
	 * The chase's next song: the chased picker's; and when they have none,
	 * the rabbit moves to one of this song's band who has (moveOn). When
	 * nobody on the song has one either, the floor names it, as it did:
	 * the song that ends still goes to the next song (item 28), the rabbit
	 * stays where it was, and the reader is told what was reached for.
	 */
	async function chaseOn() {
		const from = following.value;
		if ( songs.queuedCids.some( ( cid ) => cid !== ours.value ) ) {
			// Songs a person lined up play first, and the chase goes on from the last of them: worked out from here,
			// its next song would be reached from a song that is long over by the time it plays.
			next.value = null;
			return;
		}
		if ( ! await queueNext() ) {
			return;
		}
		if ( next.value || mode.value !== 'chase' || following.value !== from ) {
			return;
		}
		if ( await moveOn() ) {
			return;
		}
		if ( mode.value !== 'chase' || following.value !== from || songs.queuedCids.length || songs.recordRest.length || standingBack() ) {
			return;                                                  // something else is the answer to what comes next
		}
		const track = await lineUpSomething();
		if ( mode.value === 'chase' && following.value === from ) {
			moved.value = { from, to: null, song: track ? ( track.title || null ) : null, cid: track ? track.cid : null };
		}
	}

	/** Who this rabbithole has followed anywhere, oldest first; what was cut from the walk was followed all the same. */
	const followed = () => followedIn( [ ...walk.cut, ...walk.hops ] );

	let questing = 0;
	/**
	 * This song's turn to choose: one of its band, and their next song
	 * behind this one. Asked again for every song, so the picker changes
	 * as the songs do.
	 */
	async function quest() {
		const mine = ++questing;
		const from = following.value;
		const cardFor = await bandByPage( await performerGraph() );
		const isOn = ( page ) => page === from || cardFor.get( page ) === from;
		const others = questOrder( [ ...cardFor.keys() ].filter( ( page ) => ! isOn( page ) ), followed() );
		const on = [ ...cardFor.keys() ].filter( isOn );
		const found = await questNext( others.concat( on ) );
		if ( mine !== questing || mode.value !== 'quest' ) {
			return;
		}
		// Nobody on this song has a song to lead to: the rabbit stays where it is. It went to another of the band
		// all the same, so pressing next moved the rabbit and played nothing (Justin, #connectome, 21 Nov 2026,
		// 19:35Z: "I played Victory, and then when I pressed "next", the player did not advance to the next
		// track. The only apparent change is that the rabbit moved to a different picker.").
		const name = found ? found.name : ( on.length ? from : others[ 0 ] || null );
		following.value = name;
		next.value = null;
		if ( cardFor.has( name ) && cardFor.get( name ) !== name ) {
			onCard.value = { page: name, card: cardFor.get( name ) };
		}
		// One song behind this one, never more: a record playing through, or
		// a trail queued to here, is already the answer to what comes next.
		// And behind the end of the walk the answer is the walk's own next
		// song, whatever this one's band could offer (re, 16 Nov 2026).
		if ( found && ! songs.queuedCids.length && ! standingBack() ) {
			walk.mark( found.next.cid, viaPicker( await performerGraph(), found.next.song, name, 'quest' ) );
			if ( await queueOurs( found.next.cid, () => ! standingBack() ) ) {
				next.value = found.next;
			}
		}
	}

	/**
	 * Where a quest goes: the kinds in the order drawn for this song (reach.js), and for each the first of these
	 * who has one. Drawing a record is what favours whoever has studio work this rabbithole has not played, and
	 * drawing a show favours nobody for it (Justin, #connectome, 31 Dec 2026, 21:41Z: "I think it does make sense
	 * to favor artists who have copyleft studio tracks that we haven't heard yet, but only if the quest is about to
	 * lead us to such a track").
	 *
	 * A song of a tape this rabbithole has been to comes after anything else any of them has. A band nobody else ever
	 * taped, each of them turned to in turn, was six songs of one night (31 Dec 2026).
	 *
	 * @param {string[]} pages Who to ask, in order.
	 * @return {Promise<?{name: string, next: Object}>}
	 */
	async function questNext( pages ) {
		const nextOf = { records: studioFor, shows: liveNext, talks: talkNext };
		const been = new Set( [ ...heardOrLinedUp() ].filter( isArchiveTrack ).map( ( cid ) => archiveParts( cid ).item ) );
		let back = null;
		for ( const kind of reachOrder( reach.value ) ) {
			for ( const name of pages ) {
				const found = await nextOf[ kind ]( name );
				if ( found && ! ( found.item && been.has( found.item ) ) ) {
					return { name, next: found };
				}
				back = back || ( found && { name, next: found } );
			}
		}
		return back;
	}

	/**
	 * Standing behind the end of the walk: the song lined up is the walk's
	 * own next one, so the rabbithole plays on through itself whether the
	 * next button asks for it or this song simply ends.
	 *
	 * Without it only the button replayed the walk: a song that ended
	 * where you stood played whatever the quest had lined up, and that
	 * song joined the walk after the hop you had walked back from -- a
	 * step nobody took (re, #rabbithole, 16 Nov 2026).
	 *
	 * @return {Promise<boolean>} Whether the walk is what comes next.
	 */
	async function queueTheWalk() {
		const hops = walk.hops;
		const ahead = standingBack() ? hops[ walk.at + 1 ] : null;
		if ( ! ahead ) {
			return false;
		}
		// The picker on the cards is the one the walk followed here.
		if ( mode.value !== 'chase' ) {
			following.value = ahead.via && ahead.via.name ? ahead.via.name : null;
			next.value = { song: ahead.song, cid: ahead.cid };
		}
		if ( songs.queuedCids.includes( ahead.cid ) ) {
			return true;
		}
		giveWay();
		const step = walk.at + 1;
		walk.mark( ahead.cid, { step } );
		await queueOurs( ahead.cid, () => standingBack() && walk.at + 1 === step );
		return true;
	}

	/** Standing behind the end of the walk, with a hop still ahead of you. */
	function standingBack() {
		return walk.at >= 0 && walk.at < walk.hops.length - 1;
	}

	/*
	 * Where you are standing is settled a moment after the song starts --
	 * the walk takes a hop only once a note plays -- so what is lined up
	 * is worked out again when it moves. Without this the quest's pick was
	 * queued against the old place and stayed there (seen on the preview,
	 * 16 Nov 2026: standing back at Cicada Song, Moon Factory was up next
	 * instead of the walk's own Drowsy Maggie).
	 */
	watch( () => walk.at, () => {
		queueTheWalk().catch( ( err ) => console.warn( 'Could not line up the walk', err ) );
	} );

	/**
	 * What the rabbithole lined up by itself gets out of the way: a person
	 * asking for a song by hand means that song, next (item 15). A chase
	 * or a quest lines another up when the next song starts, so nothing is
	 * lost by standing aside, and what the person queued is untouched (re,
	 * #rabbithole, 15 Nov 2026: stopping a chase used to take the whole
	 * queue with it).
	 */
	function giveWay() {
		if ( ours.value && player.model ) {
			player.model.dropFromQueue( ours.value );
		}
		if ( ours.value && walk.forget ) {
			walk.forget( ours.value );                               // what was said of it went with it
		}
		if ( next.value && next.value.cid === ours.value ) {
			next.value = null;
		}
		ours.value = null;
	}

	/**
	 * Nothing lined up behind what is playing: put something there, so the
	 * song that ends goes to the next song (item 28). The rest of the
	 * record, where one is playing through, is already that.
	 *
	 * The ready list is waited for rather than read where it stands: on
	 * a visit from a Listen link it arrives a moment after the song does,
	 * and a floor that read it too early found nothing and left the song
	 * to end in silence (re, 15 Nov 2026).
	 */
	async function lineUpSomething() {
		if ( songs.queuedCids.length || songs.recordRest.length || songs.wayComing || standingBack() ) {
			return null;
		}
		// Only what is in production: the floor is the one that reaches for a
		// song nobody on this one led to, so it is the last that may reach
		// for one that is not ready. With none, the song ends and that is that.
		// The kinds in the order drawn (reach.js): a record that is ready, a song of any show, a talk about anybody,
		// nobody on this one having had another. And where none of the kinds in the mix has anything, a record that
		// is ready all the same, as before there was a mix: the music does not end for want of a show.
		const record = async () => anotherTrack( await songs.readyList(), { currentCid: currentCid(), playedCids: playedCids.value, choose: ratings.choose } );
		let track = null;
		for ( const kind of reachOrder( reach.value ) ) {
			if ( kind === 'records' ) {
				track = await record();
			} else {
				const found = await ( kind === 'shows' ? liveAny( { skip: heardOrLinedUp(), ...ratings.live } ) : talkAny( { skip: heardOrLinedUp() } ) ).catch( () => null );
				track = found && { cid: found.cid, title: found.song };
			}
			if ( track ) {
				break;
			}
		}
		track = track || ( reachesRecords( reach.value ) ? null : await record() );
		if ( track && ! songs.queuedCids.length ) {
			// Still at the end of the walk when the track comes back.
			// It says what it is. A hop with no word is a song played cold,
			// which closes the rabbithole and starts another -- and the
			// rabbithole reaching for a song itself is the opposite of
			// that: it is the rabbithole carrying on when nobody on this
			// song has anywhere left to lead (Justin, #rabbithole, 15 Nov
			// 2026: "I just clicked 'next' on Cicada Song and it started a
			// new rabbithole instead of questing through a picker").
			walk.mark( track.cid, { why: 'wander' } );
			if ( await queueOurs( track.cid, () => ! standingBack() ) ) {
				return track;
			}
		}
		return null;
	}

	/**
	 * Play a recording this rabbithole has already been to, standing where
	 * it stands in the walk: a step along the chain, not a new one.
	 *
	 * Justin, 15 Nov 2026, item 40: "it needs to go back _in the
	 * rabbithole_ to that song and play through the rabbithole the same
	 * way that it had been playing, unless I make a change to the picker
	 * or quest/chase mode." So the mode and the chased picker are left as
	 * they are, and the walk is told which hop this is rather than being
	 * given a new one -- a step back that wrote its own hop left the next
	 * step back on the song just left (re, 16 Nov 2026).
	 *
	 * @param {string} cid The recording.
	 * @param {?number} step Its place in the walk, where the caller knows
	 *   it (the graph sends one); else it is looked up.
	 * @return {Promise<boolean>} Whether anything was played.
	 */
	async function playHop( cid, step = null ) {
		if ( ! cid ) {
			return false;
		}
		const hops = walk.hops;
		const named = typeof step === 'number' && hops[ step ] && hops[ step ].cid === cid;
		const index = named ? step : hops.findIndex( ( hop ) => hop.cid === cid );
		// What the rabbithole lined up for later stands aside: the song
		// asked for is the one that plays.
		giveWay();
		// Not in this walk at all: it is a song played cold, and the walk
		// store will read it as the start of another, which is what it is.
		walk.mark( cid, index < 0 ? null : { step: index } );
		try {
			await songs.playCid( cid, { play: true } );
		} catch ( err ) {
			console.warn( 'Could not play', cid, err );
			return false;
		}
		return true;
	}

	/**
	 * The next song of this rabbithole, now: what is lined up, and if
	 * nothing is, whatever the chase, the quest or the floor can name.
	 *
	 * This is what Webamp's next button means here. Webamp's own next
	 * walks its playlist, which at the end of a record wrapped round to
	 * the first track and played it cold -- a song with no word, so the
	 * rabbithole closed and another began (Justin, 15 Nov 2026). And it
	 * plays, whatever the player was doing: next on a stopped player that
	 * loads a song in silence is a button that does nothing (item 39).
	 *
	 * @return {Promise<boolean>} Whether there was a next song.
	 */
	async function forward() {
		// What is lined up is what comes next, whoever lined it up: the
		// walk's own next song while you stand behind the end, a chase's
		// pick once you start one, a song a person queued by hand. Only
		// an empty queue needs anything worked out.
		if ( ! songs.queuedCids.length && ! await queueTheWalk() ) {
			if ( mode.value === 'chase' && following.value ) {
				await chaseOn();
			} else {
				await quest();
			}
			await lineUpSomething();
		}
		if ( ! player.model ) {
			return false;
		}
		// Stepping on is listening (Justin's item 32).
		useLayoutStore().startTraversing();
		saidAtNext = moved.value ? moved.value.cid : null;
		if ( player.model.playNext() ) {
			return true;
		}
		// Nothing lined up, and nothing the rabbithole may hand out: next has nowhere to go, and says so rather
		// than doing nothing in silence (Justin, #connectome, 21 Nov 2026, 19:35Z).
		moved.value = { from: mode.value === 'chase' ? following.value : null, to: null, song: null, cid: null };
		return false;
	}

	/**
	 * Back a step: the recording before this one in this rabbithole,
	 * played on. Webamp's previous button, which used to reload the
	 * current track or stall (item 37).
	 *
	 * @return {Promise<boolean>} Whether there was one behind this.
	 */
	async function back() {
		const hops = walk.hops;
		const here = walk.at;
		if ( here > 0 && hops[ here - 1 ] ) {
			return playHop( hops[ here - 1 ].cid, here - 1 );
		}
		return false;
	}

	/*
	 * A chase starts the picker's next song at once when nothing is
	 * playing. Queued behind a song that had already ended, it waited for
	 * an end that had come and gone: "Following Jake Stargel. Plays next:
	 * Barlow's Jig", and then nothing (Justin, 11 Nov 2026). A paused song
	 * is still the song you're on, so a chase waits for it.
	 */
	/**
	 * The song of a picker's that a chase reaches for first, from the song on now. Are they on it? Then their
	 * next song connects through them. If not, a song of theirs one of this band is on too is the connection;
	 * with none, the first song of the shortest way there (queue.js towards), and the chase asks again from it;
	 * and with no way at all, any song of theirs, to which the rabbit warps. `pick`: the song already found (the one a
	 * question was put about, play()), which is not looked for again: of a picker's tapes it is one at random.
	 * `free`: the rabbithole's own pick, which a chase takes out of the queue before it looks (giveWay), and a
	 * question, which changes nothing yet, looks past.
	 *
	 * @return {Promise<{cardFor: Map, here: boolean, found: ?Object}>} The band on now by page, whether the
	 *   picker is in it, and the song.
	 */
	async function reachFor( name, graph, pick = null, free = null ) {
		const cardFor = currentCid() ? await bandByPage( graph ) : new Map();
		const band = [ ...cardFor.keys() ];
		const here = ! currentCid() || band.includes( name );
		const found = pick || ( here ? await nextFor( name, { free } ) :
			( await nextFor( name, { featuring: band, free } ) ) ||
			( await towards( name, { records: reachesRecords( reach.value ), shows: reachesShows( reach.value ) } ).catch( () => null ) ) ||
			await nextFor( name, { free } ) );
		return { cardFor, here, found };
	}

	async function chase( name, card = null, { now = false, pick = null } = {} ) {
		// Chasing somebody is "their songs next": the quest's own pick
		// stands aside, and anything the person queued stays put.
		giveWay();
		mode.value = 'chase';
		following.value = name;
		moved.value = null;
		if ( ! now && ! pick && player.model && linedUp().length ) {
			// Songs are lined up: the chase goes on from the last of them, as chaseOn has it, and as every chase does
			// (Justin, #connectome, 30 Dec 2026, 17:50Z: "by default, it needs to go at the end of the rabbithole"). It had
			// put a song of theirs in front of all of them.
			next.value = null;
			if ( card && card !== name ) {
				onCard.value = { page: name, card };
			}
			moved.value = { waits: linedUp().length, to: name };
			if ( offer.value && offer.value.name === name ) {
				offer.value = { name, next: null };
			}
			return;
		}
		const graph = await performerGraph();
		const { cardFor, here, found } = await reachFor( name, graph, pick );
		if ( mode.value !== 'chase' || following.value !== name ) {
			return;                                                  // somebody else, or nobody, by now
		}
		const theirs = card || cardFor.get( name );
		if ( theirs && theirs !== name ) {
			onCard.value = { page: name, card: theirs };             // the chart calls them something else (rabbitCard)
		}
		next.value = found;
		if ( found && ! player.model ) {
			// Nothing has played yet (come by /bacon): the first song of a rabbithole, played cold.
			useLayoutStore().openDock();
			await songs.playCid( found.cid, { play: true } );
			return;
		}
		if ( found ) {
			walk.mark( found.cid, sentVia( graph, name, found, here ) );
			if ( now ) {
				// The play button on their own graph, with nothing on, or answered "Play now" (play()): their
				// music at once, not after this song, and ahead of anything queued (Justin, #connectome, 15 Dec
				// 2026, 23:12Z: "there's no play button. Let's add one"). It is the chase's next song, so the
				// one after lines up as it starts.
				await songs.playCid( found.cid, { play: true } );
			} else {
				await queueOurs( found.cid, undefined, { next: true } );
			}
			if ( ! here ) {
				moved.value = { chosen: true, from: null, to: name, song: found.song, cid: found.cid, warp: ! found.with, with: found.with || null,
					...( found.hops ? { hops: found.hops } : {} ) };
			}
		}
		if ( offer.value && offer.value.name === name ) {
			offer.value = { name, next: next.value };
		}
		if ( next.value && player.status === 'STOPPED' ) {
			player.model.playNext();
		}
		// A picker with nothing to play that the rabbithole may hand out: the
		// quest's pick stood aside for them, so the floor goes under this
		// song, or it ends in silence. Rare once; with three songs in
		// production it is most pickers (20 Nov 2026).
		if ( ! next.value ) {
			const track = await lineUpSomething();
			// The reader chose them a moment ago, so the rabbit stays on them; what follows is said.
			if ( mode.value === 'chase' && following.value === name && ! next.value ) {
				moved.value = { from: name, to: null, song: track ? ( track.title || null ) : null, cid: track ? track.cid : null };
			}
		}
	}

	/**
	 * The play button beside a picker's name on a bacon graph, pressed. With nothing playing the press is the
	 * asking, and their music starts, the rabbit on them. With a song on it is a question, the one every other
	 * play button puts (queue.js interrupts, components/ListenChoice.vue): now, next, or chase to here, about
	 * the song of theirs a chase reaches for first. Until 18 Dec 2026 it played that song at once, over
	 * whatever was on (Justin, #connectome, 23:39Z: "I just clicked the green play button next to a picker (in
	 * this case, Max Flansburg) and instead of giving me a now/next/chase choice, it immediately stopped what I
	 * was listening to and started playing something else").
	 *
	 * Now and next are the chase itself, at once or after this song, of the very song asked about; chase to
	 * here is the trail to it. Nothing of theirs to play: the chase as it was, which cuts nothing off.
	 *
	 * @param {string} name The picker, as their page is called.
	 * @return {Promise<?{asked: string}>} The song the question is about, where one was put.
	 */
	async function play( name ) {
		if ( ! player.playing && ! linedUp().length ) {
			await chase( name, null, { now: true } );
			return null;
		}
		const { found } = await reachFor( name, await performerGraph(), null, ours.value );
		if ( ! found || ! interrupts( found.cid ) ) {
			await chase( name, null, { now: true, pick: found } );
			return null;
		}
		// (a studio song is known by its page, "Song:August"; a tape's by what the taper called it)
		const song = found.song ? String( found.song ).replace( /^Song:/, '' ) : null;
		await useListenStore().ask( found.cid, song, null, [], 'record', ( found.hops > 1 ? 'on the way to ' + name : 'with ' + name + ' on it' ), { name, pick: found } );
		return { asked: found.cid };
	}

	/**
	 * The specified rabbit set free where it stands: automatic, on the same picker until the priority moves it,
	 * with what is lined up left as it is (Justin, #connectome, 7 Dec 2026, 22:01Z: "if I click the white
	 * rabbit, I want it to turn into the rabbit outline (ie, auto-rabbit mode)").
	 */
	function toAuto() {
		if ( mode.value === 'chase' ) {
			mode.value = 'quest';
			moved.value = null;
		}
	}

	/** The page a card of the band on now is of: the chart's "Justin Holmes" is "Justin Myles Holmes". */
	async function pageOfCard( card ) {
		const cardFor = await bandByPage( await performerGraph() );
		for ( const [ page, theirs ] of cardFor ) {
			if ( theirs === card ) {
				return page;
			}
		}
		return card;
	}

	/**
	 * The rabbit on a card of the ensemble, pressed (same message: "If I hover over the right side of the cards,
	 * I want to see a rabbit outline, and if I click it, then it fills in with the white rabbit. Also, if I click
	 * the white rabbit, I want it to turn into the rabbit outline"): the white rabbit goes automatic; any other
	 * card's, the automatic rabbit's own too, is specified.
	 */
	async function toggleOn( card ) {
		if ( mode.value === 'chase' && ( following.value === card || rabbitCard.value === card ) ) {
			toAuto();
			return;
		}
		await chase( await pageOfCard( card ), card );
	}

	/**
	 * The mix, moved: what the rabbithole lined up by itself was picked by the old one, so it stands aside and is
	 * picked again by the new one. A song a person queued, the rest of a record or a show playing through, and the
	 * walk's own next song stay as they are.
	 *
	 * @param {Object|string} to A mix, or what says one (reach.js mixOf).
	 */
	async function setReach( to ) {
		const mix = mixOf( to );
		if ( ! mix || sameMix( mix, reach.value ) ) {
			return;
		}
		reach.value = mix;
		writeReach( mix );
		if ( ! player.model || ! currentCid() || standingBack() ) {
			return;
		}
		if ( ours.value ) {
			giveWay();
		}
		if ( ! songs.queuedCids.length && ! songs.recordRest.length && ! songs.wayComing ) {
			moved.value = null;
			await ( mode.value === 'chase' && following.value ? chaseOn() : quest() );
			await lineUpSomething();
		}
		if ( offer.value ) {
			await look( offer.value.name );
		}
	}

	/** Stop chasing: the songs choose again, starting with this one. */
	function stop() {
		giveWay();
		mode.value = 'quest';
		following.value = null;
		moved.value = null;
		return quest().then( lineUpSomething );
	}

	/*
	 * A recording started. A chase lines up the chased picker's next song
	 * as soon as the one it queued begins, so the queue shows what plays
	 * next and nothing piles up. A quest hands this song's band to the
	 * next song. Either way something is behind it by the time it ends.
	 */
	watch( () => player.song && player.song._trackCid, async ( cid ) => {
		if ( ! cid ) {
			return;
		}
		if ( cid === ours.value ) {
			ours.value = null;
		}
		// What was said of the song before is said: the word goes when the next song comes on, unless it was
		// said for this very one as the next button was pressed.
		if ( moved.value && saidAtNext !== cid ) {
			moved.value = null;
		}
		saidAtNext = null;
		if ( await queueTheWalk() ) {
			return;
		}
		if ( mode.value === 'chase' ) {
			// One song ahead and no more: the chase lines up another when
			// the one it queued starts, or when it has none -- which is
			// where a Play next left it, having asked the chase to stand
			// aside; or a Play now, which took the whole queue with it and
			// left the chase waiting on a song no longer in it.
			if ( following.value && ( ! next.value || cid === next.value.cid || ! songs.queuedCids.includes( next.value.cid ) ) ) {
				await chaseOn();
			}
		} else {
			await quest();
		}
		const reached = await lineUpSomething();
		// A quest whose whole band has nowhere left to lead: what follows is the rabbithole's own pick, or
		// nothing, and the move is recorded either way. Only the music's end is said of it now -- the pick
		// itself is not (RabbitMoved, Justin, #connectome, 22 Nov 2026) -- but it ended in silence with the
		// rabbit on a picker, which read as that picker having run out (Justin, #connectome, 21 Nov 2026, 01:56Z).
		if ( mode.value === 'quest' && ! next.value && cid === currentCid() && ! songs.recordRest.length && ! standingBack() &&
			( reached || ! songs.queuedCids.length ) ) {
			moved.value = { from: null, to: null, song: reached ? ( reached.title || null ) : null, cid: reached ? reached.cid : null };
		}
	}, { immediate: true } );

	/** The reader has read it. */
	function heardMoved() {
		moved.value = null;
	}

	return { mode, reach, setReach, following, next, ours, offer, moved, passedOver, rabbitCard, look, chase, play, stop, toAuto, toggleOn, giveWay, forward, back, playHop, heardMoved };
} );
