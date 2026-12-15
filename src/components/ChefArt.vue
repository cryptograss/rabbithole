<script setup>
/*
 * delivery-kid's own picture: the chef, in the characters it is drawn in.
 *
 * It is the banner delivery-kid greets a login with (maybelle-config,
 * ascii-art/delivery-kid.txt, its first 42 lines; chef.txt here is that,
 * with the spaces at each line's end taken off). Justin, #rabbithole, 15 Dec
 * 2026, 19:34Z: "a button to get to the front page of DK (this will be the
 * chef ascii art)".
 *
 * Drawn as text in an SVG, so it is the art itself, beside the deliveries'
 * name (PaneDeliveries.vue). Every line is set to the width of its count of
 * characters, whatever monospace a machine has, so the columns stand under
 * each other on all of them; and the ink is a little thickened, since a
 * character this small is a smudge.
 *
 * The button in the bar is not this: 42 lines in 24px is past what a browser
 * will draw as text (Chromium drew nothing, at one device pixel to a CSS
 * pixel), so that is the same art drawn once to a picture
 * (src/images/chef.png, draw-chef.py).
 */
import art from '../deliveries/chef.txt?raw';

const ROWS = art.replace( /\s+$/, '' ).split( '\n' );
/* A character's cell: a terminal's, six wide and ten tall. */
const CELL = { w: 6, h: 10 };
const W = Math.max( ...ROWS.map( ( row ) => row.length ) ) * CELL.w;
const H = ROWS.length * CELL.h;
</script>

<template>
	<svg
		class="chef-art" :viewBox="'0 0 ' + W + ' ' + H" aria-hidden="true" focusable="false"
		font-family="ui-monospace, Menlo, Consolas, 'DejaVu Sans Mono', 'Liberation Mono', monospace" font-size="10" font-weight="700"
		fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"
	>
		<template v-for="( row, i ) in ROWS" :key="i">
			<text
				v-if="row.trim()" :x="( row.length - row.trimStart().length ) * CELL.w" :y="i * CELL.h + 8"
				:textLength="row.trimStart().length * CELL.w" lengthAdjust="spacingAndGlyphs" xml:space="preserve" style="white-space: pre"
			>{{ row.trimStart() }}</text>
		</template>
	</svg>
</template>
