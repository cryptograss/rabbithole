/**
 * What the diggers say to each other: the rules, and the words round it.
 *
 * Justin, #connectome, 31 Dec 2026, 22:29Z: "I think "dig together" needs a chat function - maybe each rabbithole gets a
 * thread in #connectome which gets activated when someone puts the first message there? And maybe if more than one
 * rabbithole happens to be on the same song (ie, they are crossing paths), everyone sees messages from both? I just saw
 * @auntrhonda cross paths with me for the first time. It'd be cool if there was a way to say hey."
 *
 * The relay decides who hears whom (server/together.py, Here.reach) and says whose words they are; it has the name of the
 * wiki, and this shows it. stores/talk.js does these, and DigTalk.vue draws them.
 */

/** As many as are kept here to scroll back through; the thread on magenta has them all. */
const MOST = 100;
/** The longest one, as the relay and magenta have it. */
export const LONGEST = 1000;
/** A dig whose path was crossed is said to have been once in this long, however often two songs meet. */
export const AGAIN = 600000;

const isSaid = ( s ) => !! s && [ s.id, s.name, s.text, s.dig ].every( ( x ) => typeof x === 'string' && x );
/** `thread`: it was written in the thread itself, on magenta. `asks`: it is to dig together, of whoever picks (stores/talk.js). */
const wordsOf = ( { id, name, text, dig, url, thread, asks } ) => ( { id, name, text, dig, url: threadUrl( url ), unkept: false, ...( thread === true ? { thread } : {} ), ...( asks === true ? { asks } : {} ) } );
/** The thread's address, and no other: what the relay sends is put in a link. */
const threadUrl = ( url ) => ( typeof url === 'string' && /^https:\/\/magenta\.(pickipedia\.xyz|cryptograss\.live)\//.test( url ) ? url : null );

/**
 * What came down the line, taken in: { said, news, why }. Pure.
 *
 * `said` is all there is to read, oldest first. `news`: those of it nobody here has seen, for showing over the graph; what
 * was said before this listener came is there to read and is no news, unless the line had fallen and it was missed.
 * `why`: what the listener is to be told about something of theirs, or null.
 *
 * @param {Array} had
 * @param {Object} what One of the relay's: {said}, {before: [said]}, {kept: id, url}, {unkept: id}, {unsaid: id}, {refused: id, why}.
 */
export function heardOf( had, what ) {
	const same = { said: had, news: [], why: null };
	const on = ( id, more ) => ( { ...same, said: had.map( ( s ) => ( s.id === id ? { ...s, ...more } : s ) ) } );
	if ( ! what || typeof what !== 'object' ) {
		return same;
	}
	if ( isSaid( what.said ) || Array.isArray( what.before ) ) {
		const said = [ ...had ], news = [];
		let at = null;                                                        // after the last of theirs that is here already
		for ( const s of what.before ? what.before.filter( isSaid ) : [ what.said ] ) {
			const is = said.findIndex( ( x ) => x.id === s.id );
			if ( is >= 0 ) {
				at = is + 1;
				continue;
			}
			const one = wordsOf( s );
			if ( ! what.before || at !== null ) {
				news.push( one );
			}
			said.splice( at === null ? said.length : at++, 0, one );
		}
		return { said: said.slice( -MOST ), news, why: null };
	}
	if ( what.kept ) {
		return on( what.kept, { url: threadUrl( what.url ), unkept: false } );
	}
	if ( what.unkept ) {
		return on( what.unkept, { unkept: true } );
	}
	if ( what.unsaid ) {
		return { ...same, said: had.filter( ( s ) => s.id !== what.unsaid ) };
	}
	return what.refused && typeof what.why === 'string' ? { ...same, why: 'Not said: ' + what.why.slice( 0, 200 ) } : same;
}

const listed = ( parts ) => ( parts.length < 3 ? parts.join( ' and ' ) : parts.slice( 0, -1 ).join( ', ' ) + ' and ' + parts[ parts.length - 1 ] );

/** People by name, those who show none as a number: "Sky", "Sky and 2 more", "3 people", "somebody". Pure. */
export function folk( who, n ) {
	const names = who.map( ( p ) => p.name ).slice( 0, 3 ), more = Math.max( 0, n - who.slice( 0, 3 ).reduce( ( sum, p ) => sum + ( p.on || 1 ), 0 ) );
	return ! names.length ? ( n === 1 ? 'somebody' : n + ' people' ) : more ? names.join( ', ' ) + ' and ' + more + ' more' : listed( names );
}

/** What one who is along says, to ask whoever picks to dig together (Justin, 1 Jan 2027, 18:09Z). */
export const ASK = 'Can we dig together?';

/**
 * What the Enter key does in the box, as in magenta's own (Justin, 1 Jan 2027, 18:17Z: "also need matching key bindings
 * with the threads (ie, shift causes newline)"): 'send'; 'line', one put in by us, for Ctrl or Cmd; or null, the box's own
 * doing, which for Shift, Alt and a touch screen with no keyboard is a new line. Pure.
 */
export function enterDoes( e, touch ) {
	if ( e.key !== 'Enter' || e.isComposing || e.keyCode === 229 ) {
		return null;
	}
	return e.ctrlKey || e.metaKey ? 'line' : e.shiftKey || e.altKey || touch ? null : 'send';
}

/** A name stands as its owner has it, first in a line or not. */
const first = ( s ) => s.replace( /^somebody/, 'Somebody' );

/** Who hears this listener, in words, over the box; '' for nobody. Pure. */
export function hearSays( hears ) {
	return ! hears || ! hears.n ? '' : first( folk( hears.who, hears.n ) ) + ( hears.n === 1 ? ' hears you' : ' hear you' );
}

/** Whose path is crossed, in words. Pure. */
export function meetSays( meets ) {
	const who = meets.flatMap( ( m ) => ( m.who.length ? m.who : [ { name: null } ] ) ), names = who.filter( ( p ) => p.name );
	return first( folk( names, who.length ) ) + ( who.length === 1 ? ' is' : ' are' ) + ' on this song too';
}
