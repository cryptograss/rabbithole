<script setup>
/*
 * Where the rabbithole's next song comes from, and how much of each: a slider from records to shows, and behind
 * it a triangle of records, shows and talks (reach.js).
 *
 * Justin, #connectome, 27 Dec 2026, 19:37Z: "let's make records - shows - both a slider, with 7 levels. And then if
 * you click on it, I actually want it to pull up a triangle, with records-shows-talks." It was a rocker of three
 * (23 Dec 2026, 01:05Z), and stands where that stood, in no more room.
 *
 * The slider is drawn by this component and not the browser's own: a press on a browser's slider moves it, and
 * here a press that is not a drag opens the triangle. Dragged, it goes a stop for every few pixels from where it
 * was, wherever on it the press began, since its seven stops are too close together to aim at. What is dragged
 * to is kept when the pointer lets go, so the rabbithole picks its next song again once and not at every stop.
 */
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { usePickerStore } from '../stores/picker.js';
import { PARTS, TALKS_PLAY, atStop, everyMix, mixWords, nearestMix, sameMix, spotOf, stopsOf } from '../reach.js';

/** Stood on end, as it is in the bar: records at the top, shows at the bottom. */
const props = defineProps( { upright: { type: Boolean, default: false } } );

const picker = usePickerStore();

/** While a drag is on, the mix under the pointer: shown, and kept only when the pointer lets go. */
const held = ref( null );
const mix = computed( () => held.value || picker.reach );
const stops = computed( () => stopsOf( mix.value ) );
const words = computed( () => mixWords( mix.value ) );
const thumb = computed( () => {
	const at = ( stops.value > 1 ? mix.value.shows / ( stops.value - 1 ) : 0.5 ) * 100 + '%';
	return props.upright ? { top: at } : { left: at };
} );

/** How far a drag goes for one stop, in pixels. */
const STEP = 9;
let press = null;

function down( e ) {
	if ( e.button ) {
		return;
	}
	press = { at: props.upright ? e.clientY : e.clientX, from: picker.reach, moved: false };
	e.currentTarget.setPointerCapture( e.pointerId );
}

function move( e ) {
	if ( ! press ) {
		return;
	}
	const by = ( props.upright ? e.clientY : e.clientX ) - press.at;
	if ( ! press.moved && Math.abs( by ) < 4 ) {
		return;
	}
	press.moved = true;
	held.value = atStop( press.from, press.from.shows + Math.round( by / STEP ) );
}

function up() {
	if ( ! press ) {
		return;
	}
	const { moved } = press, to = held.value;
	press = null;
	held.value = null;
	if ( ! moved ) {
		toggle();                                                    // a press, not a drag: the triangle
	} else if ( to ) {
		picker.setReach( to );
	}
}

function cancel() {
	press = null;
	held.value = null;
}

function key( e ) {
	const more = props.upright ? [ 'ArrowDown', 'ArrowRight' ] : [ 'ArrowRight', 'ArrowUp' ];
	const less = props.upright ? [ 'ArrowUp', 'ArrowLeft' ] : [ 'ArrowLeft', 'ArrowDown' ];
	const now = picker.reach;
	const to = more.includes( e.key ) ? now.shows + 1 : less.includes( e.key ) ? now.shows - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? PARTS : null;
	if ( to !== null ) {
		e.preventDefault();
		picker.setReach( atStop( now, to ) );
	} else if ( e.key === 'Enter' || e.key === ' ' ) {
		e.preventDefault();
		toggle();
	}
}

/* The triangle: every mix there is, a spot each. Records bottom left, shows bottom right, talks at the top. */
const SPOTS = everyMix();
const BOX = { w: 168, h: 164 }, SIDE = 126, LEFT = 21, TOP = 24, TALL = SIDE * 0.866;
/** How tall the whole of it stands, its words under it: what is left clear when it opens over its slider. */
const STANDS = 184;
const xy = ( m ) => {
	const at = spotOf( m );
	return { x: LEFT + at.x * SIDE, y: TOP + at.y * TALL };
};
const pickable = ( m ) => TALKS_PLAY || ! m.talks;
const CORNERS = [ xy( SPOTS[ 0 ] ), xy( SPOTS[ PARTS ] ), xy( SPOTS[ SPOTS.length - 1 ] ) ];
const outline = 'M' + CORNERS.map( ( c ) => c.x + ' ' + c.y ).join( 'L' ) + 'Z';

const open = ref( false );
const place = ref( {} );
const root = ref( null );
const slide = ref( null );
const tri = ref( null );
const svg = ref( null );

function toggle() {
	if ( open.value ) {
		close();
	} else {
		show();
	}
}

function show() {
	const r = root.value.getBoundingClientRect();
	const left = Math.max( 6, Math.min( window.innerWidth - BOX.w - 6, r.right - BOX.w ) );
	const below = r.bottom + 6 + STANDS <= window.innerHeight;
	place.value = { left: left + 'px', top: ( below ? r.bottom + 6 : Math.max( 6, r.top - 6 - STANDS ) ) + 'px', width: BOX.w + 'px' };
	open.value = true;
	document.addEventListener( 'keydown', escape, true );
	window.addEventListener( 'resize', close );
	nextTick( () => tri.value && tri.value.focus() );
}

function close( back ) {
	if ( ! open.value ) {
		return;
	}
	open.value = false;
	held.value = null;
	document.removeEventListener( 'keydown', escape, true );
	window.removeEventListener( 'resize', close );
	if ( back === true && slide.value ) {
		slide.value.focus();
	}
}

function escape( e ) {
	if ( e.key === 'Escape' ) {
		e.stopPropagation();
		close( true );
	}
}

onBeforeUnmount( () => close() );

/** The spot nearest the pointer, of those that may be picked. */
function under( e ) {
	const r = svg.value.getBoundingClientRect();
	const x = ( ( e.clientX - r.left ) / r.width * BOX.w - LEFT ) / SIDE;
	const y = ( ( e.clientY - r.top ) / r.height * BOX.h - TOP ) / TALL;
	return nearestMix( x, y, SPOTS.filter( pickable ) );
}

let picking = false;

function triDown( e ) {
	if ( e.button ) {
		return;
	}
	picking = true;
	e.currentTarget.setPointerCapture( e.pointerId );
	held.value = under( e );
}

function triMove( e ) {
	if ( picking ) {
		held.value = under( e );
	}
}

function triUp() {
	if ( ! picking ) {
		return;
	}
	picking = false;
	const to = held.value;
	held.value = null;
	if ( to ) {
		picker.setReach( to );
	}
}

function triKey( e ) {
	const m = picker.reach;
	let to = null;
	if ( e.key === 'ArrowRight' ) {
		to = atStop( m, m.shows + 1 );
	} else if ( e.key === 'ArrowLeft' ) {
		to = atStop( m, m.shows - 1 );
	} else if ( e.key === 'ArrowUp' && m.talks < PARTS ) {
		// A part more of talk, from the records; from the shows where there are no records to take it from.
		to = m.records > 0 ? { records: m.records - 1, shows: m.shows, talks: m.talks + 1 } : { records: 0, shows: m.shows - 1, talks: m.talks + 1 };
	} else if ( e.key === 'ArrowDown' && m.talks > 0 ) {
		to = { records: m.records + 1, shows: m.shows, talks: m.talks - 1 };
	}
	if ( to ) {
		e.preventDefault();
		if ( pickable( to ) ) {
			picker.setReach( to );
		}
	}
}

const tip = computed( () => 'What plays next: ' + words.value + '. Drag to change it; press for records, shows and talks.' );
</script>

<template>
	<div ref="root" class="reach-rocker reach-mix" :class="{ upright, open, talky: mix.talks > 0 }">
		<div ref="slide" class="reach-slide" role="slider" tabindex="0" :aria-orientation="upright ? 'vertical' : 'horizontal'"
			aria-label="What plays next comes from records or shows" aria-valuemin="0" :aria-valuemax="stops - 1" :aria-valuenow="mix.shows"
			:aria-valuetext="words" :title="tip"
			@pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="cancel" @keydown="key">
			<span class="reach-end" :class="{ on: mix.records === PARTS }">records</span>
			<span class="reach-track" aria-hidden="true">
				<span v-for="n in stops" :key="n" class="reach-stop"></span>
				<span class="reach-thumb" :style="thumb"></span>
			</span>
			<span class="reach-end" :class="{ on: mix.shows === PARTS }">shows</span>
		</div>
		<button type="button" class="reach-more" aria-haspopup="dialog" :aria-expanded="open ? 'true' : 'false'"
			title="Records, shows and talks: how much of each" aria-label="Records, shows and talks: how much of each" @click="toggle">{{ mix.talks > 0 ? '▴' : '▵' }}</button>
		<Teleport to="body">
			<!-- A press anywhere else closes it: on a sheet of its own under it, since a press on the bacon graph is a
			     press in the graph's frame, which this page would never hear of. -->
			<div v-if="open" class="reach-tri-under" @pointerdown.prevent="close()"></div>
			<div v-if="open" ref="tri" class="reach-tri" role="dialog" tabindex="-1" :style="place" aria-label="What plays next: how much of records, shows and talks" @keydown="triKey">
				<svg ref="svg" :viewBox="'0 0 ' + BOX.w + ' ' + BOX.h" :width="BOX.w" :height="BOX.h" role="slider" aria-label="Records, shows and talks"
					aria-valuemin="0" :aria-valuemax="SPOTS.length - 1" :aria-valuenow="SPOTS.findIndex( ( s ) => sameMix( s, mix ) )" :aria-valuetext="words"
					@pointerdown="triDown" @pointermove="triMove" @pointerup="triUp" @pointercancel="triUp">
					<path class="reach-tri-edge" :d="outline" />
					<text class="reach-tri-name" :x="CORNERS[ 2 ].x" :y="TOP - 10" text-anchor="middle">talks</text>
					<text class="reach-tri-name" :x="CORNERS[ 0 ].x - 12" :y="CORNERS[ 0 ].y + 17" text-anchor="start">records</text>
					<text class="reach-tri-name" :x="CORNERS[ 1 ].x + 12" :y="CORNERS[ 1 ].y + 17" text-anchor="end">shows</text>
					<circle v-for="( s, i ) in SPOTS" :key="i" class="reach-spot" :class="{ on: sameMix( s, mix ), off: ! pickable( s ) }"
						:cx="xy( s ).x" :cy="xy( s ).y" :r="sameMix( s, mix ) ? 6 : 3.2">
						<title>{{ pickable( s ) ? mixWords( s ) : 'Talks do not play here yet' }}</title>
					</circle>
				</svg>
				<p class="reach-tri-says" aria-live="polite">{{ words }}</p>
			</div>
		</Teleport>
	</div>
</template>
