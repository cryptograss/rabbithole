// @vitest-environment happy-dom
/**
 * A tab in a shared rabbithole is in it still when its page is loaded again, and in none where the page is come to anew.
 * Justin, #connectome, 30 Dec 2026, 16:19Z: "this new tab shows as a separate dig instead of another listener on the
 * first one". The room was in the address alone, and the bacon graph writes that over as it moves.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => reactive( { song: null, playing: false, upNext: [] } ) } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => reactive( { charted: [], chartedList: async () => [] } ) } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => reactive( { hops: [], at: -1, markOf: () => null } ) } ) );
vi.mock( '../../src/stores/picker.js', () => ( { usePickerStore: () => reactive( { following: null, mode: null } ) } ) );
let down;
vi.mock( '../../src/together-link.js', () => ( { link: ( url, how ) => {
	down = how.onSaying;
	return { close() {} };
} } ) );
import { useTogetherStore } from '../../src/stores/together.js';

const loaded = ( type ) => {
	vi.spyOn( window.performance, 'getEntriesByType' ).mockReturnValue( [ { type } ] );
	setActivePinia( createPinia() );
	return useTogetherStore();
};

beforeEach( () => window.sessionStorage.clear() );

describe( 'the room a tab is in', () => {
	it( 'is kept through a reload, host and guest alike, whatever the address has become', () => {
		const host = loaded( 'navigate' );
		expect( host.room ).toBe( null );
		host.join( 'abcdefghij', { hosting: true } );
		let back = loaded( 'reload' );
		expect( [ back.room, back.host ] ).toEqual( [ 'abcdefghij', true ] );
		back.join( 'zyxwvutsrq' );
		back = loaded( 'back_forward' );
		expect( [ back.room, back.host ] ).toEqual( [ 'zyxwvutsrq', false ] );
	} );

	it( 'hands on what is said in it, and nothing that says where it stands, which anybody with the link can post', () => {
		const room = loaded( 'navigate' ), said = [];
		room.hearing( ( data ) => said.push( JSON.parse( data ) ) );
		room.join( 'abcdefghij' );
		down( '{"here":2}' );
		down( '{"seq":0,"by":"x","now":null,"said":{"id":"m0","name":"Justin","text":"never said that","dig":"adig0001"}}' );
		down( '{"said":{"id":"m1"}}' );
		expect( said ).toEqual( [ { said: { id: 'm1' } } ] );
		expect( room.many ).toBe( 2 );
	} );

	it( 'is not gone back into once left, nor by coming to the page anew', () => {
		loaded( 'navigate' ).join( 'abcdefghij' );
		expect( loaded( 'navigate' ).room ).toBe( null );
		const back = loaded( 'reload' );
		back.leave();
		expect( loaded( 'reload' ).room ).toBe( null );
	} );
} );
