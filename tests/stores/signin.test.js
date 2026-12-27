// @vitest-environment happy-dom
/** The sign-in asked for from anywhere in the app (src/stores/signin.js). */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { nextTick } from 'vue';

const wiki = vi.hoisted( () => ( { signIn: vi.fn() } ) );
vi.mock( '../../src/wiki/signin.js', async ( original ) => ( { ...( await original() ), signIn: wiki.signIn } ) );

import { useAccountStore } from '../../src/stores/account.js';
import { useSignInStore } from '../../src/stores/signin.js';

/** Who the wiki says is signed in, each time it is asked. */
function wikiSays( ...names ) {
	let i = 0;
	globalThis.fetch = vi.fn( async () => {
		const name = names[ Math.min( i++, names.length - 1 ) ];
		return { ok: true, json: async () => ( { query: { userinfo: name ? { id: 7, name } : { id: 0, name: '203.0.113.9', anon: '' } } } ) };
	} );
}

describe( 'the sign-in', () => {
	let account, signin;
	beforeEach( () => {
		setActivePinia( createPinia() );
		wiki.signIn.mockReset();
		wikiSays( null );
		account = useAccountStore();
		account.name = null;
		signin = useSignInStore();
	} );

	it( 'is asked with what waits on it, and only a reason it knows', () => {
		signin.open( 'ratings' );
		expect( signin.asking ).toEqual( { why: 'ratings' } );
		signin.open( 'anything a frame might send' );
		expect( signin.asking ).toEqual( { why: null } );
		signin.close();
		expect( signin.asking ).toBe( null );
	} );

	it( 'is not asked of somebody signed in: the wiki is asked who, again', () => {
		account.name = 'JMyles';
		wikiSays( 'JMyles' );
		signin.open( 'ratings' );
		expect( signin.asking ).toBe( null );
		expect( globalThis.fetch ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'signed in: the account store says who, and the question goes', async () => {
		wiki.signIn.mockResolvedValue( { kind: 'in', name: 'JMyles' } );
		wikiSays( 'JMyles' );
		signin.open( 'ratings' );
		expect( await signin.submit( 'JMyles', 'correct horse', true ) ).toBe( true );
		expect( wiki.signIn ).toHaveBeenCalledWith( 'JMyles', 'correct horse', { remember: true } );
		expect( account.name ).toBe( 'JMyles' );
		expect( signin.asking ).toBe( null );
		expect( signin.busy ).toBe( false );
	} );

	it( 'a wrong one stays up and says so', async () => {
		wiki.signIn.mockResolvedValue( { kind: 'wrong', message: 'PickiPedia knows no such name and password.' } );
		signin.open();
		expect( await signin.submit( 'JMyles', 'nope' ) ).toBe( false );
		expect( signin.asking ).toEqual( { why: null } );
		expect( signin.said ).toEqual( { kind: 'wrong', message: 'PickiPedia knows no such name and password.' } );
		expect( account.name ).toBe( null );
		expect( signin.busy ).toBe( false );
	} );

	it( 'says so where the wiki took it and the browser kept nothing', async () => {
		wiki.signIn.mockResolvedValue( { kind: 'in', name: 'JMyles' } );
		wikiSays( null );
		signin.open();
		expect( await signin.submit( 'JMyles', 'correct horse' ) ).toBe( false );
		expect( signin.said.kind ).toBe( 'error' );
		expect( signin.said.message ).toMatch( /did not keep the sign-in/ );
		expect( signin.asking ).not.toBe( null );
	} );

	it( 'says so where the wiki did not answer, and keeps nothing of the try', async () => {
		wiki.signIn.mockRejectedValue( new TypeError( 'offline' ) );
		signin.open();
		expect( await signin.submit( 'JMyles', 'correct horse' ) ).toBe( false );
		expect( signin.said ).toEqual( { kind: 'error', message: 'PickiPedia did not answer. Try again.' } );
		expect( JSON.stringify( signin.$state ) ).not.toContain( 'correct horse' );
		expect( signin.busy ).toBe( false );
	} );

	it( 'tries nothing without both a name and a password, or while a try is out', async () => {
		signin.open();
		expect( await signin.submit( '', 'x' ) ).toBe( false );
		expect( await signin.submit( 'JMyles', '' ) ).toBe( false );
		let answer;
		wiki.signIn.mockReturnValue( new Promise( ( r ) => { answer = r; } ) );
		const first = signin.submit( 'JMyles', 'x' );
		expect( signin.busy ).toBe( true );
		expect( await signin.submit( 'JMyles', 'x' ) ).toBe( false );
		expect( wiki.signIn ).toHaveBeenCalledTimes( 1 );
		answer( { kind: 'wrong', message: 'no' } );
		await first;
	} );

	it( 'goes away when they turn out to be signed in some other way', async () => {
		signin.open( 'keep' );
		account.name = 'JMyles';
		await nextTick();
		expect( signin.asking ).toBe( null );
	} );

	it( 'takes the place of a link to the wiki\'s page, unless a tab of its own was asked for', () => {
		const plain = { preventDefault: vi.fn() };
		signin.fromLink( plain, 'ratings' );
		expect( plain.preventDefault ).toHaveBeenCalled();
		expect( signin.asking ).toEqual( { why: 'ratings' } );
		signin.close();
		for ( const how of [ { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 } ] ) {
			const e = { preventDefault: vi.fn(), ...how };
			signin.fromLink( e, 'ratings' );
			expect( e.preventDefault ).not.toHaveBeenCalled();
			expect( signin.asking ).toBe( null );
		}
	} );
} );
