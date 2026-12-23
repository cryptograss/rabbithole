<script setup>
/*
 * Two dials on the song that is playing: how it sounds, how awesome it is (Justin, #connectome, 23 Dec 2026, 05:38Z;
 * ratings.js). One tap each, and the same tap again takes it back. They are on the listener's own page on the wiki,
 * where anybody may read them; the end of the line goes there, or says what stands in the way.
 */
import { computed } from 'vue';
import { DIALS, MOST, rateable, ratingsPage } from '../ratings.js';
import { loginHref } from '../wiki/urls.js';
import { useAccountStore } from '../stores/account.js';
import { usePlayerStore } from '../stores/player.js';
import { useRatingsStore } from '../stores/ratings.js';

const account = useAccountStore();
const player = usePlayerStore();
const ratings = useRatingsStore();

const track = computed( () => ( player.song && rateable( player.song._trackCid ) ? player.song._trackCid : null ) );
const said = computed( () => ratings.of( track.value ) || {} );
const WORDS = {
	sound: [ '', 'mud', 'rough', 'fair', 'clear', 'pristine' ],
	awesome: [ '', 'not for me', 'meh', 'good', 'great', 'awesome' ],
};
const page = computed( () => ( account.name ? '/wiki/' + encodeURIComponent( ratingsPage( account.name ).replace( / /g, '_' ) ).replace( /%2F/g, '/' ).replace( /%3A/g, ':' ) : null ) );
const rated = computed( () => !! ( said.value.sound || said.value.awesome ) );

function tap( dial, n ) {
	const song = player.song;
	const tape = song._archive;
	ratings.rate( {
		track: track.value,
		title: song.title,
		by: [ song.artist, tape && tape.date ].filter( Boolean ).join( ', ' ),
	}, dial, n );
}
</script>

<template>
	<div v-if="track" class="rate-song">
		<div v-for="d in DIALS" :key="d.key" class="rate-dial" :class="d.key" role="group"
			:aria-label="d.name + ( said[ d.key ] ? ', ' + said[ d.key ] + ' of ' + MOST : ', not rated' )">
			<span class="rate-mark" aria-hidden="true">{{ d.mark }}</span>
			<button v-for="n in MOST" :key="n" type="button" :class="{ on: n <= ( said[ d.key ] || 0 ) }"
				:aria-pressed="String( said[ d.key ] === n )" :aria-label="`${ d.name } ${ n }`"
				:title="`${ d.name }: ${ n }, ${ WORDS[ d.key ][ n ] }` + ( said[ d.key ] === n ? ' (press to take it back)' : '' )"
				@click="tap( d.key, n )"></button>
		</div>
		<a v-if="account.name === null && rated" class="rate-end" :href="loginHref( { track } )"
			title="Kept in this browser. Sign in, and it goes on your ratings page.">sign in</a>
		<button v-else-if="ratings.state === 'error'" type="button" class="rate-end wrong"
			:title="'Kept in this browser; the wiki did not take it: ' + ratings.trouble + '. Press to try again.'" @click="ratings.save()">retry</button>
		<a v-else-if="page && ratings.any" class="rate-end" :href="page" target="_blank" rel="noopener"
			title="Your ratings, on your own page. Anybody can read them.">mine</a>
	</div>
</template>
