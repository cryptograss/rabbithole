/**
 * Signing in to PickiPedia without leaving the music: the wiki's own sign-in, asked through its API
 * (action=clientlogin). The wiki is this same origin, so the session it starts is the one every save here already
 * goes in under.
 *
 * Justin, #connectome, 27 Dec 2026, 20:22Z: the dials' "sign in" in the graph ended in "Could not load
 * Special:UserLogin -- open it directly". "Is it possible to just have a sign-in modal pop up right over the graph?
 * Seems like it, since we are using the same domain, no?"
 *
 * The password goes to the wiki in the body of one POST and is kept nowhere: not in a store, not in storage, not
 * in a log. Where the wiki asks for more than a name and a password (a second step, another site), the answer is
 * `more`, and the wiki's own page takes that.
 */

const API = '/api.php';

/** Whether a title is the wiki's sign-in page, by any of its names: a way to it here opens the sign-in over the app. */
export function isSignInPage( title ) {
	return /^special:(userlogin|login|log in)(\/|$)/i.test( String( title || '' ).replace( /_/g, ' ' ).trim() );
}

/**
 * Whether a graph's word asks for the sign-in: said outright ({connectome: true, signin: true, why}), or, by a graph
 * from before it knew to, as the wiki's sign-in page asked for as a page of the pane ({page: 'Special:UserLogin'}).
 *
 * @param {*} d What the frame sent.
 * @return {{why: ?string}|null} `why`: what waits on it, as the graph said; null where the word is anything else.
 */
export function signInAsked( d ) {
	if ( ! d || typeof d !== 'object' || d.connectome !== true ) {
		return null;
	}
	if ( d.signin === true ) {
		return { why: typeof d.why === 'string' ? d.why : null };
	}
	return typeof d.page === 'string' && isSignInPage( d.page ) ? { why: null } : null;
}

/** The wiki's sentence, plain: no markup of its own, one line. */
const plain = ( text ) => String( text || '' )
	.replace( /\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1' )
	.replace( /'{2,}/g, '' )
	.replace( /<[^>]*>/g, '' )
	.replace( /\s+/g, ' ' )
	.trim();

/**
 * What the wiki's answer to a sign-in means.
 *
 * @param {Object} j The API's answer.
 * @return {{kind: 'in', name: string} | {kind: 'wrong', message: string} | {kind: 'more'} | {kind: 'error', message: string}}
 */
export function readSignIn( j ) {
	const said = j && j.clientlogin;
	if ( ! said ) {
		const code = j && j.error && j.error.code;
		return { kind: 'error', message: code === 'badtoken' ? 'PickiPedia lost track of this try. Press Sign in again.' : plain( j && j.error && j.error.info ) || 'PickiPedia gave no answer' };
	}
	if ( said.status === 'PASS' ) {
		return { kind: 'in', name: String( said.username || '' ) };
	}
	if ( said.status === 'FAIL' ) {
		const known = said.messagecode === 'wrongpassword' || said.messagecode === 'authmanager-authn-no-primary';
		return { kind: 'wrong', message: known ? 'PickiPedia knows no such name and password.' : plain( said.message ) || 'PickiPedia would not take that.' };
	}
	// UI, REDIRECT, RESTART: a step this form does not have
	return { kind: 'more' };
}

/**
 * Sign in with a name and a password.
 *
 * @param {string} name
 * @param {string} password
 * @param {Object} [options]
 * @param {boolean} [options.remember] The wiki's "Keep me logged in".
 * @param {Function} [options.fetcher] fetch, for a test to stand in for.
 * @return {Promise<Object>} readSignIn's answer.
 */
export async function signIn( name, password, { remember = false, fetcher = ( ...a ) => fetch( ...a ) } = {} ) {
	const asked = await fetcher( API + '?action=query&meta=tokens&type=login&format=json', { credentials: 'include' } );
	const token = ( await asked.json() ).query?.tokens?.logintoken;
	if ( ! token ) {
		return { kind: 'error', message: 'PickiPedia gave no way to sign in' };
	}
	const form = new URLSearchParams( {
		action: 'clientlogin', format: 'json', formatversion: '2',
		username: name, password, logintoken: token,
		// asked for by the wiki whether or not it sends anybody anywhere: a name and a password never do
		loginreturnurl: window.location.origin + '/rabbithole/',
	} );
	if ( remember ) {
		form.set( 'rememberMe', '1' );
	}
	const r = await fetcher( API, { method: 'POST', credentials: 'include', body: form } );
	return readSignIn( await r.json() );
}
