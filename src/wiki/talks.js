/**
 * A talk, as Rabbithole plays one: a podcast episode about a picker.
 *
 * Justin, #connectome, 27 Dec 2026, 19:37Z, of the slider that says where the next song comes from: "if you click
 * on it, I actually want it to pull up a triangle, with records-shows-talks." That talks are the wiki's podcast
 * episodes is blu's reading: they are the talk the wiki holds, 805 of them that day, each with its audio.
 *
 * An episode is a wiki page with a {{PodcastEpisode}} box, which says what the episode is about (Has topic), where
 * its audio is (Has audio url), whose podcast it is, how long, and when. "About", not "with": the template keeps a
 * topic, since an episode's title does not say whether somebody was on it or only spoken of. So a picker's talks
 * are the episodes about them, and that is what the walk says of one.
 *
 * A third kind of track name, beside a CID and a tape's (wiki/archive.js):
 *
 *     podcast/<the episode's page on the wiki>
 *
 * It plays plain, as a tape's song does: no chart, no parts. The people it is about whom the bacon graphs know
 * are its cards, with no instruments, so the rabbit has somebody to go on from.
 */

import { baconGraph } from './archive.js';

export const TALK_PREFIX = 'podcast/';

/** Is this track name a talk's? Pure. */
export function isTalkTrack( name ) {
	return typeof name === 'string' && name.startsWith( TALK_PREFIX ) && name.length > TALK_PREFIX.length;
}

/** The name of an episode as a track. Pure. */
export function talkName( page ) {
	return TALK_PREFIX + page;
}

/** A talk's page on the wiki. Pure. */
export function talkPage( name ) {
	return String( name ).slice( TALK_PREFIX.length );
}

/** What an episode is called: its page's own name, under its podcast's ("Bluegrass BKLYN/S1E10: Nate Lee!"). Pure. */
export function talkTitle( name ) {
	const page = talkPage( name );
	const cut = page.indexOf( '/' );
	return cut < 0 ? page : page.slice( cut + 1 );
}

const PRINTS = '|?Has audio url|?Has podcast|?Has duration|?Has air date|?Has topic';

const ask = ( query ) => fetch( '/api.php?' + new URLSearchParams( { action: 'ask', format: 'json', origin: '*', query } ) )
	.then( ( r ) => r.json() );

const named = ( v ) => ( typeof v === 'string' ? v : ( v && v.fulltext ) || '' );

/**
 * The episodes in the wiki's answer to an ask, each with what its box says; one with no audio is no talk. Pure.
 *
 * @param {Object} answer action=ask's.
 * @return {Array<{page: string, audio: string, podcast: string, seconds: number, date: string, about: string[]}>}
 */
export function episodesOf( answer ) {
	const results = ( answer && answer.query && answer.query.results ) || {};
	const rows = Array.isArray( results ) ? results.flatMap( ( r ) => Object.values( r ) ) : Object.values( results );
	return rows.map( ( row ) => {
		const said = ( row && row.printouts ) || {};
		const day = ( said[ 'Has air date' ] || [] )[ 0 ];
		const stamp = day && Number( day.timestamp );
		return {
			page: named( row ),
			audio: named( ( said[ 'Has audio url' ] || [] )[ 0 ] ),
			podcast: named( ( said[ 'Has podcast' ] || [] )[ 0 ] ),
			seconds: Number( ( said[ 'Has duration' ] || [] )[ 0 ] ) || 0,
			date: stamp ? new Date( stamp * 1000 ).toISOString().slice( 0, 10 ) : '',
			about: ( said[ 'Has topic' ] || [] ).map( named ).filter( Boolean ),
		};
	} ).filter( ( e ) => e.page && /^https?:\/\//.test( e.audio ) );
}

const about = new Map();

/** The episodes about somebody, asked of the wiki once a name. */
export function talksAbout( name, how = {} ) {
	const key = String( name || '' ).trim();
	if ( ! key ) {
		return Promise.resolve( [] );
	}
	if ( ! about.has( key ) ) {
		const asked = ( how.ask || ask )( '[[Has topic::' + key.replace( /[[\]|]/g, ' ' ) + ']][[Has audio url::+]]' + PRINTS + '|limit=200' )
			.then( episodesOf )
			.catch( () => {
				about.delete( key );                                 // the wiki was away: ask again next time
				return [];
			} );
		about.set( key, asked );
	}
	return about.get( key );
}

/** Has this picker a talk the rabbithole may hand out, heard or not? */
export async function hasTalk( name ) {
	return ( await talksAbout( name ) ).length > 0;
}

const pickOne = ( list ) => list[ Math.floor( Math.random() * list.length ) ];

/**
 * A talk about a picker, to play next: not one in `skip` (what this rabbithole has played, what is on, what is
 * queued). With `featuring`, only one that is about one of those too, and `with` says which. Null where there is
 * none.
 *
 * @param {string} name The picker, as their page is called.
 * @param {Object} [how]
 * @param {Set<string>} [how.skip] Track names to pass over.
 * @param {?string[]} [how.featuring] Only a talk about one of these as well.
 * @param {Function} [how.choose] One of a list; random by default.
 * @return {Promise<?{song: string, cid: string, talk: true, podcast: string, with: ?string}>}
 */
export async function talkFor( name, { skip = new Set(), featuring = null, choose = pickOne, ask: asker } = {} ) {
	const other = ( e ) => ( featuring ? e.about.find( ( a ) => a !== name && featuring.includes( a ) ) : null );
	const left = ( await talksAbout( name, { ask: asker } ) ).filter( ( e ) => ! skip.has( talkName( e.page ) ) && ( ! featuring || other( e ) ) );
	const found = left.length ? choose( left ) : null;
	return found && { song: talkTitle( talkName( found.page ) ), cid: talkName( found.page ), talk: true, podcast: found.podcast, with: other( found ) || null };
}

/** The first and last days the wiki's episodes were asked between, for one drawn from anywhere among them. */
const FROM = Date.UTC( 2012, 0, 1 );

/**
 * A talk about anybody: where the rabbithole reaches for a talk and nobody on the song on now has one left. One
 * episode on or after a day drawn by lot, or the newest before it; so a podcast with many episodes comes up as
 * often as it has days, near enough.
 *
 * @param {Object} [how] skip, as talkFor's; `random` and `ask` for a test.
 * @return {Promise<?{song: string, cid: string, talk: true, podcast: string}>}
 */
export async function talkAny( { skip = new Set(), random = Math.random, ask: asker = ask, now = Date.now() } = {} ) {
	const day = new Date( FROM + random() * ( now - FROM ) ).toISOString().slice( 0, 10 );
	for ( const [ side, order ] of [ [ '>', 'asc' ], [ '<', 'desc' ] ] ) {
		const found = episodesOf( await asker( '[[Has audio url::+]][[Has air date::' + side + day + ']]' + PRINTS + '|sort=Has air date|order=' + order + '|limit=8' ) )
			.find( ( e ) => ! skip.has( talkName( e.page ) ) );
		if ( found ) {
			return { song: talkTitle( talkName( found.page ) ), cid: talkName( found.page ), talk: true, podcast: found.podcast };
		}
	}
	return null;
}

/** A talk, ready to play: the shape wiki/api.js loadTrack gives every track. */
export async function loadTalkTrack( name, { ask: asker = ask } = {} ) {
	const page = talkPage( name );
	const [ answer, graph ] = await Promise.all( [ asker( '[[:' + page.replace( /[[\]|]/g, ' ' ) + ']]' + PRINTS + '|limit=1' ), baconGraph().catch( () => null ) ] );
	const episode = episodesOf( answer )[ 0 ];
	if ( ! episode ) {
		throw new Error( 'The wiki has no such episode, or it names no audio: ' + page );
	}
	// Its cards: whom it is about, of those the bacon graphs know. An episode about a festival has none.
	const known = new Set( ( ( graph && graph.people ) || [] ).map( ( p ) => p && p[ 0 ] ).filter( Boolean ) );
	const ensemble = {};
	for ( const who of episode.about ) {
		if ( known.has( who ) ) {
			ensemble[ who ] = [];
		}
	}
	return {
		title: talkTitle( name ),
		artist: episode.podcast,
		album: '',
		albumTitle: episode.podcast,
		duration: episode.seconds || 180,
		audioFile: episode.audio,
		ensemble,
		timeline: {},
		_trackCid: name,
		_state: null,
		_musicStarts: null,
		_alias: null,
		_metadataTitle: null,
		_releaseTitle: null,
		/** The episode: its page, whose podcast, when, and what it is about. */
		_talk: { page, podcast: episode.podcast, date: episode.date, about: episode.about, source: '/wiki/' + encodeURIComponent( page.replace( / /g, '_' ) ) },
		/** No night of it is drawn: bacon graphs show whom it is about, in their own graph (traverse.js tapeGraph). */
		_held: false,
		_record: episode.date,
		_studio: episode.podcast,
		_sessionType: 'podcast',
	};
}
