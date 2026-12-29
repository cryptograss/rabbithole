<script setup>
/*
 * Two dials on the song that is playing: how it sounds, how awesome it is (Justin, #connectome, 23 Dec 2026, 05:38Z;
 * ratings.js). One tap each, and the same tap again takes it back. The sound is the whole tape's, the awesome this
 * song's (29 Dec 2026, 04:39Z). They are on the listener's own page on the wiki, where anybody may read them; the end of
 * the line goes there, says how the saving goes ("saving…", then "✓ saved": the same day, 04:33Z), or what stands in
 * the way.
 *
 * Their place is in the graph, under the song's name in the middle of it (Justin, 26 Dec 2026, 18:04Z: "let's move the
 * ratings ... over to there, right under the song in the middle of the graph"), which draws them from what the
 * ratings store tells it and sends each press back here (WikiPane.vue). These are for when the graph has not got
 * them: a wiki page in the pane, or a graph of something else. Never both at once.
 */
import { computed } from 'vue';
import { DIALS, MOST, rateable } from '../ratings.js';
import { usePaneStore } from '../stores/pane.js';
import { usePlayerStore } from '../stores/player.js';
import { useRatingsStore } from '../stores/ratings.js';
import { useSignInStore } from '../stores/signin.js';

const pane = usePaneStore();
const player = usePlayerStore();
const ratings = useRatingsStore();
const signin = useSignInStore();

const track = computed( () => ( player.song && rateable( player.song._trackCid ) ? player.song._trackCid : null ) );
// The graph's frame is kept behind a wiki page in the pane, still saying it has them: only the graph in sight counts.
const inGraph = computed( () => pane.view.kind === 'graph' && ratings.inGraph( track.value ) );
const said = computed( () => ratings.of( track.value ) || {} );
const WORDS = {
	sound: [ '', 'mud', 'rough', 'fair', 'clear', 'pristine' ],
	awesome: [ '', 'not for me', 'meh', 'good', 'great', 'awesome' ],
};
const end = computed( () => ratings.endOf( track.value ) );
const SIGNS = { saving: 'saving…', saved: '✓ saved' };
</script>

<template>
	<div v-if="track && ! inGraph" class="rate-song">
		<div v-for="d in DIALS" :key="d.key" class="rate-dial" :class="d.key" role="group"
			:aria-label="d.name + ' of ' + d.of + ( said[ d.key ] ? ', ' + said[ d.key ] + ' of ' + MOST : ', not rated' )">
			<span class="rate-mark" aria-hidden="true" :title="d.name + ' of ' + d.of">{{ d.mark }}</span>
			<button v-for="n in MOST" :key="n" type="button" :class="{ on: n <= ( said[ d.key ] || 0 ) }"
				:aria-pressed="String( said[ d.key ] === n )" :aria-label="`${ d.name } ${ n }`"
				:title="`${ d.name } of ${ d.of }: ${ n }, ${ WORDS[ d.key ][ n ] }` + ( said[ d.key ] === n ? ' (press to take it back)' : '' )"
				@click="ratings.tap( player.song, d.key, n )"></button>
		</div>
		<a v-if="end.end === 'signin'" class="rate-end" :href="end.href"
			title="Kept in this browser. Sign in, and it goes on your ratings page." @click="signin.fromLink( $event, 'ratings' )">sign in</a>
		<button v-else-if="end.end === 'retry'" type="button" class="rate-end wrong"
			:title="'Kept in this browser; the wiki did not take it: ' + ratings.trouble + '. Press to try again.'" @click="ratings.save()">retry</button>
		<a v-else-if="end.end === 'mine'" class="rate-end" :class="end.sign" :href="end.href" target="_blank" rel="noopener"
			title="Your ratings, on your own page. Anybody can read them.">{{ SIGNS[ end.sign ] || 'mine' }}</a>
		<span v-else-if="end.sign" class="rate-end" :class="end.sign">{{ SIGNS[ end.sign ] }}</span>
		<span class="rate-heard" role="status">{{ end.sign === 'saved' ? 'Rating saved' : end.end === 'retry' ? 'Rating not saved' : '' }}</span>
	</div>
</template>
