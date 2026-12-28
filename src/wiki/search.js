/**
 * Finding a song, a picker, a show or a record by its name: the search box in
 * the bar (BarSearch.vue).
 *
 * Justin, #connectome, 16 Dec 2026, 03:10Z: "if I'm listening on rabbithole,
 * and I suddenly have a hankering for Terrapin Station ... how can I reliably
 * find it in order to chase there? Maybe we need a search box." And 03:51Z:
 * "yes want it." The pane's own search reads wiki pages, and no page names
 * the songs of a tape; graph.json names the tape and never its songs. So the
 * graph's build writes one more file, songs-index.json (pickipedia,
 * tools/song_index.py): every tape's songs by title, and for a tape the graph
 * doesn't draw -- one that names a single picker makes no line -- who made
 * it, when, where, and who is on it. It is fetched the first time the box is
 * used, not before.
 *
 * A song of a tape is asked for by its tape and its title
 * (`archive.org/<item>` and the song's name): settleArchive finds the file by
 * titleKey, the same key the index was written with.
 *
 * What is typed is answered by the whole of a thing, not by its name alone
 * (Justin, #connectome, 28 Dec 2026, 03:19Z: "my inclination was to search
 * '<name of festival I know she played at> <year>', and that returned no
 * results, though I know others already appear with those phrases. I don't
 * know if we need to move to fully 'or' searching"). A show is its name, its
 * band, its day, its place and who is on it, and a song of a tape is all of
 * that and its own name: each word typed may land on any of them, and every
 * word must land somewhere. Where nothing has every word, what has the most
 * of them answers, each saying which it lacks: the words are never simply
 * "or", so one more word narrows what is found and never widens it. A word
 * nothing begins with is read as the known word nearest it, and said so.
 *
 * Where that comes from (his "what's the best in class for this problem
 * right now?"): every word first, and fewer only when nothing has them all,
 * is what Meilisearch does by default (matchingStrategy `last`) and
 * Typesense (drop_tokens_threshold 1); Algolia has it as a setting
 * (removeWordsIfNoResults), off unless asked for. All three read a mistyped
 * word as its neighbour, and take only the beginning of the last word. Each
 * is a server; this is their way of matching, done in the browser over one
 * file, for as long as one file can hold the songs.
 */

import { baconGraph, songIndex, titleKey } from './archive.js';

export { songIndex };

/** The words of a name as the box compares them: lower case, no accents, no apostrophes, nothing but letters and digits. Pure. */
export function words( text ) {
	return String( text || '' ).normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' ).toLowerCase()
		.replace( /['’]/g, '' ).split( /[^a-z0-9]+/ ).filter( Boolean );
}

/**
 * How well a name answers what was typed: 0, not at all -- some word typed
 * begins none of its words -- then 1 to 4, closer: every word in it
 * somewhere, the words typed together in it, it begins with them, it is
 * them. Pure.
 *
 * @param {string[]} asked words() of what was typed.
 * @param {string} name
 * @return {number}
 */
export function score( asked, name ) {
	const has = words( name );
	if ( ! asked.length || ! has.length || ! asked.every( ( w ) => has.some( ( h ) => h.startsWith( w ) ) ) ) {
		return 0;
	}
	return closeness( asked.join( ' ' ), has.join( ' ' ) );
}

/** score's 1 to 4, of a name every word typed is already known to be in: both as their words, a space between. Pure. */
function closeness( a, h ) {
	return h === a ? 4 : h.startsWith( a ) ? 3 : ( ' ' + h ).includes( ' ' + a ) ? 2 : 1;
}

const MONTHS = [ 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december' ];

/**
 * The words a day answers to: its own (2018, 07, 20), and its month by name, so "july 2018" finds it. A show kept
 * by its block ("block 17350845") answers to the year and the month of the moment the graph's file gives it. Pure.
 *
 * @param {string} date A day as the graph's file writes it.
 * @param {number} [seconds] The moment of it, where the file knows one (graph.json nights).
 * @return {string[]}
 */
export function dayWords( date, seconds = 0 ) {
	const out = words( date );
	const day = /^(\d{4})-(\d{2})/.exec( String( date || '' ) );
	if ( day ) {
		out.push( MONTHS[ day[ 2 ] - 1 ] );
	} else if ( seconds > 0 ) {
		const then = new Date( seconds * 1000 );
		out.push( String( then.getUTCFullYear() ), MONTHS[ then.getUTCMonth() ] );
	}
	return out.filter( Boolean );
}

/**
 * A name's words, and each two neighbours run together: a festival is written "Grey Fox" by one taper and typed
 * "greyfox" by a reader, "DelFest" and "del fest" the other way about (that way is the probes', probesOf). Pure.
 */
function run( list ) {
	const out = list.slice();
	for ( let i = 0; i + 1 < list.length; i++ ) {
		out.push( list[ i ] + list[ i + 1 ] );
	}
	return out;
}

/** How many of a number's bits are set. Pure. */
function bits( n ) {
	let count = 0;
	for ( let m = n; m; m &= m - 1 ) {
		count++;
	}
	return count;
}

/**
 * How many slips of the finger lie between a word typed and the nearest beginning of a known word: a letter
 * missed, doubled, mistaken, or two swapped. The beginning, since a word may be half typed ("telurid" is one slip
 * from the start of "telluride"). `most` + 1 for anything further. Pure.
 */
function slips( typed, known, most ) {
	const m = typed.length;
	const n = Math.min( known.length, m + most );
	let before = null;
	let last = Array.from( { length: n + 1 }, ( _, j ) => j );
	for ( let i = 1; i <= m; i++ ) {
		const row = [ i ];
		let low = i;
		for ( let j = 1; j <= n; j++ ) {
			let d = Math.min( last[ j ] + 1, row[ j - 1 ] + 1, last[ j - 1 ] + ( typed[ i - 1 ] === known[ j - 1 ] ? 0 : 1 ) );
			if ( i > 1 && j > 1 && typed[ i - 1 ] === known[ j - 2 ] && typed[ i - 2 ] === known[ j - 1 ] ) {
				d = Math.min( d, before[ j - 2 ] + 1 );
			}
			row.push( d );
			low = Math.min( low, d );
		}
		if ( low > most ) {
			return most + 1;
		}
		before = last;
		last = row;
	}
	return Math.min( ...last );
}

/**
 * The known words nearest a word nothing begins with, the commonest first, six at most: one slip away, two for a
 * word of eight letters or more. None for a short word or a number -- "2031" is not a mistyped "2021" -- and none
 * that begins with another letter: the first letter is seldom the slip, and it keeps this to a glance. Pure.
 *
 * @param {string} word
 * @param {Map<string, number>} vocab Every word of everything, and how many things have it.
 * @return {string[]}
 */
export function nearest( word, vocab ) {
	if ( word.length < 4 || /^\d+$/.test( word ) ) {
		return [];
	}
	const most = word.length >= 8 ? 2 : 1;
	let best = most + 1;
	let out = [];
	for ( const [ known, count ] of vocab ) {
		if ( known[ 0 ] !== word[ 0 ] ) {
			continue;
		}
		const d = slips( word, known, Math.min( best, most ) );
		if ( d < best ) {
			best = d;
			out = [ [ known, count ] ];
		} else if ( d === best && d <= most ) {
			out.push( [ known, count ] );
		}
	}
	return out.sort( ( a, b ) => b[ 1 ] - a[ 1 ] || a[ 0 ].length - b[ 0 ].length || a[ 0 ].localeCompare( b[ 0 ] ) )
		.slice( 0, 6 ).map( ( pair ) => pair[ 0 ] );
}

const NONE = [];
const where = ( row ) => ( row && Array.isArray( row[ 9 ] ) ? [ row[ 9 ][ 1 ], row[ 9 ][ 2 ] ].filter( Boolean ).join( ', ' ) : '' );

/**
 * Everything the box can find, each with the words it answers to, read once from the two files: `own`, the words
 * of its name, and `round`, the words of what it is part of -- for a show its band, day, place, acts and everybody
 * on it; for a song of a tape, the whole of its show. Pure.
 *
 * @param {?Object} graph graph.json.
 * @param {?Object} index songs-index.json.
 * @return {{things: Array<Object>, tapes: Array<Object>, vocab: Map<string, number>}}
 */
function bookOf( graph, index ) {
	const music = ( graph && graph.music ) || [];
	const people = ( graph && graph.people ) || [];
	const casts = ( graph && graph.cast ) || [];
	const acts = ( graph && graph.acts ) || {};
	const nights = ( graph && graph.nights ) || {};
	const called = ( i ) => ( people[ i ] && people[ i ][ 0 ] ) || '';
	const named = ( names ) => names.flatMap( ( n ) => words( n ) );
	const things = [];
	const drawn = new Map();
	const shows = music.map( ( row, at ) => {
		if ( ! row ) {
			return null;
		}
		const names = ( casts[ at ] || [] ).map( ( c ) => called( c && c[ 0 ] ) ).filter( Boolean );
		const bands = ( acts[ at ] || [] ).map( ( a ) => a && a[ 0 ] ).filter( Boolean );
		const place = Array.isArray( row[ 9 ] ) ? row[ 9 ] : [];
		const thing = { k: 'music', kind: row[ 1 ], name: String( row[ 4 ] || '' ), by: row[ 2 ] || '', date: row[ 3 ] || '', tier: row[ 5 ] || 0,
			rank: 0, row, names, item: null, own: run( words( row[ 4 ] ) ), plain: [ words( row[ 4 ] ).join( ' ' ) ],
			round: [ ...run( words( row[ 2 ] ) ), ...dayWords( row[ 3 ], ( nights[ at ] || [] )[ 0 ] ),
				...place.flatMap( ( p ) => run( words( p ) ) ), ...bands.flatMap( ( b ) => run( words( b ) ) ), ...named( names ) ] };
		const tape = /^lma:(.+)$/.exec( String( row[ 0 ] || '' ) );
		if ( tape ) {
			thing.item = tape[ 1 ];
			drawn.set( tape[ 1 ], thing );
		}
		if ( row[ 1 ] === 'show' || row[ 1 ] === 'record' ) {
			things.push( thing );
		}
		return thing;
	} );
	// The studio's cuts the graph knows by name: ours, and first among songs.
	for ( const [ cid, cut ] of Object.entries( ( graph && graph.songcast ) || {} ) ) {
		if ( ! cut || ! /^Qm|^ba/.test( cid ) ) {
			continue;
		}
		const on = shows[ ( cut.on || [] )[ 0 ] ] || null;
		const names = ( cut.pickers || [] ).map( ( p ) => called( p && p[ 0 ] ) ).filter( Boolean );
		things.push( { k: 'cut', kind: 'song', name: String( cut.song || '' ), by: on ? on.by : '', date: cut.recorded || ( on ? on.date : '' ),
			tier: on ? on.tier : 0, rank: 0, cid, on, names, own: run( words( cut.song ) ), plain: [ words( cut.song ).join( ' ' ) ],
			round: [ ...( on ? on.own : NONE ), ...( on ? on.round : NONE ), ...dayWords( cut.recorded ), ...named( names ) ] } );
	}
	people.forEach( ( p ) => {
		if ( p && p[ 0 ] ) {
			things.push( { k: 'picker', kind: 'picker', name: p[ 0 ], by: '', date: '', tier: 0, rank: 0, names: NONE,
				own: run( words( p[ 0 ] ) ), plain: [ words( p[ 0 ] ).join( ' ' ) ], round: NONE } );
		}
	} );
	const tapes = [];
	for ( const tape of ( index && index.tapes ) || [] ) {
		const [ item, tier, titles ] = tape;
		let show = drawn.get( item ) || null;
		const held = !! show;
		if ( ! show ) {
			// A tape the graph draws no night of -- it names one picker, and one picker makes no line -- is a show all the same.
			const by = tape[ 3 ] || '';
			const date = tape[ 4 ] || '';
			const place = [ tape[ 5 ], tape[ 6 ] ].filter( Boolean ).join( ', ' );
			const names = Array.isArray( tape[ 7 ] ) ? tape[ 7 ] : [];
			const name = [ by, tape[ 5 ] ? 'Live at ' + tape[ 5 ] : '', date ? 'on ' + date : '' ].filter( Boolean ).join( ' ' ) || item;
			show = { k: 'tape', kind: 'show', name, by, date, tier: tier || 0, rank: 1, row: null, names, item, place,
				own: run( words( name ) ), plain: [ words( name ).join( ' ' ) ],
				round: [ ...run( words( by ) ), ...dayWords( date ), ...run( words( tape[ 6 ] ) ), ...named( names ) ] };
			if ( by || date || place ) {
				things.push( show );
			}
		}
		const all = [ ...show.own, ...show.round ];
		tapes.push( { show, held, round: all, tunes: ( titles || [] ).map( ( title ) => {
			const key = words( titleKey( title ) );
			const whole = words( title );
			return { k: 'tune', kind: 'song', name: String( title ), date: show.date, tier: tier || 0, rank: held ? 1 : 2, show, held,
				own: run( whole ).concat( key.filter( ( w ) => ! whole.includes( w ) ) ), plain: [ key.join( ' ' ), whole.join( ' ' ) ] };
		} ) } );
	}
	const vocab = new Map();
	const count = ( list ) => {
		for ( const w of list ) {
			vocab.set( w, ( vocab.get( w ) || 0 ) + 1 );
		}
	};
	things.forEach( ( t ) => {
		count( t.own );
		count( t.round );
	} );
	tapes.forEach( ( t ) => t.tunes.forEach( ( tune ) => count( tune.own ) ) );
	return { things, tapes, vocab };
}

let kept = null;

/** bookOf, read once for the two files the box was handed: they are the same two for as long as the page is open. */
function bookFor( graph, index ) {
	if ( ! kept || kept.graph !== graph || kept.index !== index ) {
		kept = { graph, index, book: bookOf( graph, index ) };
	}
	return kept.book;
}

/**
 * What each word typed is looked for as: [the beginning of a word, the words typed it stands for (as bits)].
 * Itself; with its neighbour, run together ("del fest" is DelFest); and, where no known word begins with it, the
 * known words nearest it (nearest). Pure.
 *
 * @param {string[]} asked
 * @param {Map<string, number>} vocab
 * @return {{probes: Array<[string, number]>, read: Array<[string, string]>}} `read`: each word read as another, and as which.
 */
function probesOf( asked, vocab ) {
	const probes = [];
	const read = [];
	asked.forEach( ( w, i ) => {
		probes.push( [ w, 1 << i ] );
		const next = asked[ i + 1 ];
		if ( next && ( w + next ).length >= 5 ) {
			probes.push( [ w + next, ( 1 << i ) | ( 1 << ( i + 1 ) ) ] );
		}
	} );
	asked.forEach( ( w, i ) => {
		if ( w.length < 4 ) {
			return;
		}
		for ( const known of vocab.keys() ) {
			if ( known.startsWith( w ) ) {
				return;
			}
		}
		const near = nearest( w, vocab );
		near.forEach( ( known ) => probes.push( [ known, 1 << i ] ) );
		if ( near.length ) {
			read.push( [ w, near[ 0 ] ] );
		}
	} );
	return { probes, read };
}

/** Which of the words typed (as bits) are a whole word of `list`, not the beginning of one only. Pure. */
function whole( list, probes ) {
	let mask = 0;
	for ( const [ begins, stands ] of probes ) {
		if ( ( mask & stands ) !== stands && list.includes( begins ) ) {
			mask |= stands;
		}
	}
	return mask;
}

/** Which of the words typed (as bits) some word of `list` answers, beyond those `have` already. Pure. */
function answered( list, probes, have = 0 ) {
	let mask = have;
	for ( const [ begins, stands ] of probes ) {
		if ( ( mask & stands ) === stands ) {
			continue;
		}
		for ( const w of list ) {
			if ( w.startsWith( begins ) ) {
				mask |= stands;
				break;
			}
		}
	}
	return mask;
}

const KIND_ORDER = { picker: 0, song: 1, show: 2, record: 3 };

/** A thing found, as the box lists it (find's account of each kind). Pure. */
function rowOf( thing, s ) {
	if ( thing.k === 'picker' ) {
		return { kind: 'picker', title: thing.name, s, rank: 0 };
	}
	if ( thing.k === 'cut' ) {
		return { kind: 'song', title: thing.name, by: thing.by, date: thing.date, place: thing.on ? thing.on.name : '', play: thing.cid,
			song: null, tier: thing.tier, cast: null, s, rank: 0 };
	}
	if ( thing.k === 'tune' ) {
		const show = thing.show;
		return { kind: 'song', title: thing.name, by: show.by, date: show.date, place: thing.held ? where( show.row ) : show.place,
			play: 'archive.org/' + show.item, song: thing.name, tier: thing.tier, cast: thing.held ? null : show.names, s, rank: thing.rank };
	}
	if ( thing.k === 'tape' ) {
		return { kind: 'show', title: thing.name, by: thing.by, date: thing.date, place: thing.place, key: null,
			tape: 'archive.org/' + thing.item, cast: thing.names, tier: thing.tier, s, rank: 1 };
	}
	return { kind: thing.kind, title: thing.name, by: thing.by, date: thing.date, place: where( thing.row ), key: thing.row[ 0 ],
		...( thing.item && thing.kind === 'show' ? { tape: 'archive.org/' + thing.item } : {} ), s, rank: 0 };
}

/**
 * What answers what was typed, best first, at most `limit`, and how it was read: songs (a studio cut, then the
 * songs of tapes), pickers, shows and records.
 *
 * Each word typed must begin a word of the thing or of what it is part of (bookOf), so "grey fox 2018" is the
 * shows at Grey Fox that year though no one name has both, and "terrapin billy 2023" the Terrapins of Billy's
 * tapes that year. A song is found by its own name, with its show's words to narrow it: a word of its name must
 * be among those typed, or every song of a show would answer for the show. A night taped by three tapers is
 * listed once, by its best tape.
 *
 * Where nothing has every word, `closest` is true and the rows are what has the most of them -- of those, what
 * has the rarer words first -- each row's `miss` the words it lacks. More words never find more.
 *
 * A song is { kind: 'song', title, by, date, place, play, song, tier, cast },
 * where `play` and `song` are what playWay is given (a tape's
 * `archive.org/<item>` and the song's title, or a studio cut's CID and
 * null), and `cast` the names on a tape the graph does not draw, null for
 * one it does (the graph says who is on it). A picker is { kind, title };
 * a show or a record { kind, title, by, date, place, key }, `key` the graph's
 * own, as `?m=` takes it, and for a show that is a tape, `tape`, its
 * `archive.org/<item>`, to play it by; a tape the graph does not draw is a
 * show with no `key`, and its `cast`. `with`, on any of them: the pickers on
 * it that a word typed names. Pure.
 *
 * @param {string} typed
 * @param {Object} data
 * @param {?Object} data.graph graph.json.
 * @param {?Object} data.index songs-index.json.
 * @param {number} [limit]
 * @return {{rows: Array<Object>, total: number, closest: boolean, read: Array<[string, string]>}} `total`: how many
 *   answer, listed or not; `read`: each word nothing begins with, and the known word it was read as.
 */
export function seek( typed, { graph = null, index = null } = {}, limit = 40 ) {
	const asked = words( typed ).slice( 0, 12 );
	if ( ! asked.length ) {
		return { rows: [], total: 0, closest: false, read: [] };
	}
	const book = bookFor( graph, index );
	const { probes, read } = probesOf( asked, book.vocab );
	const full = 2 ** asked.length - 1;
	const hits = [];
	let most = 0;
	const keep = ( thing, own, all ) => {
		const count = bits( all );
		if ( count >= most ) {
			most = count;
			hits.push( [ thing, own, all, count ] );
		}
	};
	for ( const thing of book.things ) {
		const own = answered( thing.own, probes );
		const all = own === full ? own : answered( thing.round, probes, own );
		// A song answers by its own name, a studio cut as a tape's: the record's words narrow it and do not find it.
		if ( all && ( own || thing.kind !== 'song' ) ) {
			keep( thing, own, all );
		}
	}
	for ( const tape of book.tapes ) {
		const round = answered( tape.round, probes );
		for ( const tune of tape.tunes ) {
			const own = answered( tune.own, probes );
			if ( own ) {
				keep( tune, own, own | round );
			}
		}
	}
	const closest = most < asked.length;
	const pool = hits.filter( ( h ) => h[ 3 ] === most );
	// Among what lacks a word, what has the rarer words comes first: "sam bush telluride 2031" is his Tellurides, not every 2031.
	const had = asked.map( ( w, i ) => pool.reduce( ( n, h ) => n + ( h[ 2 ] >> i & 1 ), 0 ) );
	const worth = had.map( ( n ) => Math.log( 1 + pool.length / ( n || 1 ) ) );
	const ranked = pool.map( ( [ thing, own, all ] ) => {
		const got = ( closest ? asked.filter( ( w, i ) => all >> i & 1 ) : asked ).join( ' ' );
		// Every word of it in the name: score's 1 to 4. Some of them only in its show: less than any of those, more the more the name has.
		const s = own === all ? Math.max( ...thing.plain.map( ( h ) => closeness( got, h ) ) ) : bits( own ) / ( asked.length + 1 );
		const weight = closest ? asked.reduce( ( sum, w, i ) => sum + ( all >> i & 1 ? worth[ i ] : 0 ), 0 ) : 0;
		// "del fest" is DelFest and Del McCoury at a fest before it is New Delhi at one: a word typed whole counts over one begun.
		const exact = bits( whole( thing.own, probes ) | whole( thing.k === 'tune' ? thing.show.own : NONE, probes ) |
			whole( thing.k === 'tune' ? thing.show.round : thing.round, probes ) );
		return { thing, all, s, weight, exact };
	} ).sort( ( a, b ) => b.weight - a.weight || b.s - a.s || b.exact - a.exact || KIND_ORDER[ a.thing.kind ] - KIND_ORDER[ b.thing.kind ] ||
		a.thing.rank - b.thing.rank || b.thing.tier - a.thing.tier || String( b.thing.date ).localeCompare( String( a.thing.date ) ) ||
		a.thing.name.localeCompare( b.thing.name ) );
	// One night, one row, and a song of it once: by its best tape (the graph draws a night once, however many tapers taped it).
	const nights = new Set();
	const listed = ranked.filter( ( { thing } ) => {
		const show = thing.k === 'tune' ? thing.show : thing.kind === 'show' && thing.item ? thing : null;
		if ( ! show || ! show.by || ! show.date ) {
			return true;
		}
		const night = show.by + '|' + show.date + '|' + ( thing.k === 'tune' ? thing.plain[ 0 ] || thing.name : '' );
		return ! nights.has( night ) && !! nights.add( night );
	} );
	const rows = listed.slice( 0, limit ).map( ( { thing, all, s } ) => {
		const row = rowOf( thing, s );
		// Who on it a word typed names, where neither its name nor its band's says so already.
		const names = thing.k === 'tune' ? thing.show.names : thing.names;
		const said = answered( words( row.by ), probes, answered( thing.own, probes ) );
		const whom = names.filter( ( n ) => answered( words( n ), probes ) & ~said ).slice( 0, 3 );
		if ( whom.length ) {
			row.with = whom;
		}
		if ( closest ) {
			row.miss = asked.filter( ( w, i ) => ! ( all >> i & 1 ) );
		}
		return row;
	} );
	return { rows, total: listed.length, closest, read };
}

/** Reads the two files into what seek looks through, ahead of the first word typed: a quarter of a second, once. */
export function prepare( { graph = null, index = null } = {} ) {
	bookFor( graph, index );
}

/** seek's rows alone. Pure. */
export function find( typed, data = {}, limit = 40 ) {
	return seek( typed, data, limit ).rows;
}

let filesAsked = null;

/**
 * The two files seek looks through, read once and made ready, for whichever box asks first: the bar's
 * (BarSearch.vue) or the two on the graph's front page (answerGraph). Asked again where one of them did not come.
 *
 * @return {Promise<{graph: ?Object, index: ?Object}>}
 */
export function searchFiles() {
	if ( ! filesAsked ) {
		filesAsked = Promise.all( [ baconGraph(), songIndex() ] ).then( ( [ graph, index ] ) => {
			if ( ! graph || ! index ) {
				filesAsked = null;
			}
			prepare( { graph, index } );
			return { graph, index };
		} );
	}
	return filesAsked;
}

/** What a graph's word asks to have looked for, or null where the word is anything else. Pure. */
export function seekAsked( d ) {
	return d && typeof d === 'object' && d.connectome === true && typeof d.seek === 'string' ? { typed: d.seek.slice( 0, 200 ), id: d.id } : null;
}

/**
 * What the graph's front page is told when one of its boxes asks (Justin, #connectome, 28 Dec 2026, 12:57Z: "'sam
 * bush telluride' still not working for me"): what this box in the bar would answer to the same words. The graph's
 * boxes knew a thing only by its whole name, and there is one way of finding here, not two. Asked with no words,
 * it reads the files and answers with nothing, which tells the graph that this player answers at all.
 *
 * @param {{typed: string, id: *}} asked seekAsked's.
 * @return {Promise<Object>} The message.
 */
export async function answerGraph( asked ) {
	const files = await searchFiles();
	return { rabbithole: 'found', id: asked.id, typed: asked.typed, ...seek( asked.typed, files ) };
}
