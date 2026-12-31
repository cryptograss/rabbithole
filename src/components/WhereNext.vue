<script setup>
/*
 * Where a chase goes, while something is lined up behind the song on now: on the end of all that is lined up, or straight
 * after this song.
 *
 * Justin, #connectome, 30 Dec 2026, 17:50Z: "thinking of _authoring_ a rabbithole, I need an easier / more obvious way to
 * hop around and add steps. The most obvious for this is just to use "chase", right? The problem seems to be that "chase"
 * puts the song (and whatever songs are needed to chase to it) right after the current playing song, rather than at the
 * end of the rabbithole. I think that by default, it needs to go at the end of the rabbithole." So it does, and this is
 * for the other time. Next is always the very next song (05:03Z the same day); it had this switch too, with both of them
 * after this song until it was pressed. With nothing lined up both ends are this song, and there is nothing to choose.
 */
import { computed } from 'vue';
import { linedUp } from '../wiki/queue.js';

const last = defineModel( { type: Boolean, default: true } );
const n = computed( () => linedUp().length );
</script>

<template>
	<div v-if="n" class="where-next" role="group" aria-label="Where a chase goes">
		<span class="where-next-says">chase goes:</span>
		<span class="where-next-ends">
			<button type="button" :aria-pressed="last" @click="last = true">after the {{ n === 1 ? 'one' : n }} lined up</button>
			<button type="button" :aria-pressed="! last" @click="last = false">after this song</button>
		</span>
	</div>
</template>
