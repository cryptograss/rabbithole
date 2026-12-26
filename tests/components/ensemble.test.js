// @vitest-environment happy-dom
/**
 * One ensemble, rendered from the player's state.
 *
 * The cards are what the model says they are at this moment: one per
 * person, in weight order, wearing the scene class. Two song loads leave
 * one set of cards showing the second song, because there is nothing
 * else the cards could be (Skyler saw them doubled on 4 Nov 2026, when a
 * timer rebuilt them).
 *
 * The light moves and the pickers stay where they stand: a break lights a
 * card in place, and only a singer changes the order (Justin,
 * #visual-effects, 15 Nov 2026).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

// The model would build a Webamp; the store's `create` is what we drive.
vi.mock( '../../src/player/webamp-global.js', () => ( { default: () => class {} } ) );

import { usePlayerStore } from '../../src/stores/player.js';
import Ensemble from '../../src/components/Ensemble.vue';
import { useLayoutStore } from '../../src/stores/layout.js';

const SWORDS = {
	title: 'Swords to Ploughshares',
	audioFile: 'swords.ogg',
	_state: 'production',                                         // charted and in production: played with its animations
	ensemble: { 'Justin Holmes': [ 'guitar' ], 'Harry Clark': [ 'mandolin' ], 'Maddie Denton': [ 'fiddle' ], 'Lauren Luz': [ 'vocals' ] },
	timeline: {
		0: { part: 'intro', pickup: 'Maddie Denton', musicians: { band: 'in' } },
		46.7: { part: 'A', solo: 'Harry Clark' },
		60: { part: 'A', solo: 'Lauren Luz', flourish: 'Maddie Denton', flourishColor: 'gold', flourishDuration: 3 },
		80: { part: 'B', solo: 'Harry Clark', spotlight: 'Harry Clark', spotlightBlackout: 4, spotlightGlow: 2 },
		90: { part: 'B', bandFlash: true, musicians: { 'Maddie Denton': 'out' } },
		95: { part: 'B', musicians: { 'Maddie Denton': 'in' } },
	},
};

const VICTORY = {
	title: 'Victory',
	audioFile: 'victory.ogg',
	ensemble: { 'Justin Holmes': [ 'guitar' ], 'Kyle Tuttle': [ '5-string banjo' ] },
	timeline: { 0: { part: 'intro' } },
};

/** A tape from archive.org, as wiki/archive.js hands it over: the cast is Artificial Dumb's until a person saves one. */
const TAPE = {
	title: 'Red Rocking Chair',
	audioFile: 'https://archive.org/download/a-tape/t-11.mp3',
	ensemble: { 'Samson Grisman': [], 'Peter Rowan': [] },
	timeline: {},
	_archive: { item: 'a-tape', show: 'Sam Grisman Project Live at Tico Time', source: 'https://archive.org/details/a-tape' },
	_unverified: true,
};

describe( 'the ensemble', () => {
	let player;

	beforeEach( () => {
		setActivePinia( createPinia() );
		player = usePlayerStore();
		player.create( SWORDS );
	} );

	const names = ( w ) => w.findAll( '.musician-card' ).map( ( c ) => c.attributes( 'data-musician' ) );

	const mountEnsemble = () => mount( Ensemble );

	// A card that leaves fades out first: TransitionGroup removes it after
	// the next frames, once there is no transition to wait for. The order
	// and the classes are what is under test, so let the frames pass.
	const settled = async ( w ) => {
		await w.vm.$nextTick();
		await new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( () => setTimeout( r, 0 ) ) ) );
		await w.vm.$nextTick();
	};

	it( 'renders one card per musician', () => {
		const w = mountEnsemble();
		expect( names( w ).sort() ).toEqual( [ 'Harry Clark', 'Justin Holmes', 'Lauren Luz', 'Maddie Denton' ] );
		expect( w.find( '[data-musician="Maddie Denton"]' ).classes() ).toContain( 'pickup' );
	} );

	// Every card once carried a made-up owner, 'Chartifact "0x1234ff" owned by
	// cryptograss.eth', kept off the screen by one line of a stylesheet. A card
	// says who holds a chartifact when a chain says so, and until then nothing:
	// not in what is drawn, and not in the page behind it (magent, #merch,
	// 22 Nov 2026).
	it( 'names no owner of anything, shown or hidden', () => {
		const w = mountEnsemble();
		expect( w.findAll( '.musician-card' ).length ).toBe( 4 );
		expect( w.element.textContent ).not.toMatch( /owned by|0x[0-9a-f]{4,}|\.eth\b|chartifact/i );
	} );

	it( 'shows the second song after two loads back to back, with no leftovers', async () => {
		const w = mount( Ensemble, { global: { stubs: { transition: false, 'transition-group': false } } } );
		player.model.showSong( SWORDS );
		player.model.showSong( VICTORY );
		await settled( w );
		expect( names( w ).sort() ).toEqual( [ 'Justin Holmes', 'Kyle Tuttle' ] );
	} );

	const still = { global: { stubs: { transition: false, 'transition-group': false } } };
	const card = ( w, name ) => w.find( `[data-musician="${ name }"]` );

	it( 'lights the soloist where they stand, and stars the name', async () => {
		const w = mount( Ensemble, still );
		const before = names( w );
		player.model._tick( 50 );
		await w.vm.$nextTick();
		expect( names( w ) ).toEqual( before );
		const harry = card( w, 'Harry Clark' );
		expect( harry.classes() ).toEqual( expect.arrayContaining( [ 'lead', 'is-lit' ] ) );
		expect( harry.find( '.mc-mark' ).text() ).toBe( '⭐' );
		expect( harry.find( '.mc-who' ).text() ).toBe( 'Harry Clark' );
		expect( harry.find( '.musician-instrument' ).text() ).toBe( '(mandolin)' );
	} );

	it( 'brings a singer to the front, with the microphone', async () => {
		const w = mount( Ensemble, still );
		player.model._tick( 61 );
		await settled( w );
		expect( names( w )[ 0 ] ).toBe( 'Lauren Luz' );
		const lauren = card( w, 'Lauren Luz' );
		expect( lauren.classes() ).toEqual( expect.arrayContaining( [ 'lead', 'singing' ] ) );
		expect( lauren.find( '.mc-mark' ).text() ).toBe( '🎤' );
		// And she stays there when the next break is somebody else's.
		player.model._tick( 81 );
		await settled( w );
		expect( names( w )[ 0 ] ).toBe( 'Lauren Luz' );
		expect( card( w, 'Lauren Luz' ).classes() ).not.toContain( 'singing' );
	} );

	it( 'wears a flourish while it is in force, in the colour the chart names, and keeps the colour as it goes out', async () => {
		const w = mount( Ensemble, still );
		player.model._tick( 61 );
		await w.vm.$nextTick();
		const maddie = card( w, 'Maddie Denton' );
		expect( maddie.classes() ).toContain( 'fx-flourish' );
		expect( maddie.attributes( 'style' ) ).toContain( '--fx-color: rgb(255 205 40)' );
		player.model._tick( 64 );
		await w.vm.$nextTick();
		expect( card( w, 'Maddie Denton' ).classes() ).not.toContain( 'fx-flourish' );
		expect( card( w, 'Maddie Denton' ).attributes( 'style' ) ).toContain( '--fx-color: rgb(255 205 40)' );
	} );

	it( 'flashes the whole band, and marks who just came in', async () => {
		const w = mount( Ensemble, still );
		player.model._tick( 90.2 );
		await w.vm.$nextTick();
		expect( w.findAll( '#ensemble-display .musician-card.fx-band' ) ).toHaveLength( 4 );
		player.model._tick( 95.2 );
		await w.vm.$nextTick();
		expect( w.findAll( '.musician-card.fx-enter' ).map( ( c ) => c.attributes( 'data-musician' ) ) ).toEqual( [ 'Maddie Denton' ] );
	} );

	it( 'tells a pickup how long it has to lead in, and how far in it already was when first seen', async () => {
		// Arriving in the middle of one, as a seek does.
		player.model._tick( 6.7 );
		const w = mount( Ensemble, still );
		const style = () => card( w, 'Maddie Denton' ).attributes( 'style' );
		expect( style() ).toContain( '--lead-in: 46.7s' );
		expect( style() ).toContain( '--lead-in-from: -6.7s' );
		// Where it started from is said once: a fill told a new starting
		// point on every tick would never move.
		player.model._tick( 7.2 );
		await w.vm.$nextTick();
		expect( style() ).toContain( '--lead-in-from: -6.7s' );
	} );

	describe( 'the spotlight', () => {
		it( 'puts the picker on the stage while the pane is dark, and only while the song plays', async () => {
			const w = mount( Ensemble, still );
			player.model.state.status = 'PLAYING';
			player.model._tick( 81 );
			await w.vm.$nextTick();
			const stage = w.find( '.rh-spotlight' );
			expect( stage.exists() ).toBe( true );
			expect( stage.find( '.spot-hero .mc-who' ).text() ).toBe( 'Harry Clark' );
			// The copy on the stage is not a second card in the list.
			expect( names( w ).filter( ( n ) => n === 'Harry Clark' ) ).toHaveLength( 1 );
			expect( card( w, 'Harry Clark' ).classes() ).toEqual( expect.arrayContaining( [ 'is-away', 'fx-glow' ] ) );

			// Paused, the lights are up: the player is not left in the dark.
			player.model.state.status = 'PAUSED';
			await settled( w );
			expect( w.find( '.rh-spotlight' ).exists() ).toBe( false );
			expect( card( w, 'Harry Clark' ).classes() ).not.toContain( 'is-away' );
		} );

		it( 'brings the lights up when the dark is over, and leaves the glow on the card', async () => {
			const w = mount( Ensemble, still );
			player.model.state.status = 'PLAYING';
			player.model._tick( 84.5 );
			await settled( w );
			expect( w.find( '.rh-spotlight' ).exists() ).toBe( false );
			expect( card( w, 'Harry Clark' ).classes() ).toContain( 'fx-glow' );
			player.model._tick( 86.5 );
			await w.vm.$nextTick();
			expect( card( w, 'Harry Clark' ).classes() ).not.toContain( 'fx-glow' );
		} );
	} );

	it( 'draws the list again when the order changes, and not with the clock', async () => {
		// A card sliding to a new place is only left alone to finish if
		// nothing redraws the list under it, and the list is redrawn
		// whenever the order it is drawn from is a new one. So the order
		// has to be the same order, not an equal one, from tick to tick.
		const w = mount( Ensemble, still );
		player.model._tick( 47 );
		await w.vm.$nextTick();
		const order = w.vm.order;
		for ( const t of [ 47.3, 47.6, 47.9, 48.2 ] ) {
			player.model._tick( t );
			await w.vm.$nextTick();
			expect( w.vm.order ).toBe( order );
		}
		// And a new one when a singer steps up.
		player.model._tick( 61 );
		await w.vm.$nextTick();
		expect( w.vm.order ).not.toBe( order );
		expect( w.vm.order[ 0 ] ).toBe( 'Lauren Luz' );
	} );

	// Justin, #connectome, 26 Dec 2026, 18:04Z: the tape's line "is no longer needed, since it's right there in the bacon
	// graph", and "'Is this ensemble incorrect' - can go under the ensemble. So that way we can get the ensemble tightly
	// stacked right under the webamp".
	describe( 'a tape', () => {
		it( 'asks under the cards whether the ensemble is right, while nobody has checked it', async () => {
			const w = mount( Ensemble, still );
			player.model.showSong( TAPE );
			await settled( w );
			const kids = [ ...w.find( '#ensemble-display' ).element.children ];
			const ask = w.find( '.ensemble-unverified' ).element;
			expect( w.find( '.ensemble-ask' ).text() ).toContain( 'Is this ensemble incorrect?' );
			expect( kids.filter( ( el ) => el.classList.contains( 'musician-card' ) ).length ).toBeGreaterThan( 0 );
			// the cards first, right under Webamp; the question last of the list
			expect( kids[ 0 ].classList.contains( 'musician-card' ) ).toBe( true );
			expect( kids[ kids.length - 1 ] ).toBe( ask );
		} );

		it( 'does not name the tape, or lead to archive.org: the show\'s graph does', async () => {
			const w = mount( Ensemble, still );
			player.model.showSong( TAPE );
			await settled( w );
			expect( w.find( '.ensemble-tape' ).exists() ).toBe( false );
			expect( w.find( '.ensemble-show' ).exists() ).toBe( false );
			expect( w.text() ).not.toContain( 'Sam Grisman Project Live at Tico Time' );
			expect( w.html() ).not.toContain( 'archive.org' );
		} );

		it( 'opens the editor from the question', async () => {
			const w = mount( Ensemble, still );
			player.model.showSong( TAPE );
			await settled( w );
			await w.find( '.ensemble-edit' ).trigger( 'click' );
			expect( useLayoutStore().editorOpen ).toBe( true );
		} );

		it( 'says so where the tape names nobody, with no card over it', async () => {
			const w = mount( Ensemble, still );
			player.model.showSong( { ...TAPE, ensemble: {} } );
			await settled( w );
			expect( w.findAll( '.musician-card' ).length ).toBe( 0 );
			expect( w.find( '.ensemble-ask' ).text() ).toContain( 'Nobody is named on this tape yet.' );
			expect( w.find( '.ensemble-edit' ).text() ).toBe( 'Add them here' );
		} );

		it( 'says nothing once a person has saved its ensemble', async () => {
			const w = mount( Ensemble, still );
			player.model.showSong( { ...TAPE, ensemble: { 'Samson Grisman': [ 'bass' ], 'Peter Rowan': [] }, _unverified: false } );
			await settled( w );
			expect( w.find( '.ensemble-unverified' ).exists() ).toBe( false );
		} );

		it( 'says nothing under a record that is not a tape', () => {
			const w = mountEnsemble();
			expect( w.find( '.ensemble-unverified' ).exists() ).toBe( false );
		} );
	} );

	it( 'keeps the cards where they are when the song pauses', async () => {
		const w = mount( Ensemble, { global: { stubs: { transition: false, 'transition-group': false } } } );
		player.model._tick( 50 );
		player.model.state.status = 'PAUSED';
		await w.vm.$nextTick();
		expect( w.find( '[data-musician="Harry Clark"]' ).classes() ).toContain( 'lead' );
	} );
} );
