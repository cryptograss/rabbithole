/**
 * How long each play took to be heard: one small report per file played, sent to delivery-kid.
 *
 * Justin asked for it in #rabbithole (18 Dec 2026): a listener in Europe wrote "Everything on the page loads but
 * the music won't play", and he had seen it too, until things were cached. A report says, in milliseconds from the
 * press: the song read (`read`), the player built (`ready`), the first sound (`sound`); then how often the sound
 * stopped to wait for more of the file (`stalls`, `stalled`), and how it ended (`outcome`): `sounded`, or never
 * heard because the next file came (`next`), the player was stopped (`stopped`), the page was left (`left`), or
 * the song was never read (`unread`). With it: the encoding, the audio file's first byte as the browser timed it,
 * what the browser says of its network, its family and system, and its time zone. No address, no account.
 *
 * Meant to come out once the player is trusted ("keep it easy to turn off", Justin): PLAY_REPORTS = null stops it.
 * delivery-kid adds them up at /plays/summary (maybelle-config delivery-kid/pinning-service/app/routes/plays.py).
 */

import { watch } from 'vue';

import { DELIVERY } from '../deliveries/config.js';

/** Where the reports go. null: none are sent. */
export const PLAY_REPORTS = DELIVERY + '/plays';

/**
 * One play at a time, from the press to its end. Told what happens (asked, saw, hide) and when (now); sends each
 * play's report once, as it ends. Knows nothing of Vue or the page, so the tests drive it by hand.
 */
export class PlayClock {
	constructor( { send, now, about = () => ( {} ), timed = () => ( {} ) } ) {
		this.send = send;
		this.now = now;
		this.about = about;
		this.timed = timed;
		this.open = null;
		// The press waiting for its song to come (asked), and the file last reported, so a play is reported once.
		this.pressed = null;
		this.done = null;
		this.readyAt = null;
		// The file the player last showed, and when it first did: the song read.
		this.shown = { file: null, at: 0 };
	}

	/** A song asked to play: its pages are being read. The wait starts here. */
	asked() {
		if ( this.pressed === null ) {
			this.pressed = this.now();
		}
	}

	/** The player as it is now: { ready, status, sounding, file, track, enc, time }. */
	saw( s ) {
		const t = this.now();
		if ( s.ready && this.readyAt === null ) {
			this.readyAt = t;
		}
		if ( s.file !== this.shown.file ) {
			this.shown = { file: s.file, at: t };
		}
		const o = this.open;
		if ( o && s.file !== o.file && s.file ) {
			this.end( o.soundAt === null ? 'next' : 'sounded' );
		}
		if ( ! this.open && s.file && s.status === 'PLAYING' && ( this.pressed !== null || s.file !== this.done ) ) {
			const start = this.pressed === null ? t : this.pressed;
			this.open = {
				file: s.file, track: s.track, enc: s.enc, how: this.pressed === null ? 'moved-on' : 'asked',
				start, readAt: Math.max( start, this.shown.at ), wasReady: this.readyAt !== null && this.readyAt <= start,
				soundAt: null, stalls: 0, stalled: 0, stallFrom: null, played: 0,
			};
			this.pressed = null;
		}
		const p = this.open;
		if ( ! p ) {
			return;
		}
		p.played = Math.max( p.played, s.time || 0 );
		const playing = s.status === 'PLAYING';
		if ( p.soundAt === null ) {
			if ( playing && s.sounding ) {
				p.soundAt = t;
			} else if ( ! playing ) {
				this.end( 'stopped' );
			}
			return;
		}
		if ( playing && ! s.sounding && p.stallFrom === null ) {
			p.stalls++;
			p.stallFrom = t;
		} else if ( p.stallFrom !== null && ( s.sounding || ! playing ) ) {
			p.stalled += t - p.stallFrom;
			p.stallFrom = null;
		}
	}

	/** The page hidden or left: report what is under way, for the page may not come back. */
	hide() {
		if ( this.open ) {
			this.end( this.open.soundAt === null ? 'left' : 'sounded', true );
		} else if ( this.pressed !== null ) {
			this.report( { outcome: 'unread', waited: Math.round( this.now() - this.pressed ), hidden: true } );
			this.pressed = null;
		}
	}

	end( outcome, hidden = false ) {
		const p = this.open;
		const t = this.now();
		this.open = null;
		this.done = p.file;
		if ( p.stallFrom !== null ) {
			p.stalled += t - p.stallFrom;
		}
		const ms = ( at ) => Math.round( at - p.start );
		const r = {
			outcome, how: p.how, track: p.track, file: p.file.split( '/ipfs/' ).pop(), enc: p.enc,
			read: ms( p.readAt ),
			stalls: p.stalls, stalled: Math.round( p.stalled ), played: Math.round( p.played ),
			...this.timed( p.file ),
		};
		if ( ! p.wasReady && this.readyAt !== null ) {
			r.ready = ms( Math.max( this.readyAt, p.start ) );
		}
		if ( p.soundAt !== null ) {
			r.sound = ms( p.soundAt );
		} else {
			r.waited = ms( t );
		}
		if ( hidden ) {
			r.hidden = true;
		}
		this.report( r );
	}

	report( r ) {
		this.send( { id: Math.random().toString( 36 ).slice( 2, 12 ), ...this.about(), ...r } );
	}
}

/** The browser's family and system, by name and major version only: "Safari 18", "iOS". */
export function browserOf( ua ) {
	const os = /iPhone|iPad|iPod/.test( ua ) ? 'iOS' : /Android/.test( ua ) ? 'Android' : /Mac OS X/.test( ua ) ? 'Mac'
		: /Windows/.test( ua ) ? 'Windows' : /CrOS/.test( ua ) ? 'ChromeOS' : /Linux/.test( ua ) ? 'Linux' : 'other';
	const named = [
		[ 'Edge', /Edg(?:A|iOS)?\/(\d+)/ ], [ 'Samsung', /SamsungBrowser\/(\d+)/ ], [ 'Firefox', /(?:Firefox|FxiOS)\/(\d+)/ ],
		[ 'Opera', /OPR\/(\d+)/ ], [ 'Chrome', /(?:Chrome|CriOS)\/(\d+)/ ], [ 'Safari', /Version\/(\d+).*Safari/ ],
	];
	for ( const [ name, re ] of named ) {
		const m = ua.match( re );
		if ( m ) {
			return { browser: name + ' ' + m[ 1 ], os };
		}
	}
	return { browser: 'other', os };
}

/** What the page can say of where it is and what it plays over, the same for every report. */
function aboutHere() {
	const c = navigator.connection || {};
	let tz = '';
	try {
		tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
	} catch ( e ) {}
	return {
		...browserOf( navigator.userAgent || '' ),
		tz, page: location.pathname,
		net: c.effectiveType || '', rtt: c.rtt, downlink: c.downlink, saveData: c.saveData,
		cached: !! ( navigator.serviceWorker && navigator.serviceWorker.controller ),
	};
}

/**
 * The audio file's first request as the browser timed it: its connection, TLS and first byte. The gateway allows
 * it (Timing-Allow-Origin); without that the numbers are zeros, and are left out.
 */
function timedFile( file ) {
	const all = performance.getEntriesByName( file );
	const e = all[ 0 ];
	if ( ! e || ! e.responseStart ) {
		return {};
	}
	const r = Math.round;
	return {
		dns: r( e.domainLookupEnd - e.domainLookupStart ), connect: r( e.connectEnd - e.connectStart ),
		tls: e.secureConnectionStart ? r( e.connectEnd - e.secureConnectionStart ) : 0,
		ttfb: r( e.responseStart - e.startTime ),
		// A player asks for a file in ranges, and starts again on a seek: every request of it, and all they carried.
		requests: all.length, bytes: all.reduce( ( n, x ) => n + ( x.transferSize || 0 ), 0 ),
	};
}

function beacon( report ) {
	const body = JSON.stringify( report );
	// text/plain needs no preflight, and a beacon is sent even as the page goes.
	if ( ! ( navigator.sendBeacon && navigator.sendBeacon( PLAY_REPORTS, new Blob( [ body ], { type: 'text/plain' } ) ) ) ) {
		fetch( PLAY_REPORTS, { method: 'POST', body, keepalive: true, mode: 'no-cors' } ).catch( () => {} );
	}
}

/** Watch the one player and the songs asked of it, and report each play (App.vue). */
export function reportPlays( songs, player ) {
	if ( ! PLAY_REPORTS || typeof window === 'undefined' ) {
		return;
	}
	if ( performance.setResourceTimingBufferSize ) {
		performance.setResourceTimingBufferSize( 2000 );
	}
	const clock = new PlayClock( { send: beacon, now: () => performance.now(), about: aboutHere, timed: timedFile } );
	watch( () => songs.asking, ( n, was ) => {
		if ( n > ( was || 0 ) ) {
			clock.asked();
		}
	} );
	watch( () => {
		const st = player.model && player.model.state;
		const song = st && st.song;
		return {
			ready: !! ( st && st.ready ), status: st ? st.status : 'STOPPED', sounding: !! ( st && st.sounding ),
			time: st ? st.time : 0, file: song ? song.audioFile : null, track: song ? song._trackCid : null,
			enc: song ? song._encoding || ( song._video ? 'video' : '' ) : '',
		};
	}, ( s ) => clock.saw( s ) );
	document.addEventListener( 'visibilitychange', () => {
		if ( document.visibilityState === 'hidden' ) {
			clock.hide();
		}
	} );
	window.addEventListener( 'pagehide', () => clock.hide() );
}
