<script setup>
/*
 * One release's own page. It was delivery-kid's page for each thing
 * (/?v=<cid>, the address kept here); in Rabbithole it is where a video's
 * picture stands while it plays (stores/stage.js), with what the bacon
 * graph makes of it, who is in it, and what was said of it on Tidings.
 *
 * Justin, #rabbithole, 15 Dec 2026, 18:36Z: "bacon graphs on video pages",
 * "Comments for videos that are shared if they are posted as tidings".
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { ago, blockLabel, bytes, clock, magnet, playsInRabbithole, wikiPage } from '../../deliveries/catalog.js';
import { DELIVERY, MAGENTA, WIKI } from '../../deliveries/config.js';
import kevin from '../../images/kevin-bacon.jpg';
import { recordFace } from '../../deliveries/wiki.js';
import { GRAPH_PATH } from '../../wiki/graph-frame.js';
import { frameSrc } from '../../shell.js';
import { nightId } from '../../wiki/video.js';
import { releaseLink, wikiPath } from '../../wiki/urls.js';
import { askFirst, queueBehind, queueTrack } from '../../wiki/queue.js';
import { useDeliveriesStore } from '../../stores/deliveries.js';
import { usePlayerStore } from '../../stores/player.js';
import { useSongStore } from '../../stores/song.js';
import { useStageStore } from '../../stores/stage.js';
import DeliveryTile from './DeliveryTile.vue';

const props = defineProps( {
	cid: { type: String, required: true },
} );

const deliveries = useDeliveriesStore();
const player = usePlayerStore();
const songs = useSongStore();
const stage = useStageStore();

onMounted( () => deliveries.load() );

const item = computed( () => deliveries.byCid( props.cid ) );
const on = computed( () => !! player.song && player.song._trackCid === props.cid );
const plays = computed( () => !! item.value && ( item.value.kind === 'video' || playsInRabbithole( item.value ) ) );
const queued = computed( () => songs.queuedCids.includes( props.cid ) );
const pickers = computed( () => deliveries.nights[ props.cid ] || 0 );
const graphAt = computed( () => GRAPH_PATH + '?' + new URLSearchParams( { m: nightId( props.cid ) } ) );

/* The stage: offered while this page shows a video, taken back when it goes. */
const stageEl = ref( null );
watch( [ stageEl, () => props.cid, () => item.value && item.value.kind ], ( [ el, cid, kind ], old ) => {
	if ( old && old[ 0 ] && old[ 0 ] !== el ) {
		stage.withdraw( old[ 0 ] );
	}
	if ( el && kind === 'video' ) {
		stage.offer( el, cid );
	}
}, { immediate: true, flush: 'post' } );
onBeforeUnmount( () => stage.withdraw( stageEl.value ) );

const busy = ref( false );
const trouble = ref( '' );
const shownAnyway = ref( false );
const copied = ref( false );

/*
 * Play, here or on one of a record's songs. With something else on, it asks first -- now, next, or a chase to
 * here -- as every play button does (wiki/queue.js, askFirst; Justin, #rabbithole, 17 Dec 2026, 01:33Z).
 */
async function play( cid = props.cid ) {
	if ( busy.value ) {
		return;
	}
	if ( cid === props.cid && on.value ) {
		player.togglePlay();
		return;
	}
	const asked = deliveries.byCid( cid ) || ( item.value.tracks || [] ).find( ( t ) => t.cid === cid );
	if ( askFirst( cid, { name: ( asked && asked.title ) || null } ) ) {
		return;
	}
	busy.value = true;
	trouble.value = '';
	try {
		await songs.playCid( cid, { play: true } );
	} catch ( err ) {
		trouble.value = 'This would not load: ' + ( err.message || err );
	} finally {
		busy.value = false;
	}
}

/** Up next: next means next, and the walk is told how it was reached (wiki/queue.js, queueTrack). */
async function queue( cid = props.cid ) {
	trouble.value = '';
	if ( ! await queueTrack( cid ) ) {
		trouble.value = 'This would not load.';
	}
}

/**
 * A record, played through: its first song now, the rest behind it in the record's own order. With something
 * else on, the question is about the record: whichever answer, the rest follows its first song.
 */
async function playRecord() {
	const [ first, ...rest ] = item.value.tracks.map( ( t ) => t.cid );
	if ( ! first || busy.value ) {
		return;
	}
	if ( askFirst( first, { name: item.value.title, rest } ) ) {
		return;
	}
	await play( first );
	await queueBehind( rest, 'record', { after: first } );
}

/* A record's face, and a song's record. */
const cover = ref( null );
const article = ref( null );
watch( () => [ props.cid, item.value && item.value.kind ], () => {
	cover.value = null;
	article.value = null;
	shownAnyway.value = false;
	copied.value = false;
	trouble.value = '';
	const it = item.value;
	const record = it && ( it.kind === 'record' ? it.cid : ( it.kind === 'track' ? it.parent : null ) );
	if ( record ) {
		const asked = props.cid;
		recordFace( record ).then( ( face ) => {
			if ( props.cid === asked ) {
				cover.value = face.cover;
				article.value = face.page;
			}
		} );
	}
}, { immediate: true } );

const parent = computed( () => ( item.value && item.value.parent && deliveries.byCid( item.value.parent ) ) || null );
const poster = computed( () => {
	const it = item.value;
	if ( ! it || ( it.warning && ! shownAnyway.value ) ) {
		return null;
	}
	return it.poster || cover.value;
} );

/*
 * What was said of it on Tidings, where it was shared there: asked afresh each time this page opens (the
 * deliveries store keeps the answer, which the corner picture reads too).
 */
const talk = computed( () => deliveries.talks[ props.cid ] || null );
const talkAsked = computed( () => props.cid in deliveries.talks );
watch( () => props.cid, ( cid ) => deliveries.askTalk( cid, { again: true } ), { immediate: true } );

/*
 * Its talk, brought into view: by the button beside Play, and when the page was opened for its talk (the
 * corner picture's own button, deliveries.open's `talk`).
 */
const talkEl = ref( null );
function showTalk() {
	if ( talkEl.value && talkEl.value.scrollIntoView ) {
		talkEl.value.scrollIntoView( { behavior: 'smooth', block: 'start' } );
	}
}
watch( () => [ deliveries.toTalk, talkEl.value, talkAsked.value ], ( [ to, el, asked ] ) => {
	if ( to === props.cid && el && asked ) {
		deliveries.toTalk = null;
		nextTick( showTalk );
	}
}, { immediate: true, flush: 'post' } );

/** More of the same people: other releases with any of this one's performers, most shared first. */
const kin = computed( () => {
	const it = item.value;
	if ( ! it || ! it.performers.length || ! deliveries.catalog ) {
		return [];
	}
	const mine = new Set( it.performers );
	return deliveries.catalog.items
		.filter( ( other ) => other.cid !== it.cid && other.performers.some( ( p ) => mine.has( p ) ) )
		.map( ( other ) => ( { other, shared: other.performers.filter( ( p ) => mine.has( p ) ).length } ) )
		.sort( ( a, b ) => b.shared - a.shared )
		.slice( 0, 6 )
		.map( ( x ) => x.other );
} );

async function share() {
	const link = releaseLink( props.cid, WIKI );
	try {
		await navigator.clipboard.writeText( link );
		// Says so until the page is another release's: no timer takes the word back (tests/shell/product.test.js).
		copied.value = true;
	} catch ( err ) {
		window.prompt( 'A link to this:', link );
	}
}

const KIND = { video: 'Video', record: 'Record', track: 'Song', audio: 'Song', image: 'Picture', other: 'File' };
</script>

<template>
	<div class="dk dk-release">
		<p class="dk-crumb"><button type="button" class="dk-link" @click="deliveries.front()">← Deliveries</button></p>
		<p v-if="!item && !deliveries.catalog" class="dk-note">Reading the deliveries…</p>
		<p v-else-if="!item" class="dk-note">delivery-kid has nothing by that name.
			<a :href="WIKI + '/wiki/Release:' + cid" target="_blank" rel="noopener">Look for its page on PickiPedia</a>.</p>
		<template v-else>
			<!-- A video: the stage. The picture stands here while it plays (VideoStage.vue); until then, its still. -->
			<div v-if="item.kind === 'video'" class="rel-stage-wrap" :class="{ upright: item.upright }">
				<div ref="stageEl" class="rel-stage">
					<template v-if="!on">
						<img v-if="poster" class="rel-poster" :src="poster" alt="">
						<p v-if="item.warning && !shownAnyway" class="rel-warning">⚠ {{ item.warning }}
							<button type="button" class="dk-link" @click="shownAnyway = true">Show its picture</button></p>
						<button type="button" class="rel-bigplay" :disabled="busy" :aria-label="'Play ' + item.title" @click="play()">
							<span v-if="busy" class="rel-spin" aria-hidden="true"></span><span v-else aria-hidden="true">▶</span>
						</button>
						<p v-if="busy" class="rel-fetching">Fetching its sound…</p>
					</template>
				</div>
			</div>
			<img v-else-if="item.kind === 'image' && poster" class="rel-image" :src="poster" :alt="item.title">

			<div class="rel-head">
				<img v-if="item.kind !== 'video' && item.kind !== 'image' && poster" class="rel-cover" :src="poster" alt="">
				<div class="rel-head-words">
					<p class="rel-kind">{{ KIND[ item.kind ] || 'File' }}<template v-if="parent"> · on
						<a :href="'?v=' + parent.cid" @click.prevent.stop="deliveries.open( parent.cid )">{{ parent.title }}</a></template></p>
					<h1 class="rel-title">{{ item.title }}</h1>
					<p class="rel-meta">
						<template v-if="item.by">sent by <a :href="wikiPath( 'User:' + item.by )">{{ item.by }}</a> · </template>
						<span :title="item.at || ''">{{ ago( item.at ) }}</span>
						<template v-if="item.block"> · {{ blockLabel( item.block ) }}</template>
						<template v-if="item.duration"> · {{ clock( item.duration ) }}</template>
						<template v-if="item.venue"> · {{ item.venue }}</template>
					</p>
					<div class="rel-acts">
						<button v-if="plays" type="button" class="dk-btn primary" :disabled="busy" @click="play()">
							{{ on && player.playing ? '❚❚ Pause' : ( busy ? '… Loading' : '▶ Play' ) }}</button>
						<button v-if="item.kind === 'record' && item.tracks.length" type="button" class="dk-btn primary" :disabled="busy" @click="playRecord">▶ Play the record</button>
						<button v-if="plays && !on" type="button" class="dk-btn" :disabled="queued" @click="queue()">{{ queued ? '✓ Lined up' : '＋ Up next' }}</button>
						<a v-if="pickers" class="dk-btn" :href="graphAt"><img class="dk-kevin" :src="kevin" alt="" width="16" height="16"> Bacon graph</a>
						<button v-if="talk" type="button" class="dk-btn rel-totalk" title="What was said of this on Tidings" @click="showTalk">💬 {{ talk.comments }} said</button>
						<button type="button" class="dk-btn" @click="share">{{ copied ? '✓ Copied' : '🔗 Share' }}</button>
					</div>
					<p v-if="trouble" class="dk-note">{{ trouble }}</p>
				</div>
			</div>

			<div class="rel-body">
				<div class="rel-main">
					<p v-if="item.description" class="rel-desc">{{ item.description }}</p>

					<section v-if="item.performers.length" class="rel-sec">
						<h2>{{ item.kind === 'video' ? 'In this video' : 'On this' }}</h2>
						<p class="rel-people">
							<a v-for="name in item.performers" :key="name" class="rel-person" :href="wikiPath( name )">{{ name }}</a>
						</p>
					</section>

					<section v-if="item.kind === 'record' && item.tracks.length" class="rel-sec">
						<h2>Songs</h2>
						<ol class="rel-tracks">
							<li v-for="t in item.tracks" :key="t.cid" :class="{ on: player.song && player.song._trackCid === t.cid }">
								<button type="button" class="rel-track-play" :title="'Play ' + t.title" @click="play( t.cid )">▶</button>
								<a :href="'?v=' + t.cid" @click.prevent.stop="deliveries.open( t.cid )">{{ ( deliveries.byCid( t.cid ) || t ).title }}</a>
								<button type="button" class="rel-track-queue" title="Play after what is on" @click="queue( t.cid )">＋</button>
							</li>
						</ol>
					</section>

					<!-- What the bacon graph makes of this video: its night, drawn. Pressed, the pane goes to the graph
					     itself, and the picture follows to the corner. -->
					<section v-if="pickers" class="rel-sec">
						<h2><img class="dk-kevin" :src="kevin" alt="" width="16" height="16"> Its bacon graph <span class="rel-count">{{ pickers }} pickers</span></h2>
						<a class="rel-graph" :href="graphAt" :aria-label="'Open the bacon graph of ' + item.title">
							<iframe :src="frameSrc( graphAt )" data-preview="1" title="" tabindex="-1" loading="lazy" aria-hidden="true"></iframe>
							<span class="rel-graph-go"><span class="rel-graph-word">Explore this graph →</span></span>
						</a>
					</section>
					<p v-else-if="item.kind === 'video' && item.performers.length < 2" class="rel-hint">
						A video with two pickers or more named on <a :href="wikiPage( item.page )" target="_blank" rel="noopener">its Release page</a>
						gets a bacon graph here.</p>

					<section v-if="kin.length" class="rel-sec">
						<h2>More with these pickers</h2>
						<div class="dk-grid small">
							<DeliveryTile v-for="other in kin" :key="other.cid" :item="other" />
						</div>
					</section>
				</div>

				<aside class="rel-side">
					<section ref="talkEl" class="rel-sec rel-talk">
						<h2>On Tidings <span v-if="talk" class="rel-count">▲ {{ talk.score }} · {{ talk.comments }} said</span></h2>
						<template v-if="talk">
							<ol class="rel-said">
								<li v-for="line in talk.recent" :key="line.href" :class="line.kind">
									<p class="rel-who"><b :style="line.colour ? 'color:' + line.colour : ''">{{ line.who }}</b>
										<a :href="line.href" target="_blank" rel="noopener">{{ ago( line.at ) }}</a></p>
									<p class="rel-text">{{ line.text }}</p>
								</li>
							</ol>
							<p v-if="!talk.recent || !talk.recent.length" class="rel-hint">Shared, and nothing said yet.</p>
							<a class="dk-btn" :href="talk.tiding" target="_blank" rel="noopener">Say something on Tidings ↗</a>
						</template>
						<p v-else-if="talkAsked" class="rel-hint">Not shared on <a :href="MAGENTA + '/tidings/'" target="_blank" rel="noopener">Tidings</a> yet.
							Once it is, what's said there shows here.</p>
					</section>

					<section class="rel-sec">
						<h2>The delivery</h2>
						<ul class="rel-facts">
							<li><a :href="wikiPage( item.page )" target="_blank" rel="noopener">Its Release page on PickiPedia ↗</a></li>
							<li v-if="article"><a :href="wikiPath( article )">{{ article }}</a></li>
							<li v-if="item.kind === 'video' && item.hls"><a :href="DELIVERY + '/download/' + item.cid + '/video'">Download the video</a> ·
								<a :href="DELIVERY + '/download/' + item.cid + '/audio'">its sound</a></li>
							<li v-if="magnet( item )"><a :href="magnet( item )">Magnet link</a><template v-if="item.size"> · {{ bytes( item.size ) }}</template></li>
							<li class="rel-cid" :title="item.cid">{{ item.cid }}</li>
						</ul>
					</section>
				</aside>
			</div>
		</template>
	</div>
</template>
