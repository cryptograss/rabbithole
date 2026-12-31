/**
 * The sign-in, asked for from anywhere in the app and answered over it (SignIn.vue): the dials' "sign in", under
 * Webamp or in the graph; the header's "Log in"; a save that found nobody signed in.
 *
 * Justin, #connectome, 27 Dec 2026, 20:22Z: "Is it possible to just have a sign-in modal pop up right over the
 * graph?" One of them, for every way in: nobody leaves the song to say who they are.
 *
 * Signed in, the account store says who (stores/account.js), and whatever was waiting on that goes ahead by
 * itself: what this browser kept of the dials goes onto their page (stores/ratings.js).
 */

import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

import { signIn } from '../wiki/signin.js';
import { useAccountStore } from './account.js';

/** What a sign-in may be asked for: the form says what waits on it. */
export const WHYS = [ 'ratings', 'chart', 'keep', 'name', 'talk' ];

export const useSignInStore = defineStore( 'signin', () => {
	const account = useAccountStore();

	/** The question while it is up: { why } (one of WHYS, or null), else null. */
	const asking = ref( null );
	const busy = ref( false );
	/** What the last try came to, when it did not sign anybody in: { kind: 'wrong' | 'more' | 'error', message }. */
	const said = ref( null );

	/** Ask. Somebody signed in already has nothing to answer: the wiki is asked again who, in case this is stale. */
	function open( why = null ) {
		if ( account.name ) {
			account.refresh();
			return;
		}
		asking.value = { why: WHYS.includes( why ) ? why : null };
		said.value = null;
	}

	function close() {
		asking.value = null;
		said.value = null;
	}

	/**
	 * A link to the wiki's sign-in page, pressed: the sign-in here in its place. Pressed for a tab of its own (a
	 * modifier key, the middle button), it is the wiki's page, as the link says.
	 */
	function fromLink( e, why = null ) {
		if ( e && ( e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button ) ) {
			return;
		}
		if ( e ) {
			e.preventDefault();
		}
		open( why );
	}

	/**
	 * A name and a password, tried. The password is handed on to the wiki and not kept.
	 *
	 * @return {Promise<boolean>} Whether somebody is signed in now.
	 */
	async function submit( name, password, remember = false ) {
		if ( busy.value || ! name || ! password ) {
			return false;
		}
		busy.value = true;
		said.value = null;
		try {
			const answer = await signIn( name, password, { remember } );
			if ( answer.kind !== 'in' ) {
				said.value = answer;
				return false;
			}
			await account.refresh();
			if ( ! account.name ) {
				// The wiki took it and this browser does not show it: its cookie was not kept.
				said.value = { kind: 'error', message: 'PickiPedia took that, but this browser did not keep the sign-in. Does it block cookies here?' };
				return false;
			}
			close();
			return true;
		} catch ( err ) {
			said.value = { kind: 'error', message: 'PickiPedia did not answer. Try again.' };
			return false;
		} finally {
			busy.value = false;
		}
	}

	// Signed in some other way while the question was up (another tab, the wiki's own page): nothing left to ask.
	watch( () => account.name, ( name ) => {
		if ( name && asking.value ) {
			close();
		}
	} );

	return { asking, busy, said, open, close, fromLink, submit };
} );
