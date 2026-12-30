<script setup>
/*
 * Where next and chase go, while something is lined up behind the song on now: straight after this song, or after all
 * that is lined up.
 *
 * Justin, #connectome, 30 Dec 2026, 05:03Z: ""next" plays the selection immediately after the current one (ie, if I'm
 * listening to a show and I'm on the fourth song, then I [wander] the graph and pick something else for "next", it will
 * play immediately after instead of playing the fifth song)", and "there's really four (or arguably even five) options":
 * now, next, chase, "after the currently rabithole is done, play this song", and "after the currently rabithole is done,
 * chase to this song". The three buttons stay three. The last two are next and chase again, from the other end of what is
 * lined up; with nothing lined up both ends are this song, and there is nothing here to choose.
 */
import { computed } from 'vue';
import { linedUp } from '../wiki/queue.js';

const last = defineModel( { type: Boolean, default: false } );
const n = computed( () => linedUp().length );
</script>

<template>
	<div v-if="n" class="where-next" role="group" aria-label="Where next and chase go">
		<span class="where-next-says">next and chase:</span>
		<span class="where-next-ends">
			<button type="button" :aria-pressed="! last" @click="last = false">after this song</button>
			<button type="button" :aria-pressed="last" @click="last = true">after the {{ n === 1 ? 'one' : n }} lined up</button>
		</span>
	</div>
</template>
