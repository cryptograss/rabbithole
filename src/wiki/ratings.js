/** A listener's ratings page (ratings.js), read from the wiki and written to it as them. */

import { csrfToken, interpretEditResponse } from './api.js';
import { ratingsPage } from '../ratings.js';

/** The page as it stands now: its text and which revision that is; no text and no revision where there is none. */
export async function fetchRatings( user ) {
	const r = await fetch( '/api.php?' + new URLSearchParams( {
		action: 'query', titles: ratingsPage( user ), prop: 'revisions', rvprop: 'content|ids', rvslots: 'main', format: 'json',
	} ), { credentials: 'include', cache: 'no-store' } );
	if ( ! r.ok ) {
		throw new Error( `PickiPedia answered ${ r.status }` );
	}
	const pages = ( ( await r.json() ).query || {} ).pages;
	if ( ! pages ) {
		throw new Error( 'PickiPedia did not say' );
	}
	const rev = ( Object.values( pages )[ 0 ].revisions || [] )[ 0 ];
	return rev ? { text: rev.slots.main[ '*' ] || '', revision: rev.revid } : { text: '', revision: null };
}

/**
 * Write it, over the revision it was read from and no other, as this person and no other (`assertuser`: the browser
 * may have signed in as somebody else in another tab).
 *
 * @return {Promise<{kind: 'saved'|'unchanged'|'login'|'conflict'|'error', message: ?string}>}
 */
export async function putRatings( user, text, { revision, summary } ) {
	const token = await csrfToken();
	if ( ! token ) {
		return { kind: 'login' };
	}
	const r = await fetch( '/api.php', {
		method: 'POST',
		credentials: 'include',
		body: new URLSearchParams( {
			action: 'edit', title: ratingsPage( user ), text, summary, token, assertuser: user, minor: '1', format: 'json',
			...( revision ? { baserevid: String( revision ), nocreate: '1' } : { createonly: '1' } ),
		} ),
	} );
	const j = await r.json();
	const code = j && j.error && j.error.code;
	if ( code === 'editconflict' || code === 'articleexists' || code === 'missingtitle' ) {
		return { kind: 'conflict' };
	}
	if ( code === 'assertnameduserfailed' || code === 'assertuserfailed' ) {
		return { kind: 'login' };
	}
	return interpretEditResponse( j );
}

/**
 * A write held until the taps stop: each call puts it off again, so two dials and a change of mind are one edit of
 * the page. `drop` lets go of one that is waiting.
 */
export function afterTaps( write, wait ) {
	let alarm = null;
	const drop = () => clearTimeout( alarm );
	return {
		soon() {
			drop();
			alarm = setTimeout( write, wait );
		},
		drop,
	};
}
