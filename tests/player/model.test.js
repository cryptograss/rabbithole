/**
 * The player model against a stand-in for Webamp's store: what it mirrors,
 * what it derives, and the two rules timers used to enforce.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock( '../../src/player/webamp-global.js', () => ( { default: () => class {} } ) );

import { WebampPlayer, sameRecording } from '../../src/player/model.js';
import { animates } from '../../src/player/timeline.js';

const SWORDS = {
	title: 'Swords to Ploughshares',
	audioFile: 'swords.ogg',
	_state: 'production',                                         // charted and in production: played with its animations
	ensemble: { 'Justin Holmes': [ 'guitar' ], 'Harry Clark': [ 'mandolin' ] },
	timeline: { 0: { part: 'intro', musicians: { 'Justin Holmes': 'in' } }, 10: { part: 'A', solo: 'Harry Clark', musicians: { band: 'in' }, flourish: 'Harry Clark' } },
};
const VICTORY = { title: 'Victory', audioFile: 'victory.ogg', ensemble: { 'Kyle Tuttle': [ 'banjo' ] }, timeline: { 0: { part: 'intro' } } };

/** Enough of Webamp for the model: a store, and the calls it makes. */
function fakeWebamp( initial = {} ) {
	let state = {
		media: { status: 'STOPPED', timeElapsed: 0, volume: 75 },
		playlist: { trackOrder: [ 0 ], currentTrack: 0 },
		tracks: { 0: { url: 'swords.ogg', duration: 267 } },
		...initial,
	};
	const listeners = new Set();
	const calls = [];
	const store = {
		getState: () => state,
		subscribe: ( fn ) => { listeners.add( fn ); return () => listeners.delete( fn ); },
		dispatch: ( a ) => calls.push( a ),
	};
	const set = ( patch ) => {
		state = { ...state, ...patch, media: { ...state.media, ...( patch.media || {} ) } };
		listeners.forEach( ( fn ) => fn() );
	};
	return {
		store, calls, set,
		getMediaStatus: () => state.media.status,
		pause: () => { calls.push( 'pause' ); set( { media: { status: 'PAUSED' } } ); },
		play: () => calls.push( 'play' ),
		stop: () => calls.push( 'stop' ),
		seekToTime: ( t ) => calls.push( [ 'seek', t ] ),
		setTracksToPlay: ( tracks ) => calls.push( [ 'setTracksToPlay', tracks ] ),
		appendTracks: ( tracks ) => {
			const id = Object.keys( state.tracks ).length;
			calls.push( [ 'appendTracks', tracks ] );
			set( { tracks: { ...state.tracks, [ id ]: { url: tracks[ 0 ].url } }, playlist: { ...state.playlist, trackOrder: [ ...state.playlist.trackOrder, id ] } } );
		},
	};
}

function wired( song = SWORDS ) {
	const model = new WebampPlayer( song );
	const webamp = fakeWebamp();
	model.webamp = webamp;
	model._unsubscribe = webamp.store.subscribe( () => model._onStoreChange() );
	model._onStoreChange();
	return { model, webamp };
}

describe( 'the player model', () => {
	beforeEach( () => vi.useFakeTimers() );

	it( 'derives the chart from the song and the time, and nothing else', () => {
		const { model, webamp } = wired();
		expect( model.parts.value ).toEqual( [ 'intro', 'A' ] );
		expect( model.partIndex.value ).toBe( 0 );
		webamp.set( { media: { status: 'PLAYING', timeElapsed: 12 } } );
		expect( model.state.time ).toBe( 12 );
		expect( model.partIndex.value ).toBe( 1 );
		expect( model.state.currentSolo ).toBe( 'Harry Clark' );
		expect( model.cards.value.find( ( c ) => c.name === 'Harry Clark' ).scene ).toBe( 'lead' );
		expect( model.state.duration ).toBe( 267 );
	} );

	it( 'a loaded song is paused the first time Webamp reports it playing; a played one is not', () => {
		const { model, webamp } = wired();
		model.loadSong( VICTORY );
		expect( webamp.calls ).toContainEqual( 'stop' );
		webamp.set( { media: { status: 'PLAYING' } } );
		expect( webamp.calls ).toContain( 'pause' );

		const second = wired();
		second.webamp.set( { media: { status: 'PLAYING' } } );
		second.model.loadSong( VICTORY );
		second.webamp.set( { media: { status: 'PLAYING' } } );
		expect( second.webamp.calls ).not.toContain( 'pause' );
	} );

	it( 'plays a song it was asked to play, however quiet it was before', () => {
		// A button that says Listen is the consent: it plays rather than
		// sitting loaded (Justin's items 14 and 15, 15 Nov 2026).
		const { model, webamp } = wired();
		model.loadSong( VICTORY, { play: true } );
		webamp.set( { media: { status: 'PLAYING' } } );
		expect( webamp.calls ).not.toContain( 'pause' );
	} );

	it( 'follows Webamp to the next track in its playlist', () => {
		const { model, webamp } = wired();
		expect( model.enqueue( VICTORY ) ).toBe( true );
		expect( model.enqueue( VICTORY ) ).toBe( false );
		expect( model.state.upNext.map( ( s ) => s.title ) ).toEqual( [ 'Victory' ] );
		webamp.set( { playlist: { trackOrder: [ 0, 1 ], currentTrack: 1 } } );
		expect( model.state.song.title ).toBe( 'Victory' );
		expect( model.state.upNext ).toEqual( [] );
	} );

	it( 'has an effect in force while the playhead is inside it, with no timer to end it', () => {
		const { model } = wired();
		model._tick( 10.1 );
		expect( model.effects.value.map( ( e ) => e.kind ).sort() ).toEqual( [ 'enter', 'flourish' ] );
		// Time passing on the wall is not time passing in the song.
		vi.advanceTimersByTime( 60000 );
		expect( model.effects.value.map( ( e ) => e.kind ).sort() ).toEqual( [ 'enter', 'flourish' ] );
		model._tick( 11.4 );
		expect( model.effects.value.map( ( e ) => e.kind ) ).toEqual( [ 'flourish' ] );
		model._tick( 11.6 );
		expect( model.effects.value ).toEqual( [] );
	} );

	it( 'follows a seek: into an effect and it is on, out of it and it is off', () => {
		const { model } = wired();
		model._tick( 10.8 );
		expect( model.effects.value.some( ( e ) => e.kind === 'flourish' ) ).toBe( true );
		model._tick( 3 );
		expect( model.effects.value ).toEqual( [] );
		model._tick( 200 );
		expect( model.effects.value ).toEqual( [] );
	} );

	it( 'wakes at the chart\'s next marker while the song plays, and reads the time there', () => {
		// The browser reports the time about four times a second; the chart
		// says exactly when its next marker is.
		const { model, webamp } = wired();
		let clock = 9.9;
		webamp.media = { timeElapsed: () => clock };
		webamp.set( { media: { status: 'PLAYING', timeElapsed: 9.8 } } );
		// The audio's own clock is believed over the store's last report.
		expect( model.state.time ).toBe( 9.9 );
		expect( model.state.currentSolo ).toBeNull();

		// A tenth of a second later the audio is at the marker, and nothing
		// has told Webamp's store so.
		clock = 10.004;
		vi.advanceTimersByTime( 110 );
		expect( model.state.time ).toBe( 10.004 );
		expect( model.state.currentSolo ).toBe( 'Harry Clark' );
	} );

	it( 'does not wake a song that is not playing, or one with nothing more to say', () => {
		const { model, webamp } = wired();
		let clock = 9.9;
		webamp.media = { timeElapsed: () => clock };
		webamp.set( { media: { status: 'PAUSED', timeElapsed: 9.9 } } );
		clock = 10.5;
		vi.advanceTimersByTime( 1000 );
		expect( model.state.time ).toBe( 9.9 );

		webamp.set( { media: { status: 'PLAYING', timeElapsed: 10.5 } } );
		expect( model.state.time ).toBe( 10.5 );
		clock = 99;
		vi.advanceTimersByTime( 5000 );
		// Past the last marker there is nothing to wake for.
		expect( model.state.time ).toBe( 10.5 );
	} );

	it( 'wakes again if the song had not got there yet', () => {
		const { model, webamp } = wired();
		let clock = 9.9;
		webamp.media = { timeElapsed: () => clock };
		webamp.set( { media: { status: 'PLAYING', timeElapsed: 9.9 } } );
		// Stalled: the alarm goes off and the audio has barely moved.
		clock = 9.95;
		vi.advanceTimersByTime( 110 );
		expect( model.state.currentSolo ).toBeNull();
		clock = 10.01;
		vi.advanceTimersByTime( 60 );
		expect( model.state.currentSolo ).toBe( 'Harry Clark' );
	} );

	it( 'keeps the soloist while paused: the cards render from time, not status', () => {
		const { model, webamp } = wired();
		webamp.set( { media: { status: 'PLAYING', timeElapsed: 12 } } );
		webamp.set( { media: { status: 'PAUSED' } } );
		expect( model.state.currentSolo ).toBe( 'Harry Clark' );
	} );

	it( 'takes the editor\'s timeline again when it is the same object, edited', () => {
		// The editor hands over its own working timeline, mutated in place.
		const { model } = wired();
		const working = { 0: { part: 'A' } };
		model.updateTimeline( working );
		expect( model.parts.value ).toEqual( [ 'A' ] );
		working[ 30 ] = { part: 'B' };
		model.updateTimeline( working );
		expect( model.parts.value ).toEqual( [ 'A', 'B' ] );
	} );

	it( 'keeps the editor\'s view of it: trackData, updateTimeline, onTimeUpdate', () => {
		const { model } = wired();
		const seen = [];
		model.onTimeUpdate( ( t, arr ) => seen.push( [ t, arr && arr.part ] ) );
		model._tick( 3 );
		model.updateTimeline( { 0: { part: 'Z' } } );
		expect( model.trackData.timeline ).toEqual( { 0: { part: 'Z' } } );
		expect( model.parts.value ).toEqual( [ 'Z' ] );
		expect( seen.at( -1 ) ).toEqual( [ 3, 'Z' ] );
	} );
} );

describe( 'past the talk at a track\'s head (music_starts)', () => {
	const TALKY = { ...VICTORY, title: 'Talky', audioFile: 'talky.ogg', _musicStarts: { at: 14, said: '0:14' } };

	it( 'starts a track the rabbithole moves on to where its music starts, once it plays and has a length', () => {
		const { model, webamp } = wired();
		model.enqueue( TALKY );
		webamp.set( { playlist: { trackOrder: [ 0, 1 ], currentTrack: 1 }, media: { status: 'PLAYING', timeElapsed: 0 } } );
		expect( model.state.song.title ).toBe( 'Talky' );
		expect( webamp.calls.filter( ( c ) => c[ 0 ] === 'seek' ) ).toEqual( [] );   // no length yet: nothing to seek in
		webamp.set( { tracks: { ...webamp.store.getState().tracks, 1: { url: 'talky.ogg', duration: 200 } } } );
		expect( webamp.calls.filter( ( c ) => c[ 0 ] === 'seek' ) ).toEqual( [ [ 'seek', 14 ] ] );
		// and once only: the bar pulled back to the top plays the top
		webamp.set( { media: { status: 'PLAYING', timeElapsed: 0.5 } } );
		expect( webamp.calls.filter( ( c ) => c[ 0 ] === 'seek' ) ).toHaveLength( 1 );
	} );

	it( 'plays a track a person asked for from its top', () => {
		const { model, webamp } = wired();
		model.loadSong( TALKY, { play: true } );
		webamp.set( { playlist: { trackOrder: [ 1 ], currentTrack: 1 }, tracks: { 1: { url: 'talky.ogg', duration: 200 } }, media: { status: 'PLAYING' } } );
		expect( webamp.calls.filter( ( c ) => c[ 0 ] === 'seek' ) ).toEqual( [] );
	} );
} );

describe( 'sounding: asked to play, and the audio under way', () => {
	it( 'is quiet from a new track until the audio element plays, and again while it waits for more', () => {
		const { model, webamp } = wired();
		const el = new EventTarget();
		Object.assign( el, { paused: false, readyState: 1 } );
		webamp.media = { _source: { _audio: el } };
		model._watchAudio();
		model.loadSong( VICTORY, { play: true } );
		el.dispatchEvent( new Event( 'loadstart' ) );
		webamp.set( { media: { status: 'PLAYING' } } );
		expect( model.state.sounding ).toBe( false );
		el.dispatchEvent( new Event( 'timeupdate' ) );                 // not enough of the file yet
		expect( model.state.sounding ).toBe( false );
		el.dispatchEvent( new Event( 'playing' ) );
		expect( model.state.sounding ).toBe( true );
		el.dispatchEvent( new Event( 'waiting' ) );
		expect( model.state.sounding ).toBe( false );
		el.readyState = 4;
		el.dispatchEvent( new Event( 'timeupdate' ) );
		expect( model.state.sounding ).toBe( true );
	} );

	// Justin, #connectome, 15 Dec 2026, 23:13Z: "Reuben's never played", and the walk had it as heard
	it( 'is quiet again from the moment Webamp moves on to the next track, until that one plays', () => {
		const { model, webamp } = wired();
		const el = new EventTarget();
		Object.assign( el, { paused: false, readyState: 4 } );
		webamp.media = { _source: { _audio: el } };
		model._watchAudio();
		el.dispatchEvent( new Event( 'playing' ) );
		expect( model.state.sounding ).toBe( true );
		model.enqueue( { ...VICTORY, title: 'Next one', audioFile: 'next.ogg' } );
		webamp.set( { playlist: { trackOrder: [ 0, 1 ], currentTrack: 1 }, media: { status: 'PLAYING', timeElapsed: 0 } } );
		expect( model.state.song.title ).toBe( 'Next one' );
		expect( model.state.sounding ).toBe( false );
		el.dispatchEvent( new Event( 'playing' ) );
		expect( model.state.sounding ).toBe( true );
	} );

	it( 'has a song put on to be played as coming, though Webamp says STOPPED, till it plays or is paused or its file fails', () => {
		const { model, webamp } = wired();
		const el = new EventTarget();
		webamp.media = { _source: { _audio: el } };
		model._watchAudio();
		const put = ( how ) => {
			webamp.set( { media: { status: 'STOPPED' } } );
			model.loadSong( VICTORY, how );
			return model.state.coming;
		};
		expect( put( { play: false } ) ).toBe( false );
		for ( const status of [ 'PLAYING', 'PAUSED' ] ) {
			expect( put( { play: true } ) ).toBe( true );
			webamp.set( { media: { status } } );
			expect( model.state.coming ).toBe( false );
		}
		expect( put( { play: true } ) ).toBe( true );
		el.dispatchEvent( new Event( 'error' ) );
		expect( model.state.coming ).toBe( false );
	} );

	it( 'pauses what plays, has a song still coming come paused, and starts nothing: Webamp\'s own pause plays what is not', () => {
		const { model, webamp } = wired();
		model.pause();
		expect( webamp.calls ).not.toContain( 'pause' );
		model.loadSong( VICTORY, { play: true } );
		model.pause();
		expect( [ webamp.calls.includes( 'pause' ), model.state.coming ] ).toEqual( [ false, false ] );
		webamp.set( { media: { status: 'PLAYING' } } );
		expect( [ webamp.calls.filter( ( c ) => c === 'pause' ).length, model.state.status ] ).toEqual( [ 1, 'PAUSED' ] );
	} );

	it( 'with no element to ask, sounds once the time moves', () => {
		const { model, webamp } = wired();
		webamp.set( { media: { status: 'PLAYING', timeElapsed: 0 } } );
		expect( model.state.sounding ).toBe( false );
		webamp.set( { media: { status: 'PLAYING', timeElapsed: 0.4 } } );
		expect( model.state.sounding ).toBe( true );
	} );
} );

describe( 'held: come to by a link, and the browser keeping it quiet until the page is pressed', () => {
	it( 'says so once the song is here and paused by nobody, and a press asks for it again', () => {
		vi.useFakeTimers();
		const { model, webamp } = wired();
		const el = new EventTarget();
		Object.assign( el, { paused: true, readyState: 4 } );
		const ctx = { state: 'suspended', resume: vi.fn( async () => {} ) };
		webamp.media = { _source: { _audio: el }, _context: ctx };
		model._watchAudio();
		webamp.set( { media: { status: 'PLAYING' } } );
		expect( model.state.held ).toBe( false );                    // so for an instant in any start
		vi.advanceTimersByTime( 700 );
		expect( model.state.held ).toBe( true );
		webamp.calls.length = 0;
		expect( model.pressed() ).toBe( true );
		expect( ctx.resume ).toHaveBeenCalled();
		expect( webamp.calls ).toEqual( [ 'pause', 'play' ] );
		expect( model.state.held ).toBe( false );
		vi.useRealTimers();
	} );

	it( 'is not said of a song that plays, or one still coming, and a press then changes nothing', () => {
		vi.useFakeTimers();
		const { model, webamp } = wired();
		const el = new EventTarget();
		Object.assign( el, { paused: false, readyState: 1 } );
		webamp.media = { _source: { _audio: el }, _context: { state: 'running' } };
		model._watchAudio();
		webamp.set( { media: { status: 'PLAYING' } } );
		vi.advanceTimersByTime( 700 );
		expect( model.state.held ).toBe( false );
		el.dispatchEvent( new Event( 'playing' ) );
		vi.advanceTimersByTime( 700 );
		expect( model.state.held ).toBe( false );
		webamp.calls.length = 0;
		expect( model.pressed() ).toBe( false );
		expect( webamp.calls ).toEqual( [] );
		vi.useRealTimers();
	} );
} );

describe( 'sameRecording', () => {
	it( 'is the CID when both have one, whatever the file', () => {
		expect( sameRecording( { _trackCid: 'Qb', audioFile: 'a.ogg' }, { _trackCid: 'Qb', audioFile: 'a.flac' } ) ).toBe( true );
		expect( sameRecording( { _trackCid: 'Qb', audioFile: 'a.ogg' }, { _trackCid: 'Qv', audioFile: 'a.ogg' } ) ).toBe( false );
	} );
	it( 'is the file when there is no CID', () => {
		expect( sameRecording( { audioFile: 'a.ogg' }, { audioFile: 'a.ogg' } ) ).toBe( true );
	} );
} );

describe( 'a song not in production', () => {
	it( 'plays with no animations: no soloist, no effects, no scenes on the cards; its parts and the editor\'s view stay', () => {
		// (a timeline of its own: the editor's test above hands SWORDS' song a new one)
		const { model } = wired( { ...SWORDS, _state: null, timeline: { 0: { part: 'intro', musicians: { 'Justin Holmes': 'in' } }, 10: { part: 'A', solo: 'Harry Clark', musicians: { band: 'in' }, flourish: 'Harry Clark' } } } );
		const seen = [];
		model.onTimeUpdate( ( time, arrangement ) => seen.push( [ time, arrangement && arrangement.part ] ) );
		model._tick( 12 );
		expect( model.state.currentSolo ).toBe( null );
		expect( model.effects.value ).toEqual( [] );
		expect( model.cards.value.map( ( c ) => c.scene ) ).toEqual( [ null, null ] );
		expect( model.parts.value ).toEqual( [ 'intro', 'A' ] );
		expect( seen.at( -1 ) ).toEqual( [ 12, 'A' ] );
		expect( animates( { _state: 'production' } ) && ! animates( { _state: 'beta' } ) && ! animates( null ) ).toBe( true );
	} );
} );
