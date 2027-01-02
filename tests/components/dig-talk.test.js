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
const here = reactive( { said: null, counted: true, mine: null, listed: false, look: vi.fn(), count: vi.fn(), speak: vi.fn(), letIn: vi.fn(), hearing: ( f ) => ( ears.line = f ) } );
const together = reactive( { along: null, room: null, parted: null, share: vi.fn(), join: vi.fn(), follow: vi.fn(), hearing: ( f ) => ( ears.room = f ) } );
const params = vi.hoisted( () => new URLSearchParams() );
const account = reactive( { name: 'JMyles', refresh: vi.fn() } );
const signin = reactive( { asking: null, open: vi.fn() } );
const look = { show: vi.fn() };
vi.mock( '../../src/stores/here.js', () => ( { useHereStore: () => here } ) );
vi.mock( '../../src/stores/together.js', () => ( { useTogetherStore: () => together, again: () => false } ) );
vi.mock( '../../src/stores/layout.js', () => ( { useLayoutStore: () => ( { openDock: vi.fn() } ) } ) );
vi.mock( '../../src/initial-params.js', () => ( { INITIAL_PARAMS: params } ) );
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
	Object.assign( together, { along: null, room: null, parted: null } );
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
		expect( w.find( '.dig-public [role=status]' ).text() ).toBe( 'auntrhonda hears you' );
		expect( w.find( '.dig-public' ).text() ).toBe( 'auntrhonda hears you, in public, as JMyles: kept in #connectome' );
		here.speak.mockResolvedValue( { ok: true, json: async () => ( { said: { id: 'm1', name: 'JMyles', text: 'hey', dig: 'amine001' }, heard: 1 } ) } );
		await w.find( 'textarea' ).setValue( ' hey ' );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		expect( here.speak ).toHaveBeenCalledWith( 'hey' );
		ears.line( JSON.stringify( { said: { id: 'm1', name: 'JMyles', text: 'hey', dig: 'amine001' } } ) );
		ears.line( JSON.stringify( { kept: 'm1', url: 'https://magenta.pickipedia.xyz/moods/connectome.jmyles-digging-loser/#m-m1' } ) );
		await flushPromises();
		expect( w.findAll( '.dig-said li' ).map( ( li ) => li.text() ) ).toEqual( [ 'you hey' ] );
		expect( w.find( 'textarea' ).element.value ).toBe( '' );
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
		expect( [ w.findAll( '.dig-said li' ).length, talk.unread, w.find( '.dig-public [role=status]' ).text() ] ).toEqual( [ 2, 0, 'Nobody’s here to hear you just now' ] );
		await w.find( 'textarea' ).setValue( 'gone?' );
		expect( w.find( '[type=submit]' ).attributes( 'disabled' ) ).toBeDefined();
		await w.find( 'textarea' ).setValue( ' ' );
		expect( w.find( '[type=submit]' ).exists() ).toBe( false );                  // nothing to say, and no button over the graph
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
		await w.find( 'textarea' ).setValue( 'hey' );
		const tries = async ( r ) => {
			here.speak.mockImplementationOnce( async () => r );
			await w.find( 'form' ).trigger( 'submit' );
			await flushPromises();
			return [ w.find( '.dig-trouble' ).text(), w.find( 'textarea' ).element.value ];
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

describe( 'the box', () => {
	const press = ( more ) => w.find( 'textarea' ).trigger( 'keydown', { key: 'Enter', ...more } );
	beforeEach( async () => {
		here.said = hears();
		talk.open();
		await flushPromises();
		here.speak.mockResolvedValue( { ok: true, json: async () => ( { said: { id: 'm1', name: 'JMyles', text: 'x', dig: 'amine001' }, heard: 1 } ) } );
	} );

	it( 'is sent by Enter, and Shift, Ctrl or Cmd with it is a new line, as in magenta’s threads', async () => {
		await w.find( 'textarea' ).setValue( 'one' );
		await press( { shiftKey: true } );                                   // the browser's own new line
		await press( { isComposing: true } );                                // choosing a word in another alphabet
		expect( here.speak ).not.toHaveBeenCalled();
		w.find( 'textarea' ).element.setSelectionRange( 3, 3 );
		await press( { ctrlKey: true } );
		expect( talk.draft ).toBe( 'one\n' );
		talk.draft = 'one\ntwo';
		await flushPromises();
		await press( {} );
		await flushPromises();
		expect( here.speak ).toHaveBeenCalledWith( 'one\ntwo' );
		expect( talk.draft ).toBe( '' );
	} );

	it( 'is a line: what was said stands over it a while, two at most, and the rest when asked for', async () => {
		for ( const n of [ 1, 2, 3, 4 ] ) {
			hey( 's' + n, 'auntrhonda', 'word ' + n );
		}
		await flushPromises();
		const lines = () => w.findAll( '.dig-said li' ).length;
		expect( lines() ).toBe( 2 );
		w.find( 'textarea' ).element.blur();
		vi.advanceTimersByTime( 14000 );
		await flushPromises();
		expect( [ lines(), w.find( '.dig-public' ).exists(), w.find( '.dig-more' ).exists(), w.find( '.dig-write.idle textarea' ).exists() ] ).toEqual( [ 0, false, false, true ] );
		await w.find( 'form' ).trigger( 'focusin' );
		expect( [ lines(), w.find( '.dig-public' ).exists() ] ).toEqual( [ 2, true ] );
		await w.find( '.dig-more' ).trigger( 'click' );
		expect( lines() ).toBe( 4 );
	} );

	it( 'has what was written in the thread, by whoever wrote it, who is in no dig to look at', async () => {
		ears.line( JSON.stringify( { said: { id: 't1', name: 'Re', text: 'hey\nall', dig: RHONDA.id, thread: true, url: 'https://magenta.pickipedia.xyz/moods/connectome.sly-possum/#m-t1' } } ) );
		await flushPromises();
		expect( w.find( '.dig-said li' ).text() ).toBe( 'Re hey\nall' );
		expect( w.find( '.dig-name' ).exists() ).toBe( false );
		expect( w.find( '.dig-public a' ).attributes( 'href' ) ).toContain( 'sly-possum' );
	} );
} );

describe( 'digging together, asked for', () => {
	const ask = ( more = {} ) => ears.line( JSON.stringify( { said: { id: 'q1', name: 'auntrhonda', text: 'Can we dig together?', dig: 'amine001', asks: true, ...more } } ) );

	it( 'is said once this listener is signed in and along, and not if they think better of signing in', async () => {
		account.name = null;
		talk.askTogether();
		await flushPromises();
		expect( signin.open ).toHaveBeenCalledWith( 'talk' );
		signin.asking = { why: 'talk' };
		await flushPromises();
		signin.asking = null;
		await flushPromises();
		expect( talk.asking ).toBe( false );
		account.name = 'JMyles';
		here.speak.mockResolvedValue( { ok: true, json: async () => ( { said: { id: 'q1', name: 'JMyles', text: 'Can we dig together?', dig: 'arhonda1' } } ) } );
		talk.askTogether();
		await flushPromises();
		expect( here.speak ).not.toHaveBeenCalled();
		together.along = { key: 'arhonda1', name: 'auntrhonda' };
		here.said = hears();
		await flushPromises();
		expect( here.speak.mock.calls ).toEqual( [ [ 'Can we dig together?', { asks: true } ] ] );
		ears.line( '{"come":"theirroom1","ask":"q1"}' );
		expect( together.join ).toHaveBeenCalledWith( 'theirroom1' );
	} );

	it( 'is answered by whoever picks, and nobody else: their room goes to the one who asked', async () => {
		here.said = hears();
		await flushPromises();
		talk.quiet();
		ask( { dig: RHONDA.id } );                                            // asked of another dig, which this one hears
		await flushPromises();
		expect( w.find( '.dig-word.asks' ).exists() ).toBe( false );
		together.along = { key: 'x', name: null };                            // along with somebody, it is not theirs to say
		ask( { id: 'q2' } );
		await flushPromises();
		expect( w.find( '.dig-word.asks' ).exists() ).toBe( false );
		together.along = null;
		await flushPromises();
		together.share.mockImplementation( async () => {
			together.room = 'myroom0001';
			return true;
		} );
		here.letIn.mockResolvedValue( { ok: true } );
		await w.find( '.dig-word.asks .dig-hey' ).trigger( 'click' );
		await flushPromises();
		expect( here.letIn ).toHaveBeenCalledWith( 'q2', 'myroom0001' );
		expect( w.find( '.dig-word.asks' ).exists() ).toBe( false );
	} );

	it( 'finds one who has gone off on their own since asking, and waits for them to say', async () => {
		ears.line( '{"come":"theirroom1"}' );
		await flushPromises();
		expect( together.join ).not.toHaveBeenCalled();
		await w.find( '.dig-word .dig-hey' ).trigger( 'click' );
		expect( together.join ).toHaveBeenCalledWith( 'theirroom1' );
	} );
} );

describe( 'come by a dig’s link', () => {
	const come = async ( query, digs ) => {
		w.unmount();
		setActivePinia( createPinia() );
		new URLSearchParams( query ).forEach( ( v, k ) => params.set( k, v ) );
		w = mount( DigTalk, { attachTo: document.body } );
		talk = useTalkStore();
		here.said = { ...hears(), digs };
		await flushPromises();
	};
	afterEach( () => [ 'dig', 'ask' ].forEach( ( k ) => params.delete( k ) ) );

	it( 'this listener is along with it, and asks to dig together where the link says so', async () => {
		await come( 'dig=dthedig01&ask', [ { id: 'dother001', along: 'aother', by: null }, { id: 'dthedig01', along: 'athekey01', by: 'auntrhonda' } ] );
		expect( together.follow.mock.calls ).toEqual( [ [ { key: 'athekey01', name: 'auntrhonda' } ] ] );
		expect( talk.asking ).toBe( true );
		here.said = { ...hears(), digs: [] };
		await flushPromises();
		expect( [ together.follow.mock.calls.length, together.parted ] ).toEqual( [ 1, null ] );
	} );

	it( 'is told where it is over, with the digs there are', async () => {
		await come( 'dig=dthedig01', [] );
		expect( [ together.follow.mock.calls.length, together.parted, here.listed ] ).toEqual( [ 0, { name: null, how: 'over' }, true ] );
	} );
} );
