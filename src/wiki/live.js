/**
 * A picker's live recordings the rabbithole may hand out: the green lines.
 *
 * Justin, #connectome, 7 Dec 2026, 22:01Z: "we're prioritizing copyleft
 * studio work - great! However, if the rabbit is on a picker who's only
 * copyleft studio work has already been played in this rabbithole, then
 * move on to green lines (copyleft live recordings)."
 *
 * A green line on a bacon graph is a Permanent Release that is a night and
 * not a cut (pickipedia's connectome-core.js, colourOf: 'ps'): a show whose
 * licence lets anyone host it. The ones that play here are tapes on
 * archive.org, which the graph's file names "lma:<item>" (wiki/archive.js).
 * So a picker's live recordings are the tapes of that kind whose cast, as
 * the graph has it, they are in; and a song of one is a file of the item,
 * as archive.org lists them.
 *
 * The graph's file is the one its own page reads, so a browser that has
 * shown a bacon graph has it already. archive.org is asked about a tape
 * only when a song of it is wanted, and once (archive.js archiveItem).
 */

import { archiveItem, archiveName, archiveParts, baconGraph, isArchiveTrack, songOfTape, tracksOf } from './archive.js';

/** PickiPedia:Release_Types, as graph.json numbers them (tools/connectome_graph.py): a Permanent Release. */
const PERMANENT = 2;

/** How many tapes archive.org is asked about for one answer: a picker with eighty tapes is not eighty fetches. */
const TAPES_ASKED = 4;

const sameName = ( a, b ) => String( a || '' ).toLowerCase() === String( b || '' ).toLowerCase();

/**
 * The tapes a picker is on that are Permanent Releases: [{ item, cast }],
 * the cast by name as the graph has it. Empty for anybody the graph does
 * not know, or knows no such tape of. Pure.
 *
 * @param {Object} graph graph.json (pickipedia's tools/connectome_graph.py).
 * @param {string} name The picker, as their page is called.
 * @return {Array<{item: string, cast: string[]}>}
 */
export function greenTapes( graph, name ) {
	if ( ! graph || ! Array.isArray( graph.music ) || ! Array.isArray( graph.people ) ) {
		return [];
	}
	const who = graph.people.findIndex( ( p ) => p && sameName( p[ 0 ], name ) );
	if ( who < 0 ) {
		return [];
	}
	const called = ( id ) => ( graph.people[ id ] && graph.people[ id ][ 0 ] ) || null;
	const out = [];
	graph.music.forEach( ( row, at ) => {
		const tape = row && row[ 1 ] === 'show' && row[ 5 ] === PERMANENT ? /^lma:(.+)$/.exec( String( row[ 0 ] || '' ) ) : null;
		const cast = ( graph.cast && graph.cast[ at ] ) || [];
		if ( tape && cast.some( ( c ) => c && c[ 0 ] === who ) ) {
			out.push( { item: tape[ 1 ], cast: cast.map( ( c ) => called( c[ 0 ] ) ).filter( Boolean ) } );
		}
	} );
	return out;
}

/**
 * Every tape a rabbithole may pass through, as places on a trail: { 'archive.org/<item>': { name: [] } }, each
 * tape's cast by name as the graph has it, what they played not said (a taper seldom says). The green lines, as
 * greenTapes finds a picker's. Pure.
 *
 * A trail to a track with no Song page goes by them (Justin, #connectome, 15 Dec 2026, 23:12Z: "even if there's
 * no _song_ page, we can still craft a rabbithole to get there"), and so does one from a tape playing now.
 *
 * @param {Object} graph graph.json.
 * @return {Object} A band per tape, keyed as Rabbithole names a tape whole.
 */
export function greenNodes( graph ) {
	const out = {};
	if ( ! graph || ! Array.isArray( graph.music ) || ! Array.isArray( graph.people ) ) {
		return out;
	}
	graph.music.forEach( ( row, at ) => {
		const tape = row && row[ 1 ] === 'show' && row[ 5 ] === PERMANENT ? /^lma:(.+)$/.exec( String( row[ 0 ] || '' ) ) : null;
		if ( ! tape ) {
			return;
		}
		const band = {};
		for ( const c of ( graph.cast && graph.cast[ at ] ) || [] ) {
			const name = c && graph.people[ c[ 0 ] ] && graph.people[ c[ 0 ] ][ 0 ];
			if ( name ) {
				band[ name ] = [];
			}
		}
		if ( Object.keys( band ).length ) {
			out[ archiveName( tape[ 1 ] ) ] = band;
		}
	} );
	return out;
}

/**
 * The order to try a picker's tapes in: the ones this rabbithole has heard
 * nothing of first, then the ones it has, each lot shuffled -- a rabbithole
 * is not a running order, and one tape is not a rabbithole. Pure.
 *
 * @param {Array} tapes greenTapes's.
 * @param {Set<string>} heard The items this rabbithole has played a song of.
 * @param {Function} [shuffle] A list in some order; random by default.
 * @return {Array}
 */
export function tapeOrder( tapes, heard, shuffle = shuffled ) {
	return shuffle( tapes.filter( ( t ) => ! heard.has( t.item ) ) ).concat( shuffle( tapes.filter( ( t ) => heard.has( t.item ) ) ) );
}

function shuffled( list ) {
	const out = list.slice();
	for ( let i = out.length - 1; i > 0; i-- ) {
		const j = Math.floor( Math.random() * ( i + 1 ) );
		[ out[ i ], out[ j ] ] = [ out[ j ], out[ i ] ];
	}
	return out;
}

/** Has this picker a live recording the rabbithole may hand out, heard or not? */
export async function hasGreen( name ) {
	return greenTapes( await baconGraph(), name ).length > 0;
}

/**
 * A song of one of a picker's tapes, to play next: not one in `skip` (what
 * this rabbithole has played, what is on, what is queued), from a tape it
 * has heard nothing of where there is one. With `featuring`, only a tape
 * one of those is on too, and `with` says which: the song two pickers
 * share. Null where there is none, or archive.org will not say.
 *
 * @param {string} name The picker, as their page is called.
 * @param {Object} [how]
 * @param {Set<string>} [how.skip] Track names to pass over.
 * @param {?string[]} [how.featuring] Only a tape one of these is on too.
 * @param {Function} [how.choose] One song of a list, told whose tape it is (its item); random by default.
 * @param {Function} [how.shuffle] The tapes' order; random by default.
 * @return {Promise<?{song: string, cid: string, live: true, item: string, with: ?string}>}
 */
export async function liveFor( name, { skip = new Set(), featuring = null, choose, shuffle } = {} ) {
	const other = ( tape ) => ( featuring ? tape.cast.find( ( c ) => ! sameName( c, name ) && featuring.some( ( f ) => sameName( f, c ) ) ) : null );
	const tapes = greenTapes( await baconGraph(), name ).filter( ( tape ) => ! featuring || other( tape ) );
	const found = await songFrom( tapes, { skip, choose, shuffle } );
	return found && { ...found.song, with: other( found.tape ) || null };
}

/**
 * A song of any Permanent Release's tape: where the rabbithole reaches for shows alone (reach.js) and nobody on the
 * song on now has one left. As liveFor's, with nobody named.
 *
 * @param {Object} [how] skip, choose and shuffle, as liveFor's.
 * @return {Promise<?{song: string, cid: string, live: true, item: string}>}
 */
export async function liveAny( { skip = new Set(), choose, shuffle } = {} ) {
	const tapes = Object.keys( greenNodes( await baconGraph() ) ).map( ( name ) => ( { item: archiveParts( name ).item } ) );
	const found = await songFrom( tapes, { skip, choose, shuffle } );
	return found && found.song;
}

/** The first of these tapes, in tapeOrder's order, with a song not in `skip`; and that song. */
async function songFrom( tapes, { skip, choose, shuffle } ) {
	const played = [ ...skip ].filter( isArchiveTrack ).map( archiveParts );
	const order = tapeOrder( tapes, new Set( played.map( ( p ) => p.item ) ), shuffle );
	for ( const tape of order.slice( 0, TAPES_ASKED ) ) {
		let tracks;
		try {
			tracks = tracksOf( await archiveItem( tape.item ) );
		} catch ( err ) {
			continue;                                                // archive.org is away, or the tape is: the next one
		}
		const track = songOfTape( tracks, {
			skip: new Set( played.filter( ( p ) => p.item === tape.item && p.file ).map( ( p ) => p.file ) ),
			...( choose ? { choose: ( list ) => choose( list, tape.item ) } : {} ),
		} );
		if ( track ) {
			return { tape, song: { song: track.title, cid: archiveName( tape.item, track.file ), live: true, item: tape.item } };
		}
	}
	return null;
}
