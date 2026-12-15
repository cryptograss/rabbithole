/**
 * Addresses: the wiki's, and the app's own.
 *
 * What is left of pane-html.js, which built the pane's markup as strings
 * until the pane became components (14 Nov 2026). A URL is a string by
 * nature; HTML is not.
 */

import { isGraphAddress, FEED_PATH, PANE_KEYS, SHELL_KEYS } from '../shell.js';
import { shortAddress, shortCid, wholeAddress } from '../cid.js';

/** A page's address on PickiPedia itself. */
export function wikiPath( title ) {
	return '/wiki/' + encodeURIComponent( title.replace( / /g, '_' ) ).replace( /%3A/g, ':' );
}

/*
 * The app's own address with this page in the pane: /rabbithole/?track=<cid>&page=<title>.
 * Keeps whatever else the query holds (the track above all), so a reload or a
 * shared link lands back in the player, on this page, with the song. The pane
 * used to push the wiki's own /wiki/<title>, which reloads as the plain wiki
 * with no player at all (Justin, 11 Nov 2026).
 */
export function appAddress( title, from = window.location.href ) {
	return paneAddress( 'page', title, from );
}

/**
 * The app's own address with the pane on one thing: a wiki page (`page`), the deliveries (`feed`, with the
 * shelf), or one release (`v`, its CID). One at a time: saying one takes the others out. Pure.
 *
 * The deliveries have an address of their own, /delivery-kid (shell.js FEED_PATH), and the first shelf is not
 * said there. Every CID is said short, and a release that is the track playing is `&v` alone (cid.js).
 *
 * @param {string} key One of PANE_KEYS.
 * @param {string} value
 * @param {string} [from] The address it is made from.
 * @return {string}
 */
export function paneAddress( key, value, from = window.location.href ) {
	const url = wholeAddress( from );
	if ( isGraphAddress( url.pathname ) ) {
		// From the graph's address (shell.js): what said where the graph was stays behind.
		for ( const k of [ ...url.searchParams.keys() ] ) {
			if ( ! SHELL_KEYS.includes( k ) || k === 'play' ) {
				url.searchParams.delete( k );
			}
		}
	}
	for ( const k of PANE_KEYS ) {
		url.searchParams.delete( k );
	}
	if ( key === 'feed' ) {
		url.pathname = FEED_PATH;
		if ( value && value !== 'all' ) {
			url.searchParams.set( key, value );
		}
	} else {
		url.pathname = new URL( import.meta.env.BASE_URL || '/', url.origin ).pathname;
		url.searchParams.set( key, value );
	}
	url.hash = '';
	return shortAddress( url.pathname + url.search );
}

/** A link to one release's page, to hand to somebody: on the wiki whatever host this is, and its CID said short. */
export function releaseLink( cid, wiki = 'https://pickipedia.xyz' ) {
	return wiki + '/rabbithole/?v=' + shortCid( cid );
}

/** The deliveries, on a shelf. */
export function feedAddress( shelf = 'all', from = window.location.href ) {
	return paneAddress( 'feed', shelf || 'all', from );
}

/** One release's own page. */
export function releaseAddress( cid, from = window.location.href ) {
	return paneAddress( 'v', cid, from );
}

/*
 * PickiPedia's sign-in page, returning into Rabbithole on the same song,
 * wiki page and open editor (Special:Rabbithole on the wiki redirects back
 * to /rabbithole/?...; without returnto, Special:UserLogin lands on
 * Main_Page — Skyler, #interfaces, 15 Nov 2026).
 */
export function loginHref( {
	track = null,
	page = null,
	edit = false,
	search = typeof window !== 'undefined' ? window.location.search : '',
} = {} ) {
	const returnParams = new URLSearchParams( search );
	if ( track ) {
		returnParams.set( 'track', track );
	}
	if ( page ) {
		returnParams.set( 'page', page );
	}
	if ( edit ) {
		returnParams.set( 'action', 'edit' );
	} else if ( returnParams.get( 'action' ) === 'edit' ) {
		returnParams.delete( 'action' );
	}
	const login = new URLSearchParams( {
		title: 'Special:UserLogin',
		returnto: 'Special:Rabbithole',
	} );
	const query = returnParams.toString();
	if ( query ) {
		login.set( 'returntoquery', query );
	}
	return '/index.php?' + login.toString();
}
