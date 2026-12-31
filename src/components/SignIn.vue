<script setup>
/*
 * Signing in to PickiPedia, over the app: a name, a password, and the song plays on (stores/signin.js).
 *
 * Justin, #connectome, 27 Dec 2026, 20:22Z, of the dials' "sign in" in the graph: "Is it possible to just have a
 * sign-in modal pop up right over the graph? Seems like it, since we are using the same domain, no?" It is: the
 * wiki's sign-in is asked through its API (wiki/signin.js), and the form stands over the pane, where the graph is.
 *
 * A form the browser knows for a sign-in (its fields named and marked as the wiki's own are), so a password keeper
 * fills it. The password lives in this form's field and nowhere else, and is emptied when the wiki has answered.
 * Making an account, and a lost password, are the wiki's own pages, in a tab of their own: come back signed in
 * and the question is gone (the account store asks again when the tab is back in view).
 */
import { computed, nextTick, ref, watch } from 'vue';
import { useSignInStore } from '../stores/signin.js';
import { useSongStore } from '../stores/song.js';
import { usePaneStore } from '../stores/pane.js';
import { loginHref } from '../wiki/urls.js';

const signin = useSignInStore();
const songs = useSongStore();
const pane = usePaneStore();

const name = ref( '' );
const password = ref( '' );
const remember = ref( false );
const first = ref( null );
const word = ref( null );
/** Where the pane is, as padding on the veil: the form is centred over the graph, not over the drawer beside it. */
const place = ref( {} );

const WHY = {
	ratings: 'What you rated is kept in this browser. Signed in, it goes on your ratings page.',
	chart: 'Your edits stay here. Signed in, press Save again.',
	keep: 'Signed in, press ⭐ again to keep it.',
	talk: 'Signed in, you can say hey: your PickiPedia name goes with it.',
	name: 'Signed in, your PickiPedia name shows with the song you’re on. One box in the list takes it off again.',
};
const why = computed( () => ( signin.asking && WHY[ signin.asking.why ] ) || '' );
// The wiki's own sign-in page, which comes back to this song and page: for a sign-in this form cannot finish.
const there = computed( () => loginHref( {
	track: songs.current && ( songs.current._alias || songs.current._trackCid ),
	page: pane.shown || pane.wanted,
} ) );

/** The pane's place across the window; nothing where it is too narrow to hold the form, or out of sight. */
function overPane() {
	const column = document.querySelector( '.pane-column' );
	const r = column && column.getBoundingClientRect();
	if ( ! r || r.width < 340 || r.right <= 0 || r.left >= window.innerWidth ) {
		return {};
	}
	return { paddingLeft: Math.max( 0, Math.round( r.left ) ) + 'px', paddingRight: Math.max( 0, Math.round( window.innerWidth - r.right ) ) + 'px' };
}

watch( () => !! signin.asking, async ( up ) => {
	password.value = '';
	if ( ! up ) {
		return;
	}
	place.value = overPane();
	await nextTick();
	if ( first.value ) {
		( name.value && word.value ? word.value : first.value ).focus();
	}
} );

/** Tab goes round the form and not behind the veil. */
function round( e ) {
	const form = e.currentTarget.querySelector( '.sign-in' );
	const stops = form ? [ ...form.querySelectorAll( 'input, button:not(:disabled), a[href]' ) ] : [];
	if ( ! stops.length ) {
		return;
	}
	const at = stops.indexOf( document.activeElement );
	if ( e.shiftKey ? at <= 0 : at === stops.length - 1 || at < 0 ) {
		e.preventDefault();
		stops[ e.shiftKey ? stops.length - 1 : 0 ].focus();
	}
}

async function send() {
	const signedIn = await signin.submit( name.value, password.value, remember.value );
	password.value = '';
	if ( ! signedIn ) {
		await nextTick();
		if ( word.value ) {
			word.value.focus();
		}
	}
}
</script>

<template>
	<div v-if="signin.asking" class="sign-in-veil" :style="place" @click.self="signin.close()" @keydown.esc="signin.close()" @keydown.tab="round">
		<form class="sign-in" role="dialog" aria-modal="true" aria-labelledby="sign-in-title" @submit.prevent="send">
			<h2 id="sign-in-title">Sign in to PickiPedia</h2>
			<p v-if="why" class="sign-in-why">{{ why }}</p>
			<label class="sign-in-field"><span>Name</span>
				<input ref="first" v-model.trim="name" type="text" name="username" autocomplete="username"
					autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
			<label class="sign-in-field"><span>Password</span>
				<input ref="word" v-model="password" type="password" name="password" autocomplete="current-password" required></label>
			<label class="sign-in-keep"><input v-model="remember" type="checkbox" name="rememberMe"> Keep me signed in</label>
			<button class="sign-in-go" type="submit" :disabled="signin.busy || !name || !password">{{ signin.busy ? 'Signing in…' : 'Sign in' }}</button>
			<p v-if="signin.said && signin.said.kind === 'more'" class="sign-in-said" role="alert">
				This account's sign-in has a step this box has not. <a :href="there">Sign in on PickiPedia</a>, and it brings you back here.
			</p>
			<p v-else-if="signin.said" class="sign-in-said" role="alert">{{ signin.said.message }}</p>
			<p class="sign-in-else">
				No account? <a href="/index.php?title=Special:CreateAccount" target="_blank" rel="noopener">Make one ↗</a>
				· <a href="/index.php?title=Special:PasswordReset" target="_blank" rel="noopener">Lost the password? ↗</a>
			</p>
			<button class="sign-in-close" type="button" title="Not now" aria-label="Not now" @click="signin.close()">×</button>
		</form>
	</div>
</template>
