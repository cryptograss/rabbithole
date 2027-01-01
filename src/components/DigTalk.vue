<script setup>
/*
 * What the diggers say to each other, over the graph, and the box to say it in.
 *
 * Justin, #connectome, 31 Dec 2026, 22:29Z: "I think "dig together" needs a
 * chat function [...] And maybe if more than one rabbithole happens to be on
 * the same song (ie, they are crossing paths), everyone sees messages from
 * both? I just saw @auntrhonda cross paths with me for the first time. It'd be
 * cool if there was a way to say hey."
 *
 * Nothing stands over a graph for good (20 Nov: "the cards need to do a better
 * job of staying out of the way"). So what somebody says stands at the foot of
 * the pane for a few seconds, above the graph's own buttons, and so does the
 * word that a path has been crossed, with "Say hey"; then they are gone, and
 * the headphones have the number not read (WhosListening.vue). The box is
 * there only when it is asked for: by one of those, from the headphones' list,
 * or from a dig looked at (DigView.vue).
 *
 * And open, it is one line (Justin, 1 Jan 2027, 18:19Z: "the text box somehow
 * need to block the graph less"): it was a panel, with all that had been said
 * in it. The last two said stand over it while it is written in, and for a
 * while when one is new, each on a slip of its own with the graph between; the
 * rest are a press away.
 *
 * It says who hears as it is written in, and that it is in public, under their
 * PickiPedia name: magenta keeps it in a thread of #connectome, and what is
 * written there is heard here.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { inSight } from '../in-sight.js';
import { LONGEST, enterDoes, hearSays, meetSays } from '../talk.js';
import { useAccountStore } from '../stores/account.js';
import { useHereStore } from '../stores/here.js';
import { useLookStore } from '../stores/look.js';
import { useSignInStore } from '../stores/signin.js';
import { useTalkStore } from '../stores/talk.js';
import { useTogetherStore } from '../stores/together.js';

const account = useAccountStore();
const here = useHereStore();
const look = useLookStore();
const signin = useSignInStore();
const talk = useTalkStore();
const together = useTogetherStore();

/** How long words stand over the graph, counted only while somebody can see them. */
const STANDS = 14000;
const field = ref( null );
const list = ref( null );
const who = computed( () => hearSays( talk.hears ) );
const own = ( s ) => s.name === account.name;
const mates = ( s ) => own( s ) || ( here.said && s.dig === here.said.dig );

const standing = inSight( STANDS, talk.quiet );
watch( () => [ talk.fresh.length, talk.meets.length, !! talk.letBy ], ( [ words, meets, let_ ] ) => standing.start( words + meets > 0 || let_ ) );

/** All that was said, asked for; else the last two: written in, or one of them new. */
const all = ref( false );
const writing = ref( false );
const lately = ref( false );
const late = inSight( STANDS, () => ( lately.value = false ) );
/** Is anybody at it: something written, or new to read? Left alone, it is a short line and nothing else. */
const busy = computed( () => writing.value || lately.value || !! talk.draft.trim() );
const seen = computed( () => ( all.value ? talk.said : busy.value || talk.said.some( talk.asksMe ) ? talk.said.slice( -2 ) : [] ) );
function anew() {
	lately.value = true;
	late.start();
}
onBeforeUnmount( () => {
	standing.close();
	late.close();
} );

/** A touch screen with no keyboard by it: Enter is the new line there, and the button sends (enterDoes). */
const touch = window.matchMedia( '(pointer: coarse)' ).matches && ! window.matchMedia( '(any-pointer: fine)' ).matches;

/** As tall as what is in it, to a few lines. */
function grow() {
	const box = field.value;
	if ( box ) {
		box.style.height = 'auto';
		box.style.height = Math.min( box.scrollHeight + 2, 108 ) + 'px';
	}
}
watch( () => [ talk.draft, field.value ], grow, { flush: 'post' } );

function key( e ) {
	const does = enterDoes( e, touch );
	if ( ! does ) {
		return;
	}
	e.preventDefault();
	if ( does === 'send' ) {
		send();
		return;
	}
	const box = e.target;
	box.setRangeText( '\n', box.selectionStart, box.selectionEnd, 'end' );
	talk.draft = box.value;
}

/** Open to write in, or to read: on a phone the keyboard would cover what was pressed to be read. */
async function open( writes ) {
	talk.open();
	await nextTick();
	if ( field.value && ( writes || window.matchMedia( '(hover: hover)' ).matches ) ) {
		field.value.focus();
	}
}
// Opened from elsewhere too (the list, a dig looked at): the newest in sight, and ready to write in.
watch( () => [ talk.opened, talk.said.length ], async ( [ now ], [ was ] ) => {
	all.value = all.value && now;
	writing.value = writing.value && now;
	if ( now ) {
		anew();
	}
	await nextTick();
	if ( list.value ) {
		list.value.scrollTop = list.value.scrollHeight;
	}
	if ( now && ! was && field.value && window.matchMedia( '(hover: hover)' ).matches ) {
		field.value.focus();
	}
} );
async function more() {
	all.value = ! all.value;
	await nextTick();
	if ( list.value ) {
		list.value.scrollTop = list.value.scrollHeight;
	}
}
async function send() {
	if ( ! talk.can ) {
		return;
	}
	await talk.send();
	await nextTick();
	if ( field.value && ! signin.asking ) {
		field.value.focus();
	}
}
</script>

<template>
	<div class="dig-talk" @keydown.esc.stop="talk.close()">
		<div v-if="! talk.opened" class="dig-words" role="status">
			<p v-if="talk.letBy" class="dig-word meets">
				<span>They said yes: dig together</span>
				<button type="button" class="dig-hey" @click="talk.enter( talk.letBy.room )">Go in</button>
				<button type="button" class="dig-off" title="Not now" aria-label="Not now" @click="talk.quiet()">×</button>
			</p>
			<p v-if="talk.meets.length" class="dig-word meets">
				<span>{{ meetSays( talk.meets ) }}</span>
				<button type="button" class="dig-hey" @click="open( true )">Say hey</button>
				<button type="button" class="dig-off" title="Not now" aria-label="Not now" @click="talk.quiet()">×</button>
			</p>
			<template v-for="s in talk.fresh.slice( -3 )" :key="s.id">
				<p v-if="talk.asksMe( s )" class="dig-word asks"><span><b>{{ s.name }}</b> {{ s.text }}</span>
					<button type="button" class="dig-hey" title="Any of you picks, from here on" @click="talk.letIn( s )">Dig together</button></p>
				<button v-else type="button" class="dig-word" title="Answer" @click="open( false )"><span><b>{{ s.name }}</b> {{ s.text }}</span></button>
			</template>
		</div>
		<form v-else class="dig-box" role="dialog" aria-label="Talk with whoever hears you" @submit.prevent="send" @focusin="writing = true" @focusout="writing = $event.currentTarget.contains( $event.relatedTarget )">
			<button v-if="talk.said.length > 2 && ( all || busy )" type="button" class="dig-more" :aria-expanded="all" @click="more">{{ all ? 'just the last' : 'all ' + talk.said.length }}</button>
			<ul v-if="seen.length" ref="list" class="dig-said" :class="{ all }" aria-live="polite">
				<li v-for="s in seen" :key="s.id" :class="{ own: own( s ) }">
					<b v-if="mates( s ) || s.thread">{{ own( s ) ? 'you' : s.name }}</b>
					<button v-else type="button" class="dig-name" :title="'The dig ' + s.name + ' is in'" @click="look.show( s.dig )">{{ s.name }}</button>
					{{ s.text }}<i v-if="s.unkept"> (heard, but not kept in the thread)</i>
					<button v-if="talk.asksMe( s )" type="button" class="dig-hey" title="Any of you picks, from here on" @click="talk.letIn( s )">Dig together</button>
				</li>
			</ul>
			<p v-if="talk.trouble" class="dig-trouble" role="alert">{{ talk.trouble }}</p>
			<div class="dig-write" :class="{ idle: ! busy }">
				<button v-if="! here.counted" type="button" class="dig-hey wide" @click="here.count( true )">Count me</button>
				<button v-else-if="! account.name" type="button" class="dig-hey wide" @click="signin.open( 'talk' )">Sign in to say something</button>
				<template v-else>
					<textarea ref="field" v-model="talk.draft" rows="1" :maxlength="LONGEST" autocomplete="off" :enterkeyhint="touch ? 'enter' : 'send'" aria-label="Say something"
						:placeholder="talk.can ? 'Say hey' : 'Nobody to say it to'" @keydown="key" />
					<button v-if="talk.draft.trim()" type="submit" class="dig-hey" :disabled="! talk.can || talk.busy">Say it</button>
				</template>
				<button type="button" class="dig-off" title="Close" aria-label="Close" @click="talk.close()">×</button>
			</div>
			<p v-if="busy" class="dig-public"><span role="status">{{ who || ( here.counted ? 'Nobody’s here to hear you just now' : 'You’re not counted, so nobody hears you' ) }}</span>, in public<template v-if="account.name && here.counted">, as <b>{{ account.name }}</b></template>:
				<a v-if="talk.thread" :href="talk.thread" target="_blank" rel="noopener">kept in #connectome ↗</a><template v-else>kept in #connectome</template>
				<button v-if="together.along && talk.can && ! talk.asking" type="button" class="dig-ask" title="So that any of you picks: whoever picks now says yes, and you’re in" @click="talk.askTogether()">Ask to dig together</button></p>
		</form>
	</div>
</template>

<style>
/* At the foot of the pane, above the row of buttons a bacon graph keeps there; on a phone above the bar (styles/app.css,
   .video-corner, which has the other side of it). Only what is written on or pressed is in the graph's way. */
.dig-talk { position: absolute; left: 22px; bottom: 52px; z-index: 901; width: min( 330px, calc( 100% - 38px ) ); pointer-events: none; font: 13px/1.4 system-ui, sans-serif; color: #2b2119; }
body.bottom-bar .dig-talk { position: fixed; z-index: 9001; left: 8px; bottom: calc( var( --rh-dock ) + 50px ); width: min( 330px, calc( 100vw - 16px ) ); }
.dig-words, .dig-box > * { pointer-events: auto; }
.dig-words { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; width: fit-content; max-width: 100%; }
.dig-word { display: flex; align-items: center; gap: 8px; box-sizing: border-box; max-width: 100%; margin: 0; padding: 7px 11px; border: 1px solid #4a7c59; border-radius: 13px 13px 13px 3px;
	background: #f4fbf5; box-shadow: 0 2px 8px rgba( 0, 0, 0, .16 ); color: inherit; font: inherit; text-align: left; }
button.dig-word { cursor: pointer; }
.dig-word > span { min-width: 0; overflow: hidden; overflow-wrap: anywhere; white-space: pre-line; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.dig-hey { flex: none; padding: 5px 11px; border: 1px solid #3f6b4c; border-radius: 999px; background: #3f6b4c; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
.dig-hey:disabled { opacity: .5; cursor: default; }
.dig-hey.wide { flex: 1; }
.dig-off { flex: none; width: 28px; height: 28px; margin: -4px -7px -4px -2px; padding: 0; border: 0; background: none; color: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
.dig-box { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; margin: 0; }
.dig-box p { margin: 0; }
.dig-said { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; max-width: 100%; margin: 0; padding: 0; list-style: none; overflow-wrap: anywhere; }
.dig-said li, .dig-more, .dig-public, .dig-trouble { box-sizing: border-box; max-width: 100%; padding: 2px 9px; border-radius: 10px; background: rgba( 255, 253, 249, .9 ); }
.dig-said li { white-space: pre-line; }
.dig-said:not( .all ) li { max-height: 4.4em; overflow-y: auto; }
.dig-said.all { max-height: min( 40vh, 300px ); overflow-y: auto; }
.dig-said li.own b { color: #6b4f3a; }
.dig-said i { color: #6b4f3a; }
.dig-said .dig-hey { padding: 1px 9px; }
.dig-more { border: 0; color: #2f5039; font: inherit; font-size: 11.5px; cursor: pointer; text-decoration: underline; }
.dig-name { padding: 0; border: 0; background: none; color: #0645ad; font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.dig-trouble { color: #a3281f; }
.dig-write { display: flex; align-items: flex-end; gap: 6px; box-sizing: border-box; width: 100%; padding: 3px 10px 3px 4px; border: 1px solid #4a7c59; border-radius: 17px; background: rgba( 255, 253, 249, .95 ); box-shadow: 0 2px 8px rgba( 0, 0, 0, .16 ); }
.dig-write.idle:has( textarea ) { width: 150px; }
.dig-write textarea { flex: 1; min-width: 0; box-sizing: border-box; height: 28px; max-height: 108px; margin: 0; padding: 4px 8px; border: 0; border-radius: 13px; background: none; color: inherit; font: inherit; resize: none; outline-offset: -1px; }
.dig-write .dig-hey { padding: 3px 11px; min-height: 28px; }
.dig-write .dig-off { margin: 0 -7px 0 -4px; }
.dig-public { color: #6b4f3a; font-size: 11.5px; }
.dig-public a { color: inherit; }
.dig-ask { padding: 0; border: 0; background: none; color: #3f6b4c; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
/* A phone's browser moves the whole page in on a field with smaller letters than this. */
@media ( hover: none ) { .dig-write textarea { font-size: 16px; } }
.rh-night .dig-talk { color: #eadfce; }
.rh-night .dig-word { background: #1f2a22; border-color: #5f9670; }
.rh-night .dig-said li, .rh-night .dig-more, .rh-night .dig-public, .rh-night .dig-trouble { background: rgba( 27, 23, 19, .88 ); }
.rh-night .dig-write { background: rgba( 27, 23, 19, .94 ); border-color: #5f9670; }
.rh-night .dig-more, .rh-night .dig-ask { color: #b5d6be; }
.rh-night .dig-name { color: #8fb4e8; }
.rh-night .dig-said li.own b, .rh-night .dig-said i, .rh-night .dig-public { color: #b9a58f; }
.rh-night .dig-trouble { color: #f0958c; }
</style>
