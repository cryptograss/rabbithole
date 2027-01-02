/**
 * The shared rabbithole, done (together.js says what is done; this does it). Started by "Dig together" ("Share this
 * rabbithole" until 30 Dec 2026) or by coming to a link with ?together=<room>: from then, whatever this listener does
 * to the music -- a song put on, a chase, a skip, a pause, a seek, the queue -- is said to the room, and whatever
 * anyone else in it says is done here. The relay is /together on this site; a page can be pointed elsewhere for testing
 * (localStorage "rabbithole-together-base").
 *
 * And digging along with somebody (along.js): the same, but only heard. A listener is in a shared rabbithole, or
 * along with somebody, or neither.
 */
import { defineStore } from 'pinia';
import { ref, shallowRef, computed, watch } from 'vue';
import { usePlayerStore } from './player.js';
import { useSongStore } from './song.js';
import { useWalkStore } from './walk.js';
import { usePickerStore } from './picker.js';
import { nameOf, roomOk, newer, saying, gist, standsAt, toStand, walkOut, SLACK } from '../together.js';
import { link as line } from '../together-link.js';
import { alongDoes, ending, heardAlong, walkFrom } from '../along.js';
import { searchFiles } from '../wiki/search.js';

// What doing the room's saying changes here (the song, playing, the queue) is the room's, not this listener's, and is
// not said again: it is said only where it differs from the newest saying (gist), not while the room's saying is being
// done (busy), nor while a song loads (player.coming). Nothing here waits on a clock (tests/shell/product.test.js:
// stores wait for state, never for a clock).

/** Where the relay is: who is listening is asked of it too (stores/here.js). */
export function relayBase() {
	try {
		return window.localStorage.getItem( 'rabbithole-together-base' ) || '/together';
	} catch ( e ) {
		return '/together';
	}
}

function me() {
	try {
		let by = window.sessionStorage.getItem( 'rabbithole-together-me' );
		if ( ! by ) {
			by = nameOf( 12 );
			window.sessionStorage.setItem( 'rabbithole-together-me', by );
		}
		return by;
	} catch ( e ) {
		return nameOf( 12 );
	}
}

/** Is this page loaded again, or come back to, and not come to anew? (stores/here.js asks too.) */
export function again() {
	try {
		const [ how ] = window.performance.getEntriesByType( 'navigation' );
		return !! how && [ 'reload', 'back_forward' ].includes( how.type );
	} catch ( e ) {
		return false;
	}
}

/** What this tab keeps for when it is loaded again. A browser that keeps nothing: then it is for this page alone. */
function kept( what ) {
	try {
		return window.sessionStorage.getItem( 'rabbithole-together-' + what );
	} catch ( e ) {
		return null;
	}
}
function keep( what, value ) {
	try {
		window.sessionStorage.setItem( 'rabbithole-together-' + what, value );
	} catch ( e ) {
		/* no matter */
	}
}

/** Whoever this tab was digging along with: { key, name, held: paused here by their own hand }, or null. */
function keptAlong() {
	try {
		const who = JSON.parse( kept( 'along' ) || 'null' );
		return who && roomOk( who.key ) ? { key: who.key, name: typeof who.name === 'string' ? who.name : null, held: who.held === true } : null;
	} catch ( e ) {
		return null;
	}
}

export const useTogetherStore = defineStore( 'together', () => {
	const player = usePlayerStore();
	const songs = useSongStore();
	const walk = useWalkStore();
	const by = me();
	const room = ref( null );
	const host = ref( false );
	const heard = shallowRef( null );    // the newest saying, anyone's: itself, as it is asked whether one is it (doing)
	const many = ref( 1 );               // how many are in the room, this listener with them: the relay's count
	const linked = ref( false );         // the stream is open
	const along = ref( null );           // whoever is listened along with: { key, name }
	const alongIs = ref( 'coming' );     // 'coming' | 'with' | 'held' (paused here) | 'lost' (on a song our files don't know)
	const parted = ref( null );          // how the last listening along ended: { name, how: 'gone' | 'left' }
	const jumps = ref( 0 );              // how often the clock has jumped: a seek (stores/here.js says it on)
	let seq = 0, stream = null, lastT = null, busy = false;  // stream: the line to the relay (together-link.js)
	let paused = null;                  // the song this listener paused while listening along
	let quietly = false;                // back with whoever they were along with, having paused it before the page was loaded again
	let over = null;                    // the song that was at its end when it stopped or gave way: { cid, length }
	let coming = false;                 // come to somebody's rabbithole, and not in it yet: nothing led there from this listener's own
	let reading = null;                 // the saying whose way is being read (read)
	let next = null;                    // a saying heard while another was being done: done after it, the newest only

	const link = computed( () => ( room.value ? new URL( '/rabbithole/?together=' + room.value, window.location.origin ).toString() : '' ) );

	function here() {
		const s = player.song;
		return { cid: ( s && s._trackCid ) || null, t: player.time || 0, playing: !! ( player.playing || player.coming ),
			queue: ( player.upNext || [] ).map( ( x ) => x._trackCid ) };
	}

	function mine() {
		const s = player.song;
		return saying( { seq: seq + 1, by, cid: s && s._trackCid, song: s && s.title, t: player.time || 0, playing: player.playing,
			upNext: player.upNext, markOf: walk.markOf, host: host.value,
			// how the song on now was come to: the word waiting for it to sound, else its hop once it has
			mark: ( () => {
				const waiting = s && walk.markOf( s._trackCid );
				if ( waiting && typeof waiting.step !== 'number' ) {
					return waiting;
				}
				const last = walk.hops[ waiting ? waiting.step : walk.hops.length - 1 ];
				return last && s && last.cid === s._trackCid ? { name: last.via && last.via.name, instrument: last.via && last.via.instrument, why: last.why } : null;
			} )(), walk: way() } );
	}

	/**
	 * The way this rabbithole came, for whoever is in it or looks at it. The rabbit is the host's to say, whose it is that
	 * picks. Come by a link, and the way of the room still being read, there is none to say: said as the one song on, it
	 * took the rest from the host, who had it all (seen 30 Dec 2026).
	 */
	function way() {
		if ( reading ) {
			return null;
		}
		const picker = usePickerStore(), mine = ! room.value || host.value;
		return walkOut( { hops: walk.hops, at: walk.at, name: walk.name, chasing: mine ? picker.following : null, mode: mine ? picker.mode : null } );
	}
	/** Where in it this listener is, in a word: another word, and there is more to say (stores/here.js too). */
	const where = computed( () => JSON.stringify( [ walk.at, walk.hops.length, walk.name, usePickerStore().following ] ) );
	/** All that is ahead of whoever this listener is along with, while both are on one song; null where they are not. */
	const ahead = computed( () => {
		const s = along.value && heard.value;
		return s && s.rabbithole && player.song && s.now.cid === player.song._trackCid ? s.rabbithole.ahead : null;
	} );

	/** A room's way, read by our own files (along.js walkFrom; whoever is followed has theirs read already). The music
	 *  doesn't wait for them. */
	function read( s ) {
		if ( s.rabbithole !== undefined || ! s.walk ) {
			return;
		}
		s.rabbithole = null;
		reading = s;
		Promise.all( [ searchFiles(), songs.chartedList() ] ).then( ( [ files ] ) => {
			s.rabbithole = walkFrom( s, { ...files, charted: songs.charted } );
			if ( heard.value === s && room.value ) {
				takeUp( s );
			}
		} ).catch( ( err ) => console.warn( 'Could not read the way the rabbithole came:', err ) ).finally( () => {
			reading = reading === s ? null : reading;
		} );
	}

	/**
	 * The rabbithole a saying is of, taken up as this listener's own (stores/walk.js takeUp) once its song is on here, and
	 * not before: let go while it loaded, this listener stood in the walk where they had never come (seen 30 Dec 2026).
	 */
	function takeUp( s ) {
		const r = s.rabbithole, cid = here().cid, mine = walk.hops[ walk.at ];
		if ( ! r || s.now.cid !== cid ) {
			return;
		}
		// one in a room with less of the way than this listener has, on the same song, has nothing to tell them of it
		if ( room.value && mine && mine.cid === cid && r.hops.length < walk.hops.length && r.hops.every( ( h ) => walk.hops.some( ( m ) => m.cid === h.cid ) ) ) {
			return;
		}
		walk.takeUp( r.hops, r.at, r.name );
		if ( ! player.playing || ( player.model && player.model.state && player.model.state.sounding === false ) ) {
			walk.mark( cid, { step: r.at } );                                  // not heard yet: it is that step when it is, not one more
		}
	}

	/** Where this listener's rabbithole stands, for whoever listens along with them (stores/here.js). */
	const standing = () => ( { ...mine(), queue: saying( { upNext: player.upNext, markOf: walk.markOf, host: true } ).queue } );

	/** Say where this listener's rabbithole stands, if that is new and of their own doing. */
	function say( force = false ) {
		// not while doing what the room said, nor while a song is still loading: playing-but-silent is no pause
		if ( ! room.value || busy || player.coming ) {
			return;
		}
		const s = mine();
		if ( ! s.now ) {
			return;
		}
		// Come by a link to a room with nothing on yet, the song this page itself begins with is on for want of any: said
		// as seq 0, so that whatever anybody picks stands over it. It was said as a pick, and undid the one the other had
		// just made (seen 30 Dec 2026).
		if ( ! host.value && ! heard.value && s.now.cid === songs.booted ) {
			s.seq = 0;
		}
		if ( ! force && heard.value && gist( s ) === gist( heard.value ) ) {
			return;
		}
		seq = s.seq;
		heard.value = s;
		coming = coming && seq === 0;
		post( s );
	}

	// Not heard by the relay (it's down, or restarting): the saying is still the newest here, and is said again when
	// the line comes back (listen).
	function post( { rabbithole, ...s } ) {                             // (what our own files made of it is for here alone)
		fetch( relayBase() + '/' + room.value, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify( s ) } )
			.then( ( r ) => {
				if ( ! r.ok ) {
					console.warn( 'The shared rabbithole did not hear that:', r.status );
				}
			} )
			.catch( ( err ) => console.warn( 'The shared rabbithole did not hear that:', err ) );
	}

	/**
	 * Go to where a saying stands in the song on now, once it has loaded: by the player's state, not a clock; given up if
	 * another song comes on. Reckoned when it goes there, since loading took its time.
	 *
	 * late: it was put on from its top, as they began it too. Only if it was slow to come, and began behind them, is it
	 * to catch up; that is known once it plays.
	 */
	function seekWhenReady( cid, s, late = false ) {
		let done = false, stop = null;
		stop = watch( () => [ player.song && player.song._trackCid, player.duration, late && player.coming ], ( [ on, length, coming ] ) => {
			if ( done || ( on === cid && ( coming || ! ( length > 0 && player.model ) ) ) ) {
				return;
			}
			done = true;                                             // at once, where the song was there already: nothing to stop yet
			if ( stop ) {
				stop();
			}
			const at = standsAt( heard.value && heard.value.now && heard.value.now.cid === cid ? heard.value : s );
			// (Over and done with there, and nothing said since: nobody is in it to be in step with, and it is begun again.)
			if ( on === cid && at < length + SLACK && ( ! late || at - player.time > SLACK ) ) {
				lastT = null;                                      // no seek of this listener's own
				player.model.seekToTime( Math.min( at, Math.max( 0, length - 1 ) ) );
			}
		}, { immediate: true } );
		if ( done ) {
			stop();
		}
	}

	/**
	 * Something the room or whoever is followed asks for, done with this listener's own changes not said meanwhile (busy).
	 *
	 * Songs are read from the wiki first, and while one is, the listener may have pressed Stop, or put on something of
	 * their own: then theirs stands and what was asked for is let go, and what they did is minded once this is over (seen
	 * 29 Dec 2026: Stop, and the other's song came on all the same). Where nothing was on, as on arriving by a link, the
	 * song the page itself begins with is nobody's doing.
	 *
	 * A saying heard meanwhile is done straight after, before anything here is minded by it: left till a moment later, a
	 * pause of the other's was taken for this listener playing on by themselves, and they were dropped (seen 29 Dec 2026).
	 *
	 * @param {Function} work Given still( cid ): is it still wanted, with that song on here?
	 * @param {?string} to The song it goes to.
	 */
	async function doing( work, to ) {
		const whose = along.value || room.value, was = here().cid;
		busy = true;
		next = null;
		try {
			await work( ( on = was ) => ( along.value || room.value ) === whose && ( on === null || here().cid === on || !! over ) );
		} finally {
			busy = false;
			lastT = null;
		}
		if ( was !== null && here().cid !== was && here().cid !== to ) {
			next = null;
			changed();
		} else if ( next && next === heard.value ) {
			await stand( next );
		}
	}

	/** The queue after the song that is on, as a saying has it; left off where a newer one waits, which has its own. */
	async function lineUp( queue, still ) {
		for ( const c of ( player.upNext || [] ).map( ( x ) => x._trackCid ) ) {
			player.model.dropFromQueue( c );
		}
		for ( const q of queue ) {
			if ( next || ! still() ) {
				return;
			}
			walk.mark( q.cid, q.mark || null );
			await songs.queueCid( q.cid, { still } ).catch( ( err ) => console.warn( 'Could not queue', q.cid, err ) );
		}
	}

	/** Do what the room says. */
	async function stand( s ) {
		if ( busy ) {
			next = s;                                                // one at a time: a song half put on, then another, raced
			return;
		}
		await doing( async ( still ) => {
			const plan = toStand( here(), s ), at = s.rabbithole ? s.rabbithole.at : -1;
			const begun = player.status !== 'STOPPED';                 // stopped, as on a page just loaded, there is no going anywhere in it yet
			let on = here().cid;
			read( s );
			if ( plan.play ) {
				// a step of the walk, where it is one already; or a song more of it; or, come to somebody's, one come to cold
				walk.mark( plan.play, walk.hops[ at ] && walk.hops[ at ].cid === plan.play ? { step: at } : ( ! coming && s.now.mark ) || null );
				if ( ! s.now.playing && player.model ) {
					player.model.pause();                            // else one put on where another plays, plays (model.js loadSong)
				}
				if ( ! await songs.playCid( plan.play, { play: s.now.playing, still: () => still() && ( s.seq !== 0 || ! here().cid ) } ) ) {
					return;
				}
				on = here().cid;
				seekWhenReady( plan.play, s, plan.seek === null );
			} else if ( plan.seek !== null && player.model && begun ) {
				player.model.seekToTime( plan.seek );
			}
			coming = false;
			takeUp( s );
			if ( plan.playing !== null && player.model && ! plan.play ) {
				if ( plan.playing ) {
					player.model.play();
				} else {
					player.model.pause();
				}
			}
			if ( plan.seek !== null && ! plan.play && ! begun ) {
				seekWhenReady( s.now.cid, s );
			}
			if ( plan.queue && player.model ) {
				await lineUp( plan.queue, () => still( on ) );
			}
		}, s.now.cid );
	}

	/**
	 * Where this listener is not the host, the room's queue comes first: their own rabbit lines up its pick when a song
	 * starts, as every listener's does, and it went ahead of the host's (seen 17 Dec 2026: Tall Pines ahead of the
	 * Silver 44 the host had queued). It goes behind it, or out.
	 */
	async function roomQueueFirst() {
		const s = heard.value;
		if ( ! ( room.value || along.value ) || ( host.value && ! along.value ) || busy || ! s || s.by === by || ! player.model || alongIs.value === 'held' ) {
			return;
		}
		const plan = toStand( here(), s );
		if ( plan.queue && ! plan.play ) {
			await doing( ( still ) => lineUp( plan.queue, () => still() ), s.now.cid );
		}
	}

	/**
	 * The room's sayings, heard. Each time the line holds, the newest saying this listener knows is said again: a relay
	 * that restarted has forgotten every room, and this puts the room back (magent, #connectome, 17 Dec 2026, 02:06Z).
	 * Where the relay still has the room, its newest stands (it keeps the newer of the two) and the listeners already
	 * have it, so the saying again changes nothing.
	 */
	function listen() {
		if ( stream ) {
			stream.close();
		}
		stream = line( relayBase() + '/' + room.value + '/events', {
			onOpen: () => {
				linked.value = true;
				if ( heard.value ) {
					post( heard.value );
				}
			},
			onDown: () => {
				linked.value = false;
			},
			onSaying: hear,
		} );
	}

	/** Whoever wants what is said in the room (stores/talk.js): one who isn't counted hears it by this line alone. */
	const ears = [];
	const hearing = ( ear ) => ears.push( ear );

	function hear( data ) {
		let s;
		try {
			s = JSON.parse( data );
		} catch ( err ) {
			return;
		}
		if ( s && Number.isInteger( s.here ) && s.here > 0 ) {
			many.value = s.here;
			return;
		}
		if ( ! s || typeof s.seq !== 'number' ) {
			ears.forEach( ( ear ) => ear( data ) );                                // something said in it, and no saying of where it stands
			return;
		}
		delete s.rabbithole;                                                  // read here, by our own files (read), or not at all
		seq = Math.max( seq, s.seq );
		if ( ! newer( s, heard.value ) || ( s.seq === 0 && here().cid ) ) {           // (0: nobody's pick, for where nothing is on)
			return;
		}
		// (Their own, and newer than any this page has said: said before it was loaded again. The music is where that has it.)
		heard.value = s;
		stand( s ).catch( ( err ) => console.warn( 'Could not follow the shared rabbithole:', err ) );
	}

	/**
	 * Listen along with somebody: { key, name }, as the list of who is listening has them (here.js). Out of any shared
	 * rabbithole first. held: they had it paused, and have it paused still.
	 */
	function follow( who, { held = false } = {} ) {
		leave();
		quietly = held;
		parted.value = null;
		heard.value = null;
		alongIs.value = 'coming';
		along.value = { key: who.key, name: who.name || null };
		coming = true;
		stream = line( relayBase() + '/along/' + who.key + '/events', {
			onOpen: () => {
				linked.value = true;
			},
			onDown: () => {
				linked.value = false;
			},
			onSaying: ( data ) => hearAlong( who.key, data ).catch( ( err ) => console.warn( 'Could not listen along:', err ) ),
		} );
	}

	/** No longer along with anybody; the music goes on, this listener's own: another rabbithole from here, to have a name
	 *  of its own (stores/walk.js). */
	function part( how = null ) {
		if ( along.value ) {
			parted.value = how && { name: along.value.name, how };
			leave();
		}
	}

	async function hearAlong( key, data ) {
		let said;
		try {
			said = JSON.parse( data );
		} catch ( err ) {
			return;
		}
		const [ files ] = await Promise.all( [ searchFiles(), songs.chartedList() ] );
		const s = heardAlong( said, { ...files, charted: songs.charted } );
		if ( ! s || ! along.value || along.value.key !== key ) {
			return;
		}
		mind();                                                              // something of their own just put on is theirs to keep
		if ( ! along.value ) {
			return;
		}
		if ( s.gone ) {
			part( 'gone' );
		} else if ( s.lost ) {
			alongIs.value = 'lost';
		} else if ( newer( s, heard.value ) && ! ( over && s.now.cid === over.cid && ending( standsAt( s ) + 5, over.length ) ) ) {
			// (Theirs is a few seconds from the end of the song this one has just come to the end of: not back for those.)
			heard.value = s;
			if ( alongIs.value !== 'held' ) {
				alongIs.value = 'with';
				await stand( quietly ? { ...s, now: { ...s.now, playing: false } } : s ).catch( ( err ) => {
					alongIs.value = 'lost';                                  // asked for again at their next word
					heard.value = null;
					throw err;
				} );
				if ( quietly && along.value && here().cid === s.now.cid ) {
					quietly = false;
					alongIs.value = 'held';
					paused = s.now.cid;
				}
			}
		}
	}

	/**
	 * Something changed here while listening along: still along, or paused, or off on their own (along.js). Minded as soon
	 * as it changes, the song still loading or not: next pressed as theirs began was undone by their next word, which
	 * came while this listener's own pick was on its way (seen 29 Dec 2026).
	 */
	function mind() {
		if ( busy ) {
			return;
		}
		const cid = ( player.song && player.song._trackCid ) || null;
		const does = alongDoes( { cid, status: player.coming ? 'PLAYING' : player.status, over: !! over, held: alongIs.value === 'held' ? paused : null }, heard.value );
		if ( does === 'left' ) {
			part( 'left' );
		} else if ( does === 'held' ) {
			alongIs.value = 'held';
			paused = cid;
		} else if ( does === 'back' ) {
			alongIs.value = 'with';
			stand( heard.value ).catch( ( err ) => console.warn( 'Could not catch up:', err ) );
		}
	}

	/** The room this tab is in, and hosts, kept for when it is loaded again. */
	function keepRoom( hosts, is ) {
		keep( 'host', hosts );
		keep( 'room', is );
	}
	// And whoever they are along with. Only the room was kept, and one who refreshed while digging along was on their own
	// way from that song (Justin, #connectome, 1 Jan 2027, 18:03Z: "I tried to refresh and I was no longer digging
	// together, but instead on my own rabbithole picking up from that song").
	watch( () => [ along.value, alongIs.value ], ( [ who, is ] ) => {
		keep( 'along', who ? JSON.stringify( { ...who, held: is === 'held' || quietly } ) : '' );
	}, { flush: 'sync' } );

	/**
	 * This listener's own rabbithole, gone on with from where it stood when the page was loaded again, with somebody along
	 * with them (stores/here.js). Loaded again it stands stopped at the top of its song with nothing lined up, and they
	 * would have been taken back there too.
	 */
	function resume( s ) {
		return new Promise( ( done ) => {
			const stop = watch( () => ! songs.loading && ( ! songs.initial || ( player.ready && !! player.song ) ), ( stands ) => {
				if ( stands ) {
					Promise.resolve().then( () => stop() );
					stand( s ).catch( ( err ) => console.warn( 'Could not go on from there:', err ) ).finally( done );
				}
			}, { immediate: true } );
		} );
	}

	/** Into a room: this listener's changes said there from now, and everyone else's done here. */
	function join( name, { hosting = false } = {} ) {
		if ( ! roomOk( name ) ) {
			return false;
		}
		part();
		room.value = name;
		host.value = hosting;
		coming = ! hosting;
		keepRoom( hosting ? name : '', name );
		listen();
		return true;
	}

	/** "Dig together": a room of this one's own, its link in the address and on the clipboard, and what is on now said there. */
	async function share() {
		if ( ! room.value ) {
			join( nameOf( 10 ), { hosting: true } );
			const url = new URL( window.location.href );
			url.searchParams.set( 'together', room.value );
			history.replaceState( history.state, '', url );
		}
		say( true );
		try {
			await navigator.clipboard.writeText( link.value );
			return true;
		} catch ( e ) {
			return false;
		}
	}

	function leave() {
		if ( stream ) {
			stream.close();
		}
		stream = null;
		linked.value = false;
		quietly = false;
		// the one it was goes on by its name, with whoever is still in it
		if ( along.value || ( room.value && many.value > 1 ) ) {
			walk.call( null );
		}
		along.value = null;
		next = null;
		if ( ! room.value ) {
			return;
		}
		room.value = null;
		keepRoom( '', '' );
		host.value = false;
		many.value = 1;
		heard.value = null;
		const url = new URL( window.location.href );
		url.searchParams.delete( 'together' );
		history.replaceState( history.state, '', url );
	}

	/** Something changed here: minded where they are along with somebody, said where they are in a room. */
	function changed() {
		if ( along.value ) {
			mind();
		} else {
			say();
		}
		roomQueueFirst().catch( ( err ) => console.warn( 'Could not keep the room\'s queue first:', err ) );
	}

	// Whatever this listener does to the music, said: the song, playing or not, the queue and what is said of it.
	// Said after the rest of the page has caught up (flush: post), once a change has settled into the player's state.
	watch( () => [ player.song && player.song._trackCid, player.playing, player.coming, ( player.upNext || [] ).map( ( x ) => x._trackCid ).join( ' ' ) ],
		changed, { flush: 'post' } );
	// And the walk, which has a song a moment after it is on: said over by whoever said it last, where they are in it now.
	watch( where, () => {
		const hop = walk.hops[ walk.at ];
		if ( room.value && heard.value && heard.value.by === by && hop && hop.cid === here().cid ) {
			say( true );
		}
	}, { flush: 'post' } );
	// Whether the song on was at its end when it stopped, or gave way to another: known the moment it does, before the
	// clock starts again on the next.
	watch( () => [ player.song && player.song._trackCid, player.status ], ( now, [ cid ] ) => {
		over = lastT && ending( lastT.t, lastT.length ) ? { cid, length: lastT.length } : null;
	}, { flush: 'sync' } );
	// And a seek: the clock jumping further than time has gone.
	watch( () => player.time, ( t ) => {
		const now = Date.now();
		if ( lastT && player.playing && Math.abs( t - ( lastT.t + ( now - lastT.at ) / 1000 ) ) > 4 ) {
			jumps.value++;
			say( true );
		}
		lastT = { t, at: now, length: player.duration };
	} );

	// Kept quiet by the browser until the page was pressed, as one just loaded may be: the others have gone on meanwhile.
	watch( () => player.held, ( now, was ) => {
		if ( was && ! now && player.playing && heard.value && ( room.value || along.value ) ) {
			stand( heard.value ).catch( ( err ) => console.warn( 'Could not catch up:', err ) );
		}
	} );

	// Come by a shared rabbithole's link: into its room. Or loaded again in one: the address is the graph's own once that
	// has moved, with no room in it, and whoever reloaded was out of theirs, and listed as a dig apart from it. Or loaded
	// again while along with somebody: with them still.
	const asked = new URLSearchParams( window.location.search ).get( 'together' ) || ( again() && kept( 'room' ) );
	const was = again() && keptAlong();
	if ( asked ) {
		join( asked, { hosting: kept( 'host' ) === asked } );
	} else if ( was ) {
		follow( was, { held: was.held } );
	} else if ( keptAlong() || kept( 'room' ) ) {
		// Come to anew, out of what this tab was in: the walk it keeps is theirs, and its name stays with them. Nor is it
		// back in with them the next time it is loaded again.
		keepRoom( '', '' );
		keep( 'along', '' );
		walk.call( null );
	}

	return { room, host, link, linked, many, heard, where, ahead, share, join, leave, say, along, alongIs, parted, jumps, standing, follow, part, hearing, resume };
} );
