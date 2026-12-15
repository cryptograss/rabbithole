<script setup>
/*
 * The one bar, all the way across the top.
 *
 * There were two: this one over the dock, and the song's line over the page
 * beside it. Justin's item 17, 15 Nov 2026: "Let's make this one little bar,
 * all the way across the top. Move the traverse mode slider to the middle of
 * this bar, and move the carrot that's currently to the right of the 'Follow
 * the solo' selector there as well. Then, webamp can sit at the very top of
 * the player pane."
 *
 * Three zones: what the pane is doing (traverse mode), who we are, and who
 * is signed in, with the graph's three controls at the far end. The name
 * was at the near end and the rocker in the middle until Justin,
 * #connectome, 6 Dec 2026, 04:34Z: "let's move "The Oracle of Bluegrass
 * Bacon" to the center, and the traverse rocker all the way to the left."
 * The song's
 * own line stood at that end -- its title, the recording, and what was up
 * next -- until Justin, #connectome, 22 Nov 2026, 00:55Z: "the 'up next' and
 * current song are now too much - let's remove them". The way back to the
 * track is Webamp's own title now, which says which song it is anyway
 * (WebampDock.vue). The
 * carrot that played sat beside traverse mode until Justin, #connectome, 19
 * Nov 2026, 03:15Z: "The carrot in the top bar has outlived its usefulness,
 * IMO. Nix it." Webamp's own buttons play. The song's line is the
 * sidebar's; in the bottom bar Webamp's own title says which song it is, so
 * it goes (item 29).
 *
 * One bar for the graph too (Justin, #connectome, 21 Nov 2026, 01:56Z:
 * "integrate the top bar of rabbithole with the top bar of /bacon/ (on
 * which, once we move the two text boxes, we'll only have the link button,
 * the FAQ, and the link to pickipedia). Let's get all that stuff on one
 * unified top bar."). The link and the FAQ are the graph's own, so they are
 * here while the graph is what the pane shows, and they ask the graph
 * (layout.askBar; PaneGraph says it to the frame, graph-frame.js
 * barMessage), which shows the answer inside itself. PickiPedia's mark is a
 * plain link to the wiki's front page.
 *
 * The fold arrow was at this bar's far end until the same message: "The
 * left hand drawer for rabbithole is currently only collapsible but a
 * button way over on the right side of the top bar - that's very counter
 * intuitive. Give it a nice grip in the middle of the drawer." The grip is
 * DrawerGrip.vue, on the drawer's own edge.
 *
 * Justin, #connectome, 21 Nov 2026, 23:27Z: "In the upper-left, where
 * "Rabbithole BETA 2" is, let's change that to "The Oracle of Bluegrass
 * Bacon", in the same fine and regal font but smaller, and have it be a link
 * back to /bacon/." Rabbithole's own mark went to the top of the drawer
 * (DrawerBrand.vue). The link opens the front in the pane, so the music plays
 * on; a ctrl-click or a middle click opens it in a tab of its own.
 */
import { computed, onMounted } from 'vue';
import { useLayoutStore } from '../stores/layout.js';
import { useAccountStore } from '../stores/account.js';
import { useSongStore } from '../stores/song.js';
import { usePaneStore } from '../stores/pane.js';
import { useDeliveriesStore } from '../stores/deliveries.js';
import { loginHref } from '../wiki/urls.js';
import TraverseSwitch from './TraverseSwitch.vue';

const layout = useLayoutStore();
const account = useAccountStore();
const songs = useSongStore();
const pane = usePaneStore();
const deliveries = useDeliveriesStore();

onMounted( () => account.refresh() );

const userHref = computed( () => '/wiki/User:' + encodeURIComponent( String( account.name ).replace( / /g, '_' ) ) );
const loginUrl = computed( () => loginHref( {
	track: songs.current && ( songs.current._alias || songs.current._trackCid ),
	page: pane.shown || pane.wanted,
	edit: layout.editorOpen,
} ) );

// The graph's own controls, while the graph is what the pane shows.
const graphFront = computed( () => !! pane.graphSrc && !! pane.view && pane.view.kind === 'graph' );
/** The explorer's mark, from where the explorer keeps it: one file, the same on both bars. */
const MARK = '/assets/connectome/pickipedia-mark.png';
function onMarkError( e ) {
	e.target.style.display = 'none';
}

/*
 * Back to the beginning of /bacon, in the pane: the Oracle, challenge or
 * explore, whatever the frame has been shown since.
 *
 * Justin, #connectome, 22 Nov 2026, 00:55Z: "it needs to always return you to
 * the beginning of /bacon/ (ie, the "challenge or explore" screen), and always
 * collapse the rabbithole player on the left. Don't stop playing, just
 * collapse, go to the front page, and turn traverse off." So: a step of the
 * reader's, traverse mode lets go of the pane, the drawer folds away, and the
 * frame loads the front afresh (`reload`) rather than being moved by word,
 * which would leave it wherever it had got to. The music plays on.
 */
function onOracle( e ) {
	if ( e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ) {
		return;
	}
	e.preventDefault();
	if ( layout.traverse !== 'off' ) {
		layout.stopTraversing();
	}
	layout.foldDock();
	pane.openGraph( '/bacon', {}, { step: true, reload: true } );
}
</script>

<template>
	<div id="rabbithole-header" class="rabbithole-header">
		<!-- The bar's near end: whether the pane travels with the track. -->
		<div class="rh-bar-rocker">
			<TraverseSwitch />
		</div>
		<!-- The middle of the bar: whose bar it is. -->
		<span class="rh-brand">
			<!-- The name in four pieces, so the bar can show as many of them as it has room for, counted from the
			     last: "Bacon", then "Bluegrass Bacon", then "Oracle of Bluegrass Bacon", then all of it (Justin,
			     #ramp, 11 Dec 2026, 19:13Z: "truncate it from the left"). The stylesheet does the counting (app.css). -->
			<a class="rh-oracle" href="/bacon/" title="The Oracle of Bluegrass Bacon: back to the start" @click="onOracle"><h1><span>The</span> <span>Oracle of</span> <span>Bluegrass</span> <span>Bacon</span></h1></a>
			<!-- Justin, #connectome, 4 Dec 2026, 06:30Z: "Let's put a 'beta 2' badge after instances of 'The Oracle of
			     Bluegrass Bacon'." Outside the link and its heading, so the name is what gives where the bar is short. -->
			<span class="alpha">BETA 2</span>
		</span>
		<!-- Who you are, and the graph's three controls. -->
		<div class="rh-bar-end">
			<a v-if="account.name" class="rh-account" :href="userHref" target="_blank" rel="noopener"
				:title="'Signed in to PickiPedia as ' + account.name + '. Saves go in under this name.'">
				<span class="rh-account-dot" aria-hidden="true"></span><span class="rh-account-name">{{ account.name }}</span>
			</a>
			<a v-else-if="account.name === null" class="rh-account signed-out"
				:href="loginUrl"
				title="Not signed in to PickiPedia: sign in to save charts and return right here.">Log in</a>
			<!-- The graph's three: the link to this very graph, the FAQ, and the way home to the wiki. -->
			<span class="rh-bar-graph">
				<!-- The deliveries: what delivery-kid carries, to watch and to play here (PaneDeliveries.vue). -->
				<button id="rh-bar-deliveries" type="button" class="rh-bar-btn" :class="{ on: pane.view.kind === 'deliveries' }"
					title="Deliveries: the videos, records and songs delivery-kid carries" aria-label="Deliveries"
					@click="deliveries.front()"><span aria-hidden="true">📼</span></button>
				<button v-if="graphFront" id="rh-bar-share" type="button" class="rh-bar-btn" title="A link to this graph, to keep or to share"
					aria-label="A link to this graph" @click="layout.askBar( 'share' )"><span aria-hidden="true">🔗</span></button>
				<button v-if="graphFront" id="rh-bar-faq" type="button" class="rh-bar-btn" title="Bacon graphs: questions and answers"
					@click="layout.askBar( 'faq' )">FAQ</button>
				<!-- A tab of its own, so the music plays on (Justin, #connectome, 21 Nov 2026, 18:01Z: "new tab makes sense") -->
				<a id="rh-bar-home" class="rh-bar-home" href="/wiki/Main_Page" target="_blank" rel="noopener" title="PickiPedia: the front page, in a new tab"><img
					:src="MARK" alt="" width="24" height="24" @error="onMarkError"><span>PickiPedia</span></a>
			</span>
		</div>
	</div>
</template>
