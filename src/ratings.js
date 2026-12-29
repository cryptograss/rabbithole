/**
 * A listener's own word on the tracks they hear: how it sounds, and how awesome it is, 1 to 5 each.
 *
 * Justin, #connectome, 23 Dec 2026, 05:38Z: "I hate to admit it, but I must: I want a way to rate tracks, for sound
 * quality and awesomeness". Put to him: two one-tap dials on the song that is playing, kept on the listener's own
 * wiki page, public, and their own ratings steer the rabbit: more of what they call awesome, fewer muddy tapes.
 * 13:43Z: "yeah I think that makes sense."
 *
 * All of this is pure: what the page says, and what a rating is worth when the rabbithole picks. The page is a table
 * a person can read and edit; what stands around the table on it is theirs, and is left alone.
 */

import { archiveParts, isArchiveTrack } from './wiki/archive.js';
import { CID_SHAPE } from './cid.js';

/** The two dials, as the page's columns stand. */
export const DIALS = [
	{ key: 'sound', mark: '🎧', name: 'Sound' },
	{ key: 'awesome', mark: '🔥', name: 'Awesome' },
];
export const MOST = 5;

export const ratingsPage = ( user ) => `User:${ user }/Ratings`;
/** The way to that page, as a link has it. */
export const ratingsPath = ( user ) => '/wiki/' + encodeURIComponent( ratingsPage( user ).replace( / /g, '_' ) ).replace( /%2F/g, '/' ).replace( /%3A/g, ':' );

/** A track the ratings page may hold a word on: a recording by its CID, or one song of a tape. Not a whole tape, nor a draft. */
function named( key ) {
	return !! key && ( isArchiveTrack( key ) ? !! archiveParts( key ).file : CID_SHAPE.test( key ) );
}

/**
 * A track the listener is asked about: one song of a show's tape. A studio recording has no dials (Justin, #connectome, 29
 * Dec 2026, 04:18Z: "I don't think we need the ratings buttons for studio tracks - that's really only needed to sort
 * through shows"), ours or a 78's side off archive.org. What was said of one before that stays on the listener's page
 * and still counts when the rabbithole picks.
 */
export function rateable( key ) {
	return named( key ) && isArchiveTrack( key ) && ! /^78_/.test( archiveParts( key ).item );
}

/**
 * What the graph in the pane says of the dials it draws under the song on now (Justin, #connectome, 26 Dec 2026,
 * 18:04Z: "let's move the ratings - sound qual and show qual - over to there, right under the song in the middle of
 * the graph"). The graph only draws them and says what was pressed; what a press is worth is still decided here. A
 * frame's word is not to be trusted: a press counts only for the track that is on now, on a dial there is, at a
 * number a dial has.
 *
 *  - `{ connectome: true, rate: { track, dial, n } }`: a dot pressed -> `{ rate: { track, dial, n } }`
 *  - `{ connectome: true, rate: { retry: true } }`: "retry" pressed -> `{ retry: true }`
 *  - `{ connectome: true, dials: <track>|null }`: whose dials it has on screen now -> `{ dials: <track>|null }`
 *
 * @param {*} d The frame's message.
 * @param {?string} now The track on now.
 * @return {?Object} What it asks, or null: not one of these, or not to be believed.
 */
export function rateWord( d, now ) {
	if ( ! d || typeof d !== 'object' || d.connectome !== true ) {
		return null;
	}
	if ( 'dials' in d ) {
		return { dials: typeof d.dials === 'string' && d.dials && d.dials === now ? d.dials : null };
	}
	const r = d.rate;
	if ( ! r || typeof r !== 'object' ) {
		return null;
	}
	if ( r.retry === true ) {
		return { retry: true };
	}
	if ( typeof r.track !== 'string' || r.track !== now || ! rateable( now ) || ! DIALS.some( ( k ) => k.key === r.dial ) ||
		! ( Number.isInteger( r.n ) && r.n >= 1 && r.n <= MOST ) ) {
		return null;
	}
	return { rate: { track: r.track, dial: r.dial, n: r.n } };
}

const grade = ( value ) => {
	const n = Number( String( value == null ? '' : value ).trim() || NaN );
	return Number.isInteger( n ) && n >= 1 && n <= MOST ? n : null;
};

/* ---- the page ---- */

const FACE = [
	'Tracks rated from [https://pickipedia.xyz/rabbithole/ Rabbithole], 1 to 5: 🎧 how it sounds, 🔥 how awesome it is.',
	'The rabbit reads this table when it picks what plays next for its owner.',
	'',
].join( '\n' );
const HEAD = '{| class="wikitable sortable rabbithole-ratings"\n! Track !! 🎧 !! 🔥';
const TABLE = /\{\|[^\n]*\brabbithole-ratings\b[^\n]*\n[\s\S]*?\n\|\}/;

/** A title as a cell of a table can hold it: no mark in it is read as wikitext. */
const plain = ( s ) => String( s || '' ).replace( /\s+/g, ' ' ).trim()
	.replace( /&/g, '&amp;' ).replace( /[[\]{}|<>'~_*#=:]/g, ( c ) => `&#${ c.charCodeAt( 0 ) };` );

/** A track's address in the table. The slashes of a tape's stay slashes; an apostrophe or two would be italics. */
const address = ( key ) => 'https://pickipedia.xyz/rabbithole/?track=' +
	encodeURIComponent( key ).replace( /%2F/g, '/' ).replace( /[~'*]/g, ( c ) => '%' + c.charCodeAt( 0 ).toString( 16 ).toUpperCase() );

const row = ( key, r ) => `| [${ address( key ) } ${ plain( [ r.title, r.by ].filter( Boolean ).join( ' · ' ) ) || 'a track' }] || ${ r.sound || '' } || ${ r.awesome || '' }`;

/** One row's track, or null where the row names none. */
function keyOfRow( text ) {
	const m = /[?&]track=([^\s&|\]]+)/.exec( text );
	try {
		return m ? decodeURIComponent( m[ 1 ] ) : null;
	} catch ( err ) {
		return null;
	}
}

const rowsOf = ( table ) => table.replace( /\n\|\}$/, '' ).split( /\n\|-[^\n]*/ ).slice( 1 ).map( ( t ) => t.trim() ).filter( Boolean );

/**
 * What a ratings page says: { [track]: {sound, awesome} }, either one null where it says nothing (or nothing that is
 * a number from 1 to 5: a person may write what they like in a wiki table).
 */
export function readRatings( text ) {
	const found = TABLE.exec( String( text || '' ) );
	const out = {};
	for ( const r of found ? rowsOf( found[ 0 ] ) : [] ) {
		const key = keyOfRow( r );
		// the cells after the track's: "|| 4 || 5", or each on a line of its own
		const cells = r.split( /\|\||\n\|/ ).slice( 1 );
		const said = { sound: grade( cells[ 0 ] ), awesome: grade( cells[ 1 ] ) };
		if ( key && ! out[ key ] && ( said.sound || said.awesome ) ) {
			out[ key ] = said;
		}
	}
	return out;
}

/**
 * The page with these ratings in it: each changed track's row written again at the top of the table, or taken out
 * where neither dial says anything any more. Every other row, and all that stands around the table, as it was.
 *
 * @param {string} text The page now; empty where there is none.
 * @param {Object} changes { [track]: {sound, awesome, title, by} }.
 * @return {string}
 */
export function writeRatings( text, changes ) {
	const was = String( text || '' );
	const found = TABLE.exec( was );
	const kept = ( found ? rowsOf( found[ 0 ] ) : [] ).filter( ( r ) => ! changes[ keyOfRow( r ) ] );
	const fresh = Object.keys( changes ).filter( ( key ) => changes[ key ].sound || changes[ key ].awesome )
		.map( ( key ) => row( key, changes[ key ] ) ).reverse();
	const rows = fresh.concat( kept );
	const table = [ found ? found[ 0 ].split( /\n\|-|\n\|\}/ )[ 0 ] : HEAD, ...rows ].join( '\n|-\n' ) + '\n|}';
	if ( found ) {
		return was.slice( 0, found.index ) + table + was.slice( found.index + found[ 0 ].length );
	}
	if ( ! rows.length ) {
		return was;
	}
	return was.trim() ? was.trimEnd() + '\n\n' + table + '\n' : FACE + '\n' + table + '\n';
}

/* ---- the rabbit ---- */

/*
 * How likely a track is to be picked, against one nobody has rated (1). Weights, not bans: a 🔥1 is a fiftieth, so it
 * comes round only where there is next to nothing else.
 */
const AWESOME = [ 1, 0.02, 0.3, 1, 2, 4 ];
const SOUND = [ 1, 0.2, 0.5, 1, 1.3, 1.6 ];

/** What one track's rating is worth. */
export function trackWeight( said ) {
	return said ? AWESOME[ said.awesome || 0 ] * SOUND[ said.sound || 0 ] : 1;
}

/** Called not awesome at all: passed over while there is anything else. */
export const disliked = ( said ) => !! said && said.awesome === 1;

/**
 * What each tape is worth, by its name on archive.org, from the songs of it that were rated: { [item]: weight }. A
 * tape's sound is one thing all through, so one song says it; how good the night was is not, so the songs are taken
 * together with two nobody rated, and one bad song does not lose the show.
 */
export function tapeWeights( ratings ) {
	const tapes = {};
	for ( const [ key, said ] of Object.entries( ratings ) ) {
		if ( isArchiveTrack( key ) ) {
			const { item } = archiveParts( key );
			( tapes[ item ] = tapes[ item ] || [] ).push( said );
		}
	}
	const out = {};
	for ( const [ item, all ] of Object.entries( tapes ) ) {
		const sounds = all.map( ( s ) => s.sound ).filter( Boolean );
		const sound = sounds.length ? Math.round( sounds.reduce( ( a, b ) => a + b, 0 ) / sounds.length ) : 0;
		const good = all.map( ( s ) => s.awesome ).filter( Boolean );
		out[ item ] = SOUND[ sound ] * ( good.reduce( ( sum, a ) => sum + AWESOME[ a ], 2 ) / ( good.length + 2 ) );
	}
	return out;
}

/** A list in a random order, the heavier ones likelier to come early; with every weight the same, any order. */
export function weightedOrder( list, weightOf, random = Math.random ) {
	return list.map( ( one ) => ( { one, at: Math.log( 1 - random() ) / Math.max( weightOf( one ), 1e-6 ) } ) )
		.sort( ( a, b ) => b.at - a.at ).map( ( o ) => o.one );
}
