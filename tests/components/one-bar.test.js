// @vitest-environment happy-dom
/**
 * One bar, and a grip on the drawer (Justin, #connectome, 21 Nov 2026,
 * 01:56Z): the graph's FAQ and the way to PickiPedia are in Rabbithole's bar
 * ("Let's get all that stuff on one unified top bar"; the link button was
 * too, until it went to the graph's QR code, 15 Dec 2026), the album's
 * name, cover and dropdown are out of it, the chip says BETA 3, and
 * the drawer folds by a grip on its own edge, not by an arrow at the bar's
 * far end ("Give it a nice grip in the middle of the drawer").
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import { nextTick } from 'vue';

vi.mock( '../../src/player/webamp-global.js', () => ( { default: () => class {} } ) );

import { usePlayerStore } from '../../src/stores/player.js';
import { usePaneStore } from '../../src/stores/pane.js';
import { useLayoutStore } from '../../src/stores/layout.js';
import { barMessage } from '../../src/wiki/graph-frame.js';
import RabbitholeHeader from '../../src/components/RabbitholeHeader.vue';
import ChefArt from '../../src/components/ChefArt.vue';
import DrawerGrip from '../../src/components/DrawerGrip.vue';
import DrawerBrand from '../../src/components/DrawerBrand.vue';
import PaneGraph from '../../src/components/pane/PaneGraph.vue';

describe( 'the one bar', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 0, name: '203.0.113.9', anon: '' } } } ) } ) );
	} );

	it( 'names the Oracle, a way back to /bacon, and has no fold arrow, record, cover or selector', () => {
		// Justin, #connectome, 21 Nov 2026, 23:27Z: the bar's corner is the Oracle's now; BETA 2 went to the drawer.
		// And 4 Dec 2026, 06:30Z: "Let's put a 'beta 2' badge after instances of 'The Oracle of Bluegrass Bacon'."
		usePlayerStore().create( { title: 'August', audioFile: 'august.ogg', _trackCid: 'Qa' } );
		const w = mount( RabbitholeHeader );
		expect( w.find( '.rh-oracle h1' ).text() ).toBe( 'The Oracle of Bluegrass Bacon' );
		expect( w.find( '.rh-oracle' ).attributes( 'href' ) ).toBe( '/bacon/' );
		// Justin, #rabbithole, 15 Dec 2026, 20:07Z: "Tick both beta badges to beta 3."
		expect( w.find( '.rh-brand .alpha' ).text() ).toBe( 'BETA 3' );
		expect( w.find( '.rh-oracle .alpha' ).exists() ).toBe( false );                      // after the name, not part of the link
		expect( mount( DrawerBrand ).find( '.alpha' ).text() ).toBe( 'BETA 3' );
		// The song's line is gone from the bar too (Justin, 22 Nov 2026, 00:55Z): Webamp's own title says which
		// song it is, and is the way back to it (WebampDock.vue).
		for ( const gone of [ '.minimize-btn', '#song-info-header', '#song-title-display', '#up-next', '#recording-metadata',
			'#record-line', '#album-row', '#album-art', 'select' ] ) {
			expect( w.find( gone ).exists(), gone ).toBe( false );
		}
	} );

	it( 'has the traverse rocker at its near end, the Oracle\'s name in the middle, and the rest at the far end', () => {
		// Justin, #connectome, 6 Dec 2026, 04:34Z: "let's move "The Oracle of Bluegrass Bacon" to the center, and
		// the traverse rocker all the way to the left." The bar is a grid of three columns, filled in this order.
		const zones = mount( RabbitholeHeader ).find( '#rabbithole-header' ).element.children;
		expect( [ ...zones ].map( ( z ) => z.className ) ).toEqual( [ 'rh-bar-rocker', 'rh-brand', 'rh-bar-end' ] );
		expect( zones[ 0 ].querySelector( '.traverse-rocker, .auto-switch' ) ).not.toBeNull();
		expect( zones[ 1 ].querySelector( '.rh-oracle h1' ) ).not.toBeNull();
	} );

	it( 'has three ways home at its far end, always: delivery-kid\'s chef, Kevin Bacon\'s face, PickiPedia\'s mark', async () => {
		// Justin, #rabbithole, 15 Dec 2026, 19:34Z: "at all times in this rabbithole state, we want three home
		// buttons ... the pickipedia button ... to the left of that, a button to go back to the front page of the
		// oracle - this will be Kevin's face; to the left of that, a button to get to the front page of DK (this
		// will be the chef ascii art)".
		const pane = usePaneStore();
		const w = mount( RabbitholeHeader );
		const homes = () => w.findAll( '.rh-bar-end .rh-homes > a' ).map( ( a ) => a.attributes( 'id' ) );
		expect( homes() ).toEqual( [ 'rh-bar-deliveries', 'rh-bar-oracle', 'rh-bar-home' ] );
		expect( w.find( '.rh-bar-end' ).element.lastElementChild.className ).toBe( 'rh-homes' );     // the bar's very end
		// The chef is delivery-kid's ASCII art, drawn small to a picture the stylesheet colours through a mask.
		expect( w.find( '#rh-bar-deliveries .rh-chef' ).attributes( 'style' ) ).toMatch( /mask-image: url\([^)]*chef[^)]*\)/ );
		// And the art itself, in its own characters, is beside the deliveries' name: its 42 lines, the hat's first.
		const art = mount( ChefArt ).findAll( 'svg.chef-art text' );
		expect( art.length ).toBe( 42 );
		expect( art[ 0 ].element.textContent ).toBe( '.                          .       .  :=@%%@*.           .' );
		expect( w.find( '#rh-bar-oracle img' ).attributes( 'src' ) ).toMatch( /kevin-bacon/ );
		expect( w.find( '#rh-bar-home' ).text() ).toBe( 'PickiPedia' );
		// Each is a link to that front page, so a ctrl-click or a middle click opens it in a tab of its own.
		expect( w.find( '#rh-bar-deliveries' ).attributes( 'href' ) ).toMatch( /^\/delivery-kid(\?|$)/ );
		expect( w.find( '#rh-bar-oracle' ).attributes( 'href' ) ).toBe( '/bacon/' );
		expect( w.find( '#rh-bar-home' ).attributes( 'href' ) ).toBe( '/wiki/Main_Page' );
		// And they are there whatever the pane shows: a graph, a wiki page, the deliveries, a video's own page.
		for ( const view of [ { kind: 'graph', src: '/bacon', to: null }, { kind: 'article', title: 'August', text: '' },
			{ kind: 'deliveries' }, { kind: 'release', cid: 'bafyvideo' } ] ) {
			pane.view = view;
			await nextTick();
			expect( homes(), view.kind ).toEqual( [ 'rh-bar-deliveries', 'rh-bar-oracle', 'rh-bar-home' ] );
		}
	} );

	it( 'takes the pane to each front page on a plain press, and leaves the music alone', async () => {
		// The same message: "If you click the pickipedia button, can the content keep playing?" It opened a tab of
		// its own; now it opens the wiki's front page in the pane, as any wiki page a reader opens.
		const pane = usePaneStore();
		const layout = useLayoutStore();
		const player = usePlayerStore();
		const w = mount( RabbitholeHeader );
		const open = vi.spyOn( pane, 'open' ).mockResolvedValue();
		const openDeliveries = vi.spyOn( pane, 'openDeliveries' ).mockImplementation( () => {} );
		const openGraph = vi.spyOn( pane, 'openGraph' ).mockImplementation( () => {} );
		const pause = vi.spyOn( player, 'togglePlay' );
		expect( w.find( '#rh-bar-home' ).attributes( 'target' ) ).toBeUndefined();

		layout.setTraverse( 'bacon' );
		await w.find( '#rh-bar-home' ).trigger( 'click', { button: 0 } );
		expect( open ).toHaveBeenCalledWith( 'Main Page' );
		expect( layout.traverse ).toBe( 'off' );             // a step of the reader's: the pane stays where they put it
		expect( layout.resume ).toBe( 'bacon' );             // and the next song takes it back

		await w.find( '#rh-bar-deliveries' ).trigger( 'click', { button: 0 } );
		expect( openDeliveries ).toHaveBeenCalledTimes( 1 );

		await w.find( '#rh-bar-oracle' ).trigger( 'click', { button: 0 } );
		expect( openGraph ).toHaveBeenCalledWith( '/bacon', {}, { step: true, reload: true } );
		expect( pause ).not.toHaveBeenCalled();

		// A press that asks for a tab of its own is the browser's: nothing here moves.
		for ( const id of [ '#rh-bar-home', '#rh-bar-deliveries', '#rh-bar-oracle' ] ) {
			await w.find( id ).trigger( 'click', { button: 0, ctrlKey: true } );
			await w.find( id ).trigger( 'click', { button: 1 } );
		}
		expect( open ).toHaveBeenCalledTimes( 1 );
		expect( openDeliveries ).toHaveBeenCalledTimes( 1 );
		expect( openGraph ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'has the graph\'s FAQ only while the graph is in front, just after the badge, and no link button', async () => {
		// Justin, #rabbithole, 15 Dec 2026, 20:07Z: "Move the link to the QR code area ... Move the FAQ so that it's
		// just to the right of the beta badge."
		const pane = usePaneStore();
		const w = mount( RabbitholeHeader );
		expect( w.find( '#rh-bar-faq' ).exists() ).toBe( false );
		pane.graphSrc = '/bacon?host=rabbithole&shell=1&bar=1';
		pane.view = { kind: 'graph', src: pane.graphSrc, to: null };
		await nextTick();
		expect( w.find( '#rh-bar-faq' ).exists() ).toBe( true );
		expect( w.find( '.rh-brand .alpha + #rh-bar-faq' ).exists() ).toBe( true );
		expect( w.find( '#rh-bar-share' ).exists() ).toBe( false );                          // the graph's own, beside its QR code
		pane.view = { kind: 'article', title: 'Cory Walker' };
		await nextTick();
		expect( w.find( '#rh-bar-faq' ).exists() ).toBe( false );
	} );

	it( 'ends with who is signed in, or the way to: after the three ways home', async () => {
		// The same message: "Move "login" all the way to the right."
		const w = mount( RabbitholeHeader );
		await vi.waitFor( () => expect( w.find( '.rh-account.signed-out' ).exists() ).toBe( true ) );
		expect( w.find( '.rh-bar-end > :last-child' ).classes() ).toContain( 'rh-account' );
		expect( w.find( '.rh-homes + .rh-account' ).exists() ).toBe( true );
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 5, name: 'JMyles' } } } ) } ) );
		const signed = mount( RabbitholeHeader );
		await vi.waitFor( () => expect( signed.find( '.rh-account-name' ).exists() ).toBe( true ) );
		expect( signed.find( '.rh-bar-end > :last-child' ).text() ).toBe( 'JMyles' );
	} );

	it( 'asks the graph by the layout store, each press a new ask', async () => {
		const pane = usePaneStore(), layout = useLayoutStore();
		pane.graphSrc = '/bacon?host=rabbithole&shell=1&bar=1';
		pane.view = { kind: 'graph', src: pane.graphSrc, to: null };
		const w = mount( RabbitholeHeader );
		await w.find( '#rh-bar-faq' ).trigger( 'click' );
		expect( layout.barAsk ).toEqual( { act: 'faq', n: 1 } );
		await w.find( '#rh-bar-faq' ).trigger( 'click' );
		expect( layout.barAsk ).toEqual( { act: 'faq', n: 2 } );
	} );
} );

describe( 'barMessage', () => {
	it( 'is the word both sides agreed, and nothing for an ask it does not know', () => {
		expect( barMessage( 'faq' ) ).toEqual( { rabbithole: 'bar', act: 'faq' } );
		expect( barMessage( 'share' ) ).toBe( null );                                        // the link is the graph's own button now
		expect( barMessage( 'fold' ) ).toBe( null );
		expect( barMessage() ).toBe( null );
	} );
} );

describe( 'the graph\'s frame hears the bar', () => {
	beforeEach( () => setActivePinia( createPinia() ) );
	const framed = ( props ) => {
		const w = mount( PaneGraph, { props: Object.assign( { src: '/bacon?host=rabbithole&shell=1&bar=1' }, props ) } );
		const said = [];
		Object.defineProperty( w.find( 'iframe' ).element, 'contentWindow', { value: { postMessage: ( m, origin ) => said.push( [ m, origin ] ) } } );
		return { w, said };
	};

	it( 'says each ask to the frame, to this origin only', async () => {
		const layout = useLayoutStore();
		const { said } = framed();
		layout.askBar( 'faq' );
		await nextTick();
		layout.askBar( 'faq' );
		await nextTick();
		expect( said ).toEqual( [ [ { rabbithole: 'bar', act: 'faq' }, window.location.origin ], [ { rabbithole: 'bar', act: 'faq' }, window.location.origin ] ] );
	} );
	it( 'says nothing to a frame that is behind an article', async () => {
		const layout = useLayoutStore();
		const { said } = framed( { away: true } );
		layout.askBar( 'faq' );
		await nextTick();
		expect( said ).toEqual( [] );
	} );
} );

describe( 'the drawer\'s grip', () => {
	beforeEach( () => setActivePinia( createPinia() ) );

	it( 'folds the drawer and opens it, and says which it will do', async () => {
		const layout = useLayoutStore();
		const w = mount( DrawerGrip );
		const grip = w.find( 'button#drawer-grip' );
		expect( grip.attributes( 'aria-expanded' ) ).toBe( 'true' );
		expect( grip.attributes( 'aria-label' ) ).toBe( 'Fold the player away' );
		await grip.trigger( 'click' );
		expect( layout.isBar ? layout.collapsed : layout.minimized ).toBe( true );
		expect( grip.attributes( 'aria-expanded' ) ).toBe( 'false' );
		expect( grip.attributes( 'aria-label' ) ).toBe( 'Open the player' );
		await grip.trigger( 'click' );
		expect( layout.isBar ? layout.collapsed : layout.minimized ).toBe( false );
	} );
} );

describe( 'the rocker in the bar', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 0, name: '203.0.113.9', anon: '' } } } ) } ) );
	} );

	it( 'has its three positions and no word before them, and still says what it is', () => {
		// Justin, #connectome, 4 Dec 2026, 06:30Z: "The word 'traverse' is taking up a lot of horiztonal space."
		const rocker = mount( RabbitholeHeader ).find( '.traverse-rocker' );
		expect( rocker.find( '.traverse-caption' ).exists() ).toBe( false );
		expect( rocker.findAll( '.traverse-pos' ).map( ( p ) => p.text() ) ).toEqual( [ 'bacon graphs', 'off', 'pickipedia pages' ] );
		expect( rocker.text() ).not.toMatch( /traverse/i );
		expect( rocker.attributes( 'aria-label' ) ).toBe( 'Traverse mode' );
		expect( rocker.attributes( 'title' ) ).toMatch( /^Traverse mode/ );
	} );

	it( 'keeps each position\'s last word apart from the one before, with a picture, so a short bar can show less', () => {
		// Justin, #ramp, 11 Dec 2026, 19:13Z: on a phone "graphs / off / pages"; "maybe we just go all the way down
		// to three icons if we are really running out of room". Which shows is the stylesheet's (npm run check:bar).
		const places = mount( RabbitholeHeader ).findAll( '.traverse-pos' );
		expect( places.map( ( p ) => ( p.find( '.traverse-lead' ).exists() ? p.find( '.traverse-lead' ).text() : null ) ) )
			.toEqual( [ 'bacon', null, 'pickipedia' ] );
		expect( places.map( ( p ) => p.find( '.traverse-icon' ).element.tagName.toLowerCase() ) ).toEqual( [ 'img', 'svg', 'svg' ] );
		// A screen reader hears the whole name whatever is shown: the words and pictures are the eye's.
		expect( places.map( ( p ) => p.find( 'input' ).attributes( 'aria-label' ) ) ).toEqual( [ 'bacon graphs', 'off', 'pickipedia pages' ] );
		expect( places.every( ( p ) => p.find( '.traverse-words' ).attributes( 'aria-hidden' ) === 'true' ) ).toBe( true );
		expect( places.every( ( p ) => p.find( '.traverse-icon' ).attributes( 'aria-hidden' ) === 'true' ) ).toBe( true );
	} );
} );

describe( 'the rocker\'s pictures', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 0, name: '203.0.113.9', anon: '' } } } ) } ) );
	} );

	it( 'has Kevin Bacon\'s face for bacon graphs, a photograph and never the food', () => {
		// Justin, #ramp, 11 Dec 2026, 19:21Z: "it's important to never use the food bacon anywhere ... this word
		// bacon really only means Kevin Bacon. I mean, that's what makes it funny."
		const face = mount( RabbitholeHeader ).find( '.traverse-bacon .traverse-icon' );
		expect( face.classes() ).toContain( 'traverse-face' );
		expect( face.attributes( 'src' ) ).toMatch( /kevin-bacon/ );
	} );

	it( 'shows the picture just pressed, large, and takes it away when its fade has run', async () => {
		// The same memo: "when you press it, it briefly you get a larger semi-opaque version, so you can tell what
		// you just clicked".
		const w = mount( RabbitholeHeader );
		expect( w.find( '.traverse-pressed' ).exists() ).toBe( false );
		await w.find( '.traverse-bacon input' ).trigger( 'click' );
		expect( w.find( '.traverse-pressed.traverse-pressed-bacon img' ).attributes( 'src' ) ).toMatch( /kevin-bacon/ );
		// A press on another takes its place; there is never more than one.
		await w.find( '.traverse-off input' ).trigger( 'click' );
		expect( w.findAll( '.traverse-pressed' ).length ).toBe( 1 );
		expect( w.find( '.traverse-pressed' ).classes() ).toContain( 'traverse-pressed-off' );
		await w.find( '.traverse-pressed' ).trigger( 'animationend' );
		expect( w.find( '.traverse-pressed' ).exists() ).toBe( false );
	} );

	it( 'shows the face as bacon graphs come on, by a press or by themselves, at any width', async () => {
		// Justin, #rabbithole, 15 Dec 2026, 19:14Z: "Let's have it appear any time you go into bacon graph mode,
		// regardless of whether it was manual or automatic, and regardless of zoom". The stylesheet shows
		// .traverse-arrived at every width; the other pictures only where the rocker is pictures.
		const w = mount( RabbitholeHeader );
		const layout = useLayoutStore();
		// Already on as the page opens: nothing came on.
		expect( layout.traverse ).toBe( 'bacon' );
		expect( w.find( '.traverse-pressed' ).exists() ).toBe( false );

		// Automatic: the reader went somewhere, and the next song takes the pane back.
		layout.stopTraversing();
		await nextTick();
		expect( w.find( '.traverse-pressed' ).exists() ).toBe( false );
		layout.startTraversing();
		await nextTick();
		expect( w.find( '.traverse-pressed.traverse-arrived img' ).attributes( 'src' ) ).toMatch( /kevin-bacon/ );
		await w.find( '.traverse-pressed' ).trigger( 'animationend' );

		// Webamp's title, pressed, from pages.
		layout.setTraverse( 'pages' );
		await nextTick();
		expect( w.find( '.traverse-pressed' ).exists() ).toBe( false );
		layout.toTheTrack();
		await nextTick();
		expect( w.find( '.traverse-pressed' ).classes() ).toContain( 'traverse-arrived' );
		await w.find( '.traverse-pressed' ).trigger( 'animationend' );

		// Manual: a press on the rocker, which is a click and then a change. One face, the one that arrives.
		layout.setTraverse( 'off' );
		await nextTick();
		const bacon = w.find( '.traverse-bacon input' );
		await bacon.trigger( 'click' );
		expect( w.find( '.traverse-pressed' ).exists() ).toBe( false );
		await bacon.trigger( 'change' );
		expect( w.findAll( '.traverse-pressed' ).length ).toBe( 1 );
		expect( w.find( '.traverse-pressed' ).classes() ).toEqual( expect.arrayContaining( [ 'traverse-pressed-bacon', 'traverse-arrived' ] ) );
	} );

	it( 'keeps the other two pictures, and a press on the face already on, to where the rocker is pictures', async () => {
		const w = mount( RabbitholeHeader );
		await w.find( '.traverse-bacon input' ).trigger( 'click' );
		expect( w.find( '.traverse-pressed' ).classes() ).not.toContain( 'traverse-arrived' );
		for ( const mode of [ 'off', 'pages' ] ) {
			const input = w.find( '.traverse-' + mode + ' input' );
			await input.trigger( 'click' );
			await input.trigger( 'change' );
			expect( w.find( '.traverse-pressed' ).classes() ).toContain( 'traverse-pressed-' + mode );
			expect( w.find( '.traverse-pressed' ).classes() ).not.toContain( 'traverse-arrived' );
		}
	} );
} );

describe( 'the Oracle\'s name where the bar is short', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
	} );

	it( 'is four pieces, so it can lose them from the left, and still reads whole', () => {
		// Justin, #ramp, 11 Dec 2026, 19:13Z: "the first one to remove is "the," ... The next would be to remove
		// "Oracle of," ... and then ... if there's only room for one word, we go with Bacon".
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 0, name: '203.0.113.9', anon: '' } } } ) } ) );
		const h1 = mount( RabbitholeHeader ).find( '.rh-oracle h1' );
		expect( h1.findAll( 'span' ).map( ( piece ) => piece.text() ) ).toEqual( [ 'The', 'Oracle of', 'Bluegrass', 'Bacon' ] );
		expect( h1.element.textContent ).toBe( 'The Oracle of Bluegrass Bacon' );
	} );

	it( 'has the name of whoever is signed in where it can be cut short with an ellipsis', async () => {
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 5, name: 'Skyler Golden Of Nashville' } } } ) } ) );
		const w = mount( RabbitholeHeader );
		await vi.waitFor( () => expect( w.find( '.rh-account-name' ).exists() ).toBe( true ) );
		expect( w.find( '.rh-account-name' ).text() ).toBe( 'Skyler Golden Of Nashville' );
		expect( w.find( '.rh-account' ).text() ).toBe( 'Skyler Golden Of Nashville' );
	} );
} );

describe( 'the Oracle in the bar', () => {
	beforeEach( () => {
		setActivePinia( createPinia() );
		globalThis.fetch = vi.fn( async () => ( { ok: true, json: async () => ( { query: { userinfo: { id: 0, name: '203.0.113.9', anon: '' } } } ) } ) );
	} );

	it( 'opens the front of /bacon in the pane on a plain click, and lets a ctrl-click open a tab', async () => {
		const pane = usePaneStore(), layout = useLayoutStore();
		const opened = vi.spyOn( pane, 'openGraph' ).mockImplementation( () => {} );
		layout.setTraverse( 'bacon' );
		const w = mount( RabbitholeHeader );
		await w.find( '.rh-oracle' ).trigger( 'click', { button: 0 } );
		// Loaded afresh, so the front is the front whatever the frame has been shown since (Justin, 22 Nov 2026,
		// 00:55Z: "it needs to always return you to the beginning of /bacon/").
		expect( opened ).toHaveBeenCalledWith( '/bacon', {}, { step: true, reload: true } );
		expect( layout.traverse ).toBe( 'off' );                            // the reader's step: traverse lets go
		opened.mockClear();
		await w.find( '.rh-oracle' ).trigger( 'click', { button: 0, ctrlKey: true } );
		expect( opened ).not.toHaveBeenCalled();
	} );

	it( 'folds the drawer away, and leaves the music playing', async () => {
		const layout = useLayoutStore(), player = usePlayerStore();
		vi.spyOn( usePaneStore(), 'openGraph' ).mockImplementation( () => {} );
		player.create( { title: 'August', audioFile: 'august.ogg', _trackCid: 'Qa' } );
		const w = mount( RabbitholeHeader );
		await w.find( '.rh-oracle' ).trigger( 'click', { button: 0 } );
		expect( layout.isBar ? layout.collapsed : layout.minimized ).toBe( true );
		expect( player.song ).toBeTruthy();                                 // "Don't stop playing, just collapse"
	} );
} );
