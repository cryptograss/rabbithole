/**
 * A video, as a track Rabbithole plays.
 *
 * Justin, #ramp, 11 Dec 2026, 22:08Z: "it is time to start thinking about how
 * we're gonna put videos in Rabbithole ... let's try to have the whole thing
 * just feel like ... it's your player." And #rabbithole, 15 Dec, 18:36Z: play
 * one from the deliveries and "you end up in exactly the same state as if you
 * had played it through rabbithole/bacon."
 *
 * So a video is a track like any other: it has a place in Webamp's playlist,
 * a clock, an ensemble (its performers, until somebody charts it), a page
 * for /Metadata, a place in the queue between two songs. What differs is
 * two things, and both are here.
 *
 * Its sound. Webamp plays one file from one address. delivery-kid encodes a
 * video as an HLS ladder, whose sound is a rung of six-second pieces
 * (stream_audio), not a file; so the sound is asked of delivery-kid as one
 * file (/download/<cid>/audio: the same Opus, remuxed, not encoded again).
 * It is sent as it is made, with no length and no ranges, which an <audio>
 * can play but not seek in; so it is fetched whole first (about a megabyte
 * a minute) and handed to Webamp from memory, where it seeks freely. A
 * video sent as one MP4 and never laddered (the two 4masks takes with David
 * Grier) is its own sound: the gateway serves it with ranges.
 *
 * Its picture. `_video` on the song says where: VideoStage.vue plays it
 * muted and keeps it to Webamp's clock. The sound is Webamp's, so the
 * equaliser, the volume, the queue and a locked phone all go on as they do
 * for a song.
 */

import { itemFrom, pinned } from '../deliveries/catalog.js';
import { DELIVERY } from '../deliveries/config.js';

/**
 * What a Release page says of a video, or null where it is no video. Pure.
 *
 * @param {string} cid
 * @param {?Object} release The Release page's YAML.
 * @return {?{item: Object, hls: ?string, file: ?string, poster: ?string, upright: boolean, duration: ?number}}
 */
export function videoOf( cid, release ) {
	const item = itemFrom( { title: 'Release:' + cid, pageid: 0, data: release, created: null } );
	if ( ! item || item.kind !== 'video' ) {
		return null;
	}
	return {
		item,
		hls: item.hls ? pinned( item.cid, 'master.m3u8' ) : null,
		file: item.hls ? null : pinned( item.cid ),
		// A warned video's picture isn't shown until it is asked for.
		poster: item.warning ? null : item.poster,
		upright: !! item.upright,
		duration: item.duration || null,
	};
}

/** Where a laddered video's sound is asked for, as one file. Pure. */
export function soundAddress( cid ) {
	return DELIVERY + '/download/' + encodeURIComponent( cid ) + '/audio';
}

const sounds = new Map();

/**
 * A video's sound, as an address Webamp can play and seek in. Asked once per video per visit.
 *
 * @param {string} cid
 * @param {Object} video videoOf's.
 * @param {Object} [how]
 * @param {Function} [how.fetcher] fetch, for the tests.
 * @return {Promise<string>}
 */
export function soundOf( cid, video, { fetcher = ( ...a ) => fetch( ...a ) } = {} ) {
	if ( video.file ) {
		return Promise.resolve( video.file );
	}
	if ( ! sounds.has( cid ) ) {
		sounds.set( cid, fetcher( soundAddress( cid ) )
			.then( ( answer ) => {
				if ( ! answer.ok ) {
					throw new Error( 'delivery-kid has no sound for this video (' + answer.status + ')' );
				}
				return answer.blob();
			} )
			.then( ( blob ) => URL.createObjectURL( blob ) )
			.catch( ( err ) => {
				// Not kept: the next ask tries again.
				sounds.delete( cid );
				throw err;
			} ) );
	}
	return sounds.get( cid );
}

/**
 * The ensemble of a video nobody has charted: its performers, each with no instrument said. Pure.
 *
 * @param {string[]} performers
 * @return {Object}
 */
export function castOfVideo( performers ) {
	return Object.fromEntries( ( performers || [] ).map( ( name ) => [ name, [] ] ) );
}

/** The bacon graph's own name for a video's night (pickipedia's connectome_store.from_releases). Pure. */
export function nightId( cid ) {
	return 'video:' + cid;
}

/**
 * The videos the bacon graph holds as nights, with how many pickers each has: {cid: count}. Pure.
 * A video with one performer, or none, makes no night.
 *
 * @param {?Object} graph graph.json.
 * @return {Object}
 */
export function nightsIn( graph ) {
	const nights = {};
	( ( graph && graph.music ) || [] ).forEach( ( m, i ) => {
		const id = String( ( m && m[ 0 ] ) || '' );
		if ( id.startsWith( 'video:' ) ) {
			nights[ id.slice( 'video:'.length ) ] = ( ( graph.cast && graph.cast[ i ] ) || [] ).length;
		}
	} );
	return nights;
}

const videos = new Map();

/** A track turned out to be a video, and the graph holds its night or doesn't: said once it is loaded (api.js). */
export function noteVideo( cid, held ) {
	videos.set( cid, !! held );
}

/** Is this track a video, as far as anything loaded has said? */
export function isVideo( cid ) {
	return videos.has( cid );
}

/** Does the bacon graph hold this video's night? */
export function videoHeld( cid ) {
	return videos.get( cid ) === true;
}
