/**
 * The shared rabbithole, done (together.js says what is done; this does it). Started by "Share this rabbithole" or
 * by coming to a link with ?together=<room>: from then, whatever this listener does to the music -- a song put on,
 * a chase, a skip, a pause, a seek, the queue -- is said to the room, and whatever anyone else in it says is done
 * here. The relay is /together on this site; a page can be pointed elsewhere for testing
 * (localStorage "rabbithole-together-base").
 */
import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';
import { usePlayerStore } from './player.js';
import { useSongStore } from './song.js';
import { useWalkStore } from './walk.js';
import { nameOf, roomOk, newer, saying, gist, toStand } from '../together.js';
import { link as line } from '../together-link.js';

// What doing the room's saying changes here (the song, playing, the queue) is the room's, not this listener's, and is
// not said again: it is said only where it differs from the newest saying (gist), not while the room's saying is being
// done (busy), nor while a song loads (player.waiting). Nothing here waits on a clock (tests/shell/product.test.js:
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

export const useTogetherStore = defineStore( 'together', () => {
	const player = usePlayerStore();
	const songs = useSongStore();
	const walk = useWalkStore();
	const by = me();
	const room = ref( null );
	const host = ref( false );
	const heard = ref( null );           // the newest saying, anyone's
	const others = ref( new Set() );     // who else has said anything
	const linked = ref( false );         // the stream is open
	let seq = 0, stream = null, lastT = null, busy = false;  // stream: the line to the relay (together-link.js)
	let next = null;                    // a saying heard while another was being done: done after it, the newest only

	const link = computed( () => ( room.value ? new URL( '/rabbithole/?together=' + room.value, window.location.origin ).toString() : '' ) );

	function here() {
		const s = player.song;
		return { cid: ( s && s._trackCid ) || null, t: player.time || 0, playing: !! player.playing,
			queue: ( player.upNext || [] ).map( ( x ) => x._trackCid ) };
	}

	function mine() {
		const s = player.song;
		return saying( { seq: seq + 1, by, cid: s && s._trackCid, song: s && s.title, t: player.time || 0, playing: player.playing,
			upNext: player.upNext, markOf: walk.markOf, host: host.value,
			// how the song on now was come to: the word waiting for it to sound, else its hop once it has
			mark: ( () => {
				const waiting = s && walk.markOf( s._trackCid );
				if ( waiting ) {
					return waiting;
				}
				const last = walk.hops[ walk.hops.length - 1 ];
				return last && s && last.cid === s._trackCid ? { name: last.via && last.via.name, instrument: last.via && last.via.instrument, why: last.why } : null;
			} )() } );
	}

	/** Say where this listener's rabbithole stands, if that is new and of their own doing. */
	function say( force = false ) {
		// not while doing what the room said, nor while a song is still loading: playing-but-silent is no pause
		if ( ! room.value || busy || player.waiting ) {
			return;
		}
		const s = mine();
		if ( ! s.now ) {
			return;
		}
		if ( ! force && heard.value && gist( s ) === gist( heard.value ) ) {
			return;
		}
		seq = s.seq;
		heard.value = s;
		post( s );
	}

	// Not heard by the relay (it's down, or restarting): the saying is still the newest here, and is said again when
	// the line comes back (listen).
	function post( s ) {
		fetch( relayBase() + '/' + room.value, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify( s ) } )
			.then( ( r ) => {
				if ( ! r.ok ) {
					console.warn( 'The shared rabbithole did not hear that:', r.status );
				}
			} )
			.catch( ( err ) => console.warn( 'The shared rabbithole did not hear that:', err ) );
	}

	/** Go to a point in the song on now, once it has loaded: by the player's state, not a clock; given up if another song comes on. */
	function seekWhenReady( cid, at ) {
		const stop = watch( () => [ player.song && player.song._trackCid, player.duration ], ( [ on, length ] ) => {
			if ( on !== cid ) {
				stop();
			} else if ( length > 0 && player.model ) {
				stop();
				player.model.seekToTime( Math.min( at, Math.max( 0, length - 1 ) ) );
			}
		}, { immediate: true } );
	}

	/** Do what the room says. */
	async function stand( s ) {
		if ( busy ) {
			next = s;                                                // one at a time: a song half put on, then another, raced
			return;
		}
		busy = true;
		try {
			const plan = toStand( here(), s );
			if ( plan.play ) {
				walk.mark( plan.play, s.now.mark || null );
				await songs.playCid( plan.play, { play: s.now.playing } );
				if ( plan.seek !== null ) {
					seekWhenReady( plan.play, plan.seek );
				}
			} else if ( plan.seek !== null && player.model ) {
				player.model.seekToTime( plan.seek );
			}
			if ( plan.playing !== null && player.model && ! plan.play ) {
				if ( plan.playing ) {
					player.model.play();
				} else {
					player.model.pause();
				}
			}
			if ( plan.queue && player.model ) {
				for ( const c of ( player.upNext || [] ).map( ( x ) => x._trackCid ) ) {
					player.model.dropFromQueue( c );
				}
				for ( const q of plan.queue ) {
					walk.mark( q.cid, q.mark || null );
					await songs.queueCid( q.cid ).catch( ( err ) => console.warn( 'Could not queue', q.cid, err ) );
				}
			}
		} finally {
			busy = false;
			lastT = null;
		}
		if ( next ) {
			const then = next;
			next = null;
			if ( then === heard.value ) {
				await stand( then );
			}
		}
	}

	/**
	 * Where this listener is not the host, the room's queue comes first: their own rabbit lines up its pick when a song
	 * starts, as every listener's does, and it went ahead of the host's (seen 17 Dec 2026: Tall Pines ahead of the
	 * Silver 44 the host had queued). It goes behind it, or out.
	 */
	async function roomQueueFirst() {
		const s = heard.value;
		if ( ! room.value || host.value || busy || ! s || s.by === by || ! player.model ) {
			return;
		}
		const plan = toStand( here(), s );
		if ( ! plan.queue || plan.play ) {
			return;
		}
		busy = true;
		try {
			for ( const c of ( player.upNext || [] ).map( ( x ) => x._trackCid ) ) {
				player.model.dropFromQueue( c );
			}
			for ( const q of plan.queue ) {
				walk.mark( q.cid, q.mark || null );
				await songs.queueCid( q.cid ).catch( ( err ) => console.warn( 'Could not queue', q.cid, err ) );
			}
		} finally {
			busy = false;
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

	function hear( data ) {
		let s;
		try {
			s = JSON.parse( data );
		} catch ( err ) {
			return;
		}
		if ( ! s || typeof s.seq !== 'number' ) {
			return;
		}
		seq = Math.max( seq, s.seq );
		if ( s.by !== by ) {
			others.value = new Set( [ ...others.value, s.by ] );
		}
		if ( ! newer( s, heard.value ) ) {
			return;
		}
		heard.value = s;
		if ( s.by !== by ) {
			stand( s ).catch( ( err ) => console.warn( 'Could not follow the shared rabbithole:', err ) );
		}
	}

	/** Into a room: this listener's changes said there from now, and everyone else's done here. */
	function join( name, { hosting = false } = {} ) {
		if ( ! roomOk( name ) ) {
			return false;
		}
		room.value = name;
		host.value = hosting;
		try {
			window.sessionStorage.setItem( 'rabbithole-together-host', hosting ? name : '' );
		} catch ( e ) {
			/* no matter */
		}
		listen();
		return true;
	}

	/** "Share this rabbithole": a room of this one's own, its link in the address and on the clipboard, and what is on now said there. */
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
		room.value = null;
		linked.value = false;
		const url = new URL( window.location.href );
		url.searchParams.delete( 'together' );
		history.replaceState( history.state, '', url );
	}

	// Whatever this listener does to the music, said: the song, playing or not, the queue and what is said of it.
	// Said after the rest of the page has caught up (flush: post), once a change has settled into the player's state.
	watch( () => [ player.song && player.song._trackCid, player.playing, player.waiting, ( player.upNext || [] ).map( ( x ) => x._trackCid ).join( ' ' ) ],
		() => {
			say();
			roomQueueFirst().catch( ( err ) => console.warn( 'Could not keep the room\'s queue first:', err ) );
		}, { flush: 'post' } );
	// And a seek: the clock jumping further than time has gone.
	watch( () => player.time, ( t ) => {
		const now = Date.now();
		if ( lastT && player.playing && Math.abs( t - ( lastT.t + ( now - lastT.at ) / 1000 ) ) > 4 ) {
			say( true );
		}
		lastT = { t, at: now };
	} );

	// Come by a shared rabbithole's link: into its room.
	const asked = new URLSearchParams( window.location.search ).get( 'together' );
	if ( asked ) {
		let hosting = false;
		try {
			hosting = window.sessionStorage.getItem( 'rabbithole-together-host' ) === asked;
		} catch ( e ) {
			/* no matter */
		}
		join( asked, { hosting } );
	}

	return { room, host, link, linked, others, heard, share, join, leave, say };
} );
