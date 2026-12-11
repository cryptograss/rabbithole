// @vitest-environment happy-dom
/**
 * Traverse mode's rocker and its coming back on (Justin, #connectome, 18 Nov
 * 2026): bacon graphs by default; the reader going somewhere turns it off,
 * coming back to the song turns it on as it was; set by hand, it stays set.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useLayoutStore } from '../../src/stores/layout.js';

describe( 'traverse mode, as the layout keeps it', () => {
	beforeEach( () => {
		window.localStorage.clear();
		setActivePinia( createPinia() );
	} );

	it( 'starts on bacon graphs', () => {
		expect( useLayoutStore().traverse ).toBe( 'bacon' );
	} );

	it( 'goes off when the reader goes somewhere, and back on as it was when they come back', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'pages' );
		layout.stopTraversing();
		expect( layout.traverse ).toBe( 'off' );
		expect( layout.resumeTraversing() ).toBe( 'pages' );
		expect( layout.traverse ).toBe( 'pages' );
	} );

	it( 'remembers the mode through a second step away', () => {
		const layout = useLayoutStore();
		layout.stopTraversing();
		layout.stopTraversing();
		expect( layout.resumeTraversing() ).toBe( 'bacon' );
	} );

	it( 'stays off when it was set off by hand', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'off' );
		layout.stopTraversing();
		expect( layout.resumeTraversing() ).toBe( 'off' );
	} );

	// Justin, by voice in #ramp, 11 Dec 2026, 21:57Z: a bacon graph pressed on a page "needs to take you back to
	// bacon graph mode ... it's not turning traversal on ... exactly as if you had never gone to PickiPedia at all".
	it( 'a bacon graph pressed on a page leaves what steering inside a graph leaves: off, to come back on as bacon graphs', () => {
		const byGraph = useLayoutStore();
		byGraph.stopTraversing();                                   // a picker pressed inside the graph
		const after = { traverse: byGraph.traverse, resume: byGraph.resume };
		setActivePinia( createPinia() );
		const byPage = useLayoutStore();
		byPage.stopTraversing();                                    // a link to a page, and links on it
		byPage.steerToGraphs();
		expect( { traverse: byPage.traverse, resume: byPage.resume } ).toEqual( after );
		expect( after ).toEqual( { traverse: 'off', resume: 'bacon' } );
	} );

	it( 'does so from pages too, pressed while the music had the pane or after the reader read on: bacon graphs next, and the rocker\'s own kind kept', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'pages' );
		layout.steerToGraphs();                                     // the soloist's page, its graph pressed
		expect( layout.traverse ).toBe( 'off' );
		layout.startTraversing();                                   // a new song
		expect( layout.traverse ).toBe( 'bacon' );
		layout.setTraverse( 'pages' );
		layout.stopTraversing();                                    // a link on the page
		layout.steerToGraphs();
		expect( layout.resumeTraversing() ).toBe( 'bacon' );
		expect( window.localStorage.getItem( 'rabbitholeTraverse' ) ).toBe( 'pages' );   // what the rocker was set to: the next visit's
	} );

	it( 'leaves traverse mode off where it was set off by hand', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'off' );
		layout.steerToGraphs();
		expect( layout.resumeTraversing() ).toBe( 'off' );
		layout.steerToGraphs();
		layout.startTraversing();                                   // a new song still brings it on, as the rocker was last set
		expect( layout.traverse ).toBe( 'bacon' );
	} );

	it( 'counts a setting on the rocker, and ignores a mode it does not have', () => {
		const layout = useLayoutStore();
		const before = layout.chosen;
		layout.setTraverse( 'pages' );
		layout.setTraverse( 'sideways' );
		expect( layout.traverse ).toBe( 'pages' );
		expect( layout.chosen ).toBe( before + 1 );
	} );
} );

/*
 * The kind chosen on the rocker is kept in the browser (Skyler, #rabbithole,
 * 2 Dec 2026: "the picki pages aren't working on my phone - it just reverts
 * back to default"). A fresh pinia here is a fresh load of the app.
 */
describe( 'the kind of traverse chosen on the rocker sticks', () => {
	beforeEach( () => {
		window.localStorage.clear();
		setActivePinia( createPinia() );
	} );
	const reload = () => {
		setActivePinia( createPinia() );
		return useLayoutStore();
	};

	it( 'through a load: pages chosen, pages it starts on', () => {
		useLayoutStore().setTraverse( 'pages' );
		expect( reload().traverse ).toBe( 'pages' );
	} );

	it( 'and back to bacon graphs when those are chosen again', () => {
		useLayoutStore().setTraverse( 'pages' );
		reload().setTraverse( 'bacon' );
		expect( reload().traverse ).toBe( 'bacon' );
	} );

	it( 'off is not kept: the next load is on, as the kind last chosen', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'pages' );
		layout.setTraverse( 'off' );
		expect( reload().traverse ).toBe( 'pages' );
	} );

	it( 'set off by hand, a new song brings it on as the kind last chosen', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'pages' );
		layout.setTraverse( 'off' );
		layout.startTraversing();
		expect( layout.traverse ).toBe( 'pages' );
	} );

	it( 'Webamp\'s title is the track\'s graph this once, not a choice of kind', () => {
		const layout = useLayoutStore();
		layout.setTraverse( 'pages' );
		layout.toTheTrack();
		expect( layout.traverse ).toBe( 'bacon' );
		expect( reload().traverse ).toBe( 'pages' );
	} );

	it( 'reads anything else in the browser as bacon graphs', () => {
		window.localStorage.setItem( 'rabbitholeTraverse', 'off' );
		expect( reload().traverse ).toBe( 'bacon' );
	} );
} );
