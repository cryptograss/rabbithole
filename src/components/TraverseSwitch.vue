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
 * the way down to three icons if we are really running out of room": "a
 * little tiny icon of Kevin Bacon's face for Bacon Graph and have the
 * Wikipedia logo for Pickipedia and just have, like, a cross out, like, no
 * symbol for the middle").
 *
 * Bacon graphs is Kevin Bacon's face, and never the food (19:21Z: "it's
 * important to never use the food bacon anywhere ... I wanna have a complete
 * separation where this word bacon really only means Kevin Bacon. I mean,
 * that's what makes it funny. So I think it's okay if it's a tiny face, a
 * smudge. Maybe when you press it, it briefly you get a larger semi-opaque
 * version, so you can tell what you just clicked ... weirdly, awkwardly
 * grinning Kevin Bacon"). So a press on a picture shows it large for a
 * moment, under the bar, the other two as well as the face. The photograph
 * is Gage Skidmore's, CC BY-SA 2.0 (src/images/CREDITS.md).
 *
 * And the face is how bacon graphs say they have come on, however they did
 * and whatever the bar has room for (Justin, #rabbithole, 15 Dec 2026,
 * 19:14Z: "Let's have it appear any time you go into bacon graph mode,
 * regardless of whether it was manual or automatic, and regardless of
 * zoom"; and of the picture itself: "more transparent, faster, and zoom
 * more").
 *
 * Pages is a sheet of paper, not Wikipedia's logo, which promises Wikipedia,
 * and not PickiPedia's own mark, which is already at this bar's far end,
 * where it goes home to the wiki: twice in one bar, a thumb's width apart,
 * it would mean two things.
 *
 * Which of the three the bar shows is the stylesheet's to say (app.css);
 * what a screen reader hears is the whole name, whichever it is.
 */
import { ref, watch } from 'vue';
import { useLayoutStore } from '../stores/layout.js';
import kevin from '../images/kevin-bacon.jpg';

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

/*
 * The picture shown large, for a moment: which one, and a count, so a second
 * showing of the same one starts again from the start. It goes when its own
 * fade has run.
 *
 * Two things show one. Bacon graphs coming on shows the face, at any width
 * (`arrived`): a press here, a new song, Webamp's title, Back onto the
 * music -- whatever set the mode, since it is the mode that is watched. And
 * a press on a picture shows that picture, where the rocker is pictures:
 * where it is words the word said it, and the stylesheet keeps it out of
 * sight.
 */
const pressed = ref( null );
let shown = 0;
function show( mode, arrived = false ) {
	pressed.value = { mode, arrived, n: ++shown };
}
watch( () => layout.traverse, ( mode ) => {
	if ( mode === 'bacon' ) {
		show( 'bacon', true );
	}
} );
function onPress( mode ) {
	// The press that turns bacon graphs on is shown by their coming on, above: a press comes before its change.
	if ( mode !== 'bacon' || layout.traverse === 'bacon' ) {
		show( mode );
	}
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
					@click="onPress( p.mode )"
				>
				<span class="traverse-words" aria-hidden="true"><span v-if="p.lead" class="traverse-lead">{{ p.lead + ' ' }}</span>{{ p.word }}</span>
				<!-- The pictures, for a bar with no room for words: Kevin Bacon's face, and two drawn in the words' own colour. -->
				<img v-if="p.mode === 'bacon'" class="traverse-icon traverse-face" :src="kevin" alt="" width="16" height="16" aria-hidden="true">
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
		<!-- The picture just pressed, or the face as bacon graphs come on: large and see-through, and gone. -->
		<span
			v-if="pressed" :key="pressed.n" class="traverse-pressed" :class="[ 'traverse-pressed-' + pressed.mode, { 'traverse-arrived': pressed.arrived } ]"
			aria-hidden="true" @animationend="pressed = null"
		>
			<img v-if="pressed.mode === 'bacon'" :src="kevin" alt="">
			<svg v-else-if="pressed.mode === 'off'" viewBox="0 0 20 14" focusable="false">
				<circle class="line" cx="10" cy="7" r="5.4" />
				<path class="line" d="M6.2 10.8L13.8 3.2" />
			</svg>
			<svg v-else viewBox="0 0 20 14" focusable="false">
				<path class="line" d="M5.5 1h6l3 3v9h-9z" />
				<path class="line" d="M11.5 1v3h3M7.6 7h4.8M7.6 9.6h4.8" />
			</svg>
		</span>
	</div>
</template>
