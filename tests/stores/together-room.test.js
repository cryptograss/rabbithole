// @vitest-environment happy-dom
/**
 * A tab in a shared rabbithole is in it still when its page is loaded again, and in none where the page is come to anew.
 * Justin, #connectome, 30 Dec 2026, 16:19Z: "this new tab shows as a separate dig instead of another listener on the
 * first one". The room was in the address alone, and the bacon graph writes that over as it moves.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';

let player;
vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => player } ) );
const songs = reactive( { charted: [], chartedList: async () => [], loading: false } );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => songs } ) );
const call = vi.fn();
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => reactive( { hops: [], at: -1, name: null, call, markOf: () => null } ) } ) );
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
	player = reactive( { song: null, playing: false, coming: false, held: false, status: 'STOPPED', time: 0, duration: 0, upNext: [], model: null } );
	return useTogetherStore();
};
/** A song stands on the page, as one just loaded has it: stopped, at its top. */
const stands = ( cid ) => {
	const does = [];
	player.model = { play: () => {
		does.push( 'play' );
		player.status = 'PLAYING';
	}, pause: () => does.push( 'pause' ), seekToTime: ( t ) => does.push( Math.round( t ) ), dropFromQueue() {} };
	Object.assign( player, { song: { _trackCid: cid }, duration: 200 } );
	return does;
};
const settled = () => new Promise( ( r ) => setTimeout( r, 0 ) );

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

	// Justin, #connectome, 1 Jan 2027, 21:38Z: "I'd rather have them be completely unique."
	it( 'goes on by its name without whoever leaves it, or leaves somebody they were along with; left empty, it is theirs still', () => {
		const t = loaded( 'navigate' ), calls = () => call.mock.calls.splice( 0 );
		calls();
		t.follow( { key: 'a0123456789abcdef012', name: null } );                 // out of a rabbithole of their own, which keeps its name (walk.takeUp)
		expect( calls() ).toEqual( [] );
		t.part( 'left' );
		expect( calls() ).toEqual( [ [ null ] ] );
		t.join( 'abcdefghij', { hosting: true } );
		t.leave();
		expect( calls() ).toEqual( [] );
		t.join( 'abcdefghij', { hosting: true } );
		down( '{"here":2}' );
		t.leave();
		expect( calls() ).toEqual( [ [ null ] ] );
	} );

	it( 'is not gone back into once left, nor by coming to the page anew', () => {
		loaded( 'navigate' ).join( 'abcdefghij' );
		expect( loaded( 'navigate' ).room ).toBe( null );
		const back = loaded( 'reload' );
		back.leave();
		expect( loaded( 'reload' ).room ).toBe( null );
	} );
} );

// Justin, #connectome, 1 Jan 2027, 18:03Z: "I was just digging together with @auntrhonda and I tried to refresh and I was
// no longer digging together, but instead on my own rabbithole picking up from that song."
describe( 'whoever a tab digs along with', () => {
	const HER = { key: 'a0123456789abcdef012', name: 'Banjo Stand-in' };
	const back = ( type = 'reload' ) => {
		const t = loaded( type );
		return [ t.along && { ...t.along }, t.alongIs ];
	};

	it( 'is dug along with still when its page is loaded again, and again', () => {
		loaded( 'navigate' ).follow( HER );
		expect( back() ).toEqual( [ HER, 'coming' ] );
		expect( back( 'back_forward' ) ).toEqual( [ HER, 'coming' ] );
	} );

	it( 'is not, where the page is come to anew, or once parted from, or in a shared rabbithole since', () => {
		loaded( 'navigate' ).follow( HER );
		call.mockClear();
		expect( back( 'navigate' )[ 0 ] ).toBe( null );
		expect( call.mock.calls ).toEqual( [ [ null ] ] );                        // the walk it keeps is hers, and so is its name
		let t = loaded( 'reload' );
		expect( [ t.along, call.mock.calls.length ] ).toEqual( [ null, 1 ] );
		t.follow( HER );
		t.part( 'left' );
		expect( back()[ 0 ] ).toBe( null );
		t = loaded( 'navigate' );
		t.follow( HER );
		t.join( 'abcdefghij' );
		t = loaded( 'reload' );
		expect( [ t.along, t.room ] ).toEqual( [ null, 'abcdefghij' ] );
	} );

	it( 'is nobody where what was kept is no such thing', () => {
		for ( const bad of [ '{', '7', '{"key":"../x"}', '{"name":"x"}' ] ) {
			window.sessionStorage.setItem( 'rabbithole-together-along', bad );
			expect( back()[ 0 ] ).toBe( null );
		}
	} );
} );

describe( 'a rabbithole on a page loaded again', () => {
	const said = ( more ) => ( { seq: 4, by: window.sessionStorage.getItem( 'rabbithole-together-me' ), now: { cid: 'QmA', t: 60, playing: true, when: Date.now(), mark: null }, queue: [], ...more } );

	it( 'goes on where its own last word in the room had it: played first, as a stopped song can’t be gone into', async () => {
		loaded( 'navigate' ).join( 'abcdefghij', { hosting: true } );
		loaded( 'reload' );
		const does = stands( 'QmA' );
		down( JSON.stringify( said() ) );
		await settled();
		expect( does ).toEqual( [ 'play', 60 ] );
		down( JSON.stringify( said() ) );                                          // and its own word come back to it is nothing new
		await settled();
		expect( does ).toEqual( [ 'play', 60 ] );
	} );

	it( 'is begun again where that song was long over, and nothing said since', async () => {
		loaded( 'navigate' ).join( 'abcdefghij', { hosting: true } );
		loaded( 'reload' );
		const does = stands( 'QmA' );
		down( JSON.stringify( said( { now: { cid: 'QmA', t: 60, playing: true, when: Date.now() - 3600e3, mark: null } } ) ) );
		await settled();
		expect( does ).toEqual( [ 'play' ] );
	} );

	it( 'goes on by itself from where it stood, once its song stands', async () => {
		const t = loaded( 'reload' );
		let done = false;
		songs.loading = true;
		t.resume( said() ).then( () => {
			done = true;
		} );
		await settled();
		expect( done ).toBe( false );
		const does = stands( 'QmA' );
		songs.loading = false;
		await settled();
		expect( [ does, done ] ).toEqual( [ [ 'play', 60 ], true ] );
	} );

	it( 'catches up with the room when a browser that kept it quiet is pressed', async () => {
		loaded( 'reload' ).join( 'abcdefghij' );
		const does = stands( 'QmA' );
		down( JSON.stringify( said( { by: 'zzzzzzzzzzzz', now: { cid: 'QmA', t: 60, playing: true, when: Date.now() - 30e3, mark: null } } ) ) );
		await settled();
		Object.assign( player, { playing: true, held: true, time: 60 } );
		await settled();
		player.held = false;
		await settled();
		expect( does ).toEqual( [ 'play', 90, 90 ] );
	} );
} );
