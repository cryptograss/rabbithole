/**
 * A listener's name going round a song in a graph, pressed, shows the dig they are in (Justin, #connectome, 31 Dec 2026,
 * 20:11Z: "if I click on an orbiting name, it seems to start an entirely new rabbithole there, rather than showing me the
 * rabbithole of the dig-in-progress"): stores/look.js show.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

const here = reactive( { said: null, listed: false, look: vi.fn() } );
const line = vi.fn( () => ( { close: vi.fn() } ) );
vi.mock( '../../src/stores/here.js', () => ( { useHereStore: () => here } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => ( { charted: [], chartedList: async () => {} } ) } ) );
vi.mock( '../../src/stores/together.js', () => ( { relayBase: () => '/together' } ) );
vi.mock( '../../src/together-link.js', () => ( { link: ( ...a ) => line( ...a ) } ) );
vi.mock( '../../src/wiki/search.js', () => ( { searchFiles: async () => ( {} ) } ) );
import { useLookStore } from '../../src/stores/look.js';

beforeEach( () => {
	setActivePinia( createPinia() );
	Object.assign( here, { listed: false, said: { dig: null, digs: [ { id: 'dshared0', along: 'askyler0', by: 'Skyler Golden' }, { id: 'aunheard', along: null, by: null } ] } } );
	line.mockClear();
} );

describe( 'a name pressed in a graph', () => {
	it( 'opens the dig they are in, looked at and not joined', () => {
		const look = useLookStore();
		look.show( 'dshared0' );
		expect( look.at ).toEqual( { id: 'dshared0', key: 'askyler0', name: 'Skyler Golden' } );
		expect( line.mock.calls.map( ( c ) => c[ 0 ] ) ).toEqual( [ '/together/along/askyler0/events?look=1' ] );
		expect( here.listed ).toBe( false );
	} );

	it( 'opens the list of digs where theirs can\'t be looked at, or is over', () => {
		const look = useLookStore();
		for ( const id of [ 'aunheard', 'agone000' ] ) {
			here.listed = false;
			look.show( id );
			expect( [ look.at, here.listed ] ).toEqual( [ null, true ] );
		}
		here.said = null;
		here.listed = false;
		look.show( 'dshared0' );
		expect( here.listed ).toBe( true );
		expect( line ).not.toHaveBeenCalled();
	} );
} );
