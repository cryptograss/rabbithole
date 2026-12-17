<script setup>
/*
 * You are already listening, and you asked for another track. Three ways to
 * have it, and none of them is "we interrupted your song for you".
 *
 * Justin, #rabbithole 15 Nov 2026, item 15: "It needs to pop up a dialogue
 * with three options: 'play now', 'play next', and 'chase to here' - and
 * these all need to work."
 *
 * Chase to here is the trail: a rabbithole from what is playing to the
 * track you clicked, through the people who played on both, each song on
 * the way queued. It can take a moment and it can come back empty-handed,
 * so the dialogue stays up and says what happened.
 */
import { computed, ref, watch } from 'vue';

import { useListenStore } from '../stores/listen.js';
import { useSongStore } from '../stores/song.js';
import { useWalkStore } from '../stores/walk.js';
import { playTrackInDock, queueBehind, queueTrack, trailToTrack } from '../wiki/queue.js';

const listen = useListenStore();
const songs = useSongStore();

const busy = ref( '' );

const playing = computed( () => ( songs.current && songs.current.title ) || 'what is playing' );
// A show asked for whole: the whole night, or one song of it, at random (Justin, #connectome, 17 Dec 2026, 04:07Z: "in
// the specific case of a show, we need a way to decide whether the queue placement applies to the whole show or just a
// random track"). `one` is the song picked, once "one song of it" is chosen; null is the whole night.
const one = ref( null );
watch( () => listen.asking, () => {
	one.value = null;
} );
const night = computed( () => !! listen.asking && listen.asking.restWhy === 'show' && ( listen.asking.rest || [] ).length > 0 );
function oneOfIt() {
	const all = [ listen.asking.cid, ...listen.asking.rest ];
	one.value = all[ Math.floor( Math.random() * all.length ) ];
}

const wanted = computed( () => ( one.value ? 'one song of that night' : ( listen.asking && listen.asking.song ) || 'that track' ) );
// A show or a record asked for whole by its first song: what follows it, whichever answer (queue.js playWay).
const after = computed( () => ( ! one.value && listen.asking && listen.asking.about ) || '' );

/** What the answer is about: the track asked, and what follows it; or, one song of the night chosen, that one alone. */
function asked() {
	const a = listen.asking;
	return one.value ? { ...a, cid: one.value, via: a.via, rest: [] } : a;
}

async function playNow() {
	const { cid, via, rest, restWhy } = asked();
	listen.close();
	// Reached by following somebody (a road in a connectome): the walk says
	// so, as it would have had the track played without being asked about.
	if ( via ) {
		useWalkStore().mark( cid, via );
	}
	await playTrackInDock( cid );
	// A record asked for whole: the rest of it follows, whichever answer.
	await queueBehind( rest, restWhy );
}

async function playNext() {
	const { cid, rest, restWhy } = asked();
	busy.value = 'next';
	await queueTrack( cid );
	await queueBehind( rest, restWhy );
	busy.value = '';
	listen.close();
}

async function chaseHere() {
	const { cid, rest, restWhy } = asked();
	busy.value = 'chase';
	const found = await trailToTrack( cid, ( message ) => {
		listen.said = message;
	} );
	if ( found ) {
		await queueBehind( rest, restWhy );
	}
	busy.value = '';
	if ( found ) {
		listen.close();
	}
}
</script>

<template>
	<div v-if="listen.asking" class="listen-choice-veil" @click.self="listen.close()">
		<div class="listen-choice" role="dialog" aria-modal="true" aria-label="What to do with this track">
			<p class="listen-choice-says">
				<strong>{{ playing }}</strong> is playing.
			</p>
			<p class="listen-choice-asks">What about <strong>{{ wanted }}</strong><template v-if="after">, {{ after }}</template>?</p>
			<p v-if="night" class="listen-choice-whole" role="group" aria-label="The whole night, or one song of it">
				<button type="button" :class="{ on: ! one }" :aria-pressed="! one" :disabled="!!busy" @click="one = null">the whole night</button>
				<button type="button" :class="{ on: !! one }" :aria-pressed="!! one" :disabled="!!busy"
					title="One song of that night, at random, and none of the rest" @click="oneOfIt()">one song of it</button>
			</p>
			<div class="listen-choice-buttons">
				<button type="button" :disabled="!!busy" @click="playNow()">Play now</button>
				<button type="button" :disabled="!!busy" @click="playNext()">Play next</button>
				<button type="button" :disabled="!!busy"
					title="Find a rabbithole from here to there, through the people who played on both, and queue every song on the way"
					@click="chaseHere()">Chase to here</button>
			</div>
			<p v-if="listen.said" class="listen-choice-said">{{ listen.said }}</p>
			<button class="listen-choice-close" type="button" title="Leave it alone" @click="listen.close()">×</button>
		</div>
	</div>
</template>
