<script setup>
/*
 * The shell: a dock (sidebar or bottom bar), the wiki pane beside it, and
 * the timeline editor when it is open. Every piece reads the stores and
 * writes them; nothing here reaches into anything else's DOM.
 *
 * The stylesheet keys the two layouts off classes on <body>
 * (`bottom-bar`, `bar-collapsed`) and on `.layout` (`minimized`,
 * `with-editor`), as it always has; this is the one place they are set.
 */
import { computed, watch, watchEffect, onMounted, onBeforeUnmount } from 'vue';

import { INITIAL_PARAMS, cameToListen } from './initial-params.js';
import { traverseTo, comesBackToTheMusic, musicKind, aSongStarts, videoGraph, tapeGraph } from './traverse.js';
import { GRAPH_START, FEED_DOOR, QUIET_START, startAt, startsOnSong, isSongsOwnGraph, arrivesPlaying, startsFolded } from './shell.js';
import { useLayoutStore } from './stores/layout.js';
import { useSongStore } from './stores/song.js';
import { usePaneStore } from './stores/pane.js';
import { usePlayerStore } from './stores/player.js';
import { usePickerStore } from './stores/picker.js';
import { useTogetherStore } from './stores/together.js';
import { useHereStore } from './stores/here.js';
import { useFreshStore } from './stores/fresh.js';
import { useLookStore } from './stores/look.js';
import { useDeliveriesStore } from './stores/deliveries.js';
import { SHELVES } from './deliveries/catalog.js';
import * as wiki from './wiki/api.js';

import RabbitholeHeader from './components/RabbitholeHeader.vue';
import MiniPlayer from './components/MiniPlayer.vue';
import TimelineView from './components/TimelineView.vue';
import WebampDock from './components/WebampDock.vue';
import Ensemble from './components/Ensemble.vue';
import SongParts from './components/SongParts.vue';
import LayoutSwitch from './components/LayoutSwitch.vue';
import DrawerStart from './components/DrawerStart.vue';
import DrawerGrip from './components/DrawerGrip.vue';
import DrawerBrand from './components/DrawerBrand.vue';
import WalkTrail from './components/WalkTrail.vue';
import RateSong from './components/RateSong.vue';
import ReachSwitch from './components/ReachSwitch.vue';
import WikiPane from './components/WikiPane.vue';
import EditorPanel from './components/EditorPanel.vue';
import ListenChoice from './components/ListenChoice.vue';
import DigView from './components/DigView.vue';
import DigTalk from './components/DigTalk.vue';
import ShowMenu from './components/ShowMenu.vue';
import SignIn from './components/SignIn.vue';
import VideoStage from './components/VideoStage.vue';
import { reportPlays } from './player/play-report.js';
import { animates } from './player/timeline.js';

const layout = useLayoutStore();
const songs = useSongStore();
// A shared rabbithole: made here, so a listener come by its link is in the room before anything plays (stores/together.js).
useTogetherStore();
// Who else is listening, and to what; and this listener's song said to them (stores/here.js).
useHereStore().start();
// Whether this page is the newest Rabbithole, or one the browser had kept (stores/fresh.js).
useFreshStore().start();
// One of their rabbitholes, looked at (stores/look.js).
const look = useLookStore();
const pane = usePaneStore();
const player = usePlayerStore();
// The timeline is there only for a song in production: a chart not yet checked has no business beside the page
// (Justin, #connectome, 19 Dec 2026, 23:07Z: "really it needs to only be available for state: production tracks").
const timelineHere = computed( () => layout.showTimeline && animates( player.song || songs.current ) );
// How long each play takes to be heard, to delivery-kid while we look into slow starts (play-report.js).
reportPlays( songs, player );
const deliveries = useDeliveriesStore();

/*
 * Come by /bacon, with nothing asked for yet (shell.js): no track stands.
 * The bar and the drawer are there all the same, as they are once a song is
 * on (Justin, #connectome, 21 Nov 2026, 01:56Z: "There's still a bit of UI
 * friction between 'rabbithole' mode and 'not rabbithole mode'. It needs to
 * feel identical. To that end, I think it makes sense to start with
 * rabbithole as a drawer on the left"). Until then the drawer holds the songs
 * ready to play (DrawerStart.vue) where Webamp and the band will be, and the
 * timeline's column stands empty, so the page beside them is as wide before
 * the first play as after it. It was all put away until the first play
 * (`body.bare`, 19 Nov). The drawer itself starts folded there, as of 21 Nov,
 * 22:14Z (startsFolded): the bar stays, the drawer opens when a song does.
 */
const quiet = computed( () => QUIET_START && ! songs.current );

// Come by /bacon to explore, the drawer starts folded, and opens when a song comes on (startsFolded).
if ( startsFolded( QUIET_START, INITIAL_PARAMS ) ) {
	layout.foldDock();
	const stop = watch( () => !! songs.current, ( on ) => {
		if ( on ) {
			stop();
			layout.openDock();
		}
	} );
}

watchEffect( () => {
	document.body.classList.toggle( 'bottom-bar', layout.isBar );
	document.body.classList.toggle( 'bar-collapsed', layout.isBar && layout.collapsed );
	document.body.classList.toggle( 'quiet', quiet.value );
} );

/*
 * Each song starts on its own page, and in traverse mode the pane travels
 * with the track as it plays (Skyler, 17 and 30 Oct, 8 Nov 2026). So a new
 * song opens its page, and a change of soloist opens theirs only while the
 * music is playing: loading a song sets its first soloist, and that used
 * to carry the pane off the song page before a note had played.
 *
 * And when nobody is taking it -- an intro, a tag, a stretch where the band
 * is just playing -- the pane goes back to the song's own page rather than
 * staying on whoever soloed last (Justin's item 18, 15 Nov 2026). That is
 * what the song page is: the page the track itself is about.
 *
 * All of it waits on traverse mode; a person reading something keeps reading.
 */
watch( () => [ player.song && player.song._trackCid, player.currentSolo ], ( [ cid, solo ], [ oldCid, oldSolo ] ) => {
	// A new song brings traverse mode back on, whatever the reader was at, and Back is back to that (Justin,
	// #connectome, 21 Nov 2026; traverse.js, aSongStarts).
	const started = aSongStarts( { cid, oldCid, booted: songs.booted } );
	if ( started ) {
		layout.startTraversing();
	}
	if ( layout.traverse === 'off' ) {
		return;
	}
	// The song the visit opened with is openPaneForStart's; a change of
	// track from here on is this watcher's, and so is the first song asked
	// for where none stood (come by /bacon).
	const trackChanged = cid !== oldCid;
	if ( trackChanged && ! oldCid && ! started ) {
		return;
	}
	const where = traverseTo( { trackChanged, playing: player.playing, solo, lastSolo: oldSolo } );
	if ( where ) {
		traverse( where === 'person' ? solo : null );
	}
} );

/*
 * Where traverse mode takes the pane, by its rocker (Justin, #connectome,
 * 18 Nov 2026): in bacon graphs, the song's graph, or the soloist's with the
 * song beside them; in pages, the song's page or the soloist's. A song the
 * graph does not hold gets the pages, in either.
 */
function traverse( solo, { inPlace = false } = {} ) {
	if ( ! player.song ) {
		return;
	}
	if ( player.song._video && ! solo ) {
		// A video with nobody taking a solo: in bacon graphs its graph, the picture in the pane's corner; in
		// pages, or with no graph for it, its own page, the picture large with its graph under it (traverse.js
		// videoGraph; Justin, #connectome, 16 Dec 2026, 03:53Z).
		const seat = videoGraph( layout.traverse, player.song._trackCid, player.song.ensemble );
		if ( seat && pane.bacon( player.song, seat.solo, { inPlace } ) ) {
			return;
		}
		pane.openRelease( player.song._trackCid, { push: ! inPlace, music: true } );
		return;
	}
	// A song of a tape the graph draws no night of: whoever is known on it, in their own graph (traverse.js tapeGraph).
	const seat = solo ? null : tapeGraph( layout.traverse, player.song );
	if ( layout.traverse === 'bacon' && pane.bacon( player.song, seat ? seat.solo : solo, { inPlace } ) ) {
		return;
	}
	// The music's entries in the history say so: Back onto one is coming back to it (comesBackToTheMusic).
	const how = { push: ! inPlace, music: true };
	if ( solo ) {
		pane.open( solo, how );
	} else {
		pane.openSong( player.song, how );
	}
}

/*
 * Set on the rocker: the pane goes where the mode says, now, not at the next solo.
 *
 * With no song standing (come by /bacon, nothing played yet) there is no
 * music to travel with, and the rocker lit up over a pane that stayed put;
 * the next picker tapped put it back to off (Skyler, #rabbithole, 2 Dec
 * 2026, on a phone at /bacon?p=Kyle+Tuttle: "the picki pages aren't working
 * on my phone - it just reverts back to default"). The rocker never says
 * what the pane is not doing. So there it is the reader's own way between
 * the two: pages, the page of whoever the graph is on; bacon graphs, the
 * graph again, as it was. A graph about no page (the bare graph, a tape's)
 * has no page to go to: off, to come on as the pages when a song starts.
 */
watch( () => layout.chosen, () => {
	if ( ! player.song ) {
		if ( layout.traverse === 'pages' ) {
			const title = pane.graphPage();
			if ( title ) {
				pane.open( title );
			} else if ( pane.view.kind === 'graph' ) {
				layout.stopTraversing();
			}
		} else if ( layout.traverse === 'bacon' ) {
			pane.backToGraph();
		}
		return;
	}
	if ( layout.traverse !== 'off' ) {
		traverse( player.playing ? player.currentSolo : null );
	}
} );

// Webamp's own title, pressed: the track itself, in its own graph, and bacon graphs from there on (layout.toTheTrack).
watch( () => layout.backToTrack, () => traverse( null ) );

// The graph holds no such song: the pages, for this track.
watch( () => pane.unheld, ( cid ) => {
	if ( cid && layout.traverse === 'bacon' && player.song && player.song._trackCid === cid ) {
		traverse( player.playing ? player.currentSolo : null );
	}
} );

/*
 * The pages this song is about to be about, fetched before the music
 * needs them (Justin's item 33, 15 Nov 2026: "Sometimes in traverse mode,
 * it takes 2 or even 3 seconds to load a picker page - can we prefetch
 * these so that the load matches the transition?").
 *
 * The band of the track is the whole set of pages traverse mode can go to
 * -- a marker's soloist is one of them -- and the song's own page is where
 * it goes between them. A handful of parses, asked for once per song,
 * while nothing else is waiting on the wiki.
 */
watch( () => [ player.song && player.song._trackCid, player.cards.map( ( card ) => card.name ).join( '|' ) ], () => {
	if ( ! layout.traverse || ! player.song ) {
		return;
	}
	// The song's own page is in hand already: the pane opened it when the
	// track changed, and what the pane reads is kept (wiki/api.js).
	wiki.prefetchPages( player.cards.map( ( card ) => card.name ) );
}, { immediate: true } );

// Collapsing the bar shades Webamp's window; opening it unshades.
watch( () => layout.isBar && layout.collapsed, ( shaded ) => {
	if ( player.model ) {
		player.model.setShaded( shaded );
	}
} );

// Back and forward move the pane. Steering it yourself stops the follow.
function onPopState( e ) {
	// Back to where the music had the pane, having gone off reading: traverse mode comes back on as it was, and
	// the pane goes where the music is now -- the soloist taking it, or the song -- in the entry come back to,
	// since the music played on meanwhile (Justin, #connectome, 20 Nov 2026).
	const back = comesBackToTheMusic( e.state, { traverse: layout.traverse, resume: layout.resume, standing: !! player.song } );
	const nowSolo = () => ( player.playing ? player.currentSolo : null );
	if ( e.state && ( e.state.deliveries || e.state.release ) ) {
		// The deliveries, or one release's page. Back to the page of what is playing is back to the music.
		if ( e.state.release && player.song && player.song._trackCid === e.state.release ) {
			layout.resumeTraversing( musicKind( e.state ) );
		} else {
			layout.stopTraversing();
		}
		if ( e.state.release ) {
			pane.openRelease( e.state.release, { push: false } );
		} else {
			pane.openDeliveries( { push: false, shelf: e.state.deliveries } );
		}
		return;
	}
	if ( e.state && e.state.graph ) {
		// An entry of the graph's (shell.js): the pane holds the graph again, at that step as it was drawn.
		// Going there is the reader steering, unless it is the song on now's own graph, or the music's entry.
		if ( back ) {
			layout.resumeTraversing( musicKind( e.state ) );           // as the kind that wrote the entry
		} else if ( player.song && isSongsOwnGraph( e.state.graph, player.song._trackCid ) ) {
			layout.resumeTraversing();
		} else {
			layout.stopTraversing();
		}
		// The frame is sent to the step first, so its own number for the entry is this entry's again; then on to
		// where the music is, which it says back, and the entry is rewritten in place.
		pane.showGraph( e.state );
		if ( back ) {
			traverse( nowSolo(), { inPlace: true } );
		}
		return;
	}
	const title = e.state && e.state.wikiTitle;
	if ( title && back ) {
		layout.resumeTraversing( musicKind( e.state ) );               // as the kind that wrote the entry
		traverse( nowSolo(), { inPlace: true } );
		return;
	}
	if ( title ) {
		// Back to the song's page is back to traverse mode as it was; anywhere else, off (Justin, 18 Nov 2026).
		if ( pane.isSongPage( title, player.song ) ) {
			layout.resumeTraversing();
		} else {
			layout.stopTraversing();
		}
		pane.open( title, { push: false } );
	}
}

/**
 * Where the pane opens: the page the address names (?page=, a shared or
 * reloaded address), else the first song's page, linked to or not.
 */
function openPaneForStart() {
	const page = INITIAL_PARAMS.get( 'page' );
	const song = songs.initial;
	if ( GRAPH_START ) {
		// Come by /bacon: the graph the address names, whatever else it names (shell.js).
		// At the song's own graph, traverse mode's from the start: the soloists' graphs move this frame by word.
		// The address says a CID short, or not at all where it is the track's own (cid.js): the frame is asked
		// for the whole of it, now the track is known.
		const track = INITIAL_PARAMS.get( 'track' ) && song ? song._trackCid : null;
		pane.openGraph( startAt( track ), startsOnSong() && layout.traverse === 'bacon'
			? { traverse: true, to: null, card: null, cid: track || INITIAL_PARAMS.get( 'track' ) } : {}, { autoplay: arriving === 'graph' } );
	} else if ( songs.startRelease ) {
		// One release's own page, by the address delivery-kid's front end gave it.
		pane.openRelease( songs.startRelease, { push: false } );
	} else if ( INITIAL_PARAMS.has( 'feed' ) || FEED_DOOR ) {
		deliveries.shelf = SHELVES.some( ( s ) => s.key === INITIAL_PARAMS.get( 'feed' ) ) ? INITIAL_PARAMS.get( 'feed' ) : 'all';
		pane.openDeliveries( { push: false, shelf: deliveries.shelf } );
	} else if ( page ) {
		pane.open( page, { push: false } );
	} else if ( ! song && INITIAL_PARAMS.get( 'rabbit' ) ) {
		// Their music is on its way (onMounted, below): their page meanwhile.
		pane.open( INITIAL_PARAMS.get( 'rabbit' ), { push: false } );
	} else if ( song && song._video ) {
		// A video starts on its own page, where its picture stands (traverse, above).
		pane.openRelease( song._trackCid, { push: false, music: true } );
	} else if ( song && layout.traverse === 'bacon' && pane.bacon( song ) ) {
		// Traverse mode's bacon graphs: the song starts in its own graph (Justin, #connectome, 18 Nov 2026).
	} else if ( song ) {
		pane.openSong( song, { push: false } );
	} else {
		pane.open( 'Justin Holmes', { push: false } );
	}
}

// A Listen button, or a graph's link copied to play, brought them here: the
// song plays as soon as the player stands (cameToListen and shell.js's arrival
// say which addresses do).
const arriving = arrivesPlaying();
if ( GRAPH_START ? arriving === 'track' : cameToListen( INITIAL_PARAMS ) ) {
	const stop = watch( () => player.ready, ( ready ) => {
		if ( ready ) {
			player.model.play();
			stop();
		}
	}, { immediate: true } );
}

// A record link (?record=) or a playlist (?tracks=): once the player stands,
// the rest of it lines up behind the track it started with.
if ( INITIAL_PARAMS.has( 'record' ) || INITIAL_PARAMS.has( 'tracks' ) ) {
	const stop = watch( () => player.ready, ( ready ) => {
		if ( ready ) {
			stop();
			songs.queueRecordRest();
		}
	}, { immediate: true } );
}

onMounted( async () => {
	window.addEventListener( 'popstate', onPopState );
	await songs.boot();
	openPaneForStart();
	// ?rabbit=<picker>: the play button on a picker's bacon graph, from outside Rabbithole -- their music, the
	// rabbit on them (Justin, #connectome, 15 Dec 2026, 23:12Z). With nothing standing, the chase plays it.
	const rabbit = INITIAL_PARAMS.get( 'rabbit' );
	if ( rabbit && ! songs.initial ) {
		usePickerStore().chase( rabbit.trim().slice( 0, 200 ), null, { now: true } )
			.catch( ( err ) => console.warn( 'Could not send the rabbit there:', err ) );
	}
} );

onBeforeUnmount( () => {
	window.removeEventListener( 'popstate', onPopState );
} );

</script>

<template>
	<div class="layout" :class="{ minimized: !layout.isBar && layout.minimized, 'with-editor': layout.editorOpen,
		'with-timeline': timelineHere && layout.timelineView, 'with-timeline-tab': timelineHere && !layout.timelineView }">
		<!-- The automatic rabbit is the rabbit in outline (styles/ensemble.css, .rabbit-btn): whatever a browser
		     draws for it, with only its edge left, a hair outside the shape; dark for a card at rest, light for
		     a lit one and for night. -->
		<svg class="rh-defs" width="0" height="0" aria-hidden="true" focusable="false">
			<filter id="rabbit-outline" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
				<feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="fat" />
				<feComposite in="fat" in2="SourceAlpha" operator="out" result="edge" />
				<feFlood flood-color="#2f5a3d" />
				<feComposite in2="edge" operator="in" />
			</filter>
			<filter id="rabbit-outline-light" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
				<feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="fat" />
				<feComposite in="fat" in2="SourceAlpha" operator="out" result="edge" />
				<feFlood flood-color="#ffffff" />
				<feComposite in2="edge" operator="in" />
			</filter>
		</svg>
		<!-- One bar, all the way across the top of both columns: who we are,
		     traverse mode, and what is playing (Justin's item 17, 15 Nov
		     2026). It was two bars, one over each column. -->
		<RabbitholeHeader />

		<div id="rabbithole-sidebar">
			<MiniPlayer v-if="!layout.isBar" />

			<div class="player-container">
				<!-- Rabbithole's mark, right on top of Webamp, nothing between (DrawerBrand.vue). -->
				<DrawerBrand />

				<!-- Before a song is on: the songs ready to play, where
				     Webamp and the band will be. -->
				<DrawerStart v-if="quiet && !songs.loading && !songs.asking" />

				<!-- Webamp at the very top of the player pane: the bar above
				     holds what used to stand between them. -->
				<WebampDock />
				<!-- What the listener makes of it: sound, and awesomeness. -->
				<RateSong />

				<Ensemble />

				<!-- One line, after what is playing: above Webamp, a few hops
				     pushed it off the bottom of the screen (Justin, 11 Nov
				     2026). The hops open in a drawer over the page; in the
				     bar the line is a tab at the right end. -->
				<WalkTrail />
				<!-- In the bar Rabbithole's own line is put away, and the rocker on it stands here, by the tab. -->
				<ReachSwitch v-if="layout.isBar && !quiet" upright class="in-bar" />

				<!-- The song parts at the bottom, with whatever space is
				     spare left under the cards rather than under the strip
				     (Justin's item 19). -->
				<!-- A song with no parts charted has no Song Parts: the label and the empty chart are hidden, and the
				     line keeps the pencil (how a song gets its parts) and the layout switch (Justin, #connectome,
				     17 Dec 2026, 03:58Z: "if a song doesn't supply Song Parts, let's just hide the Song Parts section
				     entirely"). -->
				<div class="data-section" :class="{ 'no-parts': ! player.parts.length }">
					<!-- The way into the timeline editor: a pencil on the label
					     of what it edits. It was on the song's title, where a
					     two-line title pushed it onto a line of its own, and
					     the ensemble off the screen (Justin, 12 Nov 2026). -->
					<div class="section-label">Song Parts</div><button
						id="editor-toggle-btn"
						type="button"
						class="editor-pencil"
						:class="{ active: layout.editorOpen }"
						:title="layout.editorOpen ? 'Close the timeline editor' : 'Edit this song\'s timeline'"
						:aria-label="layout.editorOpen ? 'Close the timeline editor' : 'Edit this song\'s timeline'"
						@click="layout.editorOpen = !layout.editorOpen"
					>✎<span class="editor-pencil-label">edit timeline</span></button>
					<LayoutSwitch />
					<SongParts />
				</div>
			</div>
		</div>

		<!-- The grip that folds the drawer and opens it, on the drawer's own edge. -->
		<DrawerGrip />

		<div class="pane-column">
			<WikiPane />
			<!-- A video's picture: on its own page while that is in the pane, in the pane's corner anywhere else. -->
			<VideoStage />
			<!-- What the diggers say to each other, and whose path is crossed. -->
			<DigTalk />
		</div>

		<EditorPanel v-if="layout.editorOpen" />
		<!-- There before a song is on, too, and empty: the page beside it keeps the width it will have
		     once one plays, so the first play moves nothing (Justin, 21 Nov 2026: "It needs to feel identical"). -->
		<TimelineView v-else-if="timelineHere" />

		<!-- Asked for a track while another one is playing (item 15). -->
		<DigView v-if="look.at" />
		<ListenChoice />
		<ShowMenu />
		<!-- Signing in to the wiki, over the pane: nobody leaves the song to say who they are (Justin, 27 Dec 2026). -->
		<SignIn />
	</div>
</template>
