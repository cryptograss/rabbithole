/**
 * PickiPedia, as Rabbithole reads and writes it.
 *
 * Every request is a relative path: in production the app is served from
 * the wiki's own origin, and in development Vite proxies the same paths
 * there. Nothing here holds state and nothing here touches the DOM, apart
 * from pickEncoding asking an <audio> what it can play.
 */

import jsYaml from 'js-yaml';

import { normalizeTimeline } from '../player/timeline.js';
import { saysOmit } from '../trail.js';
// archive.js imports this module in turn; each reaches for the other only inside a function.
import { baconGraph, isArchiveTrack, loadArchiveTrack, settleArchive } from './archive.js';
import { CID_SHAPE, cidFrom, isCidStart } from '../cid.js';
import { isTalkTrack, loadTalkTrack } from './talks.js';
import { castOfVideo, nightsIn, noteVideo, soundOf, videoOf } from './video.js';
import { shelfOf, shelfFace, TROPHY_CASE } from '../trophy.js';

export const IPFS_GATEWAY = 'https://ipfs.delivery-kid.pickipedia.xyz';

const api = ( params, init ) => fetch( '/api.php?' + new URLSearchParams( { format: 'json', origin: '*', ...params } ), init )
	.then( ( r ) => {
		if ( ! r.ok ) {
			throw new Error( `PickiPedia answered ${ r.status }` );
		}
		return r.json();
	} );

let iconsAsked = null;

/**
 * The instruments the wiki keeps an icon for: the names after "Instrument-icon-" among its files ("mandolin",
 * "tin_whistle"), as a Set. Asked once for a visit; an answer that failed is asked for again the next time.
 * (instruments.js, instrumentIcon: the folded strip draws these, and no emoji.)
 */
export function fetchInstrumentIcons() {
	if ( ! iconsAsked ) {
		iconsAsked = api( { action: 'query', list: 'allimages', aiprefix: 'Instrument-icon-', ailimit: '100' } )
			.then( ( j ) => new Set( ( ( j.query || {} ).allimages || [] )
				.map( ( i ) => String( i.name || '' ).replace( /^Instrument-icon-/, '' ).replace( /\.png$/i, '' ) ).filter( Boolean ) ) )
			.catch( ( e ) => {
				iconsAsked = null;
				throw e;
			} );
	}
	return iconsAsked;
}

/** The YAML on a page, parsed, or null when there is no such page. */
export async function fetchYamlPage( title, { signal } = {} ) {
	const j = await api( {
		action: 'query', titles: title, prop: 'revisions', rvprop: 'content', rvslots: 'main',
	}, { signal } );
	const page = Object.values( j.query?.pages || {} )[ 0 ];
	if ( ! page || page.missing !== undefined ) {
		return null;
	}
	const text = page.revisions?.[ 0 ]?.slots?.main?.[ '*' ] || '';
	return jsYaml.load( text ) || {};
}

/** Whether a page exists. */
export async function pageExists( title ) {
	const j = await api( { action: 'query', titles: title } );
	const page = Object.values( j.query?.pages || {} )[ 0 ];
	return !! page && page.missing === undefined;
}

const SONG_NAMESPACE = '3008';

/**
 * The Song: page a track belongs to, read from one query's answer: the page
 * named after the track's title when there is one, else the Song: page that
 * links the track's Release page. Null when neither. Pure.
 *
 * A release is titled the way whoever pinned it typed it: "Immutable Strings
 * - Reuben's Train (from web3summit 2024)" is a cut of Reuben's Train, and
 * there is no Song: page by the long name, so ?track=<its cid> opened on the
 * YAML (Justin, 11 Nov 2026). The song page that claims the recording is the
 * one to open: [[Song:Reuben's Train]] lists that release under Recordings.
 */
export function songPageFrom( answer, title ) {
	const page = Object.values( answer?.query?.pages || {} )[ 0 ];
	if ( title && page && page.missing === undefined && page.invalid === undefined ) {
		return page.title;
	}
	const claims = ( answer?.query?.backlinks || [] ).filter( ( b ) => String( b.ns ) === SONG_NAMESPACE );
	return claims[ 0 ]?.title || null;
}

/** The Song: page of the track with this cid and title, or null. One request. */
export async function songPageOf( cid, title ) {
	const j = await api( {
		action: 'query',
		...( title ? { titles: 'Song:' + title } : {} ),
		list: 'backlinks', bltitle: 'Release:' + cid, blnamespace: SONG_NAMESPACE, bllimit: '5',
	} );
	return songPageFrom( j, title );
}

/**
 * A track's Rabbithole state: how far its chart has come.
 *
 * Justin, #rabbithole, 16 Nov 2026: "the state of the metadata is either
 * alpha, beta or production ... if we post a link to Rabbit Hole, someone
 * listens to August, I don't want it then their next song ... to take them
 * to a song that is broken." And #connectome, 20 Nov 2026: "Currently, I
 * really only want Reuben's, Paint Exchange, and August. None of the
 * others are fully ready."
 *
 * So one key, `state`, at the top of a track's /Metadata page, beside
 * `timeline` and `ensemble`. The rabbithole hands a listener only tracks
 * in production: the song list, a chase, a quest, the floor, a trail's
 * way there, a record's running order. A track somebody names -- a link,
 * a play button, a step back along their own walk -- plays whatever its
 * state, so a song can be charted and checked before it is handed out.
 */
export const STATES = [ 'alpha', 'beta', 'production' ];

/** The state a metadata page names, or null when it names none of the three. Pure. */
export function namedState( data ) {
	const said = data && typeof data === 'object' && typeof data.state === 'string' ? data.state.trim().toLowerCase() : null;
	return STATES.includes( said ) ? said : null;
}

/**
 * Where the music starts, on a recording whose first moments are talk (Justin, #connectome, 15 Dec 2026, 21:13Z:
 * "some tracks have a little talk or something at the beginning; if the song is being played in the middle of a
 * rabbithole, we're going to want to start the track other than the beginning. So let's have a place where a cut /
 * Release can be marked as such"): `music_starts` on its /Metadata page, as seconds (14, 14.5) or as a time on the
 * clock ("0:14", "1:02:30"). A rabbithole moving on to the track starts it there (model.js _followTrack); a person
 * who asks for the track itself hears it from the top, and Webamp's bar takes anyone back there.
 *
 * @return {?{at: number, said: (number|string)}} The time in seconds, and as the page wrote it (a save writes it
 *   back so); null where it names none, or none this can read, or 0. Pure.
 */
export function musicStartsOf( data ) {
	const said = data && typeof data === 'object' ? data.music_starts : undefined;
	let at = NaN;
	if ( typeof said === 'number' ) {
		at = said;
	} else if ( typeof said === 'string' ) {
		const m = /^\s*(?:(?:(\d+):)?(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec( said );
		at = m ? ( +( m[ 1 ] || 0 ) * 3600 ) + ( +( m[ 2 ] || 0 ) * 60 ) + +m[ 3 ] : NaN;
	}
	return isFinite( at ) && at > 0 ? { at, said } : null;
}

/** A track's state: what its page names, and alpha when it names none, or one nobody knows. Pure. */
export function stateOf( data ) {
	return namedState( data ) || 'alpha';
}

/** Whether a metadata page's text says its track is in production: the one the rabbithole may hand out. Pure. */
export function isProduction( metadataText ) {
	let data;
	try {
		data = jsYaml.load( metadataText );
	} catch {
		return false;
	}
	return stateOf( data ) === 'production';
}

/**
 * Ensemble, timeline and the rest out of a metadata page, in either of
 * the two shapes it comes in: flat (what the editor saves) or arthel's
 * studio_versions tree (what gets pasted from a song's YAML).
 */
export function extractMetadata( data ) {
	if ( ! data || typeof data !== 'object' ) {
		return {};
	}
	if ( data.timeline || data.ensemble ) {
		return {
			ensemble: data.ensemble || {},
			timeline: normalizeTimeline( data.timeline ),
			state: stateOf( data ),
			standardSectionLength: data.standardSectionLength,
			title: data.title,
			album: data.album,
			record: data.record,
			studio: data.studio,
			sessionType: data[ 'session-type' ] || data.sessionType,
			engineer: data.engineer,
		};
	}
	const versions = data.studio_versions;
	if ( versions && typeof versions === 'object' ) {
		const first = versions[ Object.keys( versions )[ 0 ] ];
		if ( first && typeof first === 'object' ) {
			const releaseKey = Object.keys( first )[ 0 ];
			const release = first[ releaseKey ];
			if ( release && typeof release === 'object' ) {
				const rh = release.rabbithole || {};
				return {
					ensemble: release.ensemble || {},
					timeline: normalizeTimeline( rh.timeline ),
					// The old shape has nowhere to say; it is not handed out.
					state: 'alpha',
					standardSectionLength: rh.standardSectionLength,
					title: releaseKey,
					album: releaseKey,
					record: release.record,
					studio: release.studio,
					sessionType: release[ 'session-type' ],
					engineer: release.engineer,
				};
			}
		}
	}
	return {};
}

/**
 * Which encoding this browser can decode.
 *
 * Every Release carries ogg and flac. Ogg is a quarter the size, so it is
 * the default; Safari went most of its life unable to decode Ogg Vorbis
 * and plays silence without saying why, and FLAC it has handled since
 * Safari 11. So ask the browser: "probably" or "maybe" is the only claim
 * either of us has. ?enc=flac or ?enc=ogg forces one, for telling a
 * decoding fault apart from everything else.
 */
export function pickEncoding( encodings, { forced = null, canPlay = defaultCanPlay } = {} ) {
	if ( ! encodings ) {
		return null;
	}
	if ( forced && encodings[ forced ] ) {
		return { cid: encodings[ forced ], format: forced };
	}
	if ( encodings.ogg && canPlay( 'audio/ogg; codecs="vorbis"' ) ) {
		return { cid: encodings.ogg, format: 'ogg' };
	}
	if ( encodings.flac && canPlay( 'audio/flac' ) ) {
		return { cid: encodings.flac, format: 'flac' };
	}
	if ( encodings.ogg ) {
		console.warn( 'This browser claims it can play neither ogg nor flac; trying ogg anyway.' );
		return { cid: encodings.ogg, format: 'ogg' };
	}
	return null;
}

function defaultCanPlay( type ) {
	if ( typeof document === 'undefined' ) {
		return true;
	}
	const verdict = document.createElement( 'audio' ).canPlayType( type );
	return verdict === 'probably' || verdict === 'maybe';
}

/**
 * The audio file in an upload's folder, as "<cid>/<name>", or null.
 *
 * A song uploaded on its own (Special:DeliverOtherContent) is pinned as a
 * folder: the file as it was uploaded, and a metadata.json. Its Release has
 * no encodings, since only albums are transcoded, so Rabbithole said "no
 * encoding this browser can play" and played nothing: Reuben's Train from
 * Web3 Summit 2024 (Skyler and Justin, 11 Nov 2026). The folder's listing
 * on the gateway names the file; this reads it from that page.
 */
export function audioInFolder( html, cid ) {
	const prefix = '/ipfs/' + cid + '/';
	for ( const [ , href ] of String( html ).matchAll( /href="([^"]+)"/g ) ) {
		if ( href.startsWith( prefix ) && /\.(mp3|ogg|oga|flac|wav|m4a|aac|opus)$/i.test( href ) ) {
			return href.slice( '/ipfs/'.length );
		}
	}
	return null;
}

async function lonePlayable( release, cid, { signal } = {} ) {
	if ( ! /^audio\//.test( release.file_type || '' ) ) {
		return null;
	}
	// Some are pinned as the bare file (Barlow's Jig with David Grier), so
	// ask what the CID is before reading it as a folder.
	const url = IPFS_GATEWAY + '/ipfs/' + cid + '/';
	const head = await fetch( url, { method: 'HEAD', signal } );
	if ( /^audio\//.test( head.headers.get( 'content-type' ) || '' ) ) {
		return cid;
	}
	const r = await fetch( url, { signal } );
	return r.ok ? audioInFolder( await r.text(), cid ) : null;
}

/** The Release namespace, by its number, which is what the wiki's lists ask for. */
const RELEASE_NAMESPACE = 3004;

/** What has been asked of the wiki about a CID's beginning, by the beginning: a CID names one thing for good. */
const startsAsked = new Map();

/**
 * The whole CID an address's short one names (cid.js): the one Release page whose name begins so, or null where
 * none does, or two do. The wiki holds every release, a song's, a record's or a video's, so it is the one place
 * to ask. Its titles begin with a capital, which a bafy… CID does not: the answer is put back as it was asked.
 */
export function cidFromStart( start, { signal } = {} ) {
	if ( ! startsAsked.has( start ) ) {
		const asked = api( {
			action: 'query', list: 'allpages', apnamespace: RELEASE_NAMESPACE, apprefix: start, aplimit: '50',
		}, { signal } ).then( ( j ) => cidFrom( start, ( j.query?.allpages || [] )
			.map( ( p ) => start[ 0 ] + String( p.title ).slice( 'Release:'.length + 1 ).split( '/' )[ 0 ] )
			.filter( ( name ) => CID_SHAPE.test( name ) ) ) );
		asked.catch( () => startsAsked.delete( start ) );                // not an answer: ask again next time
		startsAsked.set( start, asked );
	}
	return startsAsked.get( start );
}

/**
 * The CID a ?track= names, from the wiki's answer to a redirect-following
 * query: the first redirect that lands on a Release:<cid> page. Pure.
 *
 * A CID is too long to read and says nothing about which song it is
 * (Justin, 12 Nov 2026). The readable name is a wiki redirect page,
 * "Reuben's Train (Immutable Strings, Funkhaus 2024)" → Release:QmNogi…,
 * so ?track=<that name> opens the same track, the name works as a wiki
 * link anywhere, search finds it, and anyone can add or move one. The
 * Release namespace is protected, so the alias lives in the main one;
 * both are asked for.
 */
export function cidFromRedirect( answer ) {
	for ( const r of answer?.query?.redirects || [] ) {
		const to = String( r.to || '' );
		if ( to.startsWith( 'Release:' ) && CID_SHAPE.test( to.slice( 'Release:'.length ) ) ) {
			return to.slice( 'Release:'.length );
		}
	}
	return null;
}

/**
 * What ?track= holds, resolved: a CID as it is, the beginning of one to the
 * whole of it, or a readable alias to the CID its redirect points at. Unknown names come back as given, so
 * loadTrack says "not found" about the name the person typed.
 */
export async function resolveTrack( name, { signal, song = null } = {} ) {
	if ( isArchiveTrack( name ) ) {
		// A tape on archive.org, or a song of one (archive.js): settled on one song, which is its own name; the
		// song asked for (?song=), where the tape is named whole and has it.
		return { cid: await settleArchive( name, { signal, song } ), alias: null };
	}
	if ( ! name || CID_SHAPE.test( name ) || isTalkTrack( name ) ) {
		// (a talk is named by its page on the wiki, which is its own name: wiki/talks.js)
		return { cid: name, alias: null };
	}
	if ( isCidStart( name ) ) {
		// A CID said short, as the app's own addresses say it (cid.js). One that is no release's beginning may
		// still be somebody's readable name, so it goes on to be asked as one.
		const cid = await cidFromStart( name, { signal } );
		if ( cid ) {
			return { cid, alias: null };
		}
	}
	const j = await api( { action: 'query', titles: name + '|Release:' + name, redirects: '1' }, { signal } );
	const cid = cidFromRedirect( j );
	return cid ? { cid, alias: name } : { cid: name, alias: null };
}

/**
 * A video as a track (video.js): Webamp has its sound, VideoStage its picture, and the rest of the app a song.
 * Its ensemble is its chart's, once somebody has charted it; until then its performers, with no instruments
 * said and nobody behind them (`_unverified`, as a tape's cast is: the drawer offers the editor).
 */
async function videoTrack( cid, video, written, metadata ) {
	const told = metadata.ensemble && Object.keys( metadata.ensemble ).length > 0;
	const [ audioFile, graph ] = await Promise.all( [ soundOf( cid, video ), baconGraph() ] );
	const held = cid in nightsIn( graph );
	noteVideo( cid, held );
	return {
		title: video.item.title || metadata.title || cid,
		artist: video.item.performers.join( ', ' ),
		album: '',
		duration: video.duration || 180,
		audioFile,
		ensemble: told ? metadata.ensemble : castOfVideo( video.item.performers ),
		timeline: metadata.timeline || {},
		standardSectionLength: metadata.standardSectionLength,
		engineer: metadata.engineer,
		_trackCid: cid,
		_state: namedState( written ),
		_alias: null,
		_metadataTitle: 'Release:' + cid + '/Metadata',
		_releaseTitle: 'Release:' + cid,
		/** The picture: where it streams from, its still, its shape (VideoStage.vue). */
		_video: { hls: video.hls, file: video.file, poster: video.poster, upright: video.upright, held },
		_unverified: ! told && video.item.performers.length > 0,
		_record: metadata.record,
		_studio: metadata.studio,
		_sessionType: metadata.sessionType,
		_engineer: metadata.engineer,
	};
}

/**
 * A track, ready to play: its Release page and its /Metadata page, folded
 * into the one object the player and the editor work on. A song of a tape
 * on archive.org has no Release page, and comes from there (archive.js).
 */
export async function loadTrack( cid, { forcedEncoding = null, signal } = {} ) {
	if ( isArchiveTrack( cid ) ) {
		return loadArchiveTrack( cid, { signal } );
	}
	if ( isTalkTrack( cid ) ) {
		// A podcast episode has no Release page either: it comes from its own page on the wiki (talks.js).
		return loadTalkTrack( cid );
	}
	const release = await fetchYamlPage( 'Release:' + cid, { signal } );
	if ( ! release ) {
		throw new Error( 'Track Release page not found: ' + cid );
	}
	const written = await fetchYamlPage( 'Release:' + cid + '/Metadata', { signal } ) || {};
	const metadata = extractMetadata( written );
	const video = videoOf( cid, release );
	if ( video ) {
		return videoTrack( cid, video, written, metadata );
	}
	const encoding = pickEncoding( release.encodings, { forced: forcedEncoding } )
		|| await lonePlayable( release, cid, { signal } ).then( ( path ) => path && { cid: path, format: 'file' } );
	if ( ! encoding ) {
		throw new Error( 'Track has no encoding this browser can play' );
	}
	return {
		title: release.title || metadata.title || cid,
		album: release.parent_release || metadata.album || '',
		duration: release.duration || 180,
		audioFile: IPFS_GATEWAY + '/ipfs/' + encoding.cid,
		/** Which of the Release's encodings plays here (pickEncoding): ogg, flac, or the uploaded file. */
		_encoding: encoding.format,
		ensemble: metadata.ensemble || {},
		timeline: metadata.timeline || {},
		standardSectionLength: metadata.standardSectionLength,
		engineer: metadata.engineer,
		_trackCid: cid,
		/** The state its /Metadata page names, or null where it names none: a save writes it back as it was. */
		_state: namedState( written ),
		/** Where the music starts, past any talk at its head (musicStartsOf), or null. */
		_musicStarts: musicStartsOf( written ),
		/** The readable name ?track= came with, if it did; the address keeps it. */
		_alias: null,
		_metadataTitle: 'Release:' + cid + '/Metadata',
		_releaseTitle: 'Release:' + cid,
		_record: metadata.record,
		_studio: metadata.studio,
		_sessionType: metadata.sessionType,
		_engineer: metadata.engineer,
	};
}

/** Every page named, as {title: wikitext}, fifty titles to a request (the API's limit). */
async function pageTexts( titles ) {
	const texts = {};
	for ( let i = 0; i < titles.length; i += 50 ) {
		const j = await api( {
			action: 'query', titles: titles.slice( i, i + 50 ).join( '|' ),
			prop: 'revisions', rvprop: 'content', rvslots: 'main',
		} );
		for ( const page of Object.values( j.query?.pages || {} ) ) {
			const text = page.revisions?.[ 0 ]?.slots?.main?.[ '*' ];
			if ( text !== undefined ) {
				texts[ page.title ] = text;
			}
		}
	}
	return texts;
}

/** Whether a metadata page has a chart: a timeline with more than one entry. */
export function isCharted( metadataText ) {
	let data;
	try {
		data = jsYaml.load( metadataText );
	} catch {
		return false;
	}
	const timeline = extractMetadata( data ).timeline;
	return !! timeline && typeof timeline === 'object' && Object.keys( timeline ).length > 1;
}

/**
 * The tracks the Song pages' cuts name: each cut's Release CID (Template:Studio cut writes it as Has release on the
 * cut's appearance). played: those a Song page plays, what the bacon graphs play, so what the rabbithole may hand
 * out too; left: those of a cut its page leaves off Rabbithole ({{Studio cut|omit_on_rabbithole=yes}}: Justin,
 * #connectome, 21 Dec 2026, 02:10Z, "I'd like to omit the version of Bank Run from the Nanny State Fiddler single
 * entirely"), which the rabbithole never hands out or lists, whatever their state.
 */
async function cutTracks() {
	const d = await api( { action: 'ask', query: '[[Has release::+]][[Has record::+]]|?Has release|?Omit on Rabbithole|limit=1000' } );
	const played = new Set(), left = new Set();
	for ( const row of Object.values( ( d.query && d.query.results ) || {} ) ) {
		for ( const v of ( row.printouts && row.printouts[ 'Has release' ] ) || [] ) {
			const title = typeof v === 'string' ? v : v && v.fulltext;
			if ( title && title.startsWith( 'Release:' ) ) {
				( saysOmit( row.printouts ) ? left : played ).add( title.slice( 'Release:'.length ) );
			}
		}
	}
	return { played, left };
}

/** The tracks a Song page plays (cutTracks' played), as a Set. */
export async function cutReleases() {
	return ( await cutTracks() ).played;
}

/**
 * Every track on the wiki with a /Metadata page, as {cid, title, album, state, charted, cut}, by album then
 * title: charted, its page has a timeline; cut, a Song page plays it (cutReleases). What the rabbithole hands
 * out (readyTracks): the song selector's list, and what a chase, a quest and the floor may reach for.
 */
export async function chartedTracks() {
	const metadataTitles = [];
	let from;
	do {
		const j = await api( {
			action: 'query', list: 'allpages', apnamespace: 3004, aplimit: 500, ...( from ? { apcontinue: from } : {} ),
		} );
		for ( const p of j.query?.allpages || [] ) {
			if ( p.title.endsWith( '/Metadata' ) ) {
				metadataTitles.push( p.title );
			}
		}
		from = j.continue?.apcontinue;
	} while ( from );

	const load = ( text ) => {
		try {
			return jsYaml.load( text ) || {};
		} catch {
			return {};
		}
	};
	const [ metadata, cuts ] = await Promise.all( [ pageTexts( metadataTitles ), cutTracks().catch( () => ( { played: new Set(), left: new Set() } ) ) ] );
	const cut = cuts.played;
	const states = {}, charted = {};
	const cids = metadataTitles.filter( ( t ) => metadata[ t ] )
		.map( ( t ) => {
			const cid = t.slice( 'Release:'.length, -'/Metadata'.length );
			states[ cid ] = stateOf( load( metadata[ t ] ) );
			charted[ cid ] = isCharted( metadata[ t ] );
			return cid;
		} )
		.filter( ( cid ) => !cuts.left.has( cid ) && ( charted[ cid ] || cut.has( cid ) || states[ cid ] === 'production' ) );

	const releases = await pageTexts( cids.map( ( cid ) => 'Release:' + cid ) );
	const tracks = cids.map( ( cid ) => ( { cid, release: load( releases[ 'Release:' + cid ] || '' ) } ) );
	const parents = [ ...new Set( tracks.map( ( t ) => t.release.parent_release ).filter( Boolean ) ) ];
	const albums = await pageTexts( parents.map( ( cid ) => 'Release:' + cid ) );

	return tracks.map( ( { cid, release } ) => ( {
		cid,
		title: release.title || cid,
		album: ( release.parent_release && load( albums[ 'Release:' + release.parent_release ] || '' ).title ) || '',
		state: states[ cid ],
		charted: charted[ cid ],
		cut: cut.has( cid ),
	} ) ).sort( ( a, b ) => a.album.localeCompare( b.album ) || a.title.localeCompare( b.title ) );
}

/**
 * The tracks of a list the rabbithole may hand out: those in production, and every track a Song page plays.
 * Until 19 Dec 2026 only those in production, three on the whole wiki, so a chase to Justin always played August,
 * Paint Exchange and Reuben's Train (Justin, #connectome, 07:02Z: "only those in state: production have ensemble
 * animations"): the rest play now, plain (player/model.js, animated). Pure.
 */
export function readyTracks( tracks ) {
	return ( tracks || [] ).filter( ( t ) => t && t.cid && ( t.state === 'production' || t.cut ) );
}

/** The record a track belongs to: title and running order, from the parent Release. */
export async function loadAlbum( parentCid ) {
	if ( ! parentCid ) {
		return null;
	}
	const album = await fetchYamlPage( 'Release:' + parentCid );
	if ( ! album || ! Array.isArray( album.tracks ) ) {
		return null;
	}
	return { cid: parentCid, title: album.title || '', tracks: album.tracks };
}

const recordPagesForRelease = {};

/**
 * The record's own pages: the articles that carry a Release, found by its
 * backlinks ({{Record release}} on [[4masks]] names Release:QmUWtV…).
 * Nothing on a release says which page is about it, so the link back is
 * the only edge there is. Asked once per release; three things want it
 * (the cover, the name to show, the records a cut belongs to) and one
 * question answers all three.
 */
export function recordPagesOf( releaseCid ) {
	if ( recordPagesForRelease[ releaseCid ] === undefined ) {
		recordPagesForRelease[ releaseCid ] = api( {
			action: 'query', list: 'backlinks', bltitle: 'Release:' + releaseCid, blnamespace: '0', bllimit: '5',
		} ).then( ( back ) => ( back.query?.backlinks || [] ).map( ( b ) => b.title ) );
	}
	return recordPagesForRelease[ releaseCid ];
}

/** The page a record goes by -- [[4masks]] -- or null if nothing links it. */
export async function recordPageOf( releaseCid ) {
	if ( ! releaseCid ) {
		return null;
	}
	return ( await recordPagesOf( releaseCid ) )[ 0 ] || null;
}

/**
 * Cover art, the long way round, because the release schema has no field
 * for it: the record page links to the release, so the backlink finds the
 * record page, and its first image that is not an instrument icon is the
 * cover. Returns a same-origin path, since the wiki answers with URLs built
 * from its own $wgServer. The honest fix is an art field on the release.
 */
export async function findAlbumArt( parentCid ) {
	const recordPage = await recordPageOf( parentCid );
	if ( ! recordPage ) {
		return null;
	}
	const imgs = await api( { action: 'query', titles: recordPage, prop: 'images', imlimit: '50' } );
	const candidates = ( Object.values( imgs.query?.pages || {} )[ 0 ]?.images || [] )
		.map( ( i ) => i.title )
		.filter( ( t ) => ! /Instrument-icon-/i.test( t ) );
	if ( ! candidates.length ) {
		return null;
	}
	const info = await api( { action: 'query', titles: candidates[ 0 ], prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '96' } );
	const ii = Object.values( info.query?.pages || {} )[ 0 ]?.imageinfo?.[ 0 ];
	if ( ! ii ) {
		return null;
	}
	return sameOrigin( ii.thumburl || ii.url || null );
}

export function sameOrigin( url ) {
	if ( ! url ) {
		return null;
	}
	try {
		const u = new URL( url, typeof window !== 'undefined' ? window.location.href : 'https://pickipedia.xyz/' );
		return u.pathname + u.search;
	} catch ( err ) {
		return url;
	}
}

/**
 * Pages already parsed this visit, by title: title -> Promise of the parse.
 *
 * The pane asks for the same handful of pages over and over -- traverse
 * mode goes to a soloist's page and back to the song's at every marker --
 * and each ask was a round trip of two or three seconds on a cold page
 * (Justin, #rabbithole, 15 Nov 2026, item 33: "Sometimes in traverse mode,
 * it takes 2 or even 3 seconds to load a picker page - can we prefetch
 * these so that the load matches the transition?").
 *
 * The promise is cached rather than its result, so two asks for one page
 * in flight together are one request. A page edited elsewhere while the
 * app is open is still the old one here: the pane asks again with
 * `fresh: true` where that matters (saving a chart), and a reload empties
 * this.
 */
const parsed = new Map();

/** How many pages are kept: the band of a song, its pages, and room to spare. */
const PARSED_CAP = 40;

/** Forget the oldest pages once the cache is full. A Map keeps insertion order. */
function trimParsed() {
	while ( parsed.size > PARSED_CAP ) {
		parsed.delete( parsed.keys().next().value );
	}
}

/**
 * A page's parsed HTML and display title, for the pane. Redirects are
 * followed: a musician's page, not "Redirect to:".
 *
 * @param {string} title The page.
 * @param {Object} [options]
 * @param {?AbortSignal} [options.signal] To give up on the request.
 * @param {boolean} [options.fresh] Ask the wiki even if it is in hand.
 */
export async function parsePage( title, { signal, fresh = false } = {} ) {
	const held = fresh ? null : parsed.get( title );
	if ( held ) {
		return held;
	}
	const asking = api( { action: 'parse', page: title, prop: 'text|displaytitle', formatversion: '2', redirects: '1' }, { signal } )
		.then( ( data ) => {
			if ( ! data.parse ) {
				// No such page is an answer, not a failure: whoever asked can say so (the pane's "no page yet").
				throw Object.assign( new Error( data.error?.info || 'no such page' ), { missing: data.error?.code === 'missingtitle' } );
			}
			return data.parse;
		} );
	// A page that could not be read is not kept: the next ask tries again.
	asking.catch( () => {
		if ( parsed.get( title ) === asking ) {
			parsed.delete( title );
		}
	} );
	parsed.set( title, asking );
	trimParsed();
	return asking;
}

/**
 * Fetch pages now so that opening one later is instant: the pages the
 * music is about to be about (item 33). Nothing is returned and nothing
 * thrown -- a page that will not load simply is not in hand.
 *
 * @param {Array<?string>} titles The pages, in the order they are wanted.
 */
export function prefetchPages( titles ) {
	for ( const title of titles || [] ) {
		if ( title && ! parsed.has( title ) ) {
			parsePage( title ).catch( () => {} );
		}
	}
}

/** What is in hand, for the tests. */
export function parsedTitles() {
	return [ ...parsed.keys() ];
}

/** Forget every parsed page. */
export function forgetParsed() {
	parsed.clear();
}

/** Full-text search hits: [{title, snippet}]. */
export async function search( text ) {
	const data = await api( { action: 'query', list: 'search', srsearch: text, srlimit: '15', formatversion: '2' } );
	return data.query?.search || [];
}

/**
 * The performer graph's raw results, for trail.js's buildGraph.
 *
 * Two kinds of subobject come back, both from {{Studio cut}}: one per
 * musician (Has cut, Has performer, Has instrument) and one per appearance
 * (Has cut, Has record). They share the cut, and buildGraph joins them, so
 * each credit knows which record it is on. Without that, Harry Clark's
 * Vowel Sounds cut of Barlow's Jig led to the 4masks recording, which he
 * is not on (Justin, 11 Nov 2026).
 */
export async function performerResults() {
	const d = await api( {
		action: 'ask',
		query: '[[Has performer::+]] OR [[Has record::+]]|?Has cut|?Has performer|?Has instrument|?Has record|?Omit on Rabbithole|limit=1000',
	} );
	return d.query && d.query.results;
}

const recordsForCid = {};

/**
 * The names the record a track is on goes by: the page that carries its
 * parent Release (recordPagesOf), and the Release's own title
 * ("Justin Myles Holmes - 4masks (RC1)"). The
 * Studio cut credits name the record page, so that is the one that matters.
 * Empty when the track stands alone or nobody can say. Asked once per CID.
 */
export function recordsOf( cid ) {
	if ( recordsForCid[ cid ] === undefined ) {
		recordsForCid[ cid ] = ( async () => {
			try {
				const release = await fetchYamlPage( 'Release:' + cid );
				if ( ! release || ! release.parent_release ) {
					return [];
				}
				const [ album, names ] = await Promise.all( [
					fetchYamlPage( 'Release:' + release.parent_release ),
					recordPagesOf( release.parent_release ).then( ( p ) => p.slice() ),
				] );
				if ( album && album.title ) {
					names.push( album.title );
				}
				return names;
			} catch ( err ) {
				return [];
			}
		} )();
	}
	return recordsForCid[ cid ];
}

/**
 * The track CID a song page carries, read off its own listen button.
 * Nothing on the wiki says "this composition was released as that CID";
 * the button a person put the CID into is the edge, for now.
 */
export async function trackCidForSong( songTitle ) {
	try {
		const data = await api( { action: 'parse', page: songTitle, prop: 'text', formatversion: '2' } );
		const html = data.parse && data.parse.text;
		const match = html && html.match( /[?&]track=([A-Za-z0-9]+)/ );
		return match ? match[ 1 ] : null;
	} catch ( err ) {
		return null;
	}
}

/**
 * Who this browser is signed in to PickiPedia as: their user name, or null
 * when nobody is. The wiki answers an anonymous visitor with an "anon" flag
 * (and id 0) rather than an error.
 */
export async function signedInAs() {
	const r = await fetch( '/api.php?action=query&meta=userinfo&format=json', { credentials: 'include' } );
	const info = ( await r.json() ).query?.userinfo;
	return ! info || 'anon' in info || ! info.id ? null : info.name;
}

/** The session's CSRF token, or null when nobody is logged in. */
export async function csrfToken() {
	const r = await fetch( '/api.php?action=query&meta=tokens&format=json', { credentials: 'include' } );
	const j = await r.json();
	const token = j.query?.tokens?.csrftoken;
	return ! token || token === '+\\' ? null : token;
}

/**
 * What the wiki's answer to an edit means. "Saved" means it made a
 * revision: MediaWiki answers result: Success with nochange when the page
 * already had the text, and that is not a save.
 *
 * @return {{kind: 'saved', revisionId: number} | {kind: 'unchanged'} | {kind: 'error', message: string}}
 */
export function interpretEditResponse( j ) {
	if ( ! j || typeof j !== 'object' ) {
		return { kind: 'error', message: 'PickiPedia gave no answer' };
	}
	if ( j.error ) {
		return { kind: 'error', message: j.error.info || j.error.code || 'edit failed' };
	}
	const edit = j.edit || {};
	if ( edit.result !== 'Success' ) {
		return { kind: 'error', message: 'PickiPedia did not save: ' + JSON.stringify( j ).slice( 0, 200 ) };
	}
	if ( 'nochange' in edit ) {
		return { kind: 'unchanged' };
	}
	return { kind: 'saved', revisionId: edit.newrevid };
}

/**
 * Write a track's metadata page. Resolves to interpretEditResponse's
 * answer, or {kind: 'login'} when there is no session to write with.
 */
export async function saveMetadata( title, yamlText, { summary = 'Update timeline data via Rabbithole Editor' } = {} ) {
	const token = await csrfToken();
	if ( ! token ) {
		return { kind: 'login' };
	}
	const r = await fetch( '/api.php', {
		method: 'POST',
		credentials: 'include',
		body: new URLSearchParams( {
			action: 'edit', title, text: yamlText, summary, token,
			contentmodel: 'recording-metadata-yaml', format: 'json',
		} ),
	} );
	return interpretEditResponse( await r.json() );
}

/** The metadata page's text for a song's working data. */
export function metadataYaml( working, song ) {
	return jsYaml.dump( {
		timeline: working.timeline || {},
		ensemble: working.ensemble || {},
		...( working.standardSectionLength != null ? { standardSectionLength: working.standardSectionLength } : {} ),
		...( song && song.title ? { title: song.title } : {} ),
		// The track's state is not the editor's to change, and not its to
		// lose: saving a chart used to write these keys and no others, so a
		// production track would have gone back to alpha at its next edit.
		...( song && STATES.includes( song._state ) ? { state: song._state } : {} ),
		// Nor is where the music starts (musicStartsOf): written back as the page had it.
		...( song && song._musicStarts ? { music_starts: song._musicStarts.said } : {} ),
		// noRefs: never an anchor (&ref_1 / *ref_1). Two markers that happen
		// to hold the same object are still two markers to everyone who
		// reads this page -- people, the Lua modules, every other parser.
	}, { sortKeys: false, lineWidth: 120, noRefs: true } );
}

/**
 * Keep a rabbithole (trophy.js): its {{Trophy}} line onto the person's shelf, and onto the Trophy case's if they
 * post it, written as them. Each shelf's front page is made the first time, and left as it is after that.
 *
 * @param {string} line The {{Trophy}} line (trophyLine).
 * @param {Object} where {user, post}: whose shelf, and whether it goes in the Trophy case too.
 * @return {Promise<{kind: 'kept', shelf: string, posted: boolean} | {kind: 'login'} | {kind: 'error', message: string}>}
 */
export async function keepTrophy( line, { user, post } ) {
	const token = await csrfToken();
	if ( ! token || ! user ) {
		return { kind: 'login' };
	}
	const edit = async ( fields ) => {
		const r = await fetch( '/api.php', {
			method: 'POST',
			credentials: 'include',
			body: new URLSearchParams( { action: 'edit', token, format: 'json', ...fields } ),
		} );
		return r.json();
	};
	// The front page, once: "articleexists" is the answer every time after the first, and isn't a failure.
	const face = async ( title ) => {
		const j = await edit( { title, text: shelfFace( title ), summary: 'A shelf for kept rabbitholes, from Rabbithole', createonly: '1' } );
		return ! j.error || j.error.code === 'articleexists';
	};
	const mine = shelfOf( user );
	const put = await edit( { title: mine + '/shelf', appendtext: '\n' + line, summary: 'Kept a rabbithole, from Rabbithole' } );
	const said = interpretEditResponse( put );
	if ( said.kind === 'error' ) {
		return said;
	}
	await face( mine );
	let posted = false;
	if ( post ) {
		const shared = await edit( { title: TROPHY_CASE + '/shelf', appendtext: '\n' + line,
			summary: 'Posted a kept rabbithole to the Trophy case, from Rabbithole' } );
		posted = interpretEditResponse( shared ).kind !== 'error';
		if ( posted ) {
			await face( TROPHY_CASE );
		}
	}
	return { kind: 'kept', shelf: mine, posted };
}
