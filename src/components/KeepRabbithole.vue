<!--
 * ⭐ keep: this rabbithole, onto your shelf on PickiPedia, and into the Trophy case if you post it (trophy.js).
 *
 * Skyler, #general, 18 Dec 2026: a "trophy page" for rabbitholes, "displayed in a nice way that would make users
 * proud to 'post'", with "a public spot". Written as you, signed in to PickiPedia: nobody's bot keeps it for you.
-->
<script setup>
import { computed, ref, watch } from 'vue';
import { useWalkStore } from '../stores/walk.js';
import { useAccountStore } from '../stores/account.js';
import { useSignInStore } from '../stores/signin.js';
import { keepTrophy, signedInAs } from '../wiki/api.js';
import { trophyLine, suggestedTitle, shelfOf, TROPHY_CASE, TITLE_MOST, NOTE_MOST } from '../trophy.js';

const walk = useWalkStore();

const open = ref( false );
const user = ref( undefined );  // undefined: not asked yet; null: nobody signed in
// Signed in over the app while the box said nobody was (SignIn.vue): it is them now, and the ⭐ keeps it.
const account = useAccountStore();
const signin = useSignInStore();
watch( () => account.name, ( name ) => {
	if ( name && user.value === null ) {
		user.value = name;
		result.value = null;
	}
} );
const title = ref( '' );
const note = ref( '' );
const post = ref( true );
const busy = ref( false );
const result = ref( null );
// Which way the box opens from the star: toward the side with room (blu, #connectome, 19 Dec: in the drawer the
// star sits near its left edge, and a box hung from the star's right edge opened out of the drawer, cut off).
const star = ref( null );
const place = ref( {} );
const BOX = 250;
const EDGE = 4;

/** The left and right edges the box must stay inside: whatever first cuts the star's ancestors off, else the window. */
function boundsOf( el ) {
	for ( let up = el.parentElement; up && up !== document.body; up = up.parentElement ) {
		if ( /hidden|auto|scroll|clip/.test( getComputedStyle( up ).overflowX ) ) {
			const r = up.getBoundingClientRect();
			return [ Math.max( r.left, 0 ), Math.min( r.right, window.innerWidth ) ];
		}
	}
	return [ 0, window.innerWidth ];
}

/**
 * Where the box goes, as a style on it: hung from the star's right edge, as it was, then slid inside what would cut
 * it off, and narrowed if even that is too narrow (the sidebar is about 276 px).
 *
 * Pure. Every edge is a viewport x: star's right, the star's holder's left, and the bounds.
 */
function boxPlace( starRight, holderLeft, [ lo, hi ], box = BOX ) {
	const width = Math.min( box, hi - lo - 2 * EDGE );
	const left = Math.min( Math.max( starRight - width, lo + EDGE ), hi - EDGE - width );
	return { left: Math.round( left - holderLeft ) + 'px', right: 'auto', width: Math.round( width ) + 'px' };
}

// Its own name, where it has one (stores/walk.js), which is what everybody in it has called it.
const suggested = computed( () => walk.name || suggestedTitle( walk.hops ) );
const wikiPage = ( t ) => '/wiki/' + encodeURIComponent( t.replace( / /g, '_' ) ).replace( /%2F/g, '/' ).replace( /%3A/g, ':' );

async function toggle() {
	open.value = ! open.value;
	result.value = null;
	if ( open.value && star.value ) {
		place.value = boxPlace( star.value.getBoundingClientRect().right,
			star.value.parentElement.getBoundingClientRect().left, boundsOf( star.value ) );
	}
	if ( open.value && user.value === undefined ) {
		user.value = await signedInAs().catch( () => null );
	}
}

async function keep() {
	busy.value = true;
	result.value = null;
	try {
		const line = trophyLine( {
			hops: walk.hops,
			by: user.value,
			title: title.value || suggested.value,
			note: note.value,
			saved: new Date().toISOString().slice( 0, 10 ),
		} );
		result.value = await keepTrophy( line, { user: user.value, post: post.value } );
		if ( result.value.kind === 'login' ) {
			user.value = null;
		}
		if ( result.value.kind === 'kept' ) {
			title.value = '';
			note.value = '';
		}
	} catch ( err ) {
		result.value = { kind: 'error', message: String( err && err.message || err ) };
	} finally {
		busy.value = false;
	}
}
</script>

<template>
	<span class="keep-rh">
		<button class="keep-rh-star" ref="star" :class="{ on: open }" @click="toggle" :aria-expanded="open"
			title="Keep this rabbithole: onto your shelf on PickiPedia, and into the Trophy case if you post it">⭐</button>
		<div class="keep-rh-box" :style="place" v-if="open" role="dialog" aria-label="Keep this rabbithole">
			<template v-if="user === undefined">Asking PickiPedia who you are…</template>
			<template v-else-if="user === null">
				<a href="/index.php?title=Special:UserLogin" target="_blank" rel="noopener" @click="signin.fromLink( $event, 'keep' )">Sign in to PickiPedia</a> to keep it.
			</template>
			<template v-else-if="result && result.kind === 'kept'">
				<b>Kept.</b> On <a :href="wikiPage( shelfOf( user ) )" target="_blank" rel="noopener">your shelf</a><template v-if="result.posted">
				and in the <a :href="wikiPage( TROPHY_CASE )" target="_blank" rel="noopener">Trophy case</a></template>.
			</template>
			<form v-else @submit.prevent="keep">
				<label>Call it <input v-model="title" :placeholder="suggested" :maxlength="TITLE_MOST"></label>
				<label>A line of your own <input v-model="note" placeholder="optional" :maxlength="NOTE_MOST"></label>
				<label class="keep-rh-post"><input type="checkbox" v-model="post"> Post to Trophy Case</label>
				<div class="keep-rh-act">
					<span>{{ walk.hops.length }} {{ walk.hops.length === 1 ? 'song' : 'songs' }}, as {{ user }}</span>
					<button type="submit" :disabled="busy">{{ busy ? 'Keeping…' : 'Keep it' }}</button>
				</div>
				<div class="keep-rh-err" v-if="result && result.kind === 'error'">PickiPedia didn't keep it: {{ result.message }}</div>
			</form>
		</div>
	</span>
</template>

<style>
.keep-rh { position: relative; flex: none; }
.keep-rh-star { background: none; border: 1px solid #c9c6bd; border-radius: 9px; font: inherit; font-size: 0.85em; cursor: pointer; padding: 0 4px; }
.keep-rh-star.on { border-color: #4a7c59; }
.keep-rh-box { position: absolute; z-index: 420; top: calc(100% + 4px); right: 0; width: 250px; max-width: calc(100vw - 16px); padding: 8px 10px; font-weight: 400;
	background: #fcfcfb; color: #2b2b28; border: 1px solid #c9c6bd; border-radius: 8px; box-shadow: 0 6px 18px rgba(0,0,0,.18); }
body.bottom-bar .keep-rh-box { top: auto; bottom: calc(100% + 6px); }
.keep-rh-box label { display: block; margin-bottom: 6px; }
.keep-rh-box input:not([type=checkbox]) { display: block; width: 100%; box-sizing: border-box; margin-top: 2px; font: inherit; padding: 3px 5px; }
.keep-rh-act { display: flex; align-items: center; justify-content: space-between; gap: 6px; color: #6b6a64; }
.keep-rh-act button { font: inherit; cursor: pointer; }
.keep-rh-err { margin-top: 6px; color: #b03a2e; }
</style>
