/**
 * Where the rabbithole reaches for its next song: records, shows and talks, and how much of each.
 *
 * Justin, #connectome, 23 Dec 2026, 01:05Z: "I'd also like a rocker,
 * "records / shows / both", that will direct track selection". And 27 Dec
 * 2026, 19:37Z: "let's make records - shows - both a slider, with 7 levels.
 * And then if you click on it, I actually want it to pull up a triangle,
 * with records-shows-talks."
 *
 * Records are studio recordings, the ones with a chart in production; shows
 * are the green lines, live recordings anyone may host (wiki/live.js); talks
 * are podcast episodes about a picker (wiki/talks.js).
 *
 * The mix is six parts shared among the three (blu's reading: seven levels
 * between two things are the splits of six). The slider is the line from all
 * records to all shows, seven stops with no talks in the mix; the triangle is
 * every split of six among the three, twenty-eight spots, the slider's line
 * its bottom edge. With talks in the mix the slider moves along the
 * triangle's row for that many talks, which is shorter by as many stops.
 *
 * It steers what the rabbithole picks by itself: a chase, a quest, where the
 * rabbit moves, and the floor under them. Each time, the kinds in the mix are
 * put in an order by lot, a kind's chance of coming first being its share
 * (reachOrder), and reached for in that order; a kind with no share is never
 * reached for. So the middle is an even draw between a record and a show. It
 * was records first, always, while this was a rocker (Justin, 7 Dec 2026,
 * 22:01Z: studio work, then the green lines): all records but one part,
 * (5, 1, 0), is the nearest to that now.
 *
 * A song a person asks for by name plays whatever it is.
 */

/** How many parts a mix is shared into: seven stops from none to all. */
export const PARTS = 6;

/** The three kinds, as the triangle's corners are named: bottom left, bottom right, top. */
export const KINDS = [ 'records', 'shows', 'talks' ];

/**
 * Whether a talk can be picked. Podcast hosts hand their files to any page (checked 27 Dec 2026: libsyn, buzzsprout,
 * podbean, rss.com and redcircle all answer Access-Control-Allow-Origin: *), so Webamp plays them as it plays a tape.
 */
export const TALKS_PLAY = true;

/** Where it starts until it is moved: the middle of the slider (Justin, 23 Dec 2026, 16:01Z: "both" by default). */
export const MIDDLE = Object.freeze( { records: 3, shows: 3, talks: 0 } );

/** What the rocker's three places were, as mixes: a browser that kept one reads it as this. */
const WORDS = { records: { records: 6, shows: 0, talks: 0 }, both: MIDDLE, shows: { records: 0, shows: 6, talks: 0 } };

const KEY = 'rabbitholeReach';

const whole = ( n ) => Number.isInteger( n ) && n >= 0 && n <= PARTS;

/**
 * A mix, from whatever says one: a mix, the rocker's old word, or the three shares as this browser keeps them
 * ("3,3,0"). Null for anything that is not six parts among the three. Pure.
 *
 * @param {*} said
 * @return {?{records: number, shows: number, talks: number}}
 */
export function mixOf( said ) {
	let mix = null;
	if ( typeof said === 'string' ) {
		const parts = /^\d,\d,\d$/.test( said ) ? said.split( ',' ).map( Number ) : null;
		mix = WORDS[ said ] || ( parts && { records: parts[ 0 ], shows: parts[ 1 ], talks: parts[ 2 ] } );
	} else if ( said && typeof said === 'object' ) {
		mix = { records: said.records, shows: said.shows, talks: said.talks || 0 };
	}
	if ( ! mix || ! KINDS.every( ( k ) => whole( mix[ k ] ) ) || mix.records + mix.shows + mix.talks !== PARTS ) {
		return null;
	}
	if ( mix.talks && ! TALKS_PLAY ) {
		return null;
	}
	return { records: mix.records, shows: mix.shows, talks: mix.talks };
}

/** Are these the same mix? Pure. */
export function sameMix( a, b ) {
	return !! a && !! b && KINDS.every( ( k ) => a[ k ] === b[ k ] );
}

/** Every mix there is: the triangle's twenty-eight spots, row by row from its bottom edge (no talks) to its top. Pure. */
export function everyMix() {
	const out = [];
	for ( let talks = 0; talks <= PARTS; talks++ ) {
		for ( let shows = 0; shows <= PARTS - talks; shows++ ) {
			out.push( { records: PARTS - talks - shows, shows, talks } );
		}
	}
	return out;
}

/** How many stops the slider has for this mix: its row of the triangle, seven with no talks in it. Pure. */
export function stopsOf( mix ) {
	return PARTS - mix.talks + 1;
}

/** The mix at a stop of the slider: so many parts shows, the rest of its row records, the talks as they were. Pure. */
export function atStop( mix, stop ) {
	const shows = Math.max( 0, Math.min( PARTS - mix.talks, Math.round( stop ) ) );
	return { records: PARTS - mix.talks - shows, shows, talks: mix.talks };
}

/**
 * Where a mix is in the triangle, as fractions of its width and height: records at the bottom left (0, 1), shows at
 * the bottom right (1, 1), talks at the top (0.5, 0). Pure.
 */
export function spotOf( mix ) {
	return { x: ( mix.shows + mix.talks / 2 ) / PARTS, y: 1 - mix.talks / PARTS };
}

/** The mix nearest a point of the triangle, given as spotOf gives one. Pure. */
export function nearestMix( x, y, mixes = everyMix() ) {
	let best = null, least = Infinity;
	for ( const mix of mixes ) {
		const at = spotOf( mix );
		// The triangle is drawn equilateral: its height is 0.866 of its width.
		const far = ( at.x - x ) ** 2 + ( ( at.y - y ) * 0.866 ) ** 2;
		if ( far < least ) {
			least = far;
			best = mix;
		}
	}
	return best;
}

const NOUN = { records: [ 'record', 'records' ], shows: [ 'show', 'shows' ], talks: [ 'talk', 'talks' ] };

/**
 * A mix in words: "all records", "3 records, 2 shows, 1 talk in every six". Pure.
 *
 * @param {Object} mix
 * @return {string}
 */
export function mixWords( mix ) {
	const only = KINDS.find( ( k ) => mix[ k ] === PARTS );
	if ( only ) {
		return 'all ' + only;
	}
	return KINDS.filter( ( k ) => mix[ k ] > 0 ).map( ( k ) => mix[ k ] + ' ' + NOUN[ k ][ mix[ k ] === 1 ? 0 : 1 ] ).join( ', ' ) + ' in every six';
}

let lot = Math.random;

/**
 * The lot the order is drawn by, for a test to fix: a function giving a number from 0 up to 1, or nothing for
 * Math.random again. One that always gives 0 draws records, then shows, then talks: what the rocker's "both" did.
 */
export function drawBy( random ) {
	lot = random || Math.random;
}

/**
 * The order to reach for the kinds in, this time: the ones with a share, drawn by lot without putting any back, a
 * kind's chance of being drawn being its share of what is left. Pure, given `random`.
 *
 * @param {Object} mix
 * @param {Function} [random] A number from 0 up to 1; the lot (drawBy), which is Math.random unless a test fixed it.
 * @return {string[]} 'records', 'shows', 'talks', the ones in the mix.
 */
export function reachOrder( mix, random = lot ) {
	const left = KINDS.filter( ( k ) => mix[ k ] > 0 );
	const out = [];
	while ( left.length ) {
		let at = random() * left.reduce( ( sum, k ) => sum + mix[ k ], 0 );
		let i = left.findIndex( ( k ) => ( at -= mix[ k ] ) < 0 );
		if ( i < 0 ) {
			i = left.length - 1;
		}
		out.push( left.splice( i, 1 )[ 0 ] );
	}
	return out;
}

/** Does this mix reach for studio recordings? Pure. */
export function reachesRecords( mix ) {
	return mix.records > 0;
}

/** Does this mix reach for live ones? Pure. */
export function reachesShows( mix ) {
	return mix.shows > 0;
}

/** Does this mix reach for talks? Pure. */
export function reachesTalks( mix ) {
	return TALKS_PLAY && mix.talks > 0;
}

/** The mix as this browser kept it: the middle where it kept none, or one that is no mix. */
export function readReach() {
	try {
		return mixOf( window.localStorage.getItem( KEY ) ) || { ...MIDDLE };
	} catch ( e ) {
		return { ...MIDDLE };
	}
}

export function writeReach( mix ) {
	try {
		window.localStorage.setItem( KEY, KINDS.map( ( k ) => mix[ k ] ).join( ',' ) );
	} catch ( e ) {
		// Private mode, or storage full: the choice holds for this page.
	}
}
