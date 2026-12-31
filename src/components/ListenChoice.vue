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
 *
 * Now is in the place of the song that is playing, which the rabbithole
 * then never came to, and what is lined up stays (Justin, #connectome, 30
 * Dec 2026, 17:50Z: "I don't need "now" - I really only ever want
 * "instead""; queue.js playInstead). And chase goes on the end of the
 * rabbithole, unless it is sent straight after this song (WhereNext.vue).
 */
import { computed, ref, watch } from 'vue';

import { useListenStore } from '../stores/listen.js';
import { usePickerStore } from '../stores/picker.js';
import { useSongStore } from '../stores/song.js';
import ChoiceHelp from './ChoiceHelp.vue';
import WhereNext from './WhereNext.vue';
import { choicesSay } from '../wiki/choices.js';
import { linedUp, playInstead, queueBehind, queueTrack, trailToTrack } from '../wiki/queue.js';
import { usePlayerStore } from '../stores/player.js';

const listen = useListenStore();
const songs = useSongStore();
const player = usePlayerStore();

const busy = ref( '' );
/** Chase goes after everything lined up, not after this song (WhereNext.vue). Asked anew for each question. */
const last = ref( true );
watch( () => !! listen.asking, () => {
	last.value = true;
} );

const playing = computed( () => ( songs.current && songs.current.title ) || 'what is playing' );
const wanted = computed( () => ( listen.asking && listen.asking.song ) || 'that track' );
/** What each answer does, for the words over its button and the legend (wiki/choices.js). */
const says = computed( () => choicesSay( songs.current && songs.current.title, last.value, linedUp().length ) );
// A show or a record asked for whole by its first song: what follows it, whichever answer (queue.js playWay).
const after = computed( () => ( listen.asking && listen.asking.about ) || '' );

/*
 * Asked by the play button beside a picker (stores/picker.js play): now and next are the chase of them, the rabbit
 * on them and the song asked about played at once or lined up after this one. Chase to here is the trail to that
 * song, as for any other.
 */
async function playNow() {
	const { cid, rest, restWhy, rabbit } = listen.asking;
	listen.close();
	// A record asked for whole: the rest of it follows, whichever answer.
	await playInstead( cid, { rest, restWhy, rabbit } );
}

async function playNext() {
	const { cid, rest, restWhy, rabbit } = listen.asking;
	busy.value = 'next';
	if ( rabbit ) {
		await usePickerStore().chase( rabbit.name, null, { pick: rabbit.pick } );
	} else {
		await queueTrack( cid );
		await queueBehind( rest, restWhy, { after: cid } );
	}
	busy.value = '';
	listen.close();
}

async function chaseHere() {
	const { cid, rest, restWhy } = listen.asking;
	busy.value = 'chase';
	const found = await trailToTrack( cid, ( message ) => {
		listen.said = message;
	}, { last: last.value } );
	if ( found ) {
		await queueBehind( rest, restWhy, last.value ? {} : { after: found.end } );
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
				<strong>{{ playing }}</strong> is {{ player.playing ? 'playing' : 'paused' }}.
			</p>
			<p class="listen-choice-asks">What about <strong>{{ wanted }}</strong><template v-if="after">, {{ after }}</template>?</p>
			<ChoiceHelp :title="songs.current && songs.current.title" :last="last" />
			<div class="listen-choice-buttons">
				<button type="button" :disabled="!!busy" :title="says.now" @click="playNow()">Play now</button>
				<button type="button" :disabled="!!busy" :title="says.next" @click="playNext()">Play next</button>
				<button type="button" :disabled="!!busy" :title="says.chase" @click="chaseHere()">Chase to here</button>
			</div>
			<WhereNext v-model="last" />
			<p v-if="listen.said" class="listen-choice-said">{{ listen.said }}</p>
			<button class="listen-choice-close" type="button" title="Leave it alone" @click="listen.close()">×</button>
		</div>
	</div>
</template>
