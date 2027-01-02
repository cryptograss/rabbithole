/**
 * The player: Webamp, wrapped as a model the components render from.
 *
 * One source of truth for what is playing. Webamp's own Redux store holds
 * the audio's status, position and playlist; this subscribes to it and
 * mirrors what the app needs into a reactive `state`, then derives the
 * chart from (song, time) alone: the arrangement in force, the part, the
 * cards and their order. Nothing here draws. The dock component gives it a
 * container to render Webamp into, and that is the only DOM it touches.
 *
 * What used to be timers is now a consequence of state: the chart follows
 * Webamp's current track because the store says which track that is; a
 * song loaded without a play request is paused the first time Webamp
 * reports it playing; pausing freezes the cards because nothing renders
 * from "status changed". Effects (a flourish, a spotlight) were the last
 * place a duration was a timer; they are spans of the song now, in force
 * while the playhead is inside them (timeline.js effectsAt), so they
 * follow a seek and hold through a pause like everything else here.
 *
 * One timer is left, and it is an alarm clock rather than a stopwatch:
 * while the song plays, the model wakes at the chart's next marker to
 * read the time there (_wakeAtNextMarker).
 *
 * The editor (src/editor/TimelineEditor.js) reads this through the names
 * it always has: trackData, webamp, getDuration, isPlaying,
 * getCurrentTime, onTimeUpdate, updateTimeline, updateEnsembleDisplay.
 */

import { reactive, computed, markRaw, toRaw } from 'vue';

import webampClass from './webamp-global.js';
import { mainWindowStays } from './main-window.js';
import { webAudioBypassed } from './web-audio.js';
import { followVolume } from './ios-web-audio.js';
import * as timeline from './timeline.js';

/**
 * Webamp's own title is the way back to the track.
 *
 * The bar said which song was on and was the way back to it; Justin,
 * #connectome, 22 Nov 2026, 00:55Z: "the 'up next' and current song are now
 * too much - let's remove them. That leaves us with no way to click back to
 * the track we're on - can we make it so that clicking the title in webamp
 * does that?" Webamp's title is the one that is left, so it carries the way
 * back, and whoever hands this the hook says where that is -- the dock, which
 * turns traverse mode back on (WebampDock.vue).
 *
 * The click is taken on the way down, as next and previous are: it is Webamp's
 * own DOM, and the marquee is a span per character, so what the pointer is
 * over is whichever letter.
 *
 * @param {HTMLElement} container The box Webamp renders into.
 * @param {Function} hook Called with nothing when the title is clicked.
 */
export function titleGoesBack( container, hook ) {
	container.addEventListener( 'click', ( e ) => {
		const title = e.target && e.target.closest && e.target.closest( '#marquee' );
		if ( ! title ) {
			return;
		}
		e.preventDefault();
		e.stopPropagation();
		hook();
	}, { capture: true } );
	const marquee = container.querySelector( '#marquee' );
	if ( marquee ) {
		// Webamp's own "Song Title" says what it is; this says what it does.
		marquee.title = 'Back to this song, in a bacon graph';
	}
}

/**
 * Two songs are the same recording when they share a track CID, or, with
 * no CID, the same audio URL. The URL alone isn't enough: the same CID can
 * resolve to another encoding's file.
 */
export function sameRecording( a, b ) {
	if ( a._trackCid && b._trackCid ) {
		return a._trackCid === b._trackCid;
	}
	return a.audioFile === b.audioFile;
}

export class WebampPlayer {
	/**
	 * @param {Object} song The track to show first.
	 */
	constructor( song ) {
		this.webamp = null;
		this.container = null;
		/**
		 * What to do when Webamp's next or previous button is pressed:
		 * called with 'next' or 'previous'. Null until something sets it,
		 * in which case the buttons do what Webamp does with them.
		 */
		this.onStep = null;
		/**
		 * What to do when Webamp's own title is clicked: the way back to the
		 * track (WebampDock.vue). Null until something sets it, in which
		 * case the title does what Webamp does with it, which is nothing.
		 */
		this.onTitle = null;
		this.songsByUrl = new Map();

		this.state = reactive( {
			status: 'STOPPED',
			time: 0,
			duration: 0,
			volume: 75,
			song: null,
			upNext: [],
			// Webamp's main window rolled up to its strip (its own button, or the bar collapsing): the dock's box
			// shrinks to it, and what stands under Webamp moves up (Justin, #connectome, 21 Nov 2026, 23:27Z).
			shaded: false,
			currentSolo: null,
			ready: false,
			error: null,
			// The audio asked for is under way: false from a new track, or a wait for the file, until it plays
			// (_watchAudio). Playing but not sounding is the player still loading it, and PlayerWait.vue says so
			// (Justin, #connectome, 15 Dec 2026, 21:13Z: "Any time we're loading an audio file but the audio
			// hasn't begun yet, we need a loading graphic over webamp").
			sounding: false,
			// Asked to play, the file here, and the browser keeping it quiet until the page is pressed (_checkHeld).
			held: false,
			// A song put on to be played, and Webamp still fetching it: it says STOPPED for all of that, which is no
			// stop of anybody's (loadSong). Over once it plays or is paused, or its file fails.
			coming: false,
		} );

		const s = this.state;
		this.processed = computed( () => timeline.processTimeline( s.song ) );
		this.parts = computed( () => timeline.songParts( this.processed.value ) );
		this.partTimes = computed( () => timeline.songPartTimes( this.processed.value ) );
		this.partIndex = computed( () => timeline.currentPartIndex( this.processed.value, s.time ) );
		// Only a song in production is played with its chart's animations: who solos (and so the traverse to
		// them), flourishes, spotlights, a band's flash, the cards' scenes (Justin, #connectome, 19 Dec 2026,
		// 07:02Z: "only those in state: production have ensemble animations ... don't even attempt to do the solos,
		// flourishes, traversal, etc., for those that aren't marked production-ready"). Its parts still mark the
		// strip under the player, and the editor still follows the chart (arrangement, onTimeUpdate).
		this.animated = computed( () => timeline.animates( s.song ) );
		this.arrangement = computed( () => timeline.currentArrangement( this.processed.value, s.time ) );     // the editor's
		// (with no chart read, everyone on the song simply plays: nobody is out, or out front)
		this.cards = computed( () => ( this.animated.value ? timeline.cards( s.song, this.processed.value, s.time )
			: timeline.cards( s.song, {}, s.time ).map( ( c ) => ( { ...c, scene: null, star: false } ) ) ) );
		this.effects = computed( () => ( this.animated.value ? timeline.effectsAt( s.song, this.processed.value, s.time ) : [] ) );

		this._timeUpdateCallback = null;
		this._lastArrangement = undefined;
		this._pauseOnNextPlay = false;
		this._unsubscribe = null;
		this._wake = null;
		// Where to start the track Webamp has just moved on to, past the talk at its head: { file, at } (_followTrack).
		this._startAt = null;
		// The file a person last asked for (loadSong): Webamp coming to it is their asking, not the rabbithole moving on.
		this._asked = null;
		// Whether the audio element itself says when it sounds (_watchAudio), or the time moving has to; and it.
		this._heard = false;
		this._audio = null;

		this.showSong( song );
	}

	/** The editor's name for the current song. Reactive: an edit shows at once. */
	get trackData() {
		return this.state.song;
	}

	set trackData( song ) {
		this.showSong( song );
	}

	/* ------------------------------------------------------------------ */
	/* Webamp                                                               */
	/* ------------------------------------------------------------------ */

	/**
	 * Build Webamp into a container. Resolves when its window exists there.
	 *
	 * Webamp renders synchronously once its skin has loaded and the promise
	 * resolves after that render, so when it does, #webamp exists; it is
	 * appended to the end of <body>, and moved here into the container in
	 * the same task, before a frame is painted. Where the window sits inside
	 * the container is a stylesheet rule (app.css), so a drag, zoom or
	 * rotation has nothing to put back.
	 */
	async mount( container ) {
		this.container = container;
		// Everything that can fail to produce a player is inside one try:
		// the bundle missing (webampClass throws), the constructor, and the
		// render. Any of them lands in state.error, which the dock shows;
		// the alternative is "Loading player..." forever, which is how the
		// jsDelivr failure of October 2026 went unseen.
		try {
			const Webamp = await webampClass();
			this.webamp = markRaw( new Webamp( {
				zindex: 9999,
				windowLayout: {
					main: { position: { top: 0, left: 0 }, shadeMode: false, closed: false },
					equalizer: { closed: true },
					playlist: { closed: true },
				},
				initialTracks: [ this._webampTrack( this.state.song ) ],
				enableHotkeys: true,
				volume: this.state.volume,
				__customMiddlewares: [ mainWindowStays( () => this.onPutAway && this.onPutAway() ) ],
			} ) );
			await this.webamp.renderWhenReady( container );
		} catch ( err ) {
			console.error( 'Webamp initialization failed:', err );
			this.webamp = null;
			this.state.error = err.message;
			return;
		}

		const node = document.getElementById( 'webamp' );
		if ( node && node.parentNode !== container ) {
			container.appendChild( node );
		}
		// Webamp turns a wheel over its window into volume, so scrolling the
		// page past the player changed the volume instead (Justin, 11 Nov
		// 2026). The wheel is the page's: it is stopped here, on the way
		// down, before Webamp's own listener sees it.
		container.addEventListener( 'wheel', ( e ) => e.stopPropagation(), { capture: true, passive: true } );

		// Next and previous belong to the rabbithole, not to Webamp's
		// playlist. Webamp's own next wrapped round to the first track at
		// the end of a record and played it cold, which closed the
		// rabbithole and began another, and its previous reloaded the track
		// it was on (Justin, #rabbithole, 15 Nov 2026, items 37 and 38).
		// The buttons are Webamp's own DOM, so the click is taken on the
		// way down, before its handler sees it, and handed to whoever set
		// `onStep` -- here, the picker store, which knows what the next
		// song of this rabbithole is and what the last one was.
		for ( const kind of [ 'mousedown', 'click' ] ) {
			container.addEventListener( kind, ( e ) => {
				const button = e.target && e.target.closest && e.target.closest( '#next, #previous' );
				if ( ! button || ! this.onStep ) {
					return;
				}
				e.preventDefault();
				e.stopPropagation();
				if ( kind === 'click' ) {
					this.onStep( button.id === 'next' ? 'next' : 'previous' );
				}
			}, { capture: true } );
		}

		// Webamp's own title is the way back to the track (titleGoesBack).
		titleGoesBack( container, () => this.onTitle && this.onTitle() );

		// With the Web Audio graph bypassed the volume slider drives a gain
		// node downstream of nothing; point it at the element instead.
		if ( webAudioBypassed ) {
			const media = this.webamp.media;
			if ( followVolume( media ) ) {
				media.setVolume( this.webamp.store.getState().media.volume );
			} else {
				console.warn( 'Web Audio bypassed, but the volume slider could not be rewired' );
			}
		}

		this._watchAudio();
		this._unsubscribe = this.webamp.store.subscribe( () => this._onStoreChange() );
		this._onStoreChange();
		this.state.ready = true;
	}

	/**
	 * Whether what is asked to play can be heard yet (state.sounding), as the audio element Webamp plays through
	 * says it: a new file, or a wait for more of it, and it can't; playing, or its time moving with enough of the
	 * file to go on, and it can. Webamp's own status is PLAYING from the moment it is asked, the file or no file.
	 * A Webamp that keeps its element elsewhere leaves the time moving as the only word (_tick).
	 */
	_watchAudio() {
		const media = this.webamp && this.webamp.media;
		const el = media && media._source && media._source._audio;
		if ( ! el || typeof el.addEventListener !== 'function' ) {
			return;
		}
		this._heard = true;
		this._audio = el;
		// The track moved on to, past its talk, once the element has the file's length (_startPastTalk).
		for ( const kind of [ 'loadedmetadata', 'canplay', 'playing' ] ) {
			el.addEventListener( kind, () => this._startPastTalk() );
		}
		const quiet = () => {
			this.state.sounding = false;
		};
		const under = () => {
			if ( ! el.paused && el.readyState >= 3 ) {
				this.state.sounding = true;
			}
		};
		for ( const kind of [ 'loadstart', 'emptied', 'waiting' ] ) {
			el.addEventListener( kind, quiet );
		}
		el.addEventListener( 'error', () => {
			this.state.coming = false;
		} );
		for ( const kind of [ 'loadstart', 'canplay', 'playing', 'pause' ] ) {
			el.addEventListener( kind, () => this._checkHeld() );
		}
		el.addEventListener( 'playing', () => {
			this.state.sounding = true;
		} );
		for ( const kind of [ 'timeupdate', 'seeked', 'canplay' ] ) {
			el.addEventListener( kind, under );
		}
	}

	/**
	 * Whether the browser is what keeps the song quiet: come to by a link, with nothing pressed on this page yet,
	 * most of them let no sound out (Justin, #connectome, 23 Dec 2026, 01:05Z, an autoplay for bacon graphs). Webamp
	 * says PLAYING and waits for good: its audio context stays suspended, or its element paused with the song in
	 * hand. Looked at a moment after anything that could change it, since both are so for an instant in any start.
	 */
	_checkHeld() {
		clearTimeout( this._heldCheck );
		const el = this._audio;
		if ( ! el || this.state.status !== 'PLAYING' || this.state.sounding ) {
			this.state.held = false;
			return;
		}
		this._heldCheck = setTimeout( () => {
			const ctx = this.webamp && this.webamp.media && this.webamp.media._context;
			this.state.held = this.state.status === 'PLAYING' && ! this.state.sounding && el.paused &&
				( el.readyState >= 3 || !! ( ctx && ctx.state === 'suspended' ) );
		}, 600 );
	}

	/** The page was pressed, anywhere: a song the browser was holding starts, asked for again now it may be. */
	pressed() {
		if ( ! this.state.held || ! this.webamp ) {
			return false;
		}
		this.state.held = false;
		// The context by name: Webamp wakes it at a press on its own document, and the press may be the graph frame's.
		const ctx = this.webamp.media && this.webamp.media._context;
		if ( ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function' ) {
			Promise.resolve( ctx.resume() ).catch( () => {} );
		}
		this.webamp.pause();
		this.webamp.play();
		return true;
	}

	/** Everything the app mirrors from Webamp's store, on every change of it. */
	_onStoreChange() {
		if ( ! this.webamp ) {
			return;
		}
		const wa = this.webamp.store.getState();
		const status = wa.media.status;

		if ( status === 'PLAYING' && this._pauseOnNextPlay ) {
			// A song was loaded, not played: setTracksToPlay starts the audio
			// as soon as it loads, and loading is not a request to hear it.
			this._pauseOnNextPlay = false;
			this.webamp.pause();
			return;
		}
		if ( status !== this.state.status ) {
			this.state.status = status;
			if ( status !== 'STOPPED' ) {
				this.state.coming = false;
			}
			this._checkHeld();
		}
		this.state.volume = wa.media.volume;
		const main = wa.windows && wa.windows.genWindows && wa.windows.genWindows.main;
		this.state.shaded = !! ( main && main.shade );

		this._followTrack( wa );

		const t = this._now( wa );
		if ( t !== this.state.time || this._lastArrangement === undefined ) {
			this._tick( t );
		}
		this._wakeAtNextMarker();

		this.state.duration = this._durationFrom( wa );

		const next = this.upNext( wa );
		if ( next.length !== this.state.upNext.length || next.some( ( s, i ) => s !== toRaw( this.state.upNext[ i ] ) ) ) {
			this.state.upNext = next;
		}

		this._startPastTalk();
	}

	/**
	 * A track the rabbithole moved on to, past its talk (_followTrack): once it is playing and the audio has the
	 * file's length. Webamp's seek clamps to the element's own length, which is nothing before the file has said
	 * it; and Webamp's play, asked for once the next track is chosen, seeks to the top itself. Once, so the bar
	 * pulled back to the top plays the top.
	 */
	_startPastTalk() {
		const start = this._startAt, el = this._audio;
		if ( ! start || ! this.webamp || this.state.status !== 'PLAYING' || ! this.state.song || this.state.song.audioFile !== start.file ) {
			return;
		}
		const has = el ? el.readyState >= 1 && el.src === start.file && el.duration > start.at : this.state.duration > start.at;
		if ( ! has ) {
			return;
		}
		this._startAt = null;
		if ( this._now( this.webamp.store.getState() ) < start.at ) {
			this.webamp.seekToTime( start.at );
		}
	}

	/**
	 * Where the playhead is, in seconds.
	 *
	 * The audio's own clock, which is right whenever it is asked. Webamp's
	 * store only hears the time when the browser reports it, about four
	 * times a second, so a time read from the store is up to a quarter of
	 * a second old. Without a media object to ask (a stand-in for Webamp,
	 * in the tests), the store's is what there is.
	 */
	_now( wa ) {
		const media = this.webamp && this.webamp.media;
		const asked = media && typeof media.timeElapsed === 'function' ? media.timeElapsed() : NaN;
		return isFinite( asked ) ? asked : ( wa.media.timeElapsed || 0 );
	}

	/**
	 * While the song plays, wake when the playhead reaches the chart's
	 * next marker, and read the time there.
	 *
	 * The cards and the effects are right about any time they are given;
	 * what they were given was the time as of the browser's last report,
	 * which comes about four times a second whatever the music is doing.
	 * So a break lit its card, and a band flash landed, anywhere up to a
	 * quarter of a second after the note -- a different amount each time,
	 * which is what "wonky" is (Justin, #visual-effects, 15 Nov 2026). The
	 * chart says when its next marker is, so the model is awake for it.
	 *
	 * Waking early is harmless (the time read is before the marker,
	 * nothing changes, and this is set again for what is left), and so is
	 * a song that has stalled: the clock is asked, never assumed.
	 */
	_wakeAtNextMarker() {
		clearTimeout( this._wake );
		this._wake = null;
		if ( this.state.status !== 'PLAYING' ) {
			return;
		}
		const next = timeline.nextMarker( this.processed.value, this.state.time );
		if ( next === null ) {
			return;
		}
		this._wake = setTimeout( () => {
			this._wake = null;
			this._onStoreChange();
		}, Math.max( 0, next - this.state.time ) * 1000 + 4 );
	}

	/** The playhead moved: the chart's one input. */
	_tick( time ) {
		if ( ! this._heard && time > 0 && time !== this.state.time && this.state.status === 'PLAYING' ) {
			this.state.sounding = true;                              // no element to ask: the time moving is the sound
		}
		this.state.time = time;
		const arrangement = this.arrangement.value;
		this.state.currentSolo = this.animated.value ? timeline.soloistOf( arrangement ) : null;
		this._lastArrangement = arrangement;

		if ( this._timeUpdateCallback ) {
			this._timeUpdateCallback( time, arrangement );
		}
	}

	/** The track Webamp wants, as Webamp's own playlist wants it. */
	_webampTrack( song ) {
		return {
			url: song.audioFile,
			defaultName: song.title,
			// Given rather than fetched: with metadata, Webamp does not read
			// ID3 tags out of the file, which on IPFS meant a second fetch of
			// the audio and the "Cannot cancel a locked stream" noise.
			metaData: { artist: song.artist || '', title: song.title || '', album: song.albumTitle || '' },
		};
	}

	_songForTrack( wa, id ) {
		if ( id === null || id === undefined ) {
			return null;
		}
		const track = wa.tracks && wa.tracks[ id ];
		return ( track && this.songsByUrl.get( track.url ) ) || null;
	}

	/** The chart follows Webamp's current track: when a song ends, the next is Webamp's. */
	_followTrack( wa ) {
		const song = this._songForTrack( wa, wa.playlist && wa.playlist.currentTrack );
		if ( ! song || ! this.state.song || song.audioFile === this.state.song.audioFile ) {
			return;
		}
		// Not a note of it yet: the sound was the song before's. Left, the walk took the new one as heard the
		// moment Webamp moved on to it, and a song skipped while it was still coming stayed in the rabbithole
		// (Justin, #connectome, 15 Dec 2026, 23:13Z: "Reuben's never played"). The element says when it sounds.
		this.state.sounding = false;
		this.showSong( song );
		// Moved on to by the rabbithole, in the middle of one: from where its music starts (api.js musicStartsOf).
		// The song a person asked for comes this way too, once Webamp has it, and plays from its top.
		if ( song.audioFile === this._asked ) {
			this._asked = null;
			this._startAt = null;
		} else {
			this._startAt = song._musicStarts ? { file: song.audioFile, at: song._musicStarts.at } : null;
		}
	}

	_durationFrom( wa ) {
		// The length lives on the track, not on `media`, which carries no
		// length at all; Webamp fills in tracks[id].duration once the audio
		// reports it.
		const tracks = wa.tracks || {};
		const order = ( wa.playlist && wa.playlist.trackOrder ) || [];
		const current = wa.playlist && wa.playlist.currentTrack;
		const id = current !== undefined && current !== null ? current : order[ 0 ];
		const track = tracks[ id ] || tracks[ order[ 0 ] ];
		return track && isFinite( track.duration ) && track.duration > 0 ? track.duration : 0;
	}

	/* ------------------------------------------------------------------ */
	/* Songs and the queue                                                  */
	/* ------------------------------------------------------------------ */

	/**
	 * Show a song: its chart, its cards, its parts. Audio is not touched.
	 * Called by loadSong when a person picks one, and by _followTrack when
	 * Webamp has moved on to the next track by itself.
	 */
	showSong( song ) {
		if ( ! song ) {
			return;
		}
		const raw = toRaw( song );
		this.songsByUrl.set( raw.audioFile, raw );
		this.state.song = raw;
		this.state.currentSolo = null;
		this._lastArrangement = undefined;
		if ( this.webamp ) {
			this._onStoreChange();
		}
	}

	/**
	 * A person chose this song: show it, and make it what Webamp plays.
	 * This replaces the playlist, queue and all: picking a song is "play
	 * this instead". Choosing a song loads it; it starts only if something
	 * was already playing (Skyler, 25 Oct 2026) -- or if the caller asks
	 * for it, which is what a button saying Listen, or Play now, means
	 * (Justin's items 14 and 15, 15 Nov 2026).
	 *
	 * @param {Object} song
	 * @param {Object} [options]
	 * @param {boolean} [options.play] Start it whatever was happening before.
	 */
	loadSong( song, { play = false } = {} ) {
		this.showSong( song );
		if ( ! this.webamp ) {
			return;
		}
		const wasPlaying = this.webamp.getMediaStatus() === 'PLAYING';
		// A song a person asked for plays from its top, talk and all; it hasn't begun to sound yet.
		this._startAt = null;
		this._asked = toRaw( song ).audioFile;
		this.state.sounding = false;
		this.webamp.stop();
		this.state.coming = play || wasPlaying;
		this.webamp.setTracksToPlay( [ this._webampTrack( toRaw( song ) ) ] );
		this._pauseOnNextPlay = ! ( play || wasPlaying );
	}

	/**
	 * Put a song at the end of Webamp's playlist. It plays when whatever is
	 * before it has finished, because that is what a playlist does. A song
	 * already ahead stays where it is; this says so by returning false.
	 *
	 * `after`: not at the end but straight after this recording, where it is
	 * the song on now or one waiting behind it; null, or one that has been and
	 * gone, is the song on now. A song already ahead is moved there, so a song
	 * asked for next is next (Justin, #connectome, 30 Dec 2026, 05:03Z: "if I'm
	 * listening to a show and I'm on the fourth song, then I [wander] the graph
	 * and pick something else for "next", it will play immediately after instead
	 * of playing the fifth song"). Webamp only appends, so the order is set after,
	 * by its own SET_TRACK_ORDER, the way its playlist's sort does it.
	 *
	 * @param {Object} song The track.
	 * @param {Object} [where]
	 * @param {?string} [where.after] The recording it goes behind; left out, the end.
	 * @return {boolean} Whether it is where it was asked for.
	 */
	enqueue( song, { after } = {} ) {
		const raw = toRaw( song );
		this.songsByUrl.set( raw.audioFile, raw );
		if ( ! this.webamp ) {
			return false;
		}
		const waiting = this.upNext().some( ( s ) => sameRecording( s, raw ) );
		if ( waiting && after === undefined ) {
			return false;
		}
		if ( ! waiting ) {
			this.webamp.appendTracks( [ this._webampTrack( raw ) ] );
		}
		if ( after !== undefined ) {
			this._placeAfter( raw, after );
		}
		return true;
	}

	/** Move a song waiting in the playlist to straight after another recording (enqueue). */
	_placeAfter( raw, after ) {
		const wa = this.webamp.store.getState();
		const order = ( wa.playlist && wa.playlist.trackOrder ) || [];
		const now = order.indexOf( wa.playlist && wa.playlist.currentTrack );
		const ahead = order.slice( now + 1 );
		const at = ( test ) => ahead.find( ( id ) => {
			const song = this._songForTrack( wa, id );
			return song && test( song );
		} );
		const mine = at( ( song ) => sameRecording( song, raw ) );
		if ( mine === undefined ) {
			return;
		}
		const rest = ahead.filter( ( id ) => id !== mine );
		const behind = after ? at( ( song ) => song._trackCid === after ) : undefined;
		rest.splice( behind === undefined ? 0 : rest.indexOf( behind ) + 1, 0, mine );
		if ( rest.some( ( id, i ) => id !== ahead[ i ] ) ) {
			this.webamp.store.dispatch( { type: 'SET_TRACK_ORDER', trackOrder: order.slice( 0, now + 1 ).concat( rest ) } );
		}
	}

	/**
	 * Take one recording out of the queue, if it is waiting behind the
	 * current track.
	 *
	 * What the rabbithole lines up by itself -- a quest's pick, a chase's
	 * next song -- gets out of the way of a song a person asks for by
	 * hand, so Play next means next (Justin's item 15). It used to take
	 * the whole queue, which threw away songs the person had queued
	 * themselves (re, #rabbithole, 15 Nov 2026). Webamp's own playlist is
	 * the queue, so this is its own REMOVE_TRACKS, the way the shade
	 * toggle is.
	 *
	 * @param {?string} cid The recording to take out.
	 * @return {Array} The playlist ids removed.
	 */
	dropFromQueue( cid ) {
		if ( ! this.webamp || ! cid ) {
			return [];
		}
		const wa = this.webamp.store.getState();
		const order = ( wa.playlist && wa.playlist.trackOrder ) || [];
		const at = order.indexOf( wa.playlist && wa.playlist.currentTrack );
		const ids = ( at < 0 ? [] : order.slice( at + 1 ) ).filter( ( id ) => {
			const song = this._songForTrack( wa, id );
			return song && song._trackCid === cid;
		} );
		if ( ids.length ) {
			this.webamp.store.dispatch( { type: 'REMOVE_TRACKS', ids } );
		}
		return ids;
	}

	/** Take a recording off the playlist behind the song on now: sent away for another (wiki/queue.js playInstead), it is
	 *  not in the list the player shows either. */
	dropBehind( cid ) {
		if ( ! this.webamp || ! cid ) {
			return;
		}
		const wa = this.webamp.store.getState();
		const order = ( wa.playlist && wa.playlist.trackOrder ) || [];
		const ids = order.slice( 0, Math.max( 0, order.indexOf( wa.playlist && wa.playlist.currentTrack ) ) ).filter( ( id ) => {
			const song = this._songForTrack( wa, id );
			return song && song._trackCid === cid;
		} );
		if ( ids.length ) {
			this.webamp.store.dispatch( { type: 'REMOVE_TRACKS', ids } );
		}
	}

	/**
	 * Skip to the next song in the queue and play it. False when nothing
	 * is queued.
	 */
	playNext() {
		if ( ! this.webamp || ! this.upNext().length ) {
			return false;
		}
		this._pauseOnNextPlay = false;
		this.webamp.nextTrack();
		this.webamp.play();
		return true;
	}

	/** The songs after the current track, in the order they will play. */
	upNext( wa ) {
		if ( ! wa ) {
			if ( ! this.webamp ) {
				return [];
			}
			wa = this.webamp.store.getState();
		}
		const order = ( wa.playlist && wa.playlist.trackOrder ) || [];
		const current = wa.playlist && wa.playlist.currentTrack;
		const at = order.indexOf( current );
		return order.slice( at + 1 ).map( ( id ) => this._songForTrack( wa, id ) ).filter( Boolean );
	}

	/* ------------------------------------------------------------------ */
	/* Transport                                                            */
	/* ------------------------------------------------------------------ */

	play() {
		this._pauseOnNextPlay = false;
		if ( this.webamp ) {
			this.webamp.play();
		}
	}

	/**
	 * Stop the sound. Only a pause: Webamp's own starts a song that isn't playing. One still on its way is had, and not
	 * begun (_onStoreChange).
	 */
	pause() {
		if ( ! this.webamp ) {
			return;
		}
		if ( this.isPlaying() ) {
			this.webamp.pause();
		} else if ( this.state.coming ) {
			this.state.coming = false;
			this._pauseOnNextPlay = true;
		}
	}

	togglePlay() {
		if ( this.isPlaying() ) {
			this.pause();
		} else {
			this.play();
		}
	}

	seekToTime( seconds ) {
		if ( this.webamp ) {
			this.webamp.seekToTime( Math.max( 0, seconds ) );
		}
	}

	/**
	 * Jump to a part by its index in the strip. Nudged past the boundary:
	 * seeking exactly onto a part's start lands on the frame before the
	 * arrangement changes often enough to look like the click did nothing.
	 */
	seekToPart( index ) {
		const time = this.partTimes.value[ index ];
		if ( time === undefined || ! this.webamp ) {
			return false;
		}
		this.seekToTime( time + 0.05 );
		return true;
	}

	/** Shade or unshade Webamp's main window, to match the collapsed bar. */
	setShaded( shaded ) {
		if ( ! this.webamp ) {
			return;
		}
		const store = this.webamp.store;
		const isShaded = store.getState().windows.genWindows.main.shade;
		if ( shaded !== isShaded ) {
			store.dispatch( { type: 'TOGGLE_WINDOW_SHADE_MODE', windowId: 'main' } );
		}
	}

	getDuration() {
		return this.state.duration;
	}

	getCurrentTime() {
		return this.state.time;
	}

	isPlaying() {
		return this.state.status === 'PLAYING';
	}

	/* ------------------------------------------------------------------ */
	/* The editor's hooks                                                   */
	/* ------------------------------------------------------------------ */

	/** Called with (time, arrangement) on every tick. One listener: the editor. */
	onTimeUpdate( callback ) {
		this._timeUpdateCallback = callback;
	}

	/**
	 * Hot-swap the timeline without reloading the audio: the editor's
	 * instant preview.
	 *
	 * The player keeps its own copy of the chart. The editor hands over
	 * the same object every time -- its working timeline, edited in place
	 * -- and assigning a property the value it already holds changes
	 * nothing, so everything drawn from it (the parts strip under the
	 * player, the cards) stayed on the first edit and ignored the rest.
	 * Skyler, 15 Nov 2026: new parts were not showing under the player.
	 */
	updateTimeline( newTimeline ) {
		if ( ! this.state.song ) {
			return;
		}
		this.state.song.timeline = { ...newTimeline };
		const time = this.state.time;
		this._lastArrangement = this.arrangement.value;
		this.state.currentSolo = this.animated.value ? timeline.soloistOf( this._lastArrangement ) : null;
		if ( this._timeUpdateCallback ) {
			this._timeUpdateCallback( time, this._lastArrangement );
		}
	}

	/** Kept for the editor; the cards already follow the data. */
	updateEnsembleDisplay() {}
}
