<!--
 * Your rabbithole: where you have been, and how you got here.
 *
 * Justin, 11 Nov 2026: "reliably shows the user where they've been and how
 * they got where they are." The walk (stores/walk.js) is every recording
 * you have listened to, oldest first, each saying who you followed to
 * reach it, kept across a refresh.
 *
 * Justin, 15 Nov 2026: drawn with "the same UI we've built for this
 * explorer", a little collapsed view in the player (the song on now, and
 * one or two before it), and the whole of it when it opens, "more like a
 * flow chart than a constellation". So it is the connectome's own graph
 * (/bacon?walk), in a frame: the songs are its circles, the
 * picker you followed is the tag on the line between two of them, gold is
 * a Permanent Release and nothing else. In the sidebar the frame shows the
 * last few steps; in the bottom bar there is no room for them, and a tab
 * stands for it. The whole of it is a graph of the pane's, like any other
 * (stores/pane.js openWalk): a click here goes to it, and so does one on
 * the path through a song's graph. It opened into a drawer of its own over
 * the page (Justin, #connectome, 31 Dec 2026, 20:57Z, of that path: "It
 * seems like it ought to be unified with the view that occurs if I click
 * the rabbithole card").
 *
 * The frame and the player talk by postMessage, same origin only: the
 * player says what the walk is, what is on and whether it plays.
-->
<script setup>
import { computed, ref, watch } from 'vue';
import { useLayoutStore } from '../stores/layout.js';
import { useWalkStore, aheadOf, leadLeft } from '../stores/walk.js';
import { usePlayerStore } from '../stores/player.js';
import { usePickerStore } from '../stores/picker.js';
import { usePaneStore } from '../stores/pane.js';
import { walkMessage } from '../wiki/graph-frame.js';
import { useTogetherStore } from '../stores/together.js';
import KeepRabbithole from './KeepRabbithole.vue';
import { night } from '../night.js';

const walk = useWalkStore();
const layout = useLayoutStore();
const player = usePlayerStore();
const picker = usePickerStore();
const pane = usePaneStore();
const together = useTogetherStore();

/** Just pressed: the link went to the clipboard, or couldn't. */
const copied = ref( null );

/** What the button says: Dig together, or how many of you are. It is in the bar's list too, where phones have it (WhosListening.vue). */
const shareSays = computed( () => {
	// short: the sidebar is 277px, and the row holds the rabbithole's name and the way to the whole of it as well
	if ( copied.value !== null ) {
		return copied.value ? 'copied' : 'in the address';
	}
	return together.room ? '👥 ' + together.many : together.along ? 'start my own' : 'dig together';
} );
/** And what it does, over it. Digging along, it is off their dig and into one of this listener's own. */
const shareDoes = computed( () => ( together.room ? 'Digging together: ' + together.link + ' (a click copies it again)' :
	( together.along ? 'You’re digging along, and they pick. This starts a dig of your own from here' : 'Dig together' ) + ': a link that puts whoever opens it in this rabbithole with you, the same songs for all of you, and any of you picks' ) );

async function shareIt() {
	copied.value = await together.share();
}

/** The graph's own page, in its "your rabbithole" view, told it is Rabbithole's. */
const SRC = '/bacon?walk=mini&host=rabbithole';

const frame = ref( null );

/** The songs queued after the one on now, with how each is reached: drawn ahead of where you are. Along with somebody, all
 *  that is ahead of them, of which only the next few are queued here (along.js AHEAD). */
const ahead = computed( () => together.ahead || aheadOf( player.upNext, walk.markOf, picker.ours ) );
/** The song's last seconds, counted by the second: said each second of them, so a seek in them is heard; -1 before. */
const leadTick = computed( () => {
	const left = leadLeft( player.time, player.duration );
	return left === null ? -1 : Math.ceil( left );
} );

/** What the graph is told: the walk, the song on now, and whether it plays. */
function say() {
	const win = frame.value && frame.value.contentWindow;
	if ( ! win ) {
		return;
	}
	win.postMessage( walkMessage( {
		hops: walk.hops,
		ahead: ahead.value,
		lead: leadLeft( player.time, player.duration ),
		// Every line says why it connects (Justin, 15 Nov 2026); the word is
		// on the hop, and who is chased goes with it, so the view can show
		// the one being followed (Justin: the chased picker, "very super
		// bigly highlighted" in the connectome).
		chasing: picker.following || null,
		chaseMode: picker.mode || null,
		now: ( player.song && player.song._trackCid ) || null,
		nowSong: ( player.song && player.song.title ) || null,
		nowNight: ( player.song && player.song._night ) || null,
		playing: player.playing,
		mode: 'mini',
		night: night.value,
		at: walk.at,
	} ), window.location.origin );
}

watch( () => [ walk.hops, ahead.value, leadTick.value, player.song && player.song._trackCid, player.playing, picker.following, picker.mode, night.value, walk.at ], say, { deep: true } );
</script>

<template>
	<div class="walk-trail" v-if="walk.hops.length">
		<!-- In the bar: a tab, and no steps. -->
		<button class="walk-tab" v-if="layout.isBar" @click="pane.openWalk()" title="Your rabbithole: where you have been, and how you got here">🐇</button>
		<!-- ⭐ keep (Skyler, #general, 18 Dec 2026): onto your shelf on PickiPedia, and into the Trophy case -->
		<KeepRabbithole v-if="layout.isBar" />
		<div class="walk-label" v-else>
			<span title="Your rabbithole">🐇 {{ walk.name || 'Your rabbithole' }}</span>
			<!-- "Share this rabbithole" (Justin, #connectome, 17 Dec 2026, 01:23Z), called Dig together since 30 Dec: a link that puts whoever opens it in this one, the same songs for all -->
			<KeepRabbithole />
			<button class="walk-share" :class="{ on: !! together.room }" @click="shareIt" @mouseleave="copied = null" @blur="copied = null" :aria-label="together.room ? 'Digging together, ' + together.many + ': copy the link again' : together.along ? 'Start a dig of your own, to dig together' : 'Dig together'" :title="shareDoes">{{ shareSays }}</button>
			<button class="walk-more" @click="pane.openWalk()" aria-label="The whole of your rabbithole" title="The whole of your rabbithole">open ▸</button>
		</div>
		<div class="walk-frame" v-if="!layout.isBar" role="region" aria-label="Your rabbithole">
			<iframe ref="frame" :src="SRC" title="Your rabbithole" @load="say" />
			<button class="walk-cover" @click="pane.openWalk()" aria-label="Open your rabbithole" />
		</div>
	</div>
</template>

<style>
/* In the dock: a label, and the last few steps. */
.walk-trail { border-top: 1px solid #e3e2de; padding-top: .4em; margin-top: .4em; font-size: 12px; }
.walk-label { display: flex; flex-wrap: wrap; align-items: baseline; gap: .4em; font-weight: 600; }
.walk-label > span, .walk-more { white-space: nowrap; }
.walk-label .keep-rh { margin-left: auto; }
.walk-share { flex: none; white-space: nowrap; background: none; border: 1px solid #c9c6bd; border-radius: 9px; font: inherit; font-size: 0.85em; color: #52514e; cursor: pointer; padding: 0 5px; }
.walk-share.on { border-color: #4a7c59; color: #4a7c59; font-weight: 600; }
.walk-share:hover { text-decoration: underline; }
.walk-more { margin-left: 4px; background: none; border: none; font: inherit; font-weight: 400; color: #52514e; cursor: pointer; padding: 2px 0; }
.walk-more:hover { text-decoration: underline; }
.walk-frame { position: relative; height: 172px; margin-top: 4px; }
.walk-frame iframe { display: block; width: 100%; height: 100%; border: 0; background: transparent; }
.walk-cover { position: absolute; inset: 0; width: 100%; height: 100%; background: none; border: 0; padding: 0; cursor: pointer; }
.walk-cover:focus-visible { outline: 2px solid #4a7c59; outline-offset: -2px; }

/* In the bar: a small tab at the right end. */
body.bottom-bar .walk-trail { order: 80; border: none; margin: 0; padding: 0 6px; align-self: center; flex: none; }
.walk-tab { padding: 4px 8px; border: 1px solid #c9d6cc; border-radius: 6px; background: #f3f6f3; font: inherit; cursor: pointer; }
</style>
