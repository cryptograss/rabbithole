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
 * It says who hears before anything is written, and that it is in public,
 * under their PickiPedia name: magenta keeps it in a thread of #connectome.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { inSight } from '../in-sight.js';
import { LONGEST, hearSays, meetSays } from '../talk.js';
import { useAccountStore } from '../stores/account.js';
import { useHereStore } from '../stores/here.js';
import { useLookStore } from '../stores/look.js';
import { useSignInStore } from '../stores/signin.js';
import { useTalkStore } from '../stores/talk.js';

const account = useAccountStore();
const here = useHereStore();
const look = useLookStore();
const signin = useSignInStore();
const talk = useTalkStore();

/** How long words stand over the graph, counted only while somebody can see them. */
const STANDS = 14000;
const field = ref( null );
const list = ref( null );
const who = computed( () => hearSays( talk.hears ) );
const own = ( s ) => s.name === account.name;
const mates = ( s ) => own( s ) || ( here.said && s.dig === here.said.dig );

const standing = inSight( STANDS, talk.quiet );
watch( () => [ talk.fresh.length, talk.meets.length ], ( [ words, meets ] ) => standing.start( words + meets > 0 ) );
onBeforeUnmount( standing.close );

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
	await nextTick();
	if ( list.value ) {
		list.value.scrollTop = list.value.scrollHeight;
	}
	if ( now && ! was && field.value && window.matchMedia( '(hover: hover)' ).matches ) {
		field.value.focus();
	}
} );
async function send() {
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
			<p v-if="talk.meets.length" class="dig-word meets">
				<span>{{ meetSays( talk.meets ) }}</span>
				<button type="button" class="dig-hey" @click="open( true )">Say hey</button>
				<button type="button" class="dig-off" title="Not now" aria-label="Not now" @click="talk.quiet()">×</button>
			</p>
			<button v-for="s in talk.fresh.slice( -3 )" :key="s.id" type="button" class="dig-word" title="Answer" @click="open( false )"><span><b>{{ s.name }}</b> {{ s.text }}</span></button>
		</div>
		<form v-else class="dig-box" role="dialog" aria-label="Talk with whoever hears you" @submit.prevent="send">
			<p class="dig-box-head"><span role="status">{{ who || ( here.counted ? 'Nobody’s here to hear you just now' : 'You’re not counted, so nobody hears you' ) }}</span>
				<button type="button" class="dig-off" title="Close" aria-label="Close" @click="talk.close()">×</button></p>
			<ul v-if="talk.said.length" ref="list" class="dig-said" aria-live="polite">
				<li v-for="s in talk.said" :key="s.id" :class="{ own: own( s ) }">
					<b v-if="mates( s )">{{ own( s ) ? 'you' : s.name }}</b>
					<button v-else type="button" class="dig-name" :title="'The dig ' + s.name + ' is in'" @click="look.show( s.dig )">{{ s.name }}</button>
					{{ s.text }}<i v-if="s.unkept"> (heard, but not kept in the thread)</i>
				</li>
			</ul>
			<p v-if="talk.trouble" class="dig-trouble" role="alert">{{ talk.trouble }}</p>
			<button v-if="! here.counted" type="button" class="dig-hey wide" @click="here.count( true )">Count me</button>
			<button v-else-if="! account.name" type="button" class="dig-hey wide" @click="signin.open( 'talk' )">Sign in to say something</button>
			<p v-else class="dig-write">
				<input ref="field" v-model="talk.draft" type="text" :maxlength="LONGEST" autocomplete="off" enterkeyhint="send" aria-label="Say something"
					:placeholder="talk.can ? 'Say hey' : 'Nobody to say it to'">
				<button type="submit" class="dig-hey" :disabled="! talk.can || talk.busy || ! talk.draft.trim()">Say it</button>
			</p>
			<p class="dig-public"><template v-if="account.name && here.counted">In public, as <b>{{ account.name }}</b>: kept </template><template v-else>It’s in public, under your PickiPedia name, and kept </template><a v-if="talk.thread" :href="talk.thread" target="_blank" rel="noopener">in #connectome ↗</a><template v-else>in #connectome</template></p>
		</form>
	</div>
</template>

<style>
/* At the foot of the pane, above the row of buttons a bacon graph keeps there; on a phone above the bar (styles/app.css,
   .video-corner, which has the other side of it). */
.dig-talk { position: absolute; left: 22px; bottom: 56px; z-index: 901; width: min( 330px, calc( 100% - 38px ) ); pointer-events: none; font: 13px/1.4 system-ui, sans-serif; color: #2b2119; }
body.bottom-bar .dig-talk { position: fixed; z-index: 9001; left: 8px; bottom: calc( var( --rh-dock ) + 50px ); width: min( 330px, calc( 100vw - 16px ) ); }
.dig-talk > * { pointer-events: auto; }
.dig-words { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; width: fit-content; max-width: 100%; }
.dig-word { display: flex; align-items: center; gap: 8px; box-sizing: border-box; max-width: 100%; margin: 0; padding: 7px 11px; border: 1px solid #4a7c59; border-radius: 13px 13px 13px 3px;
	background: #f4fbf5; box-shadow: 0 2px 8px rgba( 0, 0, 0, .16 ); color: inherit; font: inherit; text-align: left; }
button.dig-word { cursor: pointer; }
.dig-word > span { min-width: 0; overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.dig-hey { flex: none; padding: 5px 11px; border: 1px solid #3f6b4c; border-radius: 999px; background: #3f6b4c; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
.dig-hey:disabled { opacity: .5; cursor: default; }
.dig-hey.wide { display: block; width: 100%; padding: 8px; }
.dig-off { flex: none; width: 28px; height: 28px; margin: -4px -7px -4px -2px; padding: 0; border: 0; background: none; color: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
.dig-box { box-sizing: border-box; margin: 0; padding: 9px 11px; border: 1px solid #4a7c59; border-radius: 10px; background: #fffdf9; box-shadow: 0 6px 22px rgba( 0, 0, 0, .22 ); }
.dig-box p { margin: 0; }
.dig-box-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 600; color: #2f5039; }
.dig-said { max-height: min( 34vh, 230px ); margin: 6px 0 0; padding: 0; overflow-y: auto; list-style: none; overflow-wrap: anywhere; }
.dig-said li { padding: 2px 0; }
.dig-said li.own b { color: #6b4f3a; }
.dig-said i { color: #6b4f3a; }
.dig-name { padding: 0; border: 0; background: none; color: #0645ad; font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.dig-trouble { padding-top: 5px; color: #a3281f; }
.dig-write { display: flex; gap: 7px; }
.dig-write, .dig-hey.wide { margin-top: 7px !important; }
.dig-write input { flex: 1; min-width: 0; box-sizing: border-box; padding: 6px 9px; border: 1px solid #c4d6c6; border-radius: 6px; background: #fff; color: inherit; font: inherit; }
.dig-public { padding-top: 6px; color: #6b4f3a; font-size: 11.5px; }
.dig-public a { color: inherit; }
/* A phone's browser moves the whole page in on a field with smaller letters than this. */
@media ( hover: none ) { .dig-write input { font-size: 16px; } }
.rh-night .dig-talk { color: #eadfce; }
.rh-night .dig-word { background: #1f2a22; border-color: #5f9670; }
.rh-night .dig-box { background: #1b1713; border-color: #5f9670; }
.rh-night .dig-box-head { color: #b5d6be; }
.rh-night .dig-write input { background: #161310; border-color: #3d5443; }
.rh-night .dig-name { color: #8fb4e8; }
.rh-night .dig-said li.own b, .rh-night .dig-said i, .rh-night .dig-public { color: #b9a58f; }
.rh-night .dig-trouble { color: #f0958c; }
</style>
