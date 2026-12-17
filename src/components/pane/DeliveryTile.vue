<script setup>
/*
 * One release in the deliveries: its picture, what it is, who is in it.
 * Pressed, it opens its own page; its two small buttons play it now or
 * line it up after what is playing, a video among songs or a song among
 * videos, since they are one queue (wiki/video.js). Play, pressed while
 * something else is on, asks first, as every play button does
 * (wiki/queue.js, askFirst).
 */
import { computed, ref, watchEffect } from 'vue';

import { ago, clock, playsInRabbithole } from '../../deliveries/catalog.js';
import kevin from '../../images/kevin-bacon.jpg';
import { recordFace } from '../../deliveries/wiki.js';
import { releaseAddress } from '../../wiki/urls.js';
import { askFirst, queueTrack } from '../../wiki/queue.js';
import { useDeliveriesStore } from '../../stores/deliveries.js';
import { usePlayerStore } from '../../stores/player.js';
import { useSongStore } from '../../stores/song.js';

const props = defineProps( {
	item: { type: Object, required: true },
	hero: { type: Boolean, default: false },
} );

const deliveries = useDeliveriesStore();
const player = usePlayerStore();
const songs = useSongStore();

const KIND = { video: 'Video', record: 'Record', track: 'Song', audio: 'Song', image: 'Picture', other: 'File' };

const plays = computed( () => props.item.kind === 'video' || playsInRabbithole( props.item ) );
const on = computed( () => !! player.song && player.song._trackCid === props.item.cid );
const queued = computed( () => songs.queuedCids.includes( props.item.cid ) );
const pickers = computed( () => deliveries.nights[ props.item.cid ] || 0 );
const busy = ref( false );
const bare = ref( true );
const cover = ref( null );

// A record's face is found the long way round (its article's first picture); a song wears its record's.
watchEffect( () => {
	const item = props.item;
	cover.value = item.warning ? null : ( item.poster || null );
	const record = item.kind === 'record' ? item.cid : ( item.kind === 'track' ? item.parent : null );
	if ( ! item.poster && record ) {
		recordFace( record ).then( ( face ) => {
			if ( props.item === item && face.cover ) {
				cover.value = face.cover;
			}
		} );
	}
} );

const who = computed( () => {
	const item = props.item;
	if ( item.performers && item.performers.length ) {
		return item.performers.slice( 0, 4 ).join( ', ' ) + ( item.performers.length > 4 ? ' +' + ( item.performers.length - 4 ) : '' );
	}
	const record = item.parent && deliveries.byCid( item.parent );
	return record ? 'on ' + record.title : ( item.venue || '' );
} );

async function act( how ) {
	if ( busy.value ) {
		return;
	}
	if ( on.value && how === 'play' ) {
		player.togglePlay();
		return;
	}
	if ( how === 'play' && askFirst( props.item.cid, { name: props.item.title } ) ) {
		return;
	}
	busy.value = true;
	try {
		if ( how === 'play' ) {
			await songs.playCid( props.item.cid, { play: true } );
		} else {
			// Next means next, and the walk is told how it was reached (queueTrack).
			await queueTrack( props.item.cid );
		}
	} catch ( err ) {
		console.warn( 'Could not play', props.item.cid, err );
	} finally {
		busy.value = false;
	}
}
</script>

<template>
	<article class="dk-tile" :class="[ 'kind-' + item.kind, { hero, on, upright: item.upright } ]">
		<a class="dk-pic" :class="{ bare }" :href="releaseAddress( item.cid )" :aria-label="item.title"
			@click.prevent.stop="deliveries.open( item.cid )">
			<img v-if="cover" :src="cover" alt="" :loading="hero ? 'eager' : 'lazy'" decoding="async"
				@load="bare = false" @error="cover = null">
			<span v-if="item.warning" class="dk-warned">⚠ {{ item.warning }}</span>
			<span v-if="item.kind !== 'video'" class="dk-badge dk-kind">{{ KIND[ item.kind ] || 'File' }}</span>
			<span v-if="pickers" class="dk-badge dk-bacon" :title="pickers + ' pickers: this video is in the bacon graph'"><img class="dk-kevin" :src="kevin" alt="" width="14" height="14"> {{ pickers }}</span>
			<span v-if="item.kind === 'video' && item.duration" class="dk-badge dk-time">{{ clock( item.duration ) }}</span>
			<span v-if="on" class="dk-now" aria-label="Playing now"><i></i><i></i><i></i></span>
		</a>
		<div class="dk-words">
			<a class="dk-title" :href="releaseAddress( item.cid )" @click.prevent.stop="deliveries.open( item.cid )">{{ item.title }}</a>
			<p v-if="who" class="dk-line">{{ who }}</p>
			<p class="dk-line dk-dim">
				<template v-if="item.by">{{ item.by }} · </template>{{ ago( item.at ) }}
				<template v-if="item.kind === 'record' && item.tracks.length"> · {{ item.tracks.length }} songs</template>
			</p>
			<p v-if="hero && item.description" class="dk-blurb">{{ item.description }}</p>
		</div>
		<div v-if="plays" class="dk-acts">
			<button type="button" class="dk-act dk-play" :disabled="busy" :title="on && player.playing ? 'Pause' : 'Play now'"
				@click="act( 'play' )">{{ busy ? '…' : ( on && player.playing ? '❚❚' : '▶' ) }}<span v-if="hero"> {{ on && player.playing ? 'Pause' : 'Play' }}</span></button>
			<button v-if="!on" type="button" class="dk-act" :disabled="busy || queued" :title="queued ? 'Lined up' : 'Play after what is on'"
				@click="act( 'queue' )">{{ queued ? '✓' : '＋' }}<span v-if="hero"> {{ queued ? 'Lined up' : 'Up next' }}</span></button>
		</div>
	</article>
</template>
