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
vi.mock( '../../src/together-link.js', () => ( { link: () => ( { close() {} } ) } ) );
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

	it( 'is not gone back into once left, nor by coming to the page anew', () => {
		loaded( 'navigate' ).join( 'abcdefghij' );
		expect( loaded( 'navigate' ).room ).toBe( null );
		const back = loaded( 'reload' );
		back.leave();
		expect( loaded( 'reload' ).room ).toBe( null );
	} );
} );
