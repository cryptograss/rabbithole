<script setup>
/*
 * Traverse mode: where the information pane goes as the track plays.
 *
 * A rocker of three (Justin, #connectome, 18 Nov 2026): on the left, bacon
 * graphs -- the song's own graph, moving to whoever takes a solo with the
 * song beside them, the default; in the middle, off; on the right, the
 * PickiPedia pages the track's parts are about, which is what traverse mode
 * was until then (Justin's item 16, 15 Nov 2026, with its tooltip in his
 * words, below).
 *
 * The carrot that plays sits beside it, since the switch moved to the one
 * bar across the top (item 17) and the carrot came with it.
 *
 * It had the word "traverse" before it until Justin, #connectome, 4 Dec
 * 2026, 06:30Z: "The word 'traverse' is taking up a lot of horiztonal
 * space. Maybe it's not needed?" The rocker's own name says it to a screen
 * reader and to a pointer resting on it; each position says what it does.
 *
 * Each position has a word, and two of them a word before it. Where the bar
 * is short the word before goes, so a phone reads "graphs / off / pages"
 * (magent's pick, row 40 of the to-do; Justin, #ramp, 11 Dec 2026, 19:13Z:
 * "your idea is good for now"). Where it is shorter still the words go too
 * and each position is a small picture (the same memo: "maybe we just go all
 * the way down to three icons if we are really running out of room"). He
 * named Kevin Bacon's face, a no-symbol and Wikipedia's logo. The first is a
 * strip of bacon, because a face 14px tall is a smudge. The last is a page,
 * because PickiPedia's own mark is already at this bar's far end, where it
 * goes home to the wiki: twice in one bar, a thumb's width apart, it would
 * mean two things. Which the bar shows is the stylesheet's to say (app.css);
 * what a screen reader hears is the whole name, whichever it is.
 */
import { useLayoutStore } from '../stores/layout.js';

const layout = useLayoutStore();

const POSITIONS = [
	{ mode: 'bacon', lead: 'bacon', word: 'graphs', tip: 'The information pane shows the song\'s bacon graph, and goes to whoever takes a solo, the song beside them.' },
	{ mode: 'off', lead: '', word: 'off', tip: 'The information pane stays where you put it.' },
	{ mode: 'pages', lead: 'pickipedia', word: 'pages', tip: 'When on, the information pane will load pages pertaining to parts of the track as it plays.' },
];

/** A position's whole name: what a screen reader hears, whatever the bar has room to show. */
function nameOf( p ) {
	return p.lead ? p.lead + ' ' + p.word : p.word;
}
</script>

<template>
	<div class="traverse-rocker" role="radiogroup" aria-label="Traverse mode" title="Traverse mode: where the information pane goes as the track plays">
		<span class="traverse-track">
			<label
				v-for="p in POSITIONS"
				:key="p.mode"
				class="traverse-pos"
				:class="{ on: layout.traverse === p.mode, [ 'traverse-' + p.mode ]: true }"
				:title="p.tip"
			>
				<input
					type="radio"
					name="traverse-mode"
					:value="p.mode"
					:checked="layout.traverse === p.mode"
					:aria-label="nameOf( p )"
					@change="layout.setTraverse( p.mode )"
				>
				<span class="traverse-words" aria-hidden="true"><span v-if="p.lead" class="traverse-lead">{{ p.lead + ' ' }}</span>{{ p.word }}</span>
				<!-- The pictures, for a bar with no room for words: 20 by 14, drawn in the words' own colour. -->
				<svg v-if="p.mode === 'bacon'" class="traverse-icon" viewBox="0 0 20 14" width="20" height="14" aria-hidden="true" focusable="false">
					<path class="bacon-meat" d="M1.5 7q2.83-5.4 5.67 0t5.67 0t5.67 0" />
					<path class="bacon-fat" d="M1.5 5.2q2.83-5.4 5.67 0t5.67 0t5.67 0" />
					<path class="bacon-fat" d="M1.5 8.9q2.83-5.4 5.67 0t5.67 0t5.67 0" />
				</svg>
				<svg v-else-if="p.mode === 'off'" class="traverse-icon" viewBox="0 0 20 14" width="20" height="14" aria-hidden="true" focusable="false">
					<circle class="line" cx="10" cy="7" r="5.4" />
					<path class="line" d="M6.2 10.8L13.8 3.2" />
				</svg>
				<svg v-else class="traverse-icon" viewBox="0 0 20 14" width="20" height="14" aria-hidden="true" focusable="false">
					<path class="line" d="M5.5 1h6l3 3v9h-9z" />
					<path class="line" d="M11.5 1v3h3M7.6 7h4.8M7.6 9.6h4.8" />
				</svg>
			</label>
		</span>
	</div>
</template>
