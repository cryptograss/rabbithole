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
 * unified top bar."). The FAQ is the graph's own, so it is here while the
 * graph is what the pane shows, and it asks the graph (layout.askBar;
 * PaneGraph says it to the frame, graph-frame.js barMessage), which shows
 * the answers inside itself.
 *
 * The order at the far end, and what left it (Justin, #rabbithole, 15 Dec
 * 2026, 20:07Z: "Move "login" all the way to the right. Move the link to the
 * QR code area - to the left at first, and then in the QR code area if you
 * click. Move the FAQ so that it's just to the right of the beta badge. Tick
 * both beta badges to beta 3."). So the three ways home come first and who is
 * signed in is the last thing in the bar; the FAQ stands in the middle, after
 * the Oracle's name and its badge; and the link to a graph is the graph's own
 * again, beside its QR code (pickipedia, assets/connectome): the bar has no
 * 🔗 and asks for none.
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
 *
 * Three ways home, at the bar's far end, always (Justin, #rabbithole, 15 Dec
 * 2026, 19:34Z: "at all times in this rabbithole state, we want three home
 * buttons, just as we currently have the pickipedia home button in the
 * upper-right: the pickipedia button, which can stay as it is (ie, with the
 * text appearing if the zoom level affords it); to the left of that, a
 * button to go back to the front page of the oracle - this will be Kevin's
 * face; to the left of that, a button to get to the front page of DK (this
 * will be the chef ascii art)"). The chef took the place of the cassette the
 * deliveries had here for an hour, and is the plain way back to their front
 * that Skyler asked for (#general, 15 Dec 2026, 19:20Z: "getting confused on
 * getting back to the DK home page").
 *
 * All three do one thing: the pane goes to that front page, and the music
 * plays on. So PickiPedia's opens the wiki's front page here in the pane,
 * as every other wiki page opens, where it opened a tab of its own (the
 * same message: "If you click the pickipedia button, can the content keep
 * playing? I guess.... with rabbithole in the left pane still?"). It is the
 * pane's own drawing of the page, not the wiki's whole skin: one way a wiki
 * page looks in here, however it was come to. The wiki itself is a
 * ctrl-click or a middle click away, on any of the three.
 */
import { computed, onMounted } from 'vue';
import { useLayoutStore } from '../stores/layout.js';
import { useAccountStore } from '../stores/account.js';
import { useSignInStore } from '../stores/signin.js';
import { useSongStore } from '../stores/song.js';
import { usePaneStore } from '../stores/pane.js';
import { useDeliveriesStore } from '../stores/deliveries.js';
import { useFreshStore } from '../stores/fresh.js';
import { feedAddress, loginHref } from '../wiki/urls.js';
import kevin from '../images/kevin-bacon.jpg';
import chef from '../images/chef.png';
import TraverseSwitch from './TraverseSwitch.vue';
import BarSearch from './BarSearch.vue';
import WhosListening from './WhosListening.vue';

const layout = useLayoutStore();
const account = useAccountStore();
const signin = useSignInStore();
const songs = useSongStore();
const pane = usePaneStore();
const deliveries = useDeliveriesStore();
const fresh = useFreshStore();

onMounted( () => account.refresh() );

const userHref = computed( () => '/wiki/User:' + encodeURIComponent( String( account.name ).replace( / /g, '_' ) ) );
const loginUrl = computed( () => loginHref( {
	track: songs.current && ( songs.current._alias || songs.current._trackCid ),
	page: pane.shown || pane.wanted,
	edit: layout.editorOpen,
} ) );

// The graph's own FAQ, while the graph is what the pane shows.
const graphFront = computed( () => !! pane.graphSrc && !! pane.view && pane.view.kind === 'graph' );
/*
 * delivery-kid's chef, its ASCII art drawn small (src/images/chef.png): its ink is the picture's alpha, so
 * the stylesheet colours it through a mask, white on the bar and the bar's green at the deliveries' front.
 */
const CHEF = { maskImage: 'url(' + chef + ')', WebkitMaskImage: 'url(' + chef + ')' };
/** The explorer's mark, from where the explorer keeps it: one file, the same on both bars. */
const MARK = '/assets/connectome/pickipedia-mark.png';
function onMarkError( e ) {
	e.target.style.display = 'none';
}

/** A press meant for this page: not one that asks the browser for a tab or a window of its own. */
function plain( e ) {
	return e.button === 0 && ! e.metaKey && ! e.ctrlKey && ! e.shiftKey && ! e.altKey;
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
	if ( ! plain( e ) ) {
		return;
	}
	e.preventDefault();
	if ( layout.traverse !== 'off' ) {
		layout.stopTraversing();
	}
	layout.foldDock();
	pane.openGraph( '/bacon', {}, { step: true, reload: true } );
}

/** Home to the deliveries, in the pane: their front, every shelf, no search standing (stores/deliveries.js: a step of the reader's). */
function onDeliveries( e ) {
	if ( ! plain( e ) ) {
		return;
	}
	e.preventDefault();
	deliveries.home();
}

/** The wiki's front page, in the pane, as any wiki page a reader opens: traverse mode lets go, the music plays on. */
const WIKI_FRONT = 'Main Page';
function onWiki( e ) {
	if ( ! plain( e ) ) {
		return;
	}
	e.preventDefault();
	layout.stopTraversing();
	pane.open( WIKI_FRONT );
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
			<!-- A newer build out than this page is (fresh.js): the badge's place is the button that loads it. -->
			<button v-if="fresh.stale" id="rh-bar-new" type="button" class="rh-bar-btn" :disabled="fresh.going"
				title="A newer version of this is out. Load it: a song that is on stops, and your rabbithole is kept."
				aria-label="Load the new version" @click="fresh.renew()"><span aria-hidden="true">↻</span><span class="rh-new-word">{{ fresh.going ? 'loading…' : 'new version' }}</span></button>
			<span v-else class="alpha">BETA 3</span>
			<!-- The graph's FAQ, while the graph is in front: just after the badge (Justin, 15 Dec 2026, 20:07Z). -->
			<button v-if="graphFront" id="rh-bar-faq" type="button" class="rh-bar-btn" title="Bacon graphs: questions and answers"
				@click="layout.askBar( 'faq' )">FAQ</button>
		</span>
		<div class="rh-bar-end">
			<!-- How many are listening, and to what (Justin, #connectome, 29 Dec 2026, 01:12Z): WhosListening.vue. -->
			<WhosListening />
			<!-- A song, a picker, a show or a record by name (Justin, #connectome, 16 Dec 2026, 03:51Z): BarSearch.vue. -->
			<BarSearch />
			<!-- The three ways home, always: delivery-kid's front, the Oracle's, PickiPedia's. Each in the pane; the music plays on. -->
			<nav class="rh-homes" aria-label="Front pages">
				<a id="rh-bar-deliveries" class="rh-home rh-home-dk" :class="{ on: pane.view.kind === 'deliveries' }" :href="feedAddress()"
					title="delivery-kid: the front of the deliveries, its videos, records and songs. The music plays on."
					aria-label="delivery-kid: the front of the deliveries" :aria-current="pane.view.kind === 'deliveries' ? 'page' : null"
					@click="onDeliveries"><span class="rh-chef" :style="CHEF" aria-hidden="true"></span></a>
				<a id="rh-bar-oracle" class="rh-home rh-home-oracle" href="/bacon/"
					title="The Oracle of Bluegrass Bacon: back to the start. The music plays on."
					aria-label="The Oracle of Bluegrass Bacon: back to the start"
					@click="onOracle"><img :src="kevin" alt="" width="24" height="24"></a>
				<a id="rh-bar-home" class="rh-home rh-bar-home" href="/wiki/Main_Page"
					title="PickiPedia: the front page, here in the pane. The music plays on." aria-label="PickiPedia: the front page"
					@click="onWiki"><img :src="MARK" alt="" width="24" height="24" @error="onMarkError"><span>PickiPedia</span></a>
			</nav>
			<!-- Who you are, or the way to say so: the last thing in the bar (Justin, 15 Dec 2026, 20:07Z). -->
			<a v-if="account.name" class="rh-account" :href="userHref" target="_blank" rel="noopener"
				:title="'Signed in to PickiPedia as ' + account.name + '. Saves go in under this name.'">
				<span class="rh-account-dot" aria-hidden="true"></span><span class="rh-account-name">{{ account.name }}</span>
			</a>
			<a v-else-if="account.name === null" class="rh-account signed-out"
				:href="loginUrl"
				title="Not signed in to PickiPedia: sign in right here, and the music plays on."
				@click="signin.fromLink( $event )"><span class="rh-login-word">Log in</span><svg
					class="rh-login-mark" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><circle cx="8" cy="5" r="3" /><path d="M2.5 14.5c0-3 2.4-5 5.5-5s5.5 2 5.5 5" /></svg></a>
		</div>
	</div>
</template>
