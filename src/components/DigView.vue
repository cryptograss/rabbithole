<!--
 * A dig looked at: somebody's rabbithole, whole, as they dig it.
 *
 * Justin, #connectome, 30 Dec 2026, 02:56Z: "Why only see what's next? Isn't
 * the whole point to share the rabbithole, including the experience of
 * digging it?" So it is the drawing they have of it themselves (WalkTrail.vue,
 * the graph's /bacon?walk): the songs it came by, the picker followed from
 * each to the next and why, where they are, playing or paused, whom they
 * chase, and what is ahead; and it moves as they do (stores/look.js). It says
 * whose it is where yours says "you".
 *
 * It opens over the page from the list of digs (WhosListening.vue), or by a
 * name pressed on a graph, and there is dig along to do in it, and "Say hey"
 * where they are on the song this listener is on (DigTalk.vue). A song pressed in it plays here, asking first
 * over one of yours, as from any graph.
-->
<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useHereStore } from '../stores/here.js';
import { useLayoutStore } from '../stores/layout.js';
import { useLookStore } from '../stores/look.js';
import { usePaneStore } from '../stores/pane.js';
import { usePickerStore } from '../stores/picker.js';
import { useTalkStore } from '../stores/talk.js';
import { useTogetherStore } from '../stores/together.js';
import { drawerDoes } from '../stores/walk.js';
import { walkMessage } from '../wiki/graph-frame.js';
import { askOrPlay, playWay } from '../wiki/queue.js';
import { lookSays } from '../here.js';
import { night } from '../night.js';

const here = useHereStore();
const layout = useLayoutStore();
const look = useLookStore();
const pane = usePaneStore();
const picker = usePickerStore();
const talk = useTalkStore();
const together = useTogetherStore();

/** The graph's own page, in its walk view, told that it is Rabbithole's and that the walk is somebody else's. */
const SRC = '/bacon?walk=full&host=rabbithole&whose=1';
const frame = ref( null );
const way = computed( () => look.heard && look.heard.rabbithole );
const says = computed( () => lookSays( look.row, look.at && look.at.name, way.value && way.value.chasing, look.heard ? ! look.heard.now.playing : undefined,
	( way.value && way.value.name ) || ( look.row && look.row.name ) ) );
const line = computed( () => ( look.over ? 'over: they have shut it' : says.value.line ) );

function say() {
	const win = frame.value && frame.value.contentWindow;
	if ( ! win || ! way.value ) {
		return;
	}
	const { now } = look.heard, { hops, at, ahead, chasing, mode } = way.value;
	win.postMessage( walkMessage( { hops, at, ahead, chasing, chaseMode: mode, now: now.cid, nowSong: hops[ at ].song, playing: now.playing && ! look.over, night: night.value, whose: says.value } ),
		window.location.origin );
}
watch( () => [ look.heard, look.over, says.value.title, says.value.here, night.value ], say );

const warned = ( what ) => ( err ) => console.warn( what, err );
/** What the graph asks. Their steps are no steps of this listener's: a song of theirs is played as any graph's is. */
function onMessage( e ) {
	if ( e.origin !== window.location.origin || ! frame.value || e.source !== frame.value.contentWindow ) {
		return;
	}
	const does = drawerDoes( e.data );
	if ( ! does ) {
		return;
	}
	if ( does.play ) {
		askOrPlay( does.play, does.via, does.song ).catch( warned( 'Could not play it:' ) );
	}
	if ( does.way ) {
		playWay( does.way, { why: does.why || null, title: does.title || null } ).catch( warned( 'Could not play that:' ) );
	}
	if ( does.rabbit && ! does.auto ) {
		( does.now ? picker.play( does.rabbit ) : picker.chase( does.rabbit ) ).catch( warned( 'Could not send the rabbit there:' ) );
	}
	if ( does.page ) {
		layout.stopTraversing();
		pane.open( does.page );
	}
	if ( does.close ) {
		look.close();
	}
}

/** Along with them from here: their rabbithole is this listener's too, and stands in the player as it does here. */
function along() {
	layout.openDock();
	together.follow( { key: look.row.along, name: look.row.by } );
	look.close();
}

/** On the same song as this listener, or in their own dig: they hear what is said (stores/talk.js). */
function hey() {
	look.close();
	talk.open();
}

const onKey = ( e ) => {
	if ( e.key === 'Escape' ) {
		look.close();
	}
};
onMounted( () => {
	window.addEventListener( 'message', onMessage );
	window.addEventListener( 'keydown', onKey );
	here.look();
} );
onBeforeUnmount( () => {
	window.removeEventListener( 'message', onMessage );
	window.removeEventListener( 'keydown', onKey );
} );
</script>

<template>
	<div class="dig-shade" @click="look.close()" />
	<div class="dig-view" role="dialog" :aria-label="says.title">
		<div class="dig-bar">
			<span class="dig-who" role="status">{{ line }}</span>
			<button v-if="look.at && ! look.over && talk.reaches( look.at.id )" type="button" class="rh-search-act along" title="They hear you: say something" @click="hey">Say hey</button>
			<button v-if="look.row && look.row.along && ! look.over" type="button" class="rh-search-act along" title="Hear it with them, song after song, until you play something else" @click="along">Dig along</button>
			<button type="button" class="rh-search-act" aria-label="Close" @click="look.close()">✕</button>
		</div>
		<iframe ref="frame" :src="SRC" :title="says.title" @load="say" />
	</div>
</template>

<style>
.dig-shade { position: fixed; inset: 0; background: rgba(20, 30, 22, .28); z-index: 400; }
.dig-view { position: fixed; top: 0; right: 0; bottom: 0; width: min(920px, 100vw); box-sizing: border-box; display: flex; flex-direction: column; background: #fcfcfb; color: #2b2119;
	border-left: 2px solid #4a7c59; box-shadow: -6px 0 22px rgba(0,0,0,.22); z-index: 401; }
.dig-bar { flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: #eaf1ea; color: #2f5039; font-size: 13px; }
.dig-who { flex: 1; min-width: 0; }
.dig-view iframe { flex: 1; min-height: 0; width: 100%; border: 0; background: transparent; }
.rh-night .dig-view { background: #161310; border-left-color: #5f9670; }
.rh-night .dig-bar { background: #1f2a22; color: #b5d6be; }
</style>
