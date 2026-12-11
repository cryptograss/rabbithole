// @vitest-environment happy-dom
/**
 * The rocker says why traverse mode stopped, and how to get back.
 *
 * Justin, by voice in #ramp, 11 Dec 2026, 22:08Z: "when you leave traverse
 * mode, it'd be nice if it showed you, like, why. And if you take an action
 * that switches you from a Pickipedia view to a Bacon graph view ... somehow
 * draw a little bit of attention to the rocker to show you that you can click
 * to there if you wanna keep traversing ... without needing a tool tip".
 *
 * So: the position that brings the reader back is ringed for as long as
 * traverse mode waits to come back on, the eye is drawn to it once, and a
 * line says what they did and what to press.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import { nextTick, defineComponent, watch, h } from 'vue';
import { rockerCue, cueWords } from '../../src/traverse.js';
import { useLayoutStore } from '../../src/stores/layout.js';
import { usePaneStore } from '../../src/stores/pane.js';
import TraverseSwitch from '../../src/components/TraverseSwitch.vue';

describe( 'what wants the eye on the rocker', () => {
	it( 'is traverse mode letting go, at the position that brings it back', () => {
		expect( rockerCue( { stopped: true, traverse: 'off', resume: 'bacon', from: 'graph', to: 'loading', reason: 'page' } ) )
			.toEqual( { mode: 'bacon', stopped: true, why: 'page' } );
		expect( rockerCue( { stopped: true, traverse: 'off', resume: 'pages', from: 'article', to: 'article', reason: 'back' } ) )
			.toEqual( { mode: 'pages', stopped: true, why: 'back' } );
	} );

	it( 'is the pane turned from a page to a graph with traverse mode off', () => {
		// Let go a while since, reading pages: the position that brings it back.
		expect( rockerCue( { traverse: 'off', resume: 'pages', from: 'article', to: 'graph' } ) )
			.toEqual( { mode: 'pages', stopped: false, why: 'graph' } );
		// Set off by hand, there is nothing it comes back on as: bacon graphs, a graph being what is in front.
		expect( rockerCue( { traverse: 'off', resume: null, from: 'search', to: 'graph' } ) )
			.toEqual( { mode: 'bacon', stopped: false, why: 'graph' } );
	} );

	it( 'is one cue for an act that is both, and the act is named as opening a graph if nobody said', () => {
		expect( rockerCue( { stopped: true, traverse: 'off', resume: 'bacon', from: 'article', to: 'graph' } ) )
			.toEqual( { mode: 'bacon', stopped: true, why: 'graph' } );
	} );

	it( 'is not the music moving the pane, a press on the rocker, or a step from graph to graph', () => {
		expect( rockerCue( { traverse: 'bacon', from: 'article', to: 'graph' } ) ).toBeNull();
		expect( rockerCue( { stopped: true, traverse: 'pages', resume: null, from: 'graph', to: 'article' } ) ).toBeNull();
		expect( rockerCue( { traverse: 'off', resume: null, from: 'graph', to: 'graph' } ) ).toBeNull();           // set off by hand
		expect( rockerCue( { traverse: 'off', resume: 'bacon', from: 'graph', to: 'graph' } ) ).toBeNull();        // let go already
		expect( rockerCue( { traverse: 'off', resume: 'bacon', from: 'empty', to: 'graph' } ) ).toBeNull();        // the visit's first view
		expect( rockerCue( { traverse: 'off', resume: 'bacon', from: 'graph', to: 'article' } ) ).toBeNull();
		expect( rockerCue() ).toBeNull();
	} );
} );

describe( 'the line\'s words', () => {
	it( 'name what the reader did and the press that follows the music again', () => {
		expect( cueWords( { mode: 'bacon', stopped: true, why: 'page' } ) ).toEqual( {
			before: 'You opened a page, so the pane stopped following the music. Press ', after: ' to follow it again.',
		} );
		const starts = ( why ) => cueWords( { mode: 'bacon', stopped: true, why } ).before.split( ',' )[ 0 ];
		expect( [ 'graph', 'moved', 'back', 'search', 'front', null ].map( starts ) ).toEqual( [
			'You opened a graph', 'You moved the graph', 'You went back', 'You searched', 'You went to the Oracle\'s front page',
			'You went your own way',
		] );
	} );

	it( 'do not say it stopped when it had stopped already', () => {
		expect( cueWords( { mode: 'bacon', stopped: false, why: 'graph' } ) )
			.toEqual( { before: 'You opened a graph. Press ', after: ' and the pane follows the music.' } );
	} );

	it( 'say so when pages was pressed on a graph that is about no page', () => {
		const w = cueWords( { mode: 'pages', stopped: true, why: 'nopage' } );
		expect( w.before + 'pickipedia pages' + w.after )
			.toBe( 'This graph has no page of its own, so the pane stays here. pickipedia pages starts when a song does.' );
	} );
} );

describe( 'the layout store, on letting go', () => {
	beforeEach( () => {
		window.localStorage.clear();
		setActivePinia( createPinia() );
	} );

	it( 'counts each time traverse mode lets go, and keeps what the reader did', () => {
		const layout = useLayoutStore();
		layout.stopTraversing( 'page' );
		expect( [ layout.letGo, layout.why, layout.resume ] ).toEqual( [ 1, 'page', 'bacon' ] );
		layout.stopTraversing( 'search' );                                   // off already: the first reason stands
		expect( [ layout.letGo, layout.why ] ).toEqual( [ 1, 'page' ] );
		layout.resumeTraversing();
		expect( layout.why ).toBeNull();                                      // on again: that reason is spent
		layout.stopTraversing();
		expect( [ layout.letGo, layout.why ] ).toEqual( [ 2, null ] );
	} );

	it( 'does not count being set off on the rocker, nor a new song turning it on', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'off' );
		layout.startTraversing();
		layout.setTraverse( 'pages' );
		layout.toTheTrack();
		expect( layout.letGo ).toBe( 0 );
	} );
} );

describe( 'the rocker, when traverse mode lets go', () => {
	let layout, pane;
	beforeEach( () => {
		window.localStorage.clear();
		setActivePinia( createPinia() );
		layout = useLayoutStore();
		pane = usePaneStore();
		pane.view = { kind: 'graph', src: '/bacon?cut=Qa', to: null };
	} );

	it( 'shows nothing while it follows', () => {
		const w = mount( TraverseSwitch );
		expect( w.find( '.traverse-pos.back' ).exists() ).toBe( false );
		expect( w.find( '.traverse-ring' ).exists() ).toBe( false );
		expect( w.find( '.traverse-why' ).exists() ).toBe( false );
		expect( w.find( '[role="status"]' ).text() ).toBe( '' );
	} );

	it( 'rings the position that brings the reader back, draws the eye to it once, and says why', async () => {
		const w = mount( TraverseSwitch );
		layout.stopTraversing( 'page' );
		pane.view = { kind: 'loading', title: 'Cory Walker' };
		await nextTick();
		expect( w.find( '.traverse-off' ).classes() ).toContain( 'on' );
		expect( w.find( '.traverse-bacon' ).classes() ).toContain( 'back' );
		expect( w.findAll( '.traverse-ring' ) ).toHaveLength( 1 );
		expect( w.find( '.traverse-bacon .traverse-ring' ).exists() ).toBe( true );
		expect( w.find( '.traverse-why' ).text() ).toBe( 'You opened a page, so the pane stopped following the music. Press bacon graphs to follow it again.' );
		expect( w.find( '.traverse-why .traverse-why-pos' ).text() ).toBe( 'bacon graphs' );
		// Read to a screen reader once, from a place that is always there; the line in sight is for the eye.
		expect( w.find( '[role="status"]' ).text() ).toBe( w.find( '.traverse-why' ).text() );
		expect( w.find( '.traverse-why' ).attributes( 'aria-hidden' ) ).toBe( 'true' );

		// The ring goes out once and is gone, and the line goes by itself; the position stays ringed for as long
		// as it is the way back.
		await w.find( '.traverse-ring' ).trigger( 'animationend' );
		expect( w.find( '.traverse-ring' ).exists() ).toBe( false );
		await w.find( '.traverse-why' ).trigger( 'animationend' );
		expect( w.find( '.traverse-why' ).exists() ).toBe( false );
		expect( w.find( '.traverse-bacon' ).classes() ).toContain( 'back' );
	} );

	it( 'says it in words three times a visit, and after that with the ring alone; a screen reader hears it each time', async () => {
		const w = mount( TraverseSwitch );
		const stepOff = async ( reason ) => {
			layout.startTraversing();                                         // a new song: following again
			await nextTick();
			layout.stopTraversing( reason );
			await nextTick();
		};
		for ( const reason of [ 'page', 'moved', 'back' ] ) {
			await stepOff( reason );
			expect( w.find( '.traverse-why' ).exists(), reason ).toBe( true );
		}
		await stepOff( 'search' );
		expect( w.find( '.traverse-why' ).exists() ).toBe( false );
		expect( w.find( '.traverse-bacon .traverse-ring' ).exists() ).toBe( true );
		expect( w.find( '.traverse-bacon' ).classes() ).toContain( 'back' );
		expect( w.find( '[role="status"]' ).text() ).toBe( 'You searched, so the pane stopped following the music. Press bacon graphs to follow it again.' );
		// A press that did not hold is always explained.
		layout.setTraverse( 'off' );
		await nextTick();
		layout.setTraverse( 'pages' );
		layout.stopTraversing( 'nopage' );
		await nextTick();
		expect( w.find( '.traverse-why' ).text() ).toContain( 'This graph has no page of its own' );
	} );

	it( 'shows the position\'s picture in the line, for a bar that has only pictures', async () => {
		const w = mount( TraverseSwitch );
		layout.stopTraversing( 'page' );
		await nextTick();
		expect( w.find( '.traverse-why-pos img.traverse-face' ).exists() ).toBe( true );
	} );

	it( 'says it once for one act, a graph pressed on a page while pages were followed, and rings bacon graphs', async () => {
		// Justin, #ramp, 11 Dec 2026, 21:57Z: the pane goes to Rabbithole's own graph, "not turning traversal on",
		// to come back on as bacon graphs (layout.steerToGraphs, which WikiPane's onClick calls).
		layout.setTraverse( 'pages' );
		pane.view = { kind: 'article', title: 'Cory Walker' };
		const w = mount( TraverseSwitch );
		await nextTick();
		layout.steerToGraphs();
		pane.view = { kind: 'graph', src: '/bacon?p=Cory+Walker', to: null };
		await nextTick();
		expect( w.find( '.traverse-bacon' ).classes() ).toContain( 'back' );
		expect( w.findAll( '.traverse-ring' ) ).toHaveLength( 1 );
		expect( w.find( '.traverse-why' ).text() ).toBe( 'You opened a graph, so the pane stopped following the music. Press bacon graphs to follow it again.' );
	} );

	it( 'moves the ring to bacon graphs when a reader let go from pages presses a graph on a page', async () => {
		layout.setTraverse( 'pages' );
		const w = mount( TraverseSwitch );
		layout.stopTraversing( 'page' );
		pane.view = { kind: 'article', title: 'Cory Walker' };
		await nextTick();
		expect( w.find( '.traverse-pages' ).classes() ).toContain( 'back' );
		layout.steerToGraphs();
		pane.view = { kind: 'graph', src: '/bacon?p=Cory+Walker', to: null };
		await nextTick();
		expect( w.find( '.traverse-pages' ).classes() ).not.toContain( 'back' );
		expect( w.find( '.traverse-bacon' ).classes() ).toContain( 'back' );
		expect( w.find( '.traverse-bacon .traverse-ring' ).exists() ).toBe( true );
		expect( w.find( '.traverse-why' ).text() ).toBe( 'You opened a graph. Press bacon graphs and the pane follows the music.' );
	} );

	it( 'draws the eye again when the reader, long since let go, turns the pane from a page to a graph', async () => {
		const w = mount( TraverseSwitch );
		layout.stopTraversing( 'page' );
		pane.view = { kind: 'article', title: 'Cory Walker' };
		await nextTick();
		await w.find( '.traverse-why' ).trigger( 'animationend' );
		pane.view = { kind: 'article', title: 'Billy Strings' };              // page to page: nothing new to say
		await nextTick();
		expect( w.find( '.traverse-why' ).exists() ).toBe( false );
		pane.view = { kind: 'graph', src: '/bacon?p=Billy+Strings', to: null };
		await nextTick();
		expect( w.find( '.traverse-bacon .traverse-ring' ).exists() ).toBe( true );
		expect( w.find( '.traverse-why' ).text() ).toBe( 'You opened a graph. Press bacon graphs and the pane follows the music.' );
	} );

	it( 'points at bacon graphs when it was set off by hand and a graph is opened from a page', async () => {
		layout.setTraverse( 'off' );
		pane.view = { kind: 'article', title: 'Cory Walker' };
		const w = mount( TraverseSwitch );
		await nextTick();
		pane.view = { kind: 'graph', src: '/bacon?p=Cory+Walker', to: null };
		await nextTick();
		expect( w.find( '.traverse-bacon .traverse-ring' ).exists() ).toBe( true );
		expect( w.find( '.traverse-pos.back' ).exists() ).toBe( false );      // nothing waits to come back on
	} );

	it( 'says nothing for a press on the rocker, and stops saying it once the reader follows again', async () => {
		const w = mount( TraverseSwitch );
		layout.setTraverse( 'off' );
		await nextTick();
		expect( w.find( '.traverse-why' ).exists() ).toBe( false );
		layout.setTraverse( 'bacon' );
		layout.stopTraversing( 'moved' );
		await nextTick();
		expect( w.find( '.traverse-why' ).text() ).toContain( 'You moved the graph' );
		await w.find( '.traverse-bacon input' ).setValue();
		await nextTick();
		expect( layout.traverse ).toBe( 'bacon' );
		expect( w.find( '.traverse-why' ).exists() ).toBe( false );
		expect( w.find( '.traverse-pos.back' ).exists() ).toBe( false );
	} );

	it( 'says why pages went straight back off on a graph that is about no page', async () => {
		// As the app has it: the press sets the rocker, and the app, which watches the presses, finds no page to
		// go to and lets go (App.vue). The app's watcher is the older of the two and runs first.
		layout.setTraverse( 'off' );
		const App = defineComponent( {
			setup() {
				watch( () => layout.chosen, () => layout.traverse === 'pages' && layout.stopTraversing( 'nopage' ) );
				return () => h( TraverseSwitch );
			},
		} );
		const w = mount( App );
		await nextTick();
		await w.find( '.traverse-pages input' ).setValue();                   // the press
		await nextTick();
		expect( layout.traverse ).toBe( 'off' );
		expect( w.find( '.traverse-why' ).text() ).toBe( 'This graph has no page of its own, so the pane stays here. pickipedia pages starts when a song does.' );
		expect( w.find( '.traverse-pages' ).classes() ).toContain( 'back' );
	} );
} );
