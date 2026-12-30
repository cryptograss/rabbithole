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
 * last few steps; a click opens it into a drawer over the page, the same
 * frame grown, never reloaded. In the bottom bar there is no room for the
 * steps: a tab opens the drawer from below.
 *
 * The frame and the player talk by postMessage, same origin only: the
 * player says what the walk is, what is on, whether it plays and whether
 * the drawer is open; the graph asks the player to open, to play a song
 * again, to open a page in the pane, or to start a new walk.
-->
<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { useLayoutStore } from '../stores/layout.js';
import { useWalkStore, drawerDoes, aheadOf, leadLeft } from '../stores/walk.js';
import { usePlayerStore } from '../stores/player.js';
import { usePickerStore } from '../stores/picker.js';
import { usePaneStore } from '../stores/pane.js';
import { walkMessage } from '../wiki/graph-frame.js';
import { useTogetherStore } from '../stores/together.js';
import KeepRabbithole from './KeepRabbithole.vue';
import { askOrPlay, playWay } from '../wiki/queue.js';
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

const open = computed( { get: () => layout.rabbithole, set: ( is ) => {
	layout.rabbithole = is;
} } );
const frame = ref( null );

/** The songs queued after the one on now, with how each is reached: drawn ahead of where you are. Along with somebody, all
 *  that is ahead of them, of which only the next few are queued here (along.js AHEAD). */
const ahead = computed( () => together.ahead || aheadOf( player.upNext, walk.markOf, picker.ours ) );
/** The song's last seconds, counted by the second: said each second of them, so a seek in them is heard; -1 before. */
const leadTick = computed( () => {
	const left = leadLeft( player.time, player.duration );
	return left === null ? -1 : Math.ceil( left );
} );

/** What the graph is told: the walk, the song on now, whether it plays, and how much room it has. */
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
		mode: open.value ? 'full' : 'mini',
		night: night.value,
		at: walk.at,
	} ), window.location.origin );
}

watch( () => [ walk.hops, ahead.value, leadTick.value, player.song && player.song._trackCid, player.playing, open.value, picker.following, picker.mode, night.value, walk.at ], say, { deep: true } );

/** What the graph asks of the player. Only the frame's own words count. */
function onMessage( e ) {
	if ( e.origin !== window.location.origin || ! frame.value || e.source !== frame.value.contentWindow ) {
		return;
	}
	const does = drawerDoes( e.data );
	if ( ! does ) {
		return;
	}
	if ( does.open ) {
		open.value = true;
	}
	if ( does.play ) {
		if ( does.step !== null && does.step !== undefined ) {
			// A song already in this walk, clicked where it sits: back in
			// the rabbithole, playing on the same way (Justin's item 40).
			picker.playHop( does.play, does.step );
		} else {
			// A road not taken, taken from the drawer: the walk says who was
			// followed to it, and if something is playing, it asks first.
			askOrPlay( does.play, does.via, does.song ).catch( ( err ) => console.warn( 'Could not play it:', err ) );
		}
	}
	if ( does.rabbit ) {
		// The rabbit on a picker's card in the graph, pressed: it goes to them, specified; or, the white rabbit
		// pressed, it is automatic again (stores/picker.js).
		if ( does.auto ) {
			picker.toAuto();
		} else {
			// `now`: the play button by their name, which asks first where a song is on (picker.js play)
			( does.now ? picker.play( does.rabbit ) : picker.chase( does.rabbit ) ).catch( ( err ) => console.warn( 'Could not send the rabbit there:', err ) );
		}
	}
	if ( does.way ) {
		// "Play this rabbithole": the songs along the way clicked through the graph (queue.js playWay).
		playWay( does.way, { why: does.why || null, title: does.title || null } ).catch( ( err ) => console.warn( 'Could not play that rabbithole:', err ) );
	}
	if ( does.page ) {
		layout.stopTraversing();
		pane.open( does.page );
	}
	if ( does.clear ) {
		// "Start a new rabbithole": close the one you are on and keep it —
		// a new one starts by itself at the next song played cold (Justin,
		// 15 Nov 2026), and a walked-out rabbithole is not thrown away.
		walk.close();
	}
	if ( does.close ) {
		open.value = false;
	}
}

/*
 * Where the drawer comes out from: the sidebar's right edge (the strip's own width, --rh-mini, when the
 * sidebar is folded to it), or the top of the bottom bar.
 */
const edge = computed( () => ( layout.isBar
	? { '--walk-left': '0px', '--walk-bottom': 'var(--rh-dock)' }
	: { '--walk-left': layout.minimized ? 'var(--rh-mini)' : 'var(--rh-side-width)', '--walk-bottom': '0px' } ) );

function onKey( e ) {
	if ( e.key === 'Escape' ) {
		open.value = false;
	}
}
watch( open, ( isOpen ) => {
	if ( isOpen ) {
		window.addEventListener( 'keydown', onKey );
	} else {
		window.removeEventListener( 'keydown', onKey );
	}
} );

onMounted( () => window.addEventListener( 'message', onMessage ) );
onBeforeUnmount( () => {
	window.removeEventListener( 'message', onMessage );
	window.removeEventListener( 'keydown', onKey );
} );
</script>

<template>
	<div class="walk-trail" v-if="walk.hops.length">
		<!-- In the bar: a tab; the steps wait in the drawer. -->
		<button class="walk-tab" v-if="layout.isBar" @click="open = !open" title="Your rabbithole: where you have been, and how you got here">🐇</button>
		<!-- ⭐ keep (Skyler, #general, 18 Dec 2026): onto your shelf on PickiPedia, and into the Trophy case -->
		<KeepRabbithole v-if="layout.isBar" />
		<div class="walk-label" v-else>
			<span>🐇 Your rabbithole</span>
			<!-- "Share this rabbithole" (Justin, #connectome, 17 Dec 2026, 01:23Z), called Dig together since 30 Dec: a link that puts whoever opens it in this one, the same songs for all -->
			<KeepRabbithole />
			<button class="walk-share" :class="{ on: !! together.room }" @click="shareIt" @mouseleave="copied = null" @blur="copied = null" :aria-label="together.room ? 'Digging together, ' + together.many + ': copy the link again' : together.along ? 'Start a dig of your own, to dig together' : 'Dig together'" :title="shareDoes">{{ shareSays }}</button>
			<button class="walk-more" @click="open = true" aria-label="The whole of your rabbithole" title="The whole of your rabbithole">open ▸</button>
		</div>
		<!-- The shade covers the page, never the player: Webamp's buttons work with the drawer open, and the drawer
		     follows them (Justin, #connectome, 17 Dec 2026, 04:09Z: "if you try to click something on webamp
		     (particularly 'next'), that you get kicked back out of the rabbithole modal and then have to click again.
		     Better is to click 'next' and have it update right before you"). -->
		<div class="walk-shade" v-if="open" :style="edge" @click="open = false" />
		<!-- One frame, in the dock and in the drawer alike: it grows, it isn't moved, so it never loads twice. -->
		<div class="walk-frame" :class="{ open, bar: layout.isBar }" :style="edge" role="region" aria-label="Your rabbithole">
			<iframe ref="frame" :src="SRC" title="Your rabbithole" @load="say" />
			<button class="walk-cover" v-if="!open && !layout.isBar" @click="open = true" aria-label="Open your rabbithole" />
			<button class="walk-close" v-if="open" @click="open = false" aria-label="Close">✕</button>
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

/* In the bar: a small tab at the right end; the frame waits, out of sight, for the drawer. */
body.bottom-bar .walk-trail { order: 80; border: none; margin: 0; padding: 0 6px; align-self: center; flex: none; }
.walk-tab { padding: 4px 8px; border: 1px solid #c9d6cc; border-radius: 6px; background: #f3f6f3; font: inherit; cursor: pointer; }
body.bottom-bar .walk-frame:not(.open) { position: fixed; left: -10000px; top: 0; width: 320px; height: 190px; }

/* The drawer, over the page: the same frame, grown. */
.walk-shade { position: fixed; top: 0; right: 0; bottom: var(--walk-bottom, 0px); left: var(--walk-left, 0px); background: rgba(20, 30, 22, .28); z-index: 400; }
.walk-frame.open { position: fixed; top: 0; bottom: 0; left: var(--walk-left, 0px); height: auto; margin: 0;
	width: min(920px, calc(100vw - var(--walk-left, 0px) - 24px)); background: #fcfcfb;
	border-right: 2px solid #4a7c59; box-shadow: 6px 0 22px rgba(0,0,0,.22); z-index: 401; }
.walk-frame.open.bar { top: auto; bottom: var(--walk-bottom, 0px); left: 0; right: 0; width: auto;
	height: min(640px, calc(100vh - var(--walk-bottom, 0px) - 16px)); border-right: none; border-top: 2px solid #4a7c59; border-radius: 14px 14px 0 0;
	box-shadow: 0 -6px 22px rgba(0,0,0,.22); overflow: hidden; }
.walk-close { position: absolute; top: 8px; right: 10px; width: 32px; height: 32px; border-radius: 16px;
	border: 1px solid #c3c2b7; background: #fcfcfb; font: 16px system-ui, sans-serif; color: #52514e; cursor: pointer; z-index: 2; }
.walk-close:hover { background: #f0efec; color: #0b0b0b; }
</style>
