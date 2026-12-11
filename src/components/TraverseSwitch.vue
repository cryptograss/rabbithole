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
 * Pages is a sheet of paper, not Wikipedia's logo, which promises Wikipedia,
 * and not PickiPedia's own mark, which is already at this bar's far end,
 * where it goes home to the wiki: twice in one bar, a thumb's width apart,
 * it would mean two things.
 *
 * Which of the three the bar shows is the stylesheet's to say (app.css);
 * what a screen reader hears is the whole name, whichever it is.
 *
 * It says why it let go, and how to get back (Justin, by voice in #ramp, 11
 * Dec 2026, 22:08Z: "when you leave traverse mode, it'd be nice if it showed
 * you, like, why ... somehow draw a little bit of attention to the rocker to
 * show you that you can click to there if you wanna keep traversing ...
 * without needing a tool tip"). As a maps app does with its re-centre button
 * (traverse.js, rockerCue, has what was looked up): when traverse mode stops
 * because the reader went somewhere, the position that brings them back is
 * ringed for as long as that holds, rings out once, and a line under the
 * rocker says what they did and what to press, for a few seconds. The same
 * when they turn the pane from a page to a graph with traverse mode off.
 * Nothing is asked of them: the line takes no press and goes by itself.
 *
 * The line is for learning it, so a visit has it three times (LINES_A_VISIT)
 * and after that the ring alone, as the maps app's button has no words: a
 * listener who steps off every song has been told. A screen reader hears it
 * every time, having no ring to see; and a press that did not hold (pages, on
 * a graph about no page) always says why.
 */
import { ref, watch, nextTick, h } from 'vue';
import { useLayoutStore } from '../stores/layout.js';
import { usePaneStore } from '../stores/pane.js';
import { rockerCue, cueWords } from '../traverse.js';
import kevin from '../images/kevin-bacon.jpg';

const layout = useLayoutStore();
const pane = usePaneStore();

const POSITIONS = [
	{ mode: 'bacon', lead: 'bacon', word: 'graphs', tip: 'The information pane shows the song\'s bacon graph, and goes to whoever takes a solo, the song beside them.' },
	{ mode: 'off', lead: '', word: 'off', tip: 'The information pane stays where you put it.' },
	{ mode: 'pages', lead: 'pickipedia', word: 'pages', tip: 'When on, the information pane will load pages pertaining to parts of the track as it plays.' },
];

/*
 * A position's picture, drawn in one place for the three that show it: the
 * track, the one just pressed, and the line that says what to press.
 */
const LINES = {
	off: [ [ 'circle', { cx: 10, cy: 7, r: 5.4 } ], [ 'path', { d: 'M6.2 10.8L13.8 3.2' } ] ],
	pages: [ [ 'path', { d: 'M5.5 1h6l3 3v9h-9z' } ], [ 'path', { d: 'M11.5 1v3h3M7.6 7h4.8M7.6 9.6h4.8' } ] ],
};
function PosPicture( { mode, small } ) {
	const size = small ? { width: mode === 'bacon' ? 16 : 20, height: mode === 'bacon' ? 16 : 14 } : {};
	if ( mode === 'bacon' ) {
		return h( 'img', { src: kevin, alt: '', 'aria-hidden': 'true', class: small ? 'traverse-icon traverse-face' : null, ...size } );
	}
	return h( 'svg', { viewBox: '0 0 20 14', 'aria-hidden': 'true', focusable: 'false', class: small ? 'traverse-icon' : null, ...size },
		LINES[ mode ].map( ( [ tag, attrs ] ) => h( tag, { class: 'line', ...attrs } ) ) );
}
PosPicture.props = { mode: String, small: Boolean };

/** A position's whole name: what a screen reader hears, whatever the bar has room to show. */
function nameOf( p ) {
	return p.lead ? p.lead + ' ' + p.word : p.word;
}

/*
 * The picture just pressed, large, for a moment: which one, and a count, so
 * a second press on the same one shows it again from the start. It goes when
 * its own fade has run. Where the bar shows words there is nothing to show
 * large, and the stylesheet keeps it out of sight.
 */
const pressed = ref( null );
let presses = 0;
function onPress( mode ) {
	pressed.value = { mode, n: ++presses };
}

/*
 * The cue: which position the eye is drawn to (`ringed`), and the line's
 * words (`line`). One act of the reader's is one cue, however many things it
 * changed (a graph pressed on a page stops traverse mode and turns the pane
 * to a graph), so it is read once the act is over, not at each change. Each
 * goes when its own motion has run.
 */
const LINES_A_VISIT = 3;
const ringed = ref( null );
const line = ref( null );
const said = ref( '' );
const track = ref( null );
const at = ref( 24 );
let cues = 0;
let lines = 0;

function posOf( mode ) {
	return POSITIONS.find( ( p ) => p.mode === mode );
}

watch( () => [ layout.letGo, layout.traverse, pane.view.kind ], ( [ letGo, traverse, to ], [ wasLetGo, , from ] ) => {
	if ( traverse !== 'off' ) {
		ringed.value = line.value = null;       // following again: nothing to say
		return;
	}
	const cue = rockerCue( { stopped: letGo !== wasLetGo, traverse, resume: layout.resume, from, to, reason: layout.why } );
	if ( ! cue ) {
		return;
	}
	const n = ++cues;
	const pos = posOf( cue.mode );
	const words = cueWords( cue );
	ringed.value = { mode: cue.mode, n };
	said.value = words.before + nameOf( pos ) + words.after;
	line.value = cue.why === 'nopage' || lines++ < LINES_A_VISIT ? { pos, words, n } : null;
	// The line's point sits under the position it is about, wherever the bar has put that.
	nextTick( () => {
		const el = track.value && track.value.querySelector( '.traverse-' + cue.mode );
		if ( el ) {
			const box = el.getBoundingClientRect();
			at.value = Math.max( 14, Math.round( box.left + box.width / 2 - 8 ) );
		}
	} );
} );

/** The ring has run: gone, unless a later cue has put another in its place. */
function ringDone( n ) {
	if ( ringed.value && ringed.value.n === n ) {
		ringed.value = null;
	}
}
</script>

<template>
	<div class="traverse-rocker" role="radiogroup" aria-label="Traverse mode" title="Traverse mode: where the information pane goes as the track plays">
		<span ref="track" class="traverse-track">
			<label
				v-for="p in POSITIONS"
				:key="p.mode"
				class="traverse-pos"
				:class="{ on: layout.traverse === p.mode, back: layout.traverse === 'off' && layout.resume === p.mode, [ 'traverse-' + p.mode ]: true }"
				:title="p.tip"
			>
				<!-- The eye drawn here, once: where a press follows the music again. -->
				<span v-if="ringed && ringed.mode === p.mode" :key="ringed.n" class="traverse-ring" aria-hidden="true" @animationend="ringDone( ringed.n )" />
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
				<PosPicture :mode="p.mode" small />
			</label>
		</span>
		<!-- Why traverse mode let go, and the press that brings it back, drawn as the rocker draws it. -->
		<span
			v-if="line" :key="'why' + line.n" class="traverse-why" :style="{ '--at': at + 'px' }"
			aria-hidden="true" @animationend="line = null"
		>{{ line.words.before }}<span class="traverse-why-pos"><PosPicture :mode="line.pos.mode" small /><span v-if="line.pos.lead" class="traverse-lead">{{ line.pos.lead + ' ' }}</span>{{ line.pos.word }}</span>{{ line.words.after }}</span>
		<span class="visually-hidden" role="status">{{ said }}</span>
		<!-- The picture just pressed, large and see-through, so a thumb can tell what it pressed. -->
		<span
			v-if="pressed" :key="pressed.n" class="traverse-pressed" :class="'traverse-pressed-' + pressed.mode"
			aria-hidden="true" @animationend="pressed = null"
		>
			<PosPicture :mode="pressed.mode" />
		</span>
	</div>
</template>
