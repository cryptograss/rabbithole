// @vitest-environment happy-dom
/**
 * Saying hey to whoever's path is crossed (Justin, #connectome, 31 Dec 2026, 22:29Z), with the store that hears and says
 * it (stores/talk.js). The relay is a stub.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

const ears = {};
const here = reactive( { said: null, counted: true, mine: null, listed: false, look: vi.fn(), count: vi.fn(), speak: vi.fn(), hearing: ( f ) => ( ears.line = f ) } );
const together = { hearing: ( f ) => ( ears.room = f ) };
const account = reactive( { name: 'JMyles', refresh: vi.fn() } );
const signin = reactive( { asking: null, open: vi.fn() } );
const look = { show: vi.fn() };
vi.mock( '../../src/stores/here.js', () => ( { useHereStore: () => here } ) );
vi.mock( '../../src/stores/together.js', () => ( { useTogetherStore: () => together } ) );
vi.mock( '../../src/stores/account.js', () => ( { useAccountStore: () => account } ) );
vi.mock( '../../src/stores/signin.js', () => ( { useSignInStore: () => signin } ) );
vi.mock( '../../src/stores/look.js', () => ( { useLookStore: () => look } ) );

import DigTalk from '../../src/components/DigTalk.vue';
import { useTalkStore } from '../../src/stores/talk.js';

const RHONDA = { id: 'arhonda1', who: [ { name: 'auntrhonda', on: 1 } ] };
const hears = ( more = {} ) => ( { dig: 'amine001', hears: { n: 1, who: RHONDA.who, digs: [ RHONDA.id ], meets: [ RHONDA ], ...more } } );
const hey = ( id, name, text, dig = RHONDA.id ) => ears.line( JSON.stringify( { said: { id, name, text, dig } } ) );
let w, talk;

beforeEach( () => {
	vi.useFakeTimers();
	setActivePinia( createPinia() );
	vi.clearAllMocks();
	Object.assign( here, { said: null, counted: true, mine: { cid: 'QmA' }, listed: false } );
	Object.assign( account, { name: 'JMyles' } );
	signin.asking = null;
	w = mount( DigTalk, { attachTo: document.body } );
	talk = useTalkStore();
} );
afterEach( () => {
	w.unmount();
	vi.useRealTimers();
} );

describe( 'a path crossed', () => {
	it( 'is said over the graph for a while, once, with a way to say hey', async () => {
		expect( w.text() ).toBe( '' );
		here.said = hears();
		await flushPromises();
		expect( w.find( '.dig-word.meets span' ).text() ).toBe( 'auntrhonda is on this song too' );
		vi.advanceTimersByTime( 14000 );
		await flushPromises();
		expect( w.text() ).toBe( '' );
		here.said = hears( { meets: [] } );
		await flushPromises();
		here.said = hears();
		await flushPromises();
		expect( w.text() ).toBe( '' );                                        // told already, not ten minutes since
		vi.advanceTimersByTime( 600001 );
		here.said = hears( { meets: [] } );
		await flushPromises();
		here.said = hears();
		await flushPromises();
		expect( w.find( '.dig-hey' ).text() ).toBe( 'Say hey' );
		here.said = hears( { meets: [] } );                                   // and no longer than it is so
		await flushPromises();
		expect( w.text() ).toBe( '' );
	} );

	it( 'gives way to what they say themselves', async () => {
		here.said = hears();
		await flushPromises();
		hey( 'm1', 'auntrhonda', 'hey' );
		await flushPromises();
		expect( w.text() ).toBe( 'auntrhonda hey' );
	} );

	it( 'is answered: who hears is said first, and that it is in public by name; then it goes', async () => {
		here.said = hears();
		await flushPromises();
		await w.find( '.dig-hey' ).trigger( 'click' );
		await flushPromises();
		expect( w.find( '.dig-box-head span' ).text() ).toBe( 'auntrhonda hears you' );
		expect( w.find( '.dig-public' ).text() ).toBe( 'In public, as JMyles: kept in #connectome' );
		here.speak.mockResolvedValue( { ok: true, json: async () => ( { said: { id: 'm1', name: 'JMyles', text: 'hey', dig: 'amine001' }, heard: 1 } ) } );
		await w.find( 'input' ).setValue( ' hey ' );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		expect( here.speak ).toHaveBeenCalledWith( 'hey' );
		ears.line( JSON.stringify( { said: { id: 'm1', name: 'JMyles', text: 'hey', dig: 'amine001' } } ) );
		ears.line( JSON.stringify( { kept: 'm1', url: 'https://magenta.pickipedia.xyz/moods/connectome.jmyles-digging-loser/#m-m1' } ) );
		await flushPromises();
		expect( w.findAll( '.dig-said li' ).map( ( li ) => li.text() ) ).toEqual( [ 'you hey' ] );
		expect( w.find( 'input' ).element.value ).toBe( '' );
		expect( w.find( '.dig-public a' ).attributes( 'href' ) ).toContain( '/moods/connectome.jmyles-digging-loser/' );
		hey( 'm2', 'auntrhonda', 'hey <b>yourself</b>' );
		await flushPromises();
		expect( w.findAll( '.dig-said li' )[ 1 ].text() ).toBe( 'auntrhonda hey <b>yourself</b>' );
		await w.find( '.dig-name' ).trigger( 'click' );
		expect( look.show ).toHaveBeenCalledWith( RHONDA.id );
		expect( talk.unread ).toBe( 0 );
	} );
} );

describe( 'what somebody says', () => {
	it( 'stands over the graph a while, and is there to read after', async () => {
		hey( 'm1', 'auntrhonda', 'hey' );
		hey( 'm1', 'auntrhonda', 'hey' );
		ears.room( JSON.stringify( { said: { id: 'm2', name: 'JMyles', text: 'from my phone', dig: 'amine001' } } ) );
		await flushPromises();
		expect( w.findAll( '.dig-word' ).map( ( b ) => b.text() ) ).toEqual( [ 'auntrhonda hey' ] );
		vi.advanceTimersByTime( 14000 );
		await flushPromises();
		expect( [ w.text(), talk.unread ] ).toEqual( [ '', 1 ] );
		talk.open();
		await flushPromises();
		expect( [ w.findAll( '.dig-said li' ).length, talk.unread, w.find( '.dig-box-head span' ).text() ] ).toEqual( [ 2, 0, 'Nobody’s here to hear you just now' ] );
		await w.find( 'input' ).setValue( 'gone?' );
		expect( w.find( '[type=submit]' ).attributes( 'disabled' ) ).toBeDefined();
	} );

	it( 'taken back is gone from sight too', async () => {
		hey( 'm1', 'Rude', 'words' );
		ears.line( '{"unsaid":"m1"}' );
		ears.line( 'not json' );
		await flushPromises();
		expect( [ w.text(), talk.said.length, talk.unread ] ).toEqual( [ '', 0, 0 ] );
	} );
} );

describe( 'who can say something', () => {
	it( 'is whoever is signed in and counted, and the box says which is wanting', async () => {
		account.name = null;
		here.said = hears();
		talk.open();
		await flushPromises();
		await w.find( '.dig-hey.wide' ).trigger( 'click' );
		expect( signin.open ).toHaveBeenCalledWith( 'talk' );
		here.counted = false;
		await flushPromises();
		expect( w.find( '.dig-hey.wide' ).text() ).toBe( 'Count me' );
		expect( talk.can ).toBe( false );
	} );

	it( 'is told when it didn’t get through, and what was written is still there', async () => {
		here.said = hears();
		talk.open();
		await flushPromises();
		await w.find( 'input' ).setValue( 'hey' );
		const tries = async ( r ) => {
			here.speak.mockImplementationOnce( async () => r );
			await w.find( 'form' ).trigger( 'submit' );
			await flushPromises();
			return [ w.find( '.dig-trouble' ).text(), w.find( 'input' ).element.value ];
		};
		expect( await tries( { ok: false, status: 429, text: async () => 'slow down a little' } ) ).toEqual( [ 'Not said: slow down a little', 'hey' ] );
		expect( await tries( { ok: false, status: 401 } ) ).toEqual( [ 'PickiPedia doesn’t have you signed in any more.', 'hey' ] );
		expect( account.refresh ).toHaveBeenCalled();
		here.speak.mockRejectedValueOnce( new Error( 'offline' ) );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		expect( w.find( '.dig-trouble' ).text() ).toBe( 'That didn’t get through. Try again.' );
		expect( ( await tries( { ok: true, json: async () => ( { said: { id: 'm9', name: 'JMyles', text: 'hey', dig: 'amine001' }, heard: 0 } ) } ) ) ).toEqual( [ 'They had gone: nobody heard that.', '' ] );
	} );
} );
