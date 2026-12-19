/**
 * ⭐ keep: a rabbithole, kept as one {{Trophy}} line on PickiPedia.
 *
 * Skyler, #general, 18 Dec 2026: "a 'trophy page' of sorts for their rabbitholes and bacon graphs that can be
 * shared and viewed whenever", "displayed in a nice way that would make users proud to 'post' their graph or
 * rabbithole", and "some sort of score board where they can be posted too - like a public spot".
 *
 * The line goes onto User:<them>/Rabbitholes/shelf, written as the person signed in, and, if they post it, onto
 * Trophy case/shelf too. Each shelf has a page in front of it ({{Trophy case}}, made the first time), which the
 * wiki's Module:Trophy (pickipedia's lua/pickipedia/trophy.lua) draws as cards, newest first, under a board of
 * who has kept the most and the deepest rabbitholes.
 *
 * A rabbithole's line names its songs in order (song1, song2, …) and who was followed to reach each (via2, …),
 * with a ▶ play link that plays them in that order (?tracks=, playlist-order.js). Nothing written here is read
 * back as markup: a value loses |, braces, brackets and angle brackets, because the module reads a line as far
 * as its first }}, and one mark of those in a song's name would end the card early.
 */

/** Longest a title or a note may be, so a card stays a card. */
export const TITLE_MOST = 80;
export const NOTE_MOST = 280;
/** As many songs as ?tracks= takes (playlist-order.js: PLAYLIST_MOST). */
export const SONGS_MOST = 200;

/** Whose shelf, and where everyone's goes. */
export function shelfOf( user ) {
	return `User:${ user }/Rabbitholes`;
}
export const TROPHY_CASE = 'Trophy case';

/** What's in front of a shelf: the module's cards and board, read from the shelf's own lines. */
export function shelfFace( shelf ) {
	return `{{Trophy case|from=${ shelf }/shelf}}\n`;
}

/** A value as a card can hold it: one line, none of the marks that would end the card, at most `most` long. */
export function clean( value, most = TITLE_MOST ) {
	const s = String( value == null ? '' : value )
		.replace( /[|{}[\]<>]/g, ' ' )
		.replace( /\s+/g, ' ' )
		.trim();
	return s.length > most ? s.slice( 0, most - 1 ).trimEnd() + '…' : s;
}

/** The ▶ link: the songs again, in the order they were walked. A | in an address is written %7C. */
export function playLink( hops ) {
	const cids = hops.map( ( h ) => h.cid ).filter( Boolean ).slice( 0, SONGS_MOST );
	return '/rabbithole/?tracks=' + encodeURIComponent( cids.join( '|' ) );
}

/**
 * The {{Trophy}} line for a rabbithole.
 *
 * @param {Object} kept
 * @param {Array} kept.hops The walk: {cid, song, via}, oldest first (stores/walk.js).
 * @param {string} kept.by Who keeps it: their PickiPedia name.
 * @param {string} [kept.title] What they call it; the module names it by its first song when there's none.
 * @param {string} [kept.note] A line of their own.
 * @param {string} [kept.saved] When, as a date (YYYY-MM-DD).
 * @return {string} One line of wikitext.
 */
export function trophyLine( { hops, by, title = '', note = '', saved = '' } ) {
	const parts = [ 'kind=rabbithole' ];
	const named = clean( title );
	if ( named ) {
		parts.push( `title=${ named }` );
	}
	parts.push( `by=${ clean( by ) }` );
	if ( /^\d{4}-\d\d-\d\d$/.test( saved ) ) {
		parts.push( `saved=${ saved }` );
	}
	hops.slice( 0, SONGS_MOST ).forEach( ( hop, i ) => {
		const n = i + 1;
		parts.push( `song${ n }=${ clean( hop.song || hop.cid, 160 ) }` );
		const via = hop.via && hop.via.name ? clean( hop.via.name ) : '';
		if ( n > 1 && via ) {
			parts.push( `via${ n }=${ via }` );
		}
	} );
	const said = clean( note, NOTE_MOST );
	if ( said ) {
		parts.push( `note=${ said }` );
	}
	parts.push( `play=${ playLink( hops ) }` );
	return `{{Trophy|${ parts.join( '|' ) }}}`;
}

/** What a title box offers before anything is typed: where it started and where it ended up. */
export function suggestedTitle( hops ) {
	const first = hops[ 0 ] && ( hops[ 0 ].song || '' );
	const last = hops.length > 1 && ( hops[ hops.length - 1 ].song || '' );
	const short = ( s ) => clean( String( s ).replace( /\s*\(.*\)\s*$/, '' ), 36 );
	return first && last ? `${ short( first ) } to ${ short( last ) }` : ( first ? short( first ) : '' );
}
