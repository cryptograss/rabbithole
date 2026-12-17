<script setup>
/*
 * The band, one card each, and the stage a spotlight plays on.
 *
 * The light moves and the pickers stay where they stand: a break fills a
 * card where it is, a singer steps to the front, and that is the only
 * thing that changes the order (player/timeline.js micOrder).
 *
 * This draws the list of who is here and in what order, and nothing else
 * about them; each card reads the player for itself. So the list is drawn
 * again when the order changes, not on every tick of the clock, and a
 * card sliding to a new place (TransitionGroup's move) is left alone to
 * finish.
 */
import { computed } from 'vue';
import { usePlayerStore } from '../stores/player.js';
import { usePaneStore } from '../stores/pane.js';
import { useLayoutStore } from '../stores/layout.js';
import { useShowMenuStore } from '../stores/showmenu.js';
import { usePickerStore } from '../stores/picker.js';
import MusicianCard from './MusicianCard.vue';
import SpotlightStage from './SpotlightStage.vue';
import RabbitMoved from './RabbitMoved.vue';

const player = usePlayerStore();
const pane = usePaneStore();
const layout = useLayoutStore();
const picker = usePickerStore();

/*
 * Who is on, in order. The same array while the order is the same: the
 * cards come back as new objects on every tick, and an order rebuilt from
 * them would be a new order as far as anything watching it could tell.
 */
const order = computed( ( was ) => {
	const now = player.cards.slice()
		.sort( ( a, b ) => a.weight - b.weight || a.name.localeCompare( b.name ) )
		.map( ( c ) => c.name );
	return was && was.length === now.length && was.every( ( name, i ) => name === now[ i ] ) ? was : now;
} );

/*
 * The spotlight, while the pane is dark for it -- and only while the song
 * is playing: the lights are up whenever the music stops, so the player
 * is never something you have to find in the dark.
 */
const spot = computed( ( was ) => {
	const now = player.playing ? player.effects.find( ( e ) => e.kind === 'spotlight' && e.dark ) : null;
	if ( ! now ) {
		return null;
	}
	return was && was.key === now.key ? was : now;
} );

const cards = new Map();

function keep( name, component ) {
	if ( component ) {
		cards.set( name, component );
	} else {
		cards.delete( name );
	}
}

/** Where a picker's name is on the screen: where it steps out from, and back to. */
function whereIs( name ) {
	const card = cards.get( name );
	return card ? card.whoRect() : null;
}

/*
 * A band nobody has stood behind: a tape's, read from the taper's notes by
 * Artificial Dumb (wiki/archive.js). The list says so, over the cards, and
 * offers the editor, where a person's word replaces it (Justin,
 * #rabbithole, 1 Dec 2026: "on a track where we don't have human entered
 * metadata ... a little text over the ensemble that says, 'Is this
 * ensemble incorrect? Edit here', and take that to a place where we can
 * edit").
 *
 * The tape's name and its way to archive.org are not part of that doubt:
 * they say what is playing and where a reader can check it, so they stay
 * once a person has saved an ensemble. Only the ask goes (Skyler saved
 * Samson Grisman's bass on Red Rocking Chair, 2 Dec 2026, and the tape's
 * name left the page with the question).
 */
const unverified = computed( () => !! player.song && !! player.song._unverified );
const tape = computed( () => ( player.song && player.song._archive ) || null );
const shows = useShowMenuStore();
const nobody = computed( () => unverified.value && ! Object.keys( player.song.ensemble || {} ).length );

function select( name ) {
	// Tapping a card is navigating yourself, so the follow stops.
	layout.stopTraversing();
	pane.open( name );
}
</script>

<template>
	<TransitionGroup
		id="ensemble-display"
		tag="div"
		name="cards"
		class="musician-list ensemble"
		:class="{ paused: ! player.playing }"
	>
		<!-- Over the cards, in the list itself, so the sidebar, the bar and a phone each place it with them. -->
		<p v-if="tape || unverified" key="ensemble-unverified" class="ensemble-unverified">
			<!-- The show's name opens its menu: the full show, the rest of it from here, any song of it (Justin,
			     #connectome, 17 Dec 2026, 04:50Z; components/ShowMenu.vue); archive.org stays a link. -->
			<span v-if="tape" class="ensemble-tape"><button
				type="button" class="ensemble-show" :title="'This show: play it from the top, the rest of it, or any song of it'"
				@click="shows.open( player.song._trackCid, { title: tape.show } )"
			>{{ tape.show || 'This tape' }} ▾</button> <a
				class="ensemble-tape-host" :href="tape.source" target="_blank" rel="noopener"
				:title="'This tape on archive.org: ' + tape.show"
			>(archive.org)</a></span>
			<span
				v-if="unverified"
				class="ensemble-ask"
				title="This ensemble was read from the taper's notes by Artificial Dumb, and nobody has checked it. What you save in the editor takes its place."
			>{{ nobody ? 'Nobody is named on this tape yet.' : 'Is this ensemble incorrect?' }}
				<button type="button" class="ensemble-edit" @click="layout.editorOpen = true">{{ nobody ? 'Add them here' : 'Edit here' }}</button></span>
		</p>
		<MusicianCard
			v-for="( name, i ) in order"
			:key="name"
			:ref="( c ) => keep( name, c )"
			:name="name"
			:rank="i"
			:chased="picker.following === name || picker.rabbitCard === name"
			:specified="picker.mode === 'chase'"
			:away="!! spot && spot.target === name"
			@select="select( name )"
			@rabbit="picker.toggleOn( name )"
		/>
	</TransitionGroup>
	<!-- The rabbit went from one card to another, or had nowhere to go: said under the cards (RabbitMoved.vue). -->
	<RabbitMoved />
	<SpotlightStage :effect="spot" :where-is="whereIs" />
</template>
