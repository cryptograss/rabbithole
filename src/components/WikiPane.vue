<script setup>
/*
 * The wiki, in a box we own.
 *
 * The box is a shadow root, so MediaWiki's styles go in with the content
 * and cannot reach the dock. What goes in it is rendered by Vue, through
 * a Teleport into the root: the article's wrappers, the title, the chase
 * and the trail are components (src/components/pane/), and the one piece
 * of injected HTML is the article the wiki parsed for us. Until 14 Nov
 * 2026 the whole pane was a string built in JavaScript, with widgets
 * inserted afterwards by hand and clicks read off data- attributes
 * (Justin: hard to read and to reason about).
 *
 * The root still listens once, for what happens inside the wiki's own
 * HTML, where there is nothing for Vue to bind to: a link to another page
 * stays in the pane and stops the chase; a Listen button hands its track
 * to the player.
 */
import { ref, shallowRef, watch, watchEffect, onMounted, onBeforeUnmount, computed, nextTick } from 'vue';
import { usePaneStore } from '../stores/pane.js';
import { useLayoutStore } from '../stores/layout.js';
import { usePickerStore } from '../stores/picker.js';
import { usePlayerStore } from '../stores/player.js';
import { useWalkStore, drawerDoes, aheadOf, leadLeft } from '../stores/walk.js';
import { useSongStore } from '../stores/song.js';
import { useRatingsStore } from '../stores/ratings.js';
import { useSignInStore } from '../stores/signin.js';
import { useHereStore } from '../stores/here.js';
import { useLookStore } from '../stores/look.js';
import { useTogetherStore } from '../stores/together.js';
import { heardSaid } from '../here.js';
import { isArchiveTrack } from '../wiki/archive.js';
import { rateWord } from '../ratings.js';
import { wikiPath } from '../wiki/urls.js';
import { signInAsked } from '../wiki/signin.js';
import { answerGraph, searchFiles, seekAsked } from '../wiki/search.js';
import { adoptPaneStyles } from '../wiki/pane-styles.js';
import { night } from '../night.js';
import { askOrPlay, listenRequest, openTrack, playWay, queueTrack, trailToHere } from '../wiki/queue.js';
import { linkIn, titleFromHref, leavesTheApp } from '../wiki/pane-links.js';
import { markChased } from '../wiki/pane-ensemble.js';
import { graphSrcFor, isGraphFrame, walkMessage, fxMessage } from '../wiki/graph-frame.js';
import { cardOf } from '../wiki/infobox.js';
import { fxColor } from '../player/glow.js';
import * as wikiApi from '../wiki/api.js';
import PaneArticle from './pane/PaneArticle.vue';
import PaneChaseOffer from './pane/PaneChaseOffer.vue';
import PaneDeliveries from './pane/PaneDeliveries.vue';
import PaneRelease from './pane/PaneRelease.vue';
import PaneChasePill from './pane/PaneChasePill.vue';
import PaneGraph from './pane/PaneGraph.vue';
import PaneNotice from './pane/PaneNotice.vue';
import PaneSearch from './pane/PaneSearch.vue';
import PaneTrail from './pane/PaneTrail.vue';
import { keepTypingIn } from '../typing.js';

const pane = usePaneStore();
const layout = useLayoutStore();
const picker = usePickerStore();
const player = usePlayerStore();
const walk = useWalkStore();
const songs = useSongStore();
const ratings = useRatingsStore();
const here = useHereStore();
const look = useLookStore();
const together = useTogetherStore();
const signin = useSignInStore();
const host = ref( null );
/* Where Vue renders: a div of our own inside the shadow root, made once. */
const inside = ref( null );

const view = computed( () => pane.view );
/*
 * Chasing a picker, shown in one of two places and never both: the pill
 * beside their name in the title while they are being chased, or the one
 * line offering the chase on their page (Justin's points 10 and 13).
 * Neither has anywhere to go on a page that is not an article.
 */
const offer = computed( () => ( view.value.kind === 'article' && picker.offer ? picker.offer : null ) );
const chasing = computed( () => (
	!! offer.value && picker.mode === 'chase' && picker.following === offer.value.name
) );
/*
 * The article, with the chased picker marked in the page's own ensemble
 * (Justin's item 25). Only a chase marks it: a quest hands you a picker
 * for the length of one song and says so with the rabbit on their card,
 * which is not the page saying you are chasing them.
 */
const article = computed( () => (
	picker.mode === 'chase' ? markChased( view.value.text, picker.following ) : view.value.text
) );

/**
 * What a Listen button in the pane asks for.
 *
 * A track that is already playing is nothing to ask about; nor is one
 * clicked while the dock is quiet, which simply plays. Asked for while
 * another song is on, it is a question with three answers, and the
 * dialogue asks it (Justin's item 15, 15 Nov 2026; queue.js askOrPlay).
 */
async function asked( request, el ) {
	const { cid, action } = request;
	if ( action === 'trail' ) {
		await trailToHere( el );
	} else if ( action === 'queue' ) {
		await queueTrack( cid, el );
	} else if ( action === 'open' ) {
		await openTrack( cid );
	} else {
		await askOrPlay( cid, null, request.song );                  // a show's own Listen opens its list there
	}
}

/*
 * The connectome, in the pane rather than in a new tab (Justin's ask, 15
 * Nov 2026). Every graph in the pane is told what the player is doing --
 * the one the pane is showing, and any the wiki's own HTML carries -- so
 * the song playing and the picker being chased are marked wherever they
 * appear. One place says it; one place hears the graphs back.
 */
function graphFrames() {
	const shadow = host.value && host.value.shadowRoot;
	// A release's page draws its graph small, to be looked at (PaneRelease.vue): no frame of the pane's to tell or to hear.
	return shadow ? [ ...shadow.querySelectorAll( 'iframe' ) ].filter( ( frame ) => isGraphFrame( frame ) && ! frame.dataset.preview ) : [];
}

/** Which view each frame has been sent to: a frame is sent somewhere once, and again only when it loads (tellGraphs). */
const sentTo = new WeakMap();

function tellGraphs() {
	// A frame that has not finished loading has no listener yet: it is
	// told again when it has.
	for ( const frame of graphFrames() ) {
		if ( frame.dataset.rhListening !== 'yes' ) {
			frame.dataset.rhListening = 'yes';
			frame.addEventListener( 'load', () => {
				sentTo.delete( frame );
				tellGraphs();
			} );
		}
	}
	const message = walkMessage( {
		hops: walk.hops,
		// what is queued after the song on now, and how much of that song is left in its last seconds: the graph draws
		// the rabbithole's path through the song, behind and ahead (Justin, #connectome, 28 Dec 2026, 00:44Z)
		ahead: aheadOf( player.upNext, walk.markOf, picker.ours ),
		lead: leadLeft( player.time, player.duration ),
		chasing: picker.following || null,
		chaseMode: picker.mode || null,
		now: ( player.song && player.song._trackCid ) || null,
		nowSong: ( player.song && player.song.title ) || null,
		nowNight: ( player.song && player.song._night ) || null,
		// what the listener has said of it: the graph draws the dials under the song's name (stores/ratings.js)
		rate: ratings.forGraph( player.song ),
		playing: player.playing,
		mode: 'full',
		night: night.value,
		at: walk.at,
		steering: layout.traverse === 'off',
	} );
	// Where the pane's graph goes now: traverse mode's song or its soloist (pickipedia:blu/bacon-traverse), or a
	// graph the reader opened from a page. Said once for each place it is sent, and again when the frame has loaded, so
	// an ask made while it loads still lands. Never with the rest of the news: a graph the reader has just moved was
	// told the old place again by the clock's next tick, before its word that it had moved was heard here, and went
	// straight back to the song on now (Justin, #connectome, 29 Dec 2026, 04:03Z: "I can't click the previous or
	// next tracks in the bacon graph").
	const go = view.value.kind === 'graph' && view.value.to ? { rabbithole: 'go', to: view.value.to, fresh: !! view.value.fresh } : null;
	const lights = JSON.parse( JSON.stringify( fxNow.value ) );
	for ( const frame of graphFrames() ) {
		if ( frame.contentWindow ) {
			frame.contentWindow.postMessage( message, window.location.origin );
			frame.contentWindow.postMessage( lights, window.location.origin );      // a frame just arrived learns the lights too
			if ( go && sentTo.get( frame ) !== view.value ) {
				frame.contentWindow.postMessage( go, window.location.origin );
			}
			sentTo.set( frame, view.value );
		}
	}
	tellHeard();                                                       // and who else is listening
}

/*
 * What traverse mode's graph says back (Justin, #connectome, 18 Nov 2026):
 * it holds no such song, so the song's page it is; or the reader moved it,
 * which turns traverse mode off -- unless where they went is the song on
 * now, which turns it back on.
 */
function heardFromTraverse( d ) {
	if ( view.value.kind !== 'graph' ) {
		return;
	}
	if ( d.missing ) {
		if ( view.value.traverse ) {
			pane.markUnheld( view.value.cid );
		}
		return;
	}
	// One graph, however the reader came to it (shell.js): moving it is steering, wherever it was opened from.
	const now = player.song && player.song._trackCid;
	if ( d.cut && d.cut === now ) {
		pane.letGraphBe();
		layout.resumeTraversing();
	} else {
		pane.letGraphBe();
		layout.stopTraversing();
	}
}

/** What the visit's link names has been started, once: a frame loaded again says it again. */
let arrived = false;

/** What a graph in the pane asks of the player: the drawer's own words. */
function onGraphMessage( e ) {
	if ( e.origin !== window.location.origin ) {
		return;
	}
	if ( ! graphFrames().some( ( frame ) => frame.contentWindow === e.source ) ) {
		return;
	}
	if ( e.data && e.data.connectome === true && typeof e.data.at === 'string' ) {
		// Where the pane's own graph is now: the shell's history and address follow it (shell.js).
		const own = paneFrame();
		if ( own && own.contentWindow === e.source && pane.heardGraphAt( e.data ) && ! songs.current && e.data.title ) {
			document.title = String( e.data.title );                 // with nothing playing, the tab is the graph's
		}
		return;
	}
	if ( e.data && e.data.connectome === true && ( e.data.missing || e.data.moved ) ) {
		heardFromTraverse( e.data );
		return;
	}
	// A box on the graph's front page, typed in: answered as the bar's own box is (wiki/search.js answerGraph).
	const sought = seekAsked( e.data );
	if ( sought ) {
		const back = e.source;
		answerGraph( sought ).then( ( word ) => back.postMessage( JSON.parse( JSON.stringify( word ) ), window.location.origin ) )
			.catch( ( err ) => console.warn( 'Could not look that up for the graph:', err ) );
		return;
	}
	// The dials under the song's name in the graph (ratings.js rateWord): a dot pressed there is a dot pressed under
	// Webamp, and the graph says whose dials it has on screen, so the drawer's own are put away meanwhile
	// (RateSong.vue). Heard from the pane's own graph only, not from one a wiki page carries.
	const now = ( player.song && player.song._trackCid ) || null;
	const rated = rateWord( e.data, now );
	if ( rated ) {
		const own = paneFrame();
		if ( own && own.contentWindow === e.source ) {
			if ( rated.dials !== undefined ) {
				ratings.heardDials( rated.dials, now );
			} else if ( rated.retry ) {
				ratings.save();
			} else {
				ratings.tap( player.song, rated.rate.dial, rated.rate.n );
			}
		}
		return;
	}
	// A way to the wiki's sign-in, pressed in a graph (the dials' "sign in", the ⭐'s): the sign-in here, over the
	// pane (SignIn.vue; Justin, #connectome, 27 Dec 2026, 20:22Z). The graph says so where the walk message told it
	// this shell has one (graph-frame.js walkMessage `signin`); one from before that asks for the wiki's sign-in
	// page as a page of the pane, which cannot hold it ("Could not load Special:UserLogin"), and means the same.
	const asks = signInAsked( e.data );
	if ( asks ) {
		signin.open( asks.why );
		return;
	}
	if ( e.data && e.data.connectome === true && e.data.pressed === true ) {
		// The graph was pressed: a song the browser was holding for a press may start (WebampDock.vue).
		if ( player.held ) {
			player.model.pressed();
		}
		return;
	}
	const does = drawerDoes( e.data );
	if ( ! does ) {
		return;
	}
	if ( e.data.auto === true && ( does.play || does.way ) ) {
		// The visit came by a link to one thing to hear, and the graph says what that is (shell.js arrival): played
		// without a question or a menu, and only as the first thing this visit plays.
		if ( ! songs.current && ! arrived ) {
			arrived = true;
			( does.way ? playWay( does.way, { why: does.why || null, menu: false } ) : askOrPlay( does.play, null, does.song, { menu: false } ) )
				.catch( ( err ) => console.warn( 'Could not start what the link names:', err ) );
		}
		return;
	}
	if ( does.look ) {
		look.show( does.look );
	}
	if ( does.digs ) {
		here.listed = true;
	}
	if ( does.play ) {
		if ( does.step !== null && does.step !== undefined ) {
			// A step of the walk, clicked in the graph: back in this
			// rabbithole rather than the start of another (item 40).
			picker.playHop( does.play, does.step );
		} else {
			// Something playing already? Then this is a question, the same
			// one a Listen button in the pane asks (item 36).
			askOrPlay( does.play, does.via, does.song )
				.catch( ( err ) => console.warn( 'Could not play that from the graph:', err ) );
		}
	}
	if ( does.rabbit ) {
		// The rabbit on a picker's card in the graph, pressed: it goes to them, specified; or, the white rabbit
		// pressed, it is automatic again (stores/picker.js).
		if ( does.auto ) {
			picker.toAuto();
		} else {
			// `now`: the play button by their name, which asks first where a song is on (picker.js play)
			( does.now ? picker.play( does.rabbit ) : picker.chase( does.rabbit ) ).catch( ( err ) => console.warn( 'Could not send the rabbit there:', err ) );
		}
	}
	if ( does.way ) {
		// "Play this rabbithole": the songs along the way clicked through the graph (queue.js playWay).
		playWay( does.way, { why: does.why || null, title: does.title || null } ).catch( ( err ) => console.warn( 'Could not play that rabbithole:', err ) );
	}
	if ( does.clear ) {
		// "Start a new one": the rabbithole you are in is closed, and kept; a new one starts by itself at the next song
		// played cold (Justin, 15 Nov 2026). The pane goes with the music again.
		walk.close();
		layout.toTheTrack();
	}
	if ( does.page ) {
		if ( ! songs.current ) {
			// Nothing stands to keep playing: the wiki itself, as the graph's page always went.
			window.location.assign( wikiPath( does.page ) );
			return;
		}
		layout.stopTraversing();
		pane.open( does.page );
	}
}

/** The pane's own graph frame (shell.js): one, kept behind whatever else the pane shows. */
function paneFrame() {
	const shadow = host.value && host.value.shadowRoot;
	return shadow ? shadow.querySelector( 'iframe.pane-graph' ) : null;
}

// Back or Forward came to a step of the graph's: the frame is sent there.
watch( () => pane.stepWord, ( word ) => {
	const own = paneFrame();
	if ( word && own && own.contentWindow ) {
		own.contentWindow.postMessage( Object.assign( {}, word ), window.location.origin );
	}
} );

async function onClick( e ) {
	const link = linkIn( e.composedPath() );
	if ( ! link ) {
		return;
	}
	const { el: a, href } = link;
	if ( link.newTab ) {
		// Asked for a new tab, by the pane's own title above all: the
		// browser does that itself, and the song plays on here.
		return;
	}
	const request = listenRequest( href );
	if ( request ) {
		e.preventDefault();
		await asked( request, a );
		return;
	}
	const title = titleFromHref( href );
	if ( title ) {
		e.preventDefault();
		// Back to the song on now is back on, as traverse mode was; anywhere else, off (Justin, 18 Nov 2026).
		if ( pane.isSongPage( title, player.song ) ) {
			layout.resumeTraversing();
		} else {
			layout.stopTraversing();
		}
		pane.open( title );
		return;
	}
	const graph = graphSrcFor( href );
	if ( graph ) {
		// A bacon graph on a page, pressed (the card on a picker's page, a line of it, a link to /bacon): the
		// pane goes to Rabbithole's own graph, the one frame, as if the reader had got there inside it -- no
		// new tab, nothing laid over the player, and traverse mode not turned on (Justin, #ramp, 11 Dec 2026,
		// 21:57Z; layout.steerToGraphs). The frame is told the lights with everything else (tellGraphs), so a
		// picker there in a spotlight, a flourish or a solo shows it.
		e.preventDefault();
		layout.steerToGraphs();
		pane.openGraph( graph );
		return;
	}
	if ( leavesTheApp( href ) ) {
		// An edit form, a history page, a Special page, the big
		// connectome graph: the wiki's own pages, which the pane cannot
		// hold (injected HTML runs no scripts). They open in a new tab,
		// so the song and an open timeline editor stay where they are
		// (Skyler, 6 Nov 2026).
		e.preventDefault();
		window.open( new URL( href, window.location.origin ).href, '_blank', 'noopener' );
	}
}

function onSearch( text ) {
	layout.stopTraversing();
	pane.search( text );
}

function onChase( name ) {
	picker.chase( name );
}

onMounted( () => {
	const shadow = host.value.shadowRoot || host.value.attachShadow( { mode: 'open' } );
	adoptPaneStyles( shadow );
	const root = document.createElement( 'div' );
	root.className = 'pane-root';
	shadow.append( root );
	shadow.addEventListener( 'click', onClick );
	// A key typed into a field in the pane is that field's: Webamp's keys and the editor's never hear it (typing.js).
	keepTypingIn( shadow );
	window.addEventListener( 'message', onGraphMessage );
	inside.value = root;
} );

onBeforeUnmount( () => window.removeEventListener( 'message', onGraphMessage ) );

/*
 * The ensemble list's lights, said to the graphs (graph-frame.js fxMessage):
 * a flourish, a solo, the band's flash show on whoever of the band is in
 * sight there, as they show on the list (Justin, #connectome, 20 Nov 2026).
 * The graph knows a picker by their page's own name, so each card's name is
 * asked of the wiki once (a chart's "Justin Holmes" is "Justin Myles
 * Holmes"); until it answers, the chart's name is tried as it is.
 */
const fxTitles = ref( {} );
watch( () => player.cards.map( ( c ) => c.name ).join( '|' ), () => {
	for ( const c of player.cards ) {
		if ( c.name && ! ( c.name in fxTitles.value ) ) {
			fxTitles.value = { ...fxTitles.value, [ c.name ]: null };
			cardOf( c.name, wikiApi.parsePage ).then( ( { title } ) => {
				fxTitles.value = { ...fxTitles.value, [ c.name ]: title || null };
			} );
		}
	}
}, { immediate: true } );
const fxNow = computed( () => fxMessage( { cards: player.cards, effects: player.effects, playing: player.playing,
	track: player.song && player.song._trackCid, titles: fxTitles.value, color: fxColor } ) );
function tellFx() {
	for ( const frame of graphFrames() ) {
		if ( frame.contentWindow ) {
			frame.contentWindow.postMessage( JSON.parse( JSON.stringify( fxNow.value ) ), window.location.origin );
		}
	}
}
// Only when what is said changes: the player's clock ticks many times a second, the lights change a few times a song.
watch( () => JSON.stringify( fxNow.value ), () => nextTick( tellFx ) );

/*
 * Who else is hearing what, said to the graphs, which send them round the song, or up and down the line that has it
 * (here.js heardSaid; Justin, #connectome, 29 Dec 2026, 03:59Z). A song of a tape is named by our own files, which are
 * read the first time somebody else is on one with a graph in sight.
 */
const heardFiles = shallowRef( null );
const heardNow = computed( () => heardSaid( here.said, !! here.mine, heardFiles.value || {}, together.along && together.along.key ) );
function tellHeard() {
	for ( const frame of graphFrames() ) {
		if ( frame.contentWindow ) {
			frame.contentWindow.postMessage( JSON.parse( JSON.stringify( heardNow.value ) ), window.location.origin );
		}
	}
	if ( ! heardFiles.value && graphFrames().length && heardNow.value.now.some( ( r ) => isArchiveTrack( r.cid ) ) ) {
		heardFiles.value = {};
		searchFiles().then( ( files ) => {
			heardFiles.value = files;
		} ).catch( () => {
			heardFiles.value = null;
		} );
	}
}
watch( () => JSON.stringify( heardNow.value ), () => nextTick( tellHeard ) );

// A graph hears the player when it arrives, and whenever any of it changes. Traverse mode going off or coming
// on is one of those: it is what says whether the reader steers. Without it a picker pressed in the song's own
// graph, come to by /bacon, turned traverse mode off and the frame was never told (nothing else had changed), so
// the way come stayed hidden there and showed for the same graph opened from a page (blu, 11 Dec 2026).
// Told only when something of it changed: the player's clock is read here (the song's last seconds), and a deep watch
// of what was read with it told every graph the whole walk again at each tick of that clock, several times a second.
const news = computed( () => JSON.stringify( [ walk.hops, picker.following, picker.mode,
		player.song && player.song._trackCid, player.playing, night.value, walk.at, layout.traverse,
		// the queue, and the song's last seconds by the second: the path ahead on the graph
		aheadOf( player.upNext, walk.markOf, picker.ours ), Math.ceil( leadLeft( player.time, player.duration ) ?? -1 ),
		// and what the listener has said of the song on now: the graph's dials are drawn from it
		ratings.forGraph( player.song ) ] ) );
watch(
	() => [ view.value, news.value ],
	() => nextTick( tellGraphs ),
	{ immediate: true }
);

// Night reaches the pane by a class of its own: the one on <html> stops at
// the shadow root. On the host it darkens the paper (pane-night.css); on the
// root it is what the wiki's night sheet looks for above an article.
watchEffect( () => {
	if ( host.value ) {
		host.value.classList.toggle( 'pp-night', night.value );
	}
	if ( inside.value ) {
		inside.value.classList.toggle( 'pp-night', night.value );
	}
} );

// A new page starts at the top of it, as turning a page does.
watch( () => view.value, () => {
	if ( host.value ) {
		host.value.scrollTop = 0;
	}
} );

watch( () => pane.shown, ( title ) => picker.look( title ), { immediate: true } );
</script>

<template>
	<div
		id="pickipedia-frame"
		ref="host"
		class="pickipedia-frame"
		:class="{ 'pane-holds-graph': view.kind === 'graph' }"
	></div>
	<Teleport v-if="inside" :to="inside">
		<!-- The graph's frame, one for as long as the app is open: behind an
		     article it waits as it was, so coming back to it is coming back
		     to the same drawing (shell.js). A new src is a new frame, so
		     loading one adds nothing to the browser's history. -->
		<PaneGraph
			v-if="pane.graphSrc"
			:away="view.kind !== 'graph'"
			:key="pane.graphSrc"
			:src="pane.graphSrc"
		/>
		<PaneSearch
			v-if="view.kind === 'search'"
			:text="view.text"
			:hits="view.hits"
			@search="onSearch"
		/>
		<PaneDeliveries v-else-if="view.kind === 'deliveries'" />
		<PaneRelease v-else-if="view.kind === 'release'" :cid="view.cid" />
		<PaneNotice
			v-else-if="view.kind === 'loading' || view.kind === 'failed' || view.kind === 'nopage'"
			:kind="view.kind"
			:title="view.title"
		/>
		<PaneArticle
			v-else-if="view.kind === 'article'"
			:title="view.title"
			:text="article"
			:displaytitle="view.displaytitle"
		>
			<!-- Beside their name, and never both: the pill while they are
			     being chased, the offer while they are not (Justin's items
			     13 and 23). -->
			<template #title>
				<PaneChasePill v-if="chasing" :name="offer.name" @stop="picker.stop()" />
				<PaneChaseOffer v-else-if="offer && offer.next" :name="offer.name" @chase="onChase" />
			</template>
			<PaneTrail v-if="pane.trail" :trail="pane.trail" />
		</PaneArticle>
	</Teleport>
</template>
