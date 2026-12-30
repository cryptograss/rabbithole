/**
 * The queue is Webamp's playlist.
 *
 * For a year the player guessed at the end of a track from the clock and a
 * `length` Webamp's state does not carry, and so never played on: trails and
 * add-to-queue lined songs up that nothing ever reached (audit, 5 Nov 2026,
 * item 1). A queued song goes into Webamp's own playlist, Webamp moves on by
 * itself when a track ends, and the chart follows its current track.
 *
 * Webamp here is a toy: appendTracks records what it was handed, and the
 * store holds the shape the model reads (playlist.trackOrder,
 * playlist.currentTrack, tracks[id].url).
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock( '../../src/player/webamp-global.js', () => ( { default: () => class {} } ) );

import { WebampPlayer } from '../../src/player/model.js';

const SWORDS = { title: 'Swords to Ploughshares', audioFile: 'swords.ogg', _trackCid: 'QmSwords', ensemble: {}, timeline: {} };
const VICTORY = { title: 'Victory', audioFile: 'victory.ogg', _trackCid: 'QmVictory', ensemble: {}, timeline: {} };
const CICADA = { title: 'Cicada Song', audioFile: 'cicada.ogg', _trackCid: 'QmCicada', ensemble: {}, timeline: {} };

function fakeWebamp() {
	const state = { playlist: { trackOrder: [], currentTrack: null }, tracks: {}, media: { status: 'STOPPED', timeElapsed: 0, volume: 75 } };
	const listeners = new Set();
	let nextId = 1;
	const notify = () => listeners.forEach( ( fn ) => fn() );
	return {
		state,
		appended: [],
		appendTracks( tracks ) {
			tracks.forEach( ( t ) => {
				const id = nextId++;
				state.tracks[ id ] = { id, url: t.url };
				state.playlist.trackOrder.push( id );
				this.appended.push( t );
			} );
			notify();
		},
		// What Webamp does on `ended`: the next track becomes current.
		advance() {
			const order = state.playlist.trackOrder;
			const at = order.indexOf( state.playlist.currentTrack );
			state.playlist.currentTrack = order[ at + 1 ] ?? null;
			notify();
		},
		store: {
			getState: () => state,
			subscribe( fn ) { listeners.add( fn ); return () => listeners.delete( fn ); },
			// The one action the model dispatches at the playlist, applied
			// as Webamp's own reducer applies it.
			dispatch( action ) {
				if ( action && action.type === 'REMOVE_TRACKS' ) {
					const gone = new Set( action.ids );
					state.playlist.trackOrder = state.playlist.trackOrder.filter( ( id ) => ! gone.has( id ) );
					gone.forEach( ( id ) => delete state.tracks[ id ] );
					notify();
				} else if ( action && action.type === 'SET_TRACK_ORDER' ) {
					state.playlist.trackOrder = action.trackOrder;
					notify();
				}
			},
		},
		getMediaStatus: () => state.media.status,
	};
}

/** A model wired to the toy, with the first song in Webamp's playlist and current. */
function wired() {
	const model = new WebampPlayer( SWORDS );
	const webamp = fakeWebamp();
	model.webamp = webamp;
	webamp.appendTracks( [ model._webampTrack( SWORDS ) ] );
	webamp.state.playlist.currentTrack = 1;
	model._unsubscribe = webamp.store.subscribe( () => model._onStoreChange() );
	model._onStoreChange();
	return { model, webamp };
}

describe( 'the queue is the playlist', () => {
	it( 'hands a queued song to Webamp, with its title so no tags are read', () => {
		const { model, webamp } = wired();
		model.enqueue( VICTORY );
		expect( webamp.appended.map( ( t ) => t.url ) ).toEqual( [ 'swords.ogg', 'victory.ogg' ] );
		expect( webamp.appended[ 1 ].metaData.title ).toBe( 'Victory' );
		expect( model.state.upNext ).toEqual( [ VICTORY ] );
	} );

	it( 'lines a song up once, however many times it is asked for', () => {
		const { model } = wired();
		expect( model.enqueue( VICTORY ) ).toBe( true );
		expect( model.enqueue( VICTORY ) ).toBe( false );
		expect( model.state.upNext ).toEqual( [ VICTORY ] );
	} );

	it( 'lists what is up next in playing order, after the current track only', () => {
		const { model, webamp } = wired();
		model.enqueue( VICTORY );
		model.enqueue( CICADA );
		expect( model.state.upNext.map( ( s ) => s.title ) ).toEqual( [ 'Victory', 'Cicada Song' ] );
		webamp.advance();
		expect( model.state.upNext.map( ( s ) => s.title ) ).toEqual( [ 'Cicada Song' ] );
	} );

	// Justin, #connectome, 30 Dec 2026, 05:03Z: "if I'm listening to a show and I'm on the fourth song ... pick something
	// else for "next", it will play immediately after instead of playing the fifth song"
	it( 'puts a song straight after the one on now, or after another, and moves one that was waiting already', () => {
		const { model, webamp } = wired();
		const JIG = { ...CICADA, title: 'Jig', audioFile: 'jig.ogg', _trackCid: 'QmJig' };
		const titles = () => model.state.upNext.map( ( s ) => s.title );
		model.enqueue( VICTORY );
		expect( model.enqueue( CICADA, { after: null } ) ).toBe( true );
		expect( titles() ).toEqual( [ 'Cicada Song', 'Victory' ] );
		model.enqueue( JIG, { after: 'QmCicada' } );
		expect( titles() ).toEqual( [ 'Cicada Song', 'Jig', 'Victory' ] );
		expect( model.enqueue( VICTORY, { after: null } ) ).toBe( true );
		expect( titles() ).toEqual( [ 'Victory', 'Cicada Song', 'Jig' ] );
		expect( webamp.appended ).toHaveLength( 4 );                 // moved, not lined up twice
		// after the song on now by its name, or one that has been and gone: straight after the song on now
		model.enqueue( JIG, { after: 'QmSwords' } );
		expect( titles() ).toEqual( [ 'Jig', 'Victory', 'Cicada Song' ] );
		webamp.advance();
		model.enqueue( CICADA, { after: 'QmSwords' } );
		expect( titles() ).toEqual( [ 'Cicada Song', 'Victory' ] );
		expect( model.state.song.title ).toBe( 'Jig' );
	} );

	it( 'shows the next song when Webamp moves on', () => {
		const { model, webamp } = wired();
		model.enqueue( VICTORY );
		webamp.advance();
		expect( model.state.song.title ).toBe( 'Victory' );
	} );

	it( 'takes one recording out of the queue and leaves the rest alone', () => {
		// What the rabbithole lined up by itself gets out of the way of a
		// song a person asked for; their own queue stays (re, 15 Nov 2026).
		const { model, webamp } = wired();
		model.enqueue( VICTORY );
		model.enqueue( CICADA );
		expect( model.dropFromQueue( 'QmVictory' ) ).toEqual( [ 2 ] );
		expect( model.state.upNext.map( ( s ) => s.title ) ).toEqual( [ 'Cicada Song' ] );
		expect( model.state.song.title ).toBe( 'Swords to Ploughshares' );
		expect( webamp.state.playlist.currentTrack ).toBe( 1 );
	} );

	it( 'never drops the song playing, nor one it was never given', () => {
		const { model, webamp } = wired();
		model.enqueue( VICTORY );
		const seen = [];
		webamp.store.dispatch = ( action ) => seen.push( action );
		expect( model.dropFromQueue( 'QmSwords' ) ).toEqual( [] );
		expect( model.dropFromQueue( 'QmNotHere' ) ).toEqual( [] );
		expect( model.dropFromQueue( null ) ).toEqual( [] );
		expect( seen ).toEqual( [] );
		expect( model.state.upNext.map( ( s ) => s.title ) ).toEqual( [ 'Victory' ] );
	} );

	it( 'leaves the chart alone for a track it never handed Webamp', () => {
		const { model, webamp } = wired();
		webamp.appendTracks( [ { url: 'blob:dragged-in' } ] );
		webamp.advance();
		expect( model.state.song.title ).toBe( 'Swords to Ploughshares' );
		expect( model.state.upNext ).toEqual( [] );
	} );
} );
