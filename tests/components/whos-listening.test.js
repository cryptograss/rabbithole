// @vitest-environment happy-dom
/**
 * How many are listening, in the bar, and what they are on, under it (Justin, #connectome, 29 Dec 2026, 01:12Z:
 * "if others are listening, I'd like to see what they're listening to. And I'd like to show how many total people are
 * listening."). With the store that says and hears it (stores/here.js); the relay is a stub.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, reactive } from 'vue';

const player = reactive( { song: null, playing: false, held: false } );
const pane = { openGraph: vi.fn(), openWalk: vi.fn(), open: vi.fn() };
const layout = { stopTraversing: vi.fn(), openDock: vi.fn() };
const look = { open: vi.fn() };
const songs = { charted: [], chartedList: vi.fn() };
vi.mock( '../../src/stores/player.js', () => ( { usePlayerStore: () => player } ) );
const together = reactive( { along: null, alongIs: 'with', parted: null, heard: null, jumps: 0, follow: vi.fn(), part: vi.fn(), hearing: vi.fn(),
	room: null, many: 1, link: 'https://pickipedia.xyz/rabbithole/?together=abcdefghij', leave: vi.fn(), share: vi.fn( async () => {
		together.room = 'abcdefghij';
		return true;
	} ),
	standing: () => ( { now: { cid: player.song && player.song._trackCid, song: player.song && player.song.title, t: 5, playing: player.playing, mark: null }, queue: [ 1, 2, 3, 4 ].map( ( n ) => ( { cid: 'Qm' + n } ) ), walk: { hops: [ { cid: 'QmA' } ], at: 0 } } ) } );
const walk = reactive( { hops: [ { cid: 'QmA' } ], name: 'Barely Crooked Badger', call: vi.fn( ( name ) => {
	walk.name = name;
} ) } );
const account = reactive( { name: null, refresh: vi.fn() } );
const signin = reactive( { asking: null, open: vi.fn( ( why ) => {
	signin.asking = { why };
} ) } );
let loaded = 'navigate';
vi.mock( '../../src/stores/together.js', () => ( { relayBase: () => '/together', again: () => loaded === 'reload', useTogetherStore: () => together } ) );
vi.mock( '../../src/stores/walk.js', () => ( { useWalkStore: () => walk } ) );
vi.mock( '../../src/stores/account.js', () => ( { useAccountStore: () => account } ) );
vi.mock( '../../src/stores/signin.js', () => ( { useSignInStore: () => signin } ) );
vi.mock( '../../src/stores/pane.js', () => ( { usePaneStore: () => pane } ) );
vi.mock( '../../src/stores/layout.js', () => ( { useLayoutStore: () => layout } ) );
vi.mock( '../../src/stores/look.js', () => ( { useLookStore: () => look } ) );
vi.mock( '../../src/stores/song.js', () => ( { useSongStore: () => songs } ) );
vi.mock( '../../src/wiki/queue.js', () => ( { askOrPlay: vi.fn( async () => {} ) } ) );
vi.mock( '../../src/wiki/search.js', () => ( { searchFiles: async () => ( {
	graph: { music: [ [ 'discogs:1', 'record', 'Justin Holmes', '', 'Vowel Sounds', 3 ] ], songcast: { QmA: { song: 'August', on: [ 0 ] }, QmV: { song: 'Victory', on: [ 0 ] } } },
	index: { tapes: [] } } ) } ) );

import WhosListening from '../../src/components/WhosListening.vue';
import { useHereStore } from '../../src/stores/here.js';
import { askOrPlay } from '../../src/wiki/queue.js';

let sent, answer, w;
const settled = async () => {
	await flushPromises();
	await nextTick();
};

beforeEach( () => {
	window.localStorage.clear();
	setActivePinia( createPinia() );
	Object.assign( player, { song: null, playing: false, coming: false, held: false } );
	Object.assign( together, { along: null, alongIs: 'with', parted: null, heard: null, room: null, many: 1 } );
	account.name = signin.asking = null;
	walk.name = 'Barely Crooked Badger';
	vi.clearAllMocks();
	sent = [];
	answer = { listening: 0, now: [] };
	globalThis.fetch = vi.fn( async ( url, how ) => {
		sent.push( how.body ? JSON.parse( how.body ) : null );
		return answer ? { ok: true, status: 200, json: async () => answer } : { ok: false, status: 404 };
	} );
	navigator.sendBeacon = vi.fn( () => true );                                   // happy-dom's own asks localhost for it, and fails after the tests
	w = mount( WhosListening, { attachTo: document.body } );
} );
afterEach( () => {
	w.unmount();
	useHereStore().$dispose();
} );

describe( 'who is listening', () => {
	it( 'is in the bar with nobody listening, saying so and what there is to do, and nowhere with no relay to ask', async () => {
		const here = useHereStore();
		here.start();
		expect( w.find( '.rh-here-btn' ).exists() ).toBe( false );                 // not asked yet
		await settled();
		expect( w.find( '.rh-here-btn' ).text() ).toBe( '0listening' );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-head' ).text() ).toBe( 'Nobody is listening just now' );
		expect( w.findAll( '.rh-here-way b' ).map( ( b ) => b.text() ) ).toEqual( [ 'Dig along', 'Dig together' ] );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		answer = null;
		for ( let i = 0; i < 2; i++ ) {                                           // one missed may be the relay starting again
			here.look();
			await settled();
		}
		expect( w.find( '.rh-here-btn' ).exists() ).toBe( false );
	} );

	it( 'digs together from the list: the link made and copied, how many have come, and out again', async () => {
		useHereStore().start();
		await settled();
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await w.find( '.rh-search-act.dig' ).trigger( 'click' );
		await settled();
		const on = () => w.find( '.rh-here-way.on' );
		expect( on().text() ).toContain( 'nobody has opened the link yet' );
		expect( on().find( 'input' ).element.value ).toBe( together.link );
		expect( on().findAll( 'button' ).map( ( b ) => b.text() ) ).toEqual( [ 'Copied', 'Leave' ] );
		together.many = 2;
		await settled();
		expect( on().text() ).toContain( 'Digging together, 2 of you' );
		expect( w.find( '.rh-here-btn' ).classes() ).toContain( 'along' );
		await on().find( '.leave' ).trigger( 'click' );
		expect( together.leave ).toHaveBeenCalled();
	} );

	// Justin, #connectome, 30 Dec 2026, 16:19Z: "this new tab shows as a separate dig instead of another listener on the first one"
	it( 'says, to one digging along, that they may ask to dig together, or start a dig of their own', async () => {
		together.along = { key: 'aone0000', name: 'Sky' };
		useHereStore().start();
		await settled();
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-way.own' ).text() ).toContain( 'You’re in Sky’s dig, and they pick. Ask to dig together, and any of you picks' );
		expect( w.findAll( '.rh-search-act.dig' ).map( ( b ) => b.text() ) ).toEqual( [ 'Ask', 'Start my own' ] );
	} );

	it( 'is a number in the bar, and pressed, what they are on: played by asking first, or its graph', async () => {
		answer = { listening: 4, going: 3, now: [], digs: [ { id: 'atwo0000', cid: 'QmA', song: 'August', n: 2, next: [ { cid: 'QmV' } ] }, { id: 'aone0000', cid: 'QmV', song: 'Victory', n: 1 }, { id: 'ax000000', cid: 'QmX', song: 'BUY MY THING', n: 1 } ] };
		useHereStore().start();
		await settled();
		expect( w.find( '.rh-here-n' ).text() ).toBe( '4' );
		expect( w.find( '.rh-here-list' ).exists() ).toBe( false );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-head' ).text() ).toBe( '3 digs going, 4 people listening' );
		expect( w.findAll( '.rh-search-row' ).map( ( r ) => r.find( '.rh-search-kind' ).text() + ' ' + r.find( '.rh-search-title' ).text() ) )
			.toEqual( [ '2 people August', '1 person Victory' ] );
		expect( w.findAll( '.rh-here-way-of' ).map( ( n ) => n.text() ) ).toEqual( [ 'then Victory' ] );
		expect( w.find( '.rh-search-more' ).text() ).toContain( 'and 1 more' );
		expect( w.text() ).not.toContain( 'BUY MY THING' );
		expect( songs.chartedList ).toHaveBeenCalledTimes( 1 );                   // the wiki may know the one the graph doesn't
		await w.findAll( '.rh-search-act' )[ 1 ].trigger( 'click' );
		expect( pane.openGraph ).toHaveBeenCalledWith( '/bacon?cut=QmA', {}, { step: true } );
		expect( w.find( '.rh-here-list' ).exists() ).toBe( false );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		await w.findAll( '.rh-search-act' )[ 0 ].trigger( 'click' );
		expect( askOrPlay ).toHaveBeenCalledWith( 'QmA' );
	} );

	it( 'opens its list when a graph asks, for a tag of listeners in several digs, and shuts it as ever', async () => {
		answer = { listening: 1, digs: [ { id: 'aone0000', cid: 'QmA', song: 'x', n: 1, along: 'aone0000' } ], now: [] };
		const here = useHereStore();
		here.start();
		await settled();
		here.listed = true;
		await settled();
		expect( w.find( '.rh-here-list .rh-search-title' ).text() ).toBe( 'August' );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		expect( [ here.listed, w.find( '.rh-here-list' ).exists() ] ).toEqual( [ false, false ] );
	} );

	it( 'says this listener\'s song while it plays aloud, and no name but a random one', async () => {
		useHereStore().start();
		await settled();
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, coming: true, playing: true, held: true } );
		await settled();
		expect( sent ).toEqual( [ null ] );                                       // the browser is keeping it quiet: not on yet
		Object.assign( player, { held: false, coming: false } );
		await settled();
		const { by, stands, ...rest } = sent[ 1 ];
		expect( by ).toMatch( /^[a-z0-9]{16}$/ );
		expect( rest ).toEqual( { cid: 'QmA', song: 'August' } );                   // no word of a name
		expect( stands ).toMatchObject( { seq: 1, now: { cid: 'QmA', playing: true }, queue: [ {}, {}, {}, {} ], walk: { at: 0 } } );                 // all of it, and how it came
		together.room = 'abcdefghij';                                             // digging together: said at once, that they are one dig
		await settled();
		expect( sent[ 2 ].in ).toBe( 'abcdefghij' );
		player.playing = false;
		await settled();
		// paused: said so, and a dig still
		expect( sent[ 3 ] ).toMatchObject( { by, cid: 'QmA', paused: true, stands: { seq: 3, now: { cid: 'QmA', playing: false } } } );
		expect( useHereStore().mine ).toBeNull();
	} );

	// Justin, #connectome, 1 Jan 2027, 21:38Z: "I'd rather have them be completely unique."
	it( 'has the relay name a rabbithole of this listener\'s own that has no name, once, and somebody else\'s is theirs to have named', async () => {
		walk.name = null;
		answer = { listening: 1, now: [], call: 'Mostly Humming Kettle' };
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true } );
		useHereStore().start();
		await settled();
		expect( [ sent[ 0 ].unnamed, walk.name ] ).toEqual( [ true, 'Mostly Humming Kettle' ] );
		expect( sent.at( -1 ).unnamed ).toBeUndefined();
		answer.call = 'Quite Another Name';                                     // an answer to what was asked before it came
		useHereStore().look();
		await settled();
		expect( walk.name ).toBe( 'Mostly Humming Kettle' );
		for ( const theirs of [ { along: { key: 'askyler0', name: 'Sky' } }, { along: null, room: 'abcdefghij', host: false } ] ) {
			walk.name = null;
			Object.assign( together, theirs );
			await settled();
			expect( [ sent.at( -1 ).unnamed, walk.name ] ).toEqual( [ undefined, null ] );
		}
		together.host = true;
		await settled();
		expect( [ sent.at( -2 ).unnamed, walk.name ] ).toEqual( [ true, 'Quite Another Name' ] );
	} );

	// Justin, #connectome, 1 Jan 2027, 18:03Z: "I tried to refresh and I was no longer digging together". Whoever is dug
	// along with is followed by a name of their page's, and a page loaded again had another.
	describe( 'loaded again', () => {
		const reload = async ( how ) => {
			window.dispatchEvent( new Event( 'pagehide' ) );
			useHereStore().$dispose();
			Object.assign( player, { playing: false, coming: false, held: false } );
			setActivePinia( createPinia() );
			loaded = how;
			sent = [];
			useHereStore().start();
			await settled();
		};
		let gone;
		beforeEach( async () => {
			window.sessionStorage.clear();
			loaded = 'navigate';
			together.resume = vi.fn( () => new Promise( ( done ) => {
				gone = done;
			} ) );
			answer = { listening: 2, digs: [], now: [], along: 1 };
			useHereStore().start();
			Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true } );
			await settled();
		} );

		it( 'is who it was, and goes on from where it stood, with somebody along; and says nothing till it does', async () => {
			const { by, stands } = sent.filter( Boolean ).pop();
			await reload( 'reload' );
			expect( sent ).toEqual( [ null ] );
			expect( together.resume.mock.calls ).toEqual( [ [ expect.objectContaining( { now: expect.objectContaining( { cid: 'QmA', t: 5, playing: true } ), queue: [ {}, {}, {}, {} ].map( () => expect.anything() ) } ) ] ] );
			Object.assign( player, { coming: true, playing: true } );               // on its way: where it stood, and not that there's nothing
			await settled();
			expect( sent[ 1 ] ).toMatchObject( { by, cid: 'QmA', stands: { now: { playing: true } } } );
			expect( sent[ 1 ].stands.seq ).toBeGreaterThan( stands.seq );
			gone();
			await settled();
			player.held = true;                                                     // kept quiet by the browser until a press: paused, to whoever is along
			await settled();
			const said = sent.pop();
			expect( said ).toMatchObject( { by, cid: 'QmA', paused: true, stands: { now: { playing: false } } } );
			expect( said.stands.seq ).toBeGreaterThan( sent[ 1 ].stands.seq );
		} );

		it( 'is who it was with nobody along too, and the music stays where the page has it', async () => {
			const { by } = sent.filter( Boolean ).pop();
			answer.along = 0;
			useHereStore().look();
			await settled();
			await reload( 'reload' );
			expect( together.resume ).not.toHaveBeenCalled();
			player.playing = true;
			await settled();
			expect( sent.pop().by ).toBe( by );
		} );

		it( 'goes on by itself no more once whoever was along has been told it is gone', async () => {
			window.dispatchEvent( new Event( 'pagehide' ) );
			const kept = JSON.parse( window.sessionStorage.getItem( 'rabbithole-here-going' ) );
			useHereStore().$dispose();
			setActivePinia( createPinia() );
			loaded = 'reload';
			window.sessionStorage.setItem( 'rabbithole-here-going', JSON.stringify( { ...kept, when: Date.now() - 21000 } ) );
			useHereStore().start();
			await settled();
			expect( together.resume ).not.toHaveBeenCalled();
		} );

		it( 'leaves it to the room, in a shared rabbithole', async () => {
			together.room = 'abcdefghij';
			await reload( 'reload' );
			expect( together.resume ).not.toHaveBeenCalled();
		} );

		it( 'is somebody new where the page is come to anew, and in a tab made from this one', async () => {
			const { by } = sent.filter( Boolean ).pop();
			await reload( 'navigate' );
			player.playing = true;
			await settled();
			expect( sent.pop().by ).not.toBe( by );
			expect( together.resume ).not.toHaveBeenCalled();
			expect( JSON.stringify( { ...window.sessionStorage } ) ).not.toContain( by );
		} );
	} );

	it( 'says nothing of a song that only stands ready, none of it heard', async () => {
		useHereStore().start();
		player.song = { title: 'August', _trackCid: 'QmA' };
		await settled();
		expect( sent ).toEqual( [ null ] );
	} );

	// Justin, #connectome, 30 Dec 2026, 02:56Z: "Isn't the whole point to share the rabbithole, including the experience of digging it?"
	it( 'lists a paused dig as paused, and opens any dig\'s rabbithole whole: another\'s over the page, your own in the pane', async () => {
		const dig = ( id, more ) => ( { id, cid: 'QmA', song: 'August', n: 1, along: id, songs: 2, came: { cid: 'QmV', mark: null }, next: [ { cid: 'QmV' } ], ...more } );
		answer = { listening: 1, going: 1, resting: 1, now: [], dig: 'amine000', digs: [ dig( 'amine000', {} ), dig( 'apaused0', { n: 0, rest: 1, by: 'Sky' } ), dig( 'aold0000', { songs: null, came: null } ) ] };
		useHereStore().start();
		await settled();
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-head' ).text() ).toContain( '; 1 dig paused' );
		expect( w.findAll( '.rh-search-row' ).map( ( r ) => [ r.find( '.rh-search-kind' ).text(), r.findAll( '.whole' ).length ] ) ).toEqual( [ [ '1 person', 0 ], [ 'you', 1 ], [ '1 personpaused', 1 ] ] );
		expect( w.find( '.rh-here-way-of' ).text() ).toBe( 'then Victory' );
		expect( w.findAll( '.rh-here-way-of' )[ 1 ].text() ).toBe( 'after Victory; then Victory' );
		await w.findAll( '.whole' )[ 1 ].trigger( 'click' );
		expect( look.open.mock.calls[ 0 ][ 0 ] ).toMatchObject( { id: 'apaused0', key: 'apaused0', by: 'Sky' } );
		expect( w.find( '.rh-here-list' ).exists() ).toBe( false );
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		await w.findAll( '.whole' )[ 0 ].trigger( 'click' );
		expect( [ look.open.mock.calls.length, pane.openWalk.mock.calls.length ] ).toEqual( [ 1, 1 ] );
	} );

	it( 'says over where they stood while the next song is on its way, still counted, and the new one once it sounds', async () => {
		useHereStore().start();
		await settled();
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true } );
		await settled();
		// put on, and Webamp saying STOPPED till it has it: the relay lets nobody along with a song that isn't the one said
		Object.assign( player, { song: { title: 'Victory', _trackCid: 'QmV' }, playing: false, coming: true } );
		await settled();
		expect( sent[ 2 ] ).toMatchObject( { cid: 'QmA', stands: { seq: 1, now: { cid: 'QmA', playing: true } } } );
		Object.assign( player, { playing: true, coming: false } );
		await settled();
		expect( sent[ 3 ] ).toMatchObject( { cid: 'QmV', stands: { seq: 2, now: { cid: 'QmV', playing: true } } } );
	} );

	it( 'shows a name only once its owner has ticked it, as the name that ticked it, the sign-in first where it must be', async () => {
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true } );
		answer = { listening: 1, going: 1, now: [], dig: 'amine000', digs: [ { id: 'amine000', cid: 'QmA', song: 'August', n: 1, along: 'amine000' } ] };
		const here = useHereStore();
		here.start();
		await settled();
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await w.find( 'button.rh-here-count.name' ).trigger( 'click' );
		expect( signin.open ).toHaveBeenCalledWith( 'name' );
		signin.asking = null;                                                      // thought better of it
		await settled();
		account.name = 'Skyler';                                                   // signed in later, for something else
		await settled();
		expect( here.shows ).toBe( false );
		expect( w.find( '.rh-here-count.name' ).text() ).toContain( 'Skyler' );
		await w.find( '.rh-here-count.name input' ).setValue( true );
		await settled();
		expect( sent[ sent.length - 1 ].named ).toBe( true );
		// their name off, they are gone, and somebody new with no name: not to be told from the one who had it
		const beacon = vi.fn();
		vi.stubGlobal( 'navigator', Object.assign( Object.create( navigator ), { sendBeacon: beacon } ) );
		const { by } = sent[ sent.length - 1 ], from = sent.length;
		await w.find( '.rh-here-count.name input' ).setValue( false );
		await settled();
		vi.unstubAllGlobals();
		expect( JSON.parse( beacon.mock.calls[ 0 ][ 1 ] ) ).toEqual( { by, cid: null, left: true } );
		expect( sent.slice( from ).length ).toBeGreaterThan( 0 );
		expect( sent.slice( from ).some( ( x ) => x.by === by || x.named ) ).toBe( false );
		await w.find( '.rh-here-count.name input' ).setValue( true );
		await settled();
		account.name = 'SomebodyElse';                                             // at the same browser
		await settled();
		expect( here.shows ).toBe( false );
		expect( sent[ sent.length - 1 ].named ).toBeUndefined();
		// asked by the sign-in, and signed in: shown
		account.name = null;
		await settled();
		here.showName( true );
		account.name = 'SomebodyElse';
		await settled();
		expect( here.shows ).toBe( true );
	} );

	it( 'lists the digs: names who shows it, offers to dig along with each but yours, says how that stands, and is dug along with by being counted', async () => {
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true } );
		const digs = [ { id: 'askyler0', cid: 'QmV', song: 'Victory', n: 3, along: 'askyler0', by: 'Sky Ler', who: [ { name: 'Sky Ler', on: 2 } ] },
			{ id: 'amine000', cid: 'QmA', song: 'August', n: 2, along: 'amine000', who: [ { name: 'Harry', on: 1 } ] }, { id: 'aother00', cid: 'QmA', song: 'August', n: 1, along: 'aother00' } ];
		answer = { listening: 6, going: 3, dig: 'amine000', along: 1, now: [], digs };
		useHereStore().start();
		await settled();
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-with' ).text() ).toBe( '1 person digging along with you' );
		expect( w.findAll( '.rh-here-one' ).map( ( p ) => p.text() ) ).toEqual( [ 'Sky Leron 2 devices', 'Harry' ] );
		expect( w.findAll( '.rh-search-row' ).map( ( r ) => r.find( '.rh-search-kind' ).text() + ': ' + r.findAll( 'button' ).map( ( b ) => b.text() ) ) )
			.toEqual( [ '3 people: Dig along,▶ Play,Graph', 'you + 1: Graph', '1 person: Dig along,▶ Play,Graph' ] );
		await w.find( '.rh-search-act.along' ).trigger( 'click' );
		expect( together.follow ).toHaveBeenCalledWith( { key: 'askyler0', name: 'Sky Ler' } );
		expect( layout.openDock ).toHaveBeenCalled();
		together.along = { key: 'askyler0', name: 'Sky Ler' };
		await settled();
		expect( w.find( '.rh-here-along' ).text() ).toContain( 'Digging along with Sky Ler' );
		expect( w.findAll( '.rh-search-act.along' ) ).toHaveLength( 1 );             // with the one they are along with already, none
		expect( sent[ sent.length - 1 ] ).toMatchObject( { with: 'askyler0' } );
		expect( sent[ sent.length - 1 ].stands ).toBeUndefined();
		await w.find( '.rh-here-along button' ).trigger( 'click' );
		expect( together.part ).toHaveBeenCalledWith();
		together.along = null;
		await settled();
		expect( sent[ sent.length - 1 ] ).toMatchObject( { cid: 'QmA', stands: { now: { cid: 'QmA' } } } );   // on their own again: no box for it
		expect( w.findAll( '.rh-here-count input' ) ).toHaveLength( 1 );
		await w.find( '.rh-here-one a' ).trigger( 'click' );
		expect( pane.open ).toHaveBeenCalledWith( 'User:Sky Ler' );
	} );

	it( 'takes a listener out who would rather not be counted, keeps that, and leaves them the way back in', async () => {
		answer = { listening: 1, going: 1, now: [], dig: 'amine000', digs: [ { id: 'amine000', cid: 'QmA', song: 'August', n: 1, along: 'amine000' } ] };
		Object.assign( player, { song: { title: 'August', _trackCid: 'QmA' }, playing: true } );
		useHereStore().start();
		await settled();
		await w.find( '.rh-here-btn' ).trigger( 'click' );
		await settled();
		expect( w.find( '.rh-here-head' ).text() ).toBe( 'Just you listening, right now' );
		expect( w.find( '.rh-search-act.play' ).exists() ).toBe( false );         // it is on already
		answer = { listening: 0, now: [] };
		await w.find( '.rh-here-count input' ).setValue( false );
		await settled();
		expect( sent[ sent.length - 1 ].cid ).toBeNull();
		await w.find( '.rh-here-btn' ).trigger( 'click' );                        // the list put away: the button is still there
		expect( w.find( '.rh-here-n' ).text() ).toBe( '0' );
		setActivePinia( createPinia() );
		expect( useHereStore().counted ).toBe( false );
		expect( useHereStore().mine ).toBeNull();
	} );
} );
