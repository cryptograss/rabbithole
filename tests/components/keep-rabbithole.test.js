// @vitest-environment happy-dom
/**
 * ⭐ keep, as a person meets it: asked to sign in, or a form that keeps the rabbithole as them.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const api = vi.hoisted( () => ( { signedInAs: vi.fn(), keepTrophy: vi.fn() } ) );
vi.mock( '../../src/wiki/api.js', () => api );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => ( { hops: [
	{ cid: 'QmAAA', song: 'August', via: null },
	{ cid: 'QmBBB', song: 'Silver 44', via: { name: 'Kyle Tuttle' } },
] } ) } ) );

import KeepRabbithole from '../../src/components/KeepRabbithole.vue';
import { useAccountStore } from '../../src/stores/account.js';
import { useSignInStore } from '../../src/stores/signin.js';

beforeEach( () => {
	setActivePinia( createPinia() );
	api.signedInAs.mockReset();
	api.keepTrophy.mockReset();
} );

describe( '⭐ keep', () => {
	it( 'asks somebody signed out to sign in first', async () => {
		api.signedInAs.mockResolvedValue( null );
		const w = mount( KeepRabbithole );
		await w.find( '.keep-rh-star' ).trigger( 'click' );
		await flushPromises();
		expect( w.text() ).toContain( 'Sign in to PickiPedia' );
		expect( w.find( 'form' ).exists() ).toBe( false );
	} );

	it( 'signs them in over the app, and is the form to keep it by once they are', async () => {
		api.signedInAs.mockResolvedValue( null );
		const w = mount( KeepRabbithole );
		await w.find( '.keep-rh-star' ).trigger( 'click' );
		await flushPromises();
		await w.find( '.keep-rh-box a' ).trigger( 'click' );
		expect( useSignInStore().asking ).toEqual( { why: 'keep' } );
		useAccountStore().name = 'SkymanJenkins';
		await flushPromises();
		expect( w.find( 'form' ).exists() ).toBe( true );
		expect( useSignInStore().asking ).toBe( null );
	} );

	it( 'keeps it as them, posted unless they say not, and says where it went', async () => {
		api.signedInAs.mockResolvedValue( 'SkymanJenkins' );
		api.keepTrophy.mockResolvedValue( { kind: 'kept', shelf: 'User:SkymanJenkins/Rabbitholes', posted: true } );
		const w = mount( KeepRabbithole );
		await w.find( '.keep-rh-star' ).trigger( 'click' );
		await flushPromises();
		expect( w.find( 'input' ).attributes( 'placeholder' ) ).toBe( 'August to Silver 44' );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		const [ line, where ] = api.keepTrophy.mock.calls[ 0 ];
		expect( line ).toContain( '|title=August to Silver 44|by=SkymanJenkins|' );
		expect( line ).toContain( '|via2=Kyle Tuttle|' );
		expect( where ).toEqual( { user: 'SkymanJenkins', post: true } );
		expect( w.text() ).toContain( 'Kept.' );
		expect( w.find( 'a[href="/wiki/User:SkymanJenkins/Rabbitholes"]' ).exists() ).toBe( true );
		expect( w.find( 'a[href="/wiki/Trophy_case"]' ).exists() ).toBe( true );
	} );

	it( 'keeps it off the Trophy case when they untick it', async () => {
		api.signedInAs.mockResolvedValue( 'JMyles' );
		api.keepTrophy.mockResolvedValue( { kind: 'kept', shelf: 'User:JMyles/Rabbitholes', posted: false } );
		const w = mount( KeepRabbithole );
		await w.find( '.keep-rh-star' ).trigger( 'click' );
		await flushPromises();
		await w.find( 'input[type=checkbox]' ).setValue( false );
		await w.find( 'form' ).trigger( 'submit' );
		await flushPromises();
		expect( api.keepTrophy.mock.calls[ 0 ][ 1 ] ).toEqual( { user: 'JMyles', post: false } );
		expect( w.text() ).not.toContain( 'Trophy case' );
	} );
} );
