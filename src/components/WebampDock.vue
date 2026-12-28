<script setup>
/*
 * Where Webamp lives. The model is made here, once, with the first song,
 * and given this element to render into; from then on the model is the
 * player store's and this component only holds the box.
 *
 * The box itself has no Vue children: Webamp's #webamp node is appended
 * into it by the model, and Vue must never try to reconcile around a node
 * it did not make. The loading and error lines are siblings of the box.
 */
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import PlayerWait from './PlayerWait.vue';
import PlayerPress from './PlayerPress.vue';
import { usePlayerStore } from '../stores/player.js';
import { useSongStore } from '../stores/song.js';
import { usePickerStore } from '../stores/picker.js';
import { useLayoutStore } from '../stores/layout.js';

const player = usePlayerStore();
const songs = useSongStore();
const box = ref( null );

let mounting = false;

async function build() {
	if ( mounting || player.model || ! songs.initial || ! box.value ) {
		return;
	}
	mounting = true;
	const model = player.create( songs.initial );
	// Next and previous are the rabbithole's steps, not Webamp's playlist
	// walk: forward lines up whatever the chase, the quest or the floor
	// names and plays it, and back returns to the song before this one in
	// this rabbithole (Justin, #rabbithole, 15 Nov 2026, items 32, 37, 39).
	model.onStep = ( which ) => {
		const steps = usePickerStore();
		const step = which === 'next' ? steps.forward() : steps.back();
		Promise.resolve( step ).catch( ( err ) => console.warn( 'Could not step', which, err ) );
	};
	// Webamp's own title is the way back to the track: the bar's song line was,
	// and it is gone (Justin, #connectome, 22 Nov 2026, 00:55Z: "can we make it
	// so that clicking the title in webamp does that? Returns us to the track
	// centered in a bacon graph, and turns traverse bacon graphs back on?").
	// toTheTrack does both: bacon graphs on, and the pane to the track's own
	// graph at once (App.vue watches layout.backToTrack) rather than to whoever
	// is taking a solo. A track the graph does not hold gets the song's page.
	model.onTitle = () => useLayoutStore().toTheTrack();
	// Webamp's x puts the player away: the song pauses where it is, and the drawer folds. The grip opens it again,
	// and the folded strip has a play button of its own.
	model.onPutAway = () => {
		if ( model.isPlaying() ) {
			model.pause();                       // Webamp's pause starts a song that is already paused
		}
		useLayoutStore().foldDock();
	};
	await model.mount( box.value );
}

/*
 * Something asked to play, and nothing to hear yet: the song's pages still being read, Webamp still being built,
 * or the audio still coming (Justin, #connectome, 15 Dec 2026, 21:13Z). Over Webamp, which stays in reach under it.
 */
const waitSays = computed( () => {
	if ( player.error || ( songs.loadError && ! songs.initial ) ) {
		return '';
	}
	if ( songs.asking > 0 ) {
		return 'Fetching the song';
	}
	if ( ! player.ready ) {
		return songs.initial || songs.loading ? 'Starting the player' : '';
	}
	if ( player.held ) {
		return '';                               // the play button's to say (PlayerPress.vue)
	}
	return player.waiting ? 'Loading the audio' : '';
} );

/*
 * A song the browser holds until the page is pressed starts at the first press, wherever it lands: here, or in the
 * graph's frame, which says so (WikiPane.vue, `pressed`). A press that is a play button's own does its work after.
 * The play button over Webamp waits for its own click: gone at the pointerup, it would leave the click of a tap to
 * fall on the time bar under it.
 */
function onPress( e ) {
	if ( e && e.type === 'pointerup' && e.target && e.target.closest && e.target.closest( '.player-press' ) ) {
		return;
	}
	play();
}
function play() {
	if ( player.held ) {
		player.model.pressed();
	}
}
onMounted( () => {
	for ( const kind of [ 'pointerup', 'keydown' ] ) {
		window.addEventListener( kind, onPress, true );
	}
} );
onBeforeUnmount( () => {
	for ( const kind of [ 'pointerup', 'keydown' ] ) {
		window.removeEventListener( kind, onPress, true );
	}
} );

onMounted( build );
watch( () => songs.initial, build );
</script>

<template>
	<div class="webamp-wrapper" :class="{ shaded: player.shaded }">
		<div id="webamp-player" ref="box"></div>
		<p v-if="player.error" class="player-error">Could not start the player: {{ player.error }}</p>
		<p v-else-if="songs.loadError && !songs.initial" class="player-error">Could not load the track: {{ songs.loadError }}</p>
		<!-- No song asked for yet (come by /bacon): there is no player to wait for, and DrawerStart says so. -->
		<PlayerWait v-if="waitSays" :says="waitSays" />
		<Transition name="player-press">
			<PlayerPress v-if="player.held && ! player.error" @play="play" />
		</Transition>
	</div>
</template>
