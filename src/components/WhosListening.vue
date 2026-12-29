<script setup>
/*
 * How many people are listening, in the bar; pressed, what they are listening to.
 *
 * Justin, #connectome, 29 Dec 2026, 01:12Z: "I'd like for rabbithole to be a
 * little more multiplayer-by-default. For example, if others are listening,
 * I'd like to see what they're listening to. And I'd like to show how many
 * total people are listening."
 *
 * The count is everybody with a song playing, you too. The list hangs under
 * the bar as the search's answers do, and goes the same ways: others' songs
 * first, each with a play button and its bacon graph. Play is the play button
 * there is everywhere (queue.js askOrPlay): over a song of yours, it asks.
 * Nobody is named, and the box at the foot takes you out of it (stores/here.js).
 *
 * With nobody listening, or no relay to ask, there is no button: it stands
 * only while there is something behind it, or while it is where you would go
 * to be counted again.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { headline, named, onNow, people } from '../here.js';
import { searchFiles } from '../wiki/search.js';
import { askOrPlay } from '../wiki/queue.js';
import { useHereStore } from '../stores/here.js';
import { useLayoutStore } from '../stores/layout.js';
import { usePaneStore } from '../stores/pane.js';
import { useSongStore } from '../stores/song.js';

const here = useHereStore();
const layout = useLayoutStore();
const pane = usePaneStore();
const songs = useSongStore();

const open = ref( false );
const files = ref( null );
const box = ref( null );

const shown = computed( () => open.value || here.listening > 0 || ( here.listening !== null && ! here.counted ) );
const mine = computed( () => here.mine && here.mine.cid );
const known = computed( () => ( { ...files.value, charted: songs.charted } ) );
const list = computed( () => ( files.value ? onNow( here.said, mine.value, known.value ) : { rows: [], more: 0 } ) );
const says = computed( () => headline( here.listening, !! mine.value ) );

async function show() {
	open.value = true;
	here.look();
	files.value = await searchFiles();
}
function close() {
	open.value = false;
}

// A cut the graph has no line for is named by the wiki's own list, asked only where there is one.
watch( () => files.value && here.said && here.said.now.some( ( r ) => /^(Qm|ba)/.test( r.cid ) && ! named( r, files.value ) ), ( asked ) => {
	if ( asked ) {
		songs.chartedList();
	}
} );

function play( r ) {
	close();
	askOrPlay( r.cid ).catch( ( err ) => console.warn( 'Could not play it:', err ) );
}

/** Its bacon graph, in the pane. Going somewhere yourself ends traverse mode. */
function go( r ) {
	layout.stopTraversing();
	pane.openGraph( '/bacon' + r.graph, {}, { step: true } );
	close();
}

function onOutside( e ) {
	if ( open.value && box.value && ! box.value.contains( e.target ) ) {
		close();
	}
}
onMounted( () => document.addEventListener( 'pointerdown', onOutside, true ) );
onBeforeUnmount( () => document.removeEventListener( 'pointerdown', onOutside, true ) );
</script>

<template>
	<div v-if="shown" ref="box" class="rh-here" @keydown.esc="close">
		<button type="button" class="rh-bar-btn rh-here-btn" :aria-expanded="open" :title="says + ': what’s on'"
			:aria-label="says + ': what’s on'" @click="open ? close() : show()">
			<!-- The number, with headphones on. -->
			<span class="rh-here-n"><svg viewBox="0 0 24 22" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M2.6 12v-1.5a9.4 9 0 0 1 18.8 0V12" /><rect x="1" y="10.5" width="3.6" height="8" rx="1.5" /><rect x="19.4" y="10.5" width="3.6" height="8" rx="1.5" /></svg>{{ here.listening || 0 }}</span>
			<span class="rh-here-word">listening</span>
		</button>
		<div v-if="open" class="rh-search-results rh-here-list">
			<p class="rh-here-head" aria-live="polite">{{ says }}</p>
			<p v-if="! files && here.listening" class="rh-search-note">reading the songs…</p>
			<div v-for="r in list.rows" :key="r.cid" class="rh-search-row">
				<span class="rh-search-kind">{{ r.who }}</span>
				<span class="rh-search-what">
					<span class="rh-search-title">{{ r.title }}</span>
					<span v-if="r.line" class="rh-search-line">{{ r.line }}</span>
				</span>
				<span class="rh-search-acts">
					<button v-if="! r.you" type="button" class="rh-search-act play" title="Play it here" @click="play( r )">▶ Play</button>
					<button v-if="r.graph" type="button" class="rh-search-act" title="Its bacon graph, in the pane" @click="go( r )">Graph</button>
				</span>
			</div>
			<p v-if="files && list.more" class="rh-search-note rh-search-more">{{ list.rows.length ? 'and ' + list.more + ' more' : people( list.more ) }}, on something the bacon graphs don’t know</p>
			<label class="rh-here-count"><input type="checkbox" :checked="here.counted" @change="here.count( $event.target.checked )"> Count me, and show the song I’m on (never my name)</label>
		</div>
	</div>
</template>

<style>
.rh-here { flex: none; display: flex; align-items: center; }
.rh-here-btn { gap: 4px; padding-left: 5px; }
.rh-here-n { position: relative; min-width: 24px; box-sizing: border-box; height: 22px; padding: 7px 6px 0; font-size: 10.5px; line-height: 12px; letter-spacing: -.02em; text-align: center; font-variant-numeric: tabular-nums; }
.rh-here-n svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.rh-here-n path { fill: none; stroke: currentColor; stroke-width: 1.7; }
.rh-here-n rect { fill: currentColor; }
.rh-here-head { margin: 0; padding: 8px 10px; border-bottom: 1px solid #efe6da; font-weight: 600; }
.rh-here-list .rh-search-row { grid-template-columns: 4.2rem minmax( 0, 1fr ) auto; }
.rh-here-count { display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-top: 1px solid #efe6da; color: #6b4f3a; font-size: 12px; cursor: pointer; }
.rh-here-count input { margin: 0; }
.rh-night .rh-here-head { border-bottom-color: #2e2721; }
.rh-night .rh-here-count { border-top-color: #2e2721; color: #b9a58f; }
/* A bar short of room: the headphones and what they are on, with no chip round them. */
@media ( max-width: 1100px ) {
	.rh-here-word { display: none; }
	.rh-here-btn { padding: 0; min-width: 0; border: 0; background: none; }
}
/* The narrowest phones: the three ways home stay (Justin, 15 Dec 2026), and the FAQ gives this its place, as it did
   under 340px for the link that was in the bar once. */
@media ( max-width: 400px ) {
	.rh-bar-end:has( .rh-here ) { gap: 3px; }
	.rh-here-n { min-width: 22px; padding: 7px 4px 0; }
}
/* "Log in" is its mark a little sooner than at 400 (styles/app.css). */
@media ( min-width: 401px ) and ( max-width: 430px ) {
	.rabbithole-header:has( .rh-here ) .rh-login-word { display: none; }
	.rabbithole-header:has( .rh-here ) .rh-login-mark { display: block; }
	.rabbithole-header:has( .rh-here ) .rh-account.signed-out { padding: 2px 4px; }
}
@media ( max-width: 374px ) {
	.rabbithole-header:has( .rh-here ) { gap: 3px; }
	.rabbithole-header:has( .rh-here ) .traverse-pos { padding-left: 5px; padding-right: 5px; }
	.rabbithole-header:has( .rh-here ) .rh-account.signed-out { padding: 0 3px; }
	.rabbithole-header:has( .rh-here ) .rh-homes { gap: 1px; }
	.rabbithole-header:has( .rh-here ) #rh-bar-faq { padding: 0 2px; }
}
@media ( max-width: 359px ) {
	.rabbithole-header:has( .rh-here ) .traverse-pos { padding-left: 4px; padding-right: 4px; }
}
@media ( max-width: 339px ) {
	.rabbithole-header:has( .rh-here ) #rh-bar-faq { display: none; }
}
/* Just wide enough for the rocker's whole words: whoever is signed in is what is cut short, as on a phone, not "Bacon". */
@media ( min-width: 761px ) and ( max-width: 820px ) {
	.rabbithole-header:has( .rh-here ) { grid-template-columns: auto minmax( min-content, 1fr ) minmax( 0, auto ); }
}
@media ( max-width: 520px ) {
	.rh-here-list .rh-search-row { grid-template-columns: 3.6rem minmax( 0, 1fr ); }
}
</style>
