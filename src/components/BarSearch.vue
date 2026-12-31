<script setup>
/*
 * The search box in the bar: a song, a picker, a show or a record, by name.
 *
 * Justin, #connectome, 16 Dec 2026, 03:10Z: "if I'm listening on rabbithole,
 * and I suddenly have a hankering for Terrapin Station ... how can I reliably
 * find it in order to chase there? Maybe we need a search box." And 03:51Z:
 * "yes want it." So a song found here can be played now, or chased to from
 * what is playing; a picker, a show or a record opens its bacon graph in the
 * pane, where its own play chip is. What it searches is wiki/search.js's.
 *
 * It stands at the bar's far end, before the three ways home: my pick, since
 * the middle is the Oracle's name and the near end the rocker. On a narrow
 * bar it is a magnifier that opens the box. The answers hang under the bar
 * while they're wanted, and go the moment one is taken, Esc, or a press
 * anywhere else.
 *
 * Their top line says what it is, from the moment the box opens (Justin,
 * #connectome, 16 Dec 2026, 19:24Z: "Let's put '❗search is early-alpha;
 * expect breakage' in the bacon search dialogue at the top.").
 *
 * The words typed may be of anything a thing is: a festival and a year, a
 * song and who played it (Justin, #connectome, 28 Dec 2026, 03:19Z: "my
 * inclination was to search '<name of festival I know she played at>
 * <year>', and that returned no results"; wiki/search.js seek). So the
 * answers say how they were read where it was not as typed: a word taken
 * for another, and, where nothing has every word, that these are the
 * closest, each with the words it lacks. A show that is a tape can be
 * played from here, for the listening: that is what he was after.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { settleArchive } from '../wiki/archive.js';
import { choicesSay } from '../wiki/choices.js';
import { searchFiles, seek } from '../wiki/search.js';
import { linedUp, playInstead, playWay, queueTrack, queueTrail, trailToTrack } from '../wiki/queue.js';
import { useLayoutStore } from '../stores/layout.js';
import { usePaneStore } from '../stores/pane.js';
import { useSongStore } from '../stores/song.js';

const layout = useLayoutStore();
const pane = usePaneStore();
const songs = useSongStore();

const typed = ref( '' );
const open = ref( false );
const data = ref( null );
const loading = ref( false );
const said = ref( {} );
const box = ref( null );
const input = ref( null );

const NOTHING = { rows: [], total: 0, closest: false, read: [] };
const found = computed( () => ( data.value ? seek( typed.value, data.value ) : NOTHING ) );
const results = computed( () => found.value.rows );
const more = computed( () => found.value.total - results.value.length );
/** What now, next and chase do, in the same words as the question's (wiki/choices.js). */
const says = computed( () => choicesSay( songs.current && songs.current.title, true, linedUp().length ) );
const playing = computed( () => !! songs.current );

async function load() {
	if ( data.value || loading.value ) {
		return;
	}
	loading.value = true;
	try {
		// Read through before the first word is typed, not on it.
		data.value = await searchFiles();
	} finally {
		loading.value = false;
	}
}

function show() {
	open.value = true;
	load();
	nextTick( () => input.value && input.value.focus() );
}

function close() {
	open.value = false;
	said.value = {};
}

const keyOf = ( r, i ) => r.kind + '|' + i + '|' + ( r.play || r.key || r.tape || r.title );

function sayFor( key ) {
	return ( message ) => {
		said.value = { ...said.value, [ key ]: message };
	};
}

/** The recording a row names: a song of a tape named whole is settled on that song first. */
const nameOf = ( r ) => ( r.song ? settleArchive( r.play, { song: r.song } ) : r.play );

/** A song, now: the player's own wait shows while it comes. With one on, in its place (queue.js playInstead). */
async function play( r, key ) {
	sayFor( key )( 'starting…' );
	let done = false;
	try {
		done = playing.value ? await playInstead( await nameOf( r ) ) : await playWay( [ { play: r.play, song: r.song } ] );
	} catch ( err ) {
		console.warn( 'Could not find that song:', err );
	}
	if ( done ) {
		close();
	} else {
		sayFor( key )( 'that one would not play' );
	}
}

/** A show that is a tape, for the listening: its menu -- the full show, or a song of it (queue.js playWay, ShowMenu.vue). */
async function playShow( r, key ) {
	sayFor( key )( 'reading the tape…' );
	const done = await playWay( [ { play: r.tape, whole: true } ], { why: 'show' } );
	if ( done ) {
		close();
	} else {
		sayFor( key )( 'that one would not play' );
	}
}

/** This song when the one on now ends. */
async function next( r, key ) {
	const say = sayFor( key );
	say( 'finding the song…' );
	try {
		say( await queueTrack( await nameOf( r ) ) ? 'plays next' : 'that one would not play' );
	} catch ( err ) {
		say( 'archive.org did not answer' );
	}
}

/** A rabbithole to this song, on the end of what is lined up (queue.js queueTrail). */
async function chase( r, key ) {
	const say = sayFor( key );
	let target = r.play;
	if ( r.song ) {
		say( 'finding the song…' );
		try {
			target = await nameOf( r );
		} catch ( err ) {
			say( 'archive.org did not answer' );
			return;
		}
	}
	// What came of it stays in the row ("2 hops, 3 queued"), until the box is put away.
	if ( r.cast ) {
		await queueTrail( target, say, { place: Object.fromEntries( r.cast.map( ( n ) => [ n, [] ] ) ), name: r.title } );
	} else {
		await trailToTrack( target, say );
	}
}

/** A picker, a show or a record: its bacon graph, in the pane. Going somewhere yourself ends traverse mode. */
function go( r ) {
	layout.stopTraversing();
	pane.openGraph( '/bacon?' + ( r.kind === 'picker' ? 'p=' + encodeURIComponent( r.title ) : 'm=' + encodeURIComponent( r.key ) ),
		{}, { step: true } );
	close();
}

function onEnter() {
	const r = results.value[ 0 ];
	if ( r ) {
		( r.kind === 'song' ? play( r, keyOf( r, 0 ) ) : r.key || r.kind === 'picker' ? go( r ) : playShow( r, keyOf( r, 0 ) ) );
	}
}

function onOutside( e ) {
	if ( open.value && box.value && ! box.value.contains( e.target ) ) {
		close();
	}
}
onMounted( () => document.addEventListener( 'pointerdown', onOutside, true ) );
onBeforeUnmount( () => document.removeEventListener( 'pointerdown', onOutside, true ) );

const KIND = { song: 'song', picker: 'picker', show: 'show', record: 'record' };
function lineOf( r ) {
	if ( r.kind === 'picker' ) {
		return '';
	}
	return [ r.by, r.date, r.place, r.with && 'with ' + r.with.join( ', ' ) ].filter( Boolean ).join( ' · ' );
}
/** Where nothing has every word and every answer lacks the same ones, they are said once, over the answers, not on each. */
const lacking = computed( () => {
	const first = found.value.closest && results.value.length ? ( results.value[ 0 ].miss || [] ).join( ', ' ) : '';
	return first && results.value.every( ( r ) => ( r.miss || [] ).join( ', ' ) === first ) ? first : '';
} );
/** What was taken for what: “strngs” read as “strings”. */
const readAs = computed( () => found.value.read.map( ( [ typedWord, known ] ) => '“' + typedWord + '” read as “' + known + '”' ).join( ', ' ) );
</script>

<template>
	<div ref="box" class="rh-search" :class="{ open }" @keydown.esc="close">
		<button v-if="! open" type="button" class="rh-bar-btn rh-search-btn" title="Find a song, a picker, a show or a record"
			aria-label="Search songs, pickers, shows and records" @click="show">
			<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><circle cx="6.5" cy="6.5" r="4.5" /><path d="M10 10l4.5 4.5" /></svg>
			<span class="rh-search-word">Search</span>
		</button>
		<input v-else ref="input" v-model="typed" class="rh-search-input" type="search" placeholder="Song, picker, festival, year…"
			aria-label="Search songs, pickers, shows and records" autocomplete="off" spellcheck="false"
			@keydown.enter.prevent="onEnter">
		<div v-if="open" class="rh-search-results" role="listbox">
			<p class="rh-search-alpha">❗search is early-alpha; expect breakage</p>
			<p v-if="typed.trim() && loading" class="rh-search-note">reading the songs…</p>
			<p v-else-if="typed.trim() && ! results.length" class="rh-search-note">Nothing by that name in the bacon graphs.</p>
			<p v-if="results.length && readAs" class="rh-search-note rh-search-read">{{ readAs }}</p>
			<p v-if="results.length && found.closest" class="rh-search-note rh-search-closest">{{
				lacking ? 'Nothing has every word. These are without ' + lacking + ':' : 'Nothing has every word. The closest:' }}</p>
			<div v-for="( r, i ) in results" :key="keyOf( r, i )" class="rh-search-row" :class="'k-' + r.kind" role="option">
				<span class="rh-search-kind">{{ KIND[ r.kind ] }}</span>
				<span class="rh-search-what">
					<span class="rh-search-title">{{ r.title }}</span>
					<span v-if="lineOf( r )" class="rh-search-line">{{ lineOf( r ) }}</span>
					<span v-if="! lacking && r.miss && r.miss.length" class="rh-search-miss">without {{ r.miss.join( ', ' ) }}</span>
					<span v-if="said[ keyOf( r, i ) ]" class="rh-search-said">{{ said[ keyOf( r, i ) ] }}</span>
				</span>
				<span class="rh-search-acts">
					<template v-if="r.kind === 'song'">
						<button type="button" class="rh-search-act play" :title="playing ? says.now : 'Play it'"
							@click="play( r, keyOf( r, i ) )">{{ playing ? '▶ Now' : '▶ Play' }}</button>
						<button v-if="playing" type="button" class="rh-search-act"
							:title="says.next"
							@click="next( r, keyOf( r, i ) )">Next</button>
						<button v-if="playing" type="button" class="rh-search-act"
							:title="says.chase"
							@click="chase( r, keyOf( r, i ) )">Chase</button>
					</template>
					<template v-else>
						<button v-if="r.tape" type="button" class="rh-search-act play" title="Play the show, or a song of it"
							@click="playShow( r, keyOf( r, i ) )">▶ Play</button>
						<button v-if="r.key || r.kind === 'picker'" type="button" class="rh-search-act" title="Its bacon graph, in the pane"
							@click="go( r )">Graph</button>
					</template>
				</span>
			</div>
			<p v-if="more > 0" class="rh-search-note rh-search-more">and {{ more }} more: another word narrows it</p>
		</div>
	</div>
</template>

<style>
.rh-search {
	position: relative;
	display: flex;
	align-items: center;
	flex: 0 1 auto;
	min-width: 0;
}
.rh-search-btn svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.rh-search-btn { gap: 5px; }
/* It gives where the bar is short of room: on a phone it stood 16px past the window's edge, and the page went
   that much wider than the phone while the box was open. */
.rh-search-input {
	width: 15rem;
	max-width: 46vw;
	min-width: 5rem;
	height: 24px;
	box-sizing: border-box;
	padding: 0 8px;
	border: 1px solid rgba( 255, 255, 255, 0.7 );
	border-radius: 4px;
	background: #fff;
	color: #222;
	font: inherit;
	font-size: 13px;
}
.rh-search.open { z-index: 3; }
/* Under the bar, from the window's right edge: the box itself may sit anywhere along the bar's far end, and on a
   phone the answers take the window's width. */
.rh-search-results {
	position: fixed;
	top: calc( var( --rh-bar, 34px ) + 6px );
	right: 8px;
	z-index: 400;
	width: min( 34rem, calc( 100vw - 16px ) );
	max-height: min( 70vh, 34rem );
	overflow-y: auto;
	background: #fffdf8;
	color: #2b1d12;
	border: 1px solid #cbbba9;
	border-radius: 6px;
	box-shadow: 0 6px 22px rgba( 0, 0, 0, 0.28 );
	font-size: 13px;
	text-align: left;
}
.rh-search-note { margin: 0; padding: 10px 12px; color: #6b4f3a; }
.rh-search-alpha { margin: 0; padding: 6px 10px; border-bottom: 1px solid #efe6da; background: #fbf1df; color: #7a4b12; font-size: 12px; }
.rh-search-row {
	display: grid;
	grid-template-columns: 3.6rem minmax( 0, 1fr ) auto;
	align-items: center;
	gap: 8px;
	padding: 6px 10px;
	border-top: 1px solid #efe6da;
}
.rh-search-row:first-of-type { border-top: 0; }
.rh-search-kind { font-size: 10.5px; text-transform: uppercase; letter-spacing: .05em; color: #8a7360; }
.rh-search-what { display: flex; flex-direction: column; min-width: 0; }
.rh-search-title { font-weight: 600; overflow-wrap: anywhere; }
.rh-search-line, .rh-search-said { font-size: 11.5px; color: #6b4f3a; overflow-wrap: anywhere; }
.rh-search-said { color: #2f5d8c; }
.rh-search-miss { font-size: 11.5px; color: #8a4a12; }
.rh-search-read, .rh-search-closest { padding: 6px 12px; border-bottom: 1px solid #efe6da; font-size: 12px; }
.rh-search-more { border-top: 1px solid #efe6da; font-size: 12px; }
.rh-search-acts { display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end; }
.rh-search-act {
	padding: 3px 8px;
	border: 1px solid #b9a58f;
	border-radius: 4px;
	background: #fff;
	color: #2b1d12;
	font: inherit;
	font-size: 12px;
	white-space: nowrap;
	cursor: pointer;
}
.rh-search-act:hover { background: #f3ece2; }
.rh-search-act.play { border-color: #4a7c59; color: #2d5016; }
/* Night (night.js puts rh-night on the page): the answers in the night's own inks. */
.rh-night .rh-search-results { background: #1d1a17; color: #eadfce; border-color: #4a3d31; }
.rh-night .rh-search-row { border-top-color: #2e2721; }
.rh-night .rh-search-line, .rh-night .rh-search-note, .rh-night .rh-search-kind { color: #b9a58f; }
.rh-night .rh-search-said { color: #8fb4dc; }
.rh-night .rh-search-miss { color: #e0a868; }
.rh-night .rh-search-read, .rh-night .rh-search-closest { border-bottom-color: #2e2721; }
.rh-night .rh-search-more { border-top-color: #2e2721; }
.rh-night .rh-search-alpha { background: #2a2117; color: #e6c28f; border-bottom-color: #2e2721; }
.rh-night .rh-search-act { background: #2a241f; color: #eadfce; border-color: #5a4a3c; }
.rh-night .rh-search-act.play { color: #9fd3a8; border-color: #4a7c59; }
.rh-night .rh-search-input { background: #2a241f; color: #eadfce; }
/* A narrow bar: the magnifier alone. */
@media ( max-width: 760px ) {
	.rh-search-word { display: none; }
}
/* A phone: the buttons go under the song, so its name has the row's width. */
@media ( max-width: 520px ) {
	.rh-search-row { grid-template-columns: 3rem minmax( 0, 1fr ); }
	.rh-search-acts { grid-column: 2; justify-content: flex-start; }
}
</style>
