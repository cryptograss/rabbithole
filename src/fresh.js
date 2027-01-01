/**
 * Is this page the newest Rabbithole, or one the browser had kept?
 *
 * Justin, #connectome, 30 Dec 2026, 04:59Z, an hour after the headphones went live: "still not seeing these headphones /
 * counts". They were there for any browser come fresh. A page can be older than the site, and nothing said so: a tab left
 * open through a deploy; and /rabbithole/, whose service worker hands out the build it holds once more, the first time it
 * is come to after each deploy (seen in Chromium that day).
 *
 * The site's own word is index.html, which names its build's files by their contents: other names than this page's are
 * another build. It is asked for with a query, since the service worker keeps the bare address.
 *
 * What it does about it: a page only just opened, with nothing begun, is loaded again as the new one (once for each new
 * build, so a browser that won't let go of the old one isn't sent round and round). Any other page is left as it is, and the
 * bar has a button (RabbitholeHeader.vue): the song on is the listener's to stop.
 */
export const ASKED_AT = '/rabbithole/index.html?newest';
/**
 * The bacon graphs come from the wiki, and ship by themselves, oftener than the player does. An open page went on drawing by
 * the ones it had come with: the way ahead was put right in the site at 21:45Z on 31 Dec 2026, and Justin, at 21:47Z, saw it
 * as it was before ("the ending animation is still very buggy", #connectome). They are asked after too: the script's
 * size, by its ETag (its date is new with every build of the wiki, changed or not). The first answer is what this page has.
 */
export const GRAPHS = '/assets/connectome/connectome.js';
export const SCOPE = '/rabbithole/';
/** Asked as the page opens, whenever it is come back to, and this often while it is looked at; never twice in LEAST. */
const EVERY = 10 * 60 * 1000;
const LEAST = 60 * 1000;
/** How long after opening a page is still only just opened: past this it is being read, and is not taken away. */
const OPENING = 8000;
const TRIED = 'rabbithole-loaded-again-for';

/** The build a page is of, by the names of its files; '' where it names none (in development). Pure. */
export function buildOf( html ) {
	const names = String( html ).match( /assets\/index-[\w-]+\.(?:js|css)/g ) || [];
	return [ ...new Set( names ) ].sort().join( ' ' );
}

/** A file's size, from the ETag Apache gives it ("d25eb-663f54a0dddf9": size, then date); '' where it says none. Pure. */
export function sizeOf( etag ) {
	return ( /^(?:W\/)?"?([0-9a-f]+)-/.exec( etag || '' ) || [ '', '' ] )[ 1 ];
}

/** The build of the page that is open. */
export function buildHere( doc = globalThis.document ) {
	return buildOf( [ ...doc.querySelectorAll( 'script[type="module"][src], link[rel="stylesheet"][href]' ) ]
		.map( ( e ) => e.getAttribute( 'src' ) || e.getAttribute( 'href' ) ).join( ' ' ) );
}

/**
 * The service worker let go of first, or it answers with the build it has: with none, the page comes from the site, and
 * registers the new one as it opens. (Waiting for the new one to take over took over eight seconds here, while it fetched the
 * app's files over again.)
 */
async function letGo( worker ) {
	const reg = worker && worker.controller ? await worker.getRegistration( SCOPE ) : null;
	if ( reg ) {
		await reg.unregister();
	}
}

/**
 * @param {Object} how
 * @param {Function} how.busy Has anything begun here that loading again would take away?
 * @param {Function} how.onStale A newer one is out, and this page is staying as it is.
 * @return {{ask: Function, renew: Function, close: Function}} renew(): load the new one now, whatever is on.
 */
export function freshLine( { busy, onStale },
	{ win = globalThis.window, clock = globalThis, now = () => Date.now(), ask: fetches = ( ...a ) => globalThis.fetch( ...a ) } = {} ) {
	const doc = win.document, here = buildHere( doc ), opened = now();
	let alarm = null, last = -Infinity, stale = false, going = false, graphs = '';

	/** Loaded again for this build already? Said as it is asked; a browser that keeps nothing is not sent round. */
	function tried( build ) {
		try {
			const was = win.sessionStorage.getItem( TRIED );
			win.sessionStorage.setItem( TRIED, build );
			return was === build;
		} catch ( e ) {
			return true;
		}
	}

	async function renew( still = () => true ) {
		if ( going ) {
			return;
		}
		going = true;
		await letGo( win.navigator && win.navigator.serviceWorker ).catch( () => {} );
		going = false;
		if ( still() ) {
			win.location.reload();
		} else {
			onStale();
		}
	}

	/** Are the graphs other ones than this page came with? The first time of asking says which those are. */
	async function newGraphs() {
		let size = '';
		try {
			const r = await fetches( GRAPHS, { method: 'HEAD', cache: 'no-store' } );
			size = r.ok ? sizeOf( r.headers.get( 'etag' ) ) : '';
		} catch ( e ) {
			// no answer is no news
		}
		const was = graphs;
		graphs = graphs || size;
		return !! was && !! size && size !== was;
	}

	async function ask() {
		clock.clearTimeout( alarm );
		if ( stale || ! here ) {
			return;                                                    // known already; or no build at all: development
		}
		alarm = clock.setTimeout( () => ! doc.hidden && ask(), EVERY );
		if ( now() - last < LEAST ) {
			return;
		}
		last = now();
		let newest = '';
		try {
			const r = await fetches( ASKED_AT, { cache: 'no-store' } );
			newest = r.ok ? buildOf( await r.text() ) : '';
		} catch ( e ) {
			// no answer is no news
		}
		const drawn = await newGraphs();
		if ( ! drawn && ( ! newest || newest === here ) ) {
			return;
		}
		stale = true;
		clock.clearTimeout( alarm );
		const early = () => now() - opened < OPENING && ! busy();
		if ( early() && ! tried( newest ) ) {
			await renew( early );
		} else {
			onStale();
		}
	}

	const seen = () => ! doc.hidden && ask();
	doc.addEventListener( 'visibilitychange', seen );
	win.addEventListener( 'pageshow', seen );
	win.addEventListener( 'online', seen );
	ask();

	return {
		ask,
		renew: () => renew(),
		close() {
			clock.clearTimeout( alarm );
			doc.removeEventListener( 'visibilitychange', seen );
			win.removeEventListener( 'pageshow', seen );
			win.removeEventListener( 'online', seen );
		},
	};
}
