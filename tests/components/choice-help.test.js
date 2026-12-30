/**
 * What now, next and chase each do, behind a question mark in the question and in a show's or a record's list
 * (components/ChoiceHelp.vue, wiki/choices.js). Justin, #connectome, 30 Dec 2026, 17:33Z: "I think we need some kind of
 * tooltip / help for the 'now, next, instead, chase' menu - it's a lot."
 */
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => ( { giveWay: vi.fn(), ours: null } ) } ) );

import { useListenStore } from '../../src/stores/listen.js';
import { usePlayerStore } from '../../src/stores/player.js';
import { useShowMenuStore } from '../../src/stores/showmenu.js';
import ListenChoice from '../../src/components/ListenChoice.vue';
import ShowMenu from '../../src/components/ShowMenu.vue';
import { choicesSay } from '../../src/wiki/choices.js';

const T = ( n ) => 'archive.org/los2014/0' + n;
const SHOW = { item: 'los2014', title: 'Leftover Salmon', loading: false, failed: false,
	songs: [ { cid: T( 1 ), title: 'Oh Atlanta' }, { cid: T( 2 ), title: 'Rivers Rising' } ] };

function on( song, upNext = [] ) {
	usePlayerStore().model = { state: { song, status: song ? 'PLAYING' : 'STOPPED', time: 30, duration: 200, upNext },
		dropFromQueue: vi.fn(), togglePlay: vi.fn() };
}

const legend = ( w ) => Object.fromEntries( w.findAll( '.choice-help dt' ).map( ( dt, i ) => [ dt.text().replace( '🐇', '' ), w.findAll( '.choice-help dd' )[ i ].text() ] ) );

async function question() {
	const w = mount( ListenChoice, { attachTo: document.body } );
	await useListenStore().ask( 'QmBarlow', 'Barlow' );
	await flushPromises();
	return w;
}

async function list() {
	const w = mount( ShowMenu, { attachTo: document.body } );
	useShowMenuStore().menu = JSON.parse( JSON.stringify( SHOW ) );
	await flushPromises();
	return w;
}

beforeEach( () => {
	setActivePinia( createPinia() );
	globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { pages: [] } } ) } ) );
} );

describe( 'what each answer does', () => {
	it( 'is folded in the question till the ? is pressed, says each answer in the words over its button, and folds again', async () => {
		on( { _trackCid: 'QmAugust', title: 'August' } );
		const w = await question(), ask = w.find( '.choice-help-ask' );
		expect( w.find( '.choice-help' ).exists() ).toBe( false );
		expect( ask.attributes( 'aria-expanded' ) ).toBe( 'false' );
		await ask.trigger( 'click' );
		expect( ask.attributes( 'aria-expanded' ) ).toBe( 'true' );
		expect( legend( w ) ).toEqual( choicesSay( 'August' ) );
		expect( w.findAll( '.listen-choice-buttons button' ).map( ( b ) => b.attributes( 'title' ) ) ).toEqual( Object.values( legend( w ) ) );
		expect( useListenStore().asking ).not.toBe( null );                 // reading it answers nothing
		await ask.trigger( 'click' );
		expect( w.find( '.choice-help' ).exists() ).toBe( false );
		w.unmount();
	} );

	it( 'follows the switch: chase says it goes on the end, or right after this song', async () => {
		on( { _trackCid: 'QmAugust', title: 'August' }, [ { _trackCid: 'QmVictory' } ] );
		const w = await question();
		await w.find( '.choice-help-ask' ).trigger( 'click' );
		expect( legend( w ) ).toEqual( choicesSay( 'August', true, 1 ) );
		expect( legend( w ).chase ).toBe( 'Goes on the end of your rabbithole, after the one lined up, with songs in between, each sharing a picker with the one before.' );
		await w.findAll( '.where-next button' )[ 1 ].trigger( 'click' );
		expect( legend( w ) ).toEqual( choicesSay( 'August', false, 1 ) );
		expect( legend( w ).chase ).toMatch( /^Goes right after August, / );
		expect( legend( w ).next ).toBe( 'Plays when August ends. Anything you lined up comes after it.' );
		w.unmount();
	} );

	it( 'in a show\'s list, has the rabbit by chase, as its button is the rabbit', async () => {
		on( { _trackCid: 'QmAugust', title: 'August' } );
		const w = await list();
		await w.find( '.choice-help-ask' ).trigger( 'click' );
		expect( legend( w ) ).toEqual( choicesSay( 'August' ) );
		expect( w.findAll( '.choice-help-rabbit' ).length ).toBe( 1 );
		w.unmount();
	} );

	it( 'on the show already, leaves chase out, as the rows do', async () => {
		on( { _trackCid: T( 1 ), title: 'Oh Atlanta' } );
		const w = await list();
		await w.find( '.choice-help-ask' ).trigger( 'click' );
		expect( Object.keys( legend( w ) ) ).toEqual( [ 'now', 'next' ] );
		w.unmount();
	} );

	it( 'is not there with nothing on, where a row only plays', async () => {
		on( null );
		const w = await list();
		expect( w.find( '.choice-help-ask' ).exists() ).toBe( false );
		w.unmount();
	} );
} );
