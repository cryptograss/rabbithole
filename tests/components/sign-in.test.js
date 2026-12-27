// @vitest-environment happy-dom
/** The sign-in over the app (src/components/SignIn.vue). */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

vi.mock( '../../src/player/webamp-global.js', () => ( { default: () => class {} } ) );
const wiki = vi.hoisted( () => ( { signIn: vi.fn() } ) );
vi.mock( '../../src/wiki/signin.js', async ( original ) => ( { ...( await original() ), signIn: wiki.signIn } ) );

import SignIn from '../../src/components/SignIn.vue';
import { useAccountStore } from '../../src/stores/account.js';
import { useSignInStore } from '../../src/stores/signin.js';

describe( 'the sign-in over the app', () => {
	let signin, account, w;
	beforeEach( () => {
		setActivePinia( createPinia() );
		wiki.signIn.mockReset();
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 0, name: '203.0.113.9', anon: '' } } } ) } ) );
		account = useAccountStore();
		account.name = null;
		signin = useSignInStore();
		w = mount( SignIn, { attachTo: document.body } );
	} );

	it( 'is not there until it is asked for', async () => {
		expect( w.find( '.sign-in-veil' ).exists() ).toBe( false );
		signin.open();
		await flushPromises();
		expect( w.find( '.sign-in' ).attributes( 'role' ) ).toBe( 'dialog' );
		expect( w.find( '.sign-in-why' ).exists() ).toBe( false );
	} );

	it( 'is a form a browser knows for a sign-in, the name\'s field ready to type in', async () => {
		signin.open( 'ratings' );
		await flushPromises();
		const name = w.find( 'input[name=username]' ), word = w.find( 'input[name=password]' );
		expect( name.attributes( 'autocomplete' ) ).toBe( 'username' );
		expect( word.attributes( 'autocomplete' ) ).toBe( 'current-password' );
		expect( word.attributes( 'type' ) ).toBe( 'password' );
		expect( document.activeElement ).toBe( name.element );
		expect( w.find( '.sign-in-why' ).text() ).toMatch( /goes on your ratings page/ );
		expect( w.find( '.sign-in-go' ).attributes( 'disabled' ) ).toBeDefined();     // nothing to send yet
	} );

	it( 'sends what was typed, and is gone when the wiki says who they are', async () => {
		wiki.signIn.mockResolvedValue( { kind: 'in', name: 'JMyles' } );
		signin.open();
		await flushPromises();
		await w.find( 'input[name=username]' ).setValue( ' JMyles ' );
		await w.find( 'input[name=password]' ).setValue( 'correct horse' );
		await w.find( 'input[type=checkbox]' ).setValue( true );
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 7, name: 'JMyles' } } } ) } ) );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		expect( wiki.signIn ).toHaveBeenCalledWith( 'JMyles', 'correct horse', { remember: true } );
		expect( account.name ).toBe( 'JMyles' );
		expect( w.find( '.sign-in-veil' ).exists() ).toBe( false );
	} );

	it( 'says a wrong one is wrong, empties the password and waits there for another', async () => {
		wiki.signIn.mockResolvedValue( { kind: 'wrong', message: 'PickiPedia knows no such name and password.' } );
		signin.open();
		await flushPromises();
		await w.find( 'input[name=username]' ).setValue( 'JMyles' );
		await w.find( 'input[name=password]' ).setValue( 'nope' );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		expect( w.find( '.sign-in-said' ).text() ).toBe( 'PickiPedia knows no such name and password.' );
		expect( w.find( '.sign-in-said' ).attributes( 'role' ) ).toBe( 'alert' );
		expect( w.find( 'input[name=password]' ).element.value ).toBe( '' );
		expect( w.find( 'input[name=username]' ).element.value ).toBe( 'JMyles' );
		expect( document.activeElement ).toBe( w.find( 'input[name=password]' ).element );
	} );

	it( 'leads to the wiki\'s own page where the sign-in has a step it has not', async () => {
		wiki.signIn.mockResolvedValue( { kind: 'more' } );
		signin.open();
		await flushPromises();
		await w.find( 'input[name=username]' ).setValue( 'JMyles' );
		await w.find( 'input[name=password]' ).setValue( 'x' );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		const out = new URL( w.find( '.sign-in-said a' ).attributes( 'href' ), 'https://pickipedia.xyz' );
		expect( out.searchParams.get( 'title' ) ).toBe( 'Special:UserLogin' );
		expect( out.searchParams.get( 'returnto' ) ).toBe( 'Special:Rabbithole' );
	} );

	it( 'has the wiki\'s pages for a new account and a lost password, each in a tab of its own', async () => {
		signin.open();
		await flushPromises();
		const ways = w.findAll( '.sign-in-else a' );
		expect( ways.map( ( a ) => a.attributes( 'href' ) ) ).toEqual( [ '/index.php?title=Special:CreateAccount', '/index.php?title=Special:PasswordReset' ] );
		expect( ways.every( ( a ) => a.attributes( 'target' ) === '_blank' ) ).toBe( true );
	} );

	it( 'goes away at Escape, at its ×, and at a press beside it, and keeps no password for next time', async () => {
		for ( const leave of [ () => w.find( 'input[name=password]' ).trigger( 'keydown', { key: 'Escape' } ), () => w.find( '.sign-in-close' ).trigger( 'click' ), () => w.find( '.sign-in-veil' ).trigger( 'click' ) ] ) {
			signin.open();
			await flushPromises();
			await w.find( 'input[name=password]' ).setValue( 'half typed' );
			await leave();
			await flushPromises();
			expect( w.find( '.sign-in-veil' ).exists() ).toBe( false );
			signin.open();
			await flushPromises();
			expect( w.find( 'input[name=password]' ).element.value ).toBe( '' );
			signin.close();
			await flushPromises();
		}
	} );

	it( 'keeps Tab going round the form and not behind it', async () => {
		signin.open();
		await flushPromises();
		const stops = [ ...w.element.querySelectorAll( '.sign-in input, .sign-in button:not([disabled]), .sign-in a[href]' ) ];
		const first = stops[ 0 ], last = stops[ stops.length - 1 ];
		expect( first.name ).toBe( 'username' );
		expect( last.className ).toBe( 'sign-in-close' );
		const tab = ( from, shiftKey = false ) => {
			from.focus();
			const e = new KeyboardEvent( 'keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true } );
			from.dispatchEvent( e );
			return e.defaultPrevented;
		};
		expect( tab( last ) ).toBe( true );
		expect( document.activeElement ).toBe( first );
		expect( tab( first, true ) ).toBe( true );
		expect( document.activeElement ).toBe( last );
		expect( tab( stops[ 1 ] ) ).toBe( false );                        // in the middle it is the browser's own
		expect( tab( stops[ 1 ], true ) ).toBe( false );
	} );

	it( 'stays up at a press inside it', async () => {
		signin.open();
		await flushPromises();
		await w.find( '.sign-in h2' ).trigger( 'click' );
		expect( w.find( '.sign-in-veil' ).exists() ).toBe( true );
	} );
} );
