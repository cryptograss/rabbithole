/**
 * One shell: Rabbithole and the bacon graph are one app.
 *
 * Justin, #connectome, 19 Nov 2026, 19:10Z: "I want to be sure that we
 * don't have parallel logical paths happening. If I start in rabbithole
 * and get to some particular state of the bacon explorer, that will be
 * precisely the same application state as if I start in the bacon
 * explorer, navigate to that state, and start rabbithole by clicking
 * 'play', right?" And at 20:45Z: "build one shell in place of the dock."
 *
 * So /bacon is this app too (the server sends the same index.html for it;
 * maybelle-config, pickipedia-vps's Caddy). Come by /bacon, the pane opens
 * on the graph the address names, and nothing is loaded to play: no track stands, so the player's own
 * chrome -- its bar across the top, its side -- is put away, and the graph
 * has the window. The first play loads the track and the player comes out
 * of the left side (along the bottom on a phone). From there it is the app
 * a Listen link opens, in the state that app is in once its reader has
 * gone to the same place in the graph: one pane, one graph frame in it,
 * one player, one history.
 *
 * The graph is the explorer's page in a frame, as it has been in the pane
 * since 15 Nov. What is new is who keeps the history: the shell. The frame
 * says each step it takes ({ connectome: true, at, step, n, s }); the
 * shell puts it in the browser's history and in the address, beside the
 * pane's pages, in the order they happened; Back and Forward come to the
 * shell, which shows the page or sends the frame back to that step
 * ({ rabbithole: 'step', to, n, s }), drawn as it was.
 */
import { INITIAL_PARAMS } from './initial-params.js';
import { sameCid, shortAddress, wholeAddress } from './cid.js';

/** Is this path the graph's: /bacon, a kept graph's, a challenge's? */
export function isGraphAddress( pathname ) {
	return /^\/bacon(\/|$)/.test( pathname || '' );
}

/** Came by /bacon: the pane starts on the graph, and nothing plays until asked. */
export const GRAPH_START = typeof window !== 'undefined' && isGraphAddress( window.location.pathname );

/*
 * Came to the deliveries (?feed, the front of them) or to one release's own page (?v=<cid>, the address
 * delivery-kid's own front end gave each thing), with no track named. Like /bacon with nothing asked for:
 * nothing stands until something is played, and the drawer waits folded (startsFolded).
 */
const startQuery = typeof window !== 'undefined' ? new URLSearchParams( window.location.search ) : new URLSearchParams();

/**
 * The deliveries' own address: pickipedia.xyz/delivery-kid (Justin, #rabbithole, 15 Dec 2026, 22:51Z: "This url is
 * a bit unwieldy: pickipedia.xyz/rabbithole/?feed. We can keep it, but let's also alias pickipedia.xyz/delivery-kid
 * to it."). Like /bacon, it is this app at an address of its own: the server sends the same index.html for it
 * (maybelle-config, pickipedia-vps's Caddy). ?feed is read as it always was; /delivery-kid is what the app writes
 * (wiki/urls.js paneAddress), with a shelf other than the first as ?feed=<shelf>.
 */
export const FEED_PATH = '/delivery-kid';

/** Is this path the deliveries' own? */
export function isFeedAddress( pathname ) {
	return /^\/delivery-kid\/?$/.test( pathname || '' );
}

/** Came by /delivery-kid. */
export const FEED_DOOR = typeof window !== 'undefined' && isFeedAddress( window.location.pathname );

export const FEED_START = ! GRAPH_START && ( FEED_DOOR || startQuery.has( 'feed' ) || startQuery.has( 'v' ) );

/** Arrived somewhere that is not a song: the graph, or the deliveries. */
export const QUIET_START = GRAPH_START || FEED_START;

/** The pane's own words in the address, one at a time: a wiki page, the deliveries, one release. */
export const PANE_KEYS = [ 'page', 'feed', 'v' ];

/** What in an address is the shell's own, and not the graph's. `page` is the graph's at /bacon: a page's own graph. */
export const SHELL_KEYS = [ 'track', 'tracks', 'record', 'rabbit', 'whole', 'play', 'layout', 'enc', 'action', 'webaudio', 'rhdiag', 'soundcheck' ];
/** What the frame's own address carries to say it is hosted: never part of the shell's. */
const FRAME_KEYS = [ 'host', 'shell', 'steer', 'bar', 'again', 'autoplay' ];

/**
 * Where the graph is, out of an address of either kind (the shell's own,
 * or a frame's src): the path and what of the query is the graph's. Pure.
 *
 * @param {string} href
 * @param {string} [origin]
 * @return {?string} Like "/bacon?p=Cory+Walker", or null when it is no graph's.
 */
export function graphAt( href, origin = 'https://pickipedia.xyz' ) {
	let url;
	try {
		// The shell's own may leave the track's graph unsaid (`&cut`, cid.js): said here, before the track goes.
		url = wholeAddress( new URL( href, origin ).href );
	} catch ( err ) {
		return null;
	}
	if ( ! isGraphAddress( url.pathname ) ) {
		return null;
	}
	for ( const key of SHELL_KEYS.concat( FRAME_KEYS ) ) {
		url.searchParams.delete( key );
	}
	const query = url.searchParams.toString();
	return url.pathname.replace( /(.)\/$/, '$1' ) + ( query ? '?' + query : '' );
}

/**
 * The frame's src for a place in the graph: hosted, in the shell, and whether the reader is steering. Pure.
 *
 * `bar=1`: the shell's one bar carries the graph's link button, its FAQ and the way to PickiPedia (Justin,
 * #connectome, 21 Nov 2026, 01:56Z: "Let's get all that stuff on one unified top bar"), so the graph puts its own
 * bar away. A graph that does not know the word keeps its bar, and nothing is lost.
 *
 * `again=<n>`: this place, loaded afresh. The frame is keyed on its src, so the same src is the same frame,
 * wherever the reader has since taken it by word; a count that nothing reads makes the src a new one, and the
 * frame loads the place again (Justin, #connectome, 22 Nov 2026, 00:55Z: the Oracle's name in the bar "needs to
 * always return you to the beginning of /bacon/"). It is the frame's own word, so it is no part of the shell's
 * address (graphAt strips it).
 *
 * `autoplay=1`: this visit came by a link to one thing to hear (arrival, below), and the graph says what its
 * middle plays, once.
 */
export function frameSrc( at, steering = false, again = 0, autoplay = false ) {
	const url = new URL( at, 'https://pickipedia.xyz' );
	url.searchParams.set( 'host', 'rabbithole' );
	url.searchParams.set( 'shell', '1' );
	url.searchParams.set( 'bar', '1' );
	if ( steering ) {
		url.searchParams.set( 'steer', '1' );
	}
	if ( again > 0 ) {
		url.searchParams.set( 'again', String( again ) );
	}
	if ( autoplay ) {
		url.searchParams.set( 'autoplay', '1' );
	}
	return url.pathname + url.search;
}

/**
 * The shell's address for a place in the graph, with the track that stands, if one does: said short, and the
 * track's own graph not said twice (cid.js). Pure.
 */
export function shellAddress( at, track = null ) {
	const url = new URL( at, 'https://pickipedia.xyz' );
	if ( track ) {
		url.searchParams.set( 'track', track );
	}
	return shortAddress( url.pathname + url.search );
}

/**
 * A place in the graph as an address said it, with the track's whole CID where the address said its beginning, or
 * left it unsaid as the track's own (cid.js). Inside the app a CID is whole: the frame is asked for this, and the
 * history keeps it. A cut that is not the track's stays as said, and the frame finds it among its own. Pure.
 *
 * @param {?string} at Like "/bacon?s=August&cut=QmS3QEZFa1c7" (graphAt's).
 * @param {?string} track The whole CID of the track the address named, once it is known.
 * @return {?string}
 */
export function wholeAt( at, track ) {
	if ( ! at || ! track ) {
		return at;
	}
	const url = new URL( at, 'https://pickipedia.xyz' );
	for ( const key of [ 'cut', 'playing' ] ) {
		if ( sameCid( url.searchParams.get( key ), track ) ) {
			url.searchParams.set( key, track );
		}
	}
	return url.pathname + url.search;
}

/**
 * Does moving the frame by word do, or does it need loading again? By word
 * within the plain graph (/bacon and a query); a kept graph and a challenge
 * are read from the path, so they load. Pure.
 */
export function movesByWord( from, to ) {
	const a = new URL( from, 'https://pickipedia.xyz' ), b = new URL( to, 'https://pickipedia.xyz' );
	return a.pathname === '/bacon' && b.pathname === '/bacon' && !! b.search;
}

/**
 * The PickiPedia page a place in the graph is about: whoever is in the middle
 * (?p=), else the page the graph was drawn for (?m=wiki:<page>, a show's; or
 * ?page=). A cut's graph, a tape's, the bare graph are about no page. Pure.
 *
 * @param {?string} at Like "/bacon?p=Kyle+Tuttle" (graphAt's).
 * @return {?string} The page's title, or null.
 */
export function pageOfGraph( at ) {
	if ( ! at ) {
		return null;
	}
	const q = new URL( at, 'https://pickipedia.xyz' ).searchParams;
	const m = q.get( 'm' ) || '';
	return q.get( 'p' ) || ( m.startsWith( 'wiki:' ) ? m.slice( 5 ) : null ) || q.get( 'page' ) || null;
}

/**
 * The place in the graph this visit came for, when it came by /bacon.
 *
 * @param {?string} [track] The whole CID of the track the address named, once it is known (wholeAt).
 */
export function startAt( track = null ) {
	return GRAPH_START ? wholeAt( graphAt( window.location.href, window.location.origin ), track ) : null;
}

/**
 * Is this place the song's own bacon graph: the graph of the track that
 * stands (?cut=<track>), at nobody? There, traverse mode starts on bacon
 * graphs, as it does in Rabbithole (Justin, #connectome, 20 Nov 2026: "I
 * want it to be bacon graphs by default"). Anywhere else the reader came
 * to a place of their own choosing, and steers: off, to come back on as
 * bacon graphs at the song. Pure.
 *
 * @param {?string} at Like "/bacon?cut=Qm...&s=Paint+Exchange" (graphAt's).
 * @param {?string} track The track in the address, if one is: whole, or as an address says it (cid.js).
 * @return {boolean}
 */
export function isSongsOwnGraph( at, track ) {
	if ( ! at || ! track ) {
		return false;
	}
	const url = new URL( at, 'https://pickipedia.xyz' );
	return url.pathname === '/bacon' && sameCid( url.searchParams.get( 'cut' ), track ) && ! url.searchParams.get( 'p' );
}

/** Came by /bacon to the song's own graph (isSongsOwnGraph). */
export function startsOnSong() {
	return GRAPH_START && isSongsOwnGraph( startAt(), INITIAL_PARAMS.get( 'track' ) );
}

/**
 * Does the drawer start folded? Come by /bacon to explore, it does: the
 * graph has the room, and the drawer opens of itself once a song is on. It
 * starts open only where the address brings a song, a track, a record or
 * a playlist, ready to play (Justin, #connectome, 21 Nov 2026, 22:14Z: "let's have the
 * left pane (rabbithole) collapsed by default for bacon exploring - have it
 * only be expanded by default if a song is loaded and ready to play").
 * Rabbithole's own address keeps its drawer open, as it always has. Pure.
 *
 * @param {boolean} graphStart Came by /bacon (GRAPH_START).
 * @param {URLSearchParams} params The address's query.
 * @return {boolean}
 */
export function startsFolded( graphStart, params ) {
	return !! graphStart && ! params.get( 'track' ) && ! params.get( 'record' ) && ! params.get( 'tracks' );
}

/**
 * What a visit to /bacon starts playing by itself.
 *
 * Justin, #connectome, 23 Dec 2026, 01:05Z: "I think we need an autoplay for bacon graphs, wherein a link to a
 * particular track plays that track (obvioulsy) and a link to a record or show starts it from the top". So a graph
 * whose middle is one thing to hear plays it when somebody comes by its link:
 *
 * 'track': the track the address names, which the shell has loaded: at that track's own graph, at the graph of
 * a record or a show (copied while a song of it was on), or with a Listen link's play=1 anywhere.
 * 'graph': no track named, and the middle is a cut, a record or a show: only the graph knows what of it plays, so
 * it is asked (frameSrc's autoplay=1) and says (WikiPane.vue, `auto`).
 * null: quiet. A picker's graph, a way between two, the front: places to look about in. And whatever the address, a
 * reload or a Back into the page, which nobody asked music of, and play=0.
 *
 * Whether it is let to make a sound is the browser's to say. Pure.
 *
 * @param {?string} at Where in the graph (graphAt's).
 * @param {URLSearchParams} params The address's query.
 * @param {string} [how] How the page was come to: the browser's navigation type (cameHow).
 * @return {?('track'|'graph')}
 */
export function arrival( at, params, how = 'navigate' ) {
	const asked = params.get( 'play' );
	if ( asked === '0' || asked === 'no' ) {
		return null;
	}
	const named = params.get( 'track' ) || params.get( 'record' ) || params.get( 'tracks' );
	if ( asked !== null ) {
		return named ? 'track' : 'graph';
	}
	if ( ! at || how !== 'navigate' ) {
		return null;
	}
	const url = new URL( at, 'https://pickipedia.xyz' ), q = url.searchParams;
	if ( url.pathname !== '/bacon' || [ 'p', 'a', 'b', 'from', 'to', 'm2', 'x', 'band', 'page', 'walk', 'way' ].some( ( key ) => q.get( key ) ) ) {
		return null;
	}
	if ( named ) {
		return isSongsOwnGraph( at, params.get( 'track' ) ) || q.get( 'm' ) ? 'track' : null;
	}
	return q.get( 'm' ) || q.get( 'cut' ) || q.get( 's' ) ? 'graph' : null;
}

/** How this page was come to: 'navigate', 'reload' or 'back_forward', as the browser has it. */
export function cameHow() {
	try {
		return window.performance.getEntriesByType( 'navigation' )[ 0 ].type || 'navigate';
	} catch ( err ) {
		return 'navigate';
	}
}

/** What this visit starts playing by itself (arrival), come by /bacon. */
export function arrivesPlaying() {
	return GRAPH_START ? arrival( graphAt( window.location.href, window.location.origin ), INITIAL_PARAMS, ARRIVED ) : null;
}
const ARRIVED = typeof window !== 'undefined' ? cameHow() : 'navigate';
