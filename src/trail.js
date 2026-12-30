/**
 * Trails: how you get from one song to another through the people who played
 * on both.
 *
 * This is the thing the project is named after. The wiki already knows who
 * played what on which track -- `Has performer` subobjects, one per person per
 * song, carrying the instrument -- so a trail is a path through that graph,
 * and every hop is true because somebody actually played it.
 *
 * Pure functions, no DOM and no network: the shell fetches, this decides.
 */

/**
 * Turn an SMW `#ask` result set into a graph.
 *
 * @param {Object} results The `query.results` object from api.php action=ask,
 *   keyed by subobject id, each with printouts for Has cut, Has performer
 *   and Has instrument (a musician), or Has cut and Has record (an
 *   appearance).
 * @return {{band: Object, plays: Object, records: Object}} band maps a song
 *   to its players and their instruments; plays maps a person to the songs
 *   they are on; records maps a song to each player's records of it, so a
 *   credit on one cut is never taken for a credit on another.
 */
/**
 * Whether a subobject's printouts say Omit on Rabbithole: true as a Boolean property gives it, or "True" as a page
 * where the property has no type of its own yet.
 */
export function saysOmit( printouts ) {
	return ( ( printouts && printouts[ 'Omit on Rabbithole' ] ) || [] ).some( ( v ) =>
		v === true || v === 't' || /^(true|t|yes|1)$/i.test( String( ( v && v.fulltext ) || v ) ) );
}

export function buildGraph( results ) {
	const band = {};
	const plays = {};
	const records = {};

	// A cut's record, per song: the appearance subobjects say it, the
	// musician subobjects only name the cut. With no block height the cut
	// is named after its record anyway, so a cut nobody matched is its own
	// record.
	const recordOfCut = {};
	// A cut its Song page leaves off Rabbithole ({{Studio cut|omit_on_rabbithole=yes}}: Justin, #connectome, 21 Dec
	// 2026, 02:10Z, of Bank Run on the Nanny State Fiddler single) says so on its appearance: nobody is on the song by it.
	const omitted = {};
	const text = ( v ) => ( typeof v === 'string' ? v : v && v.fulltext ) || null;

	for ( const [ key, value ] of Object.entries( results || {} ) ) {
		const song = key.split( '#' )[ 0 ].trim();
		const printouts = value.printouts || {};
		const record = text( ( printouts[ 'Has record' ] || [] )[ 0 ] );
		const cut = text( ( printouts[ 'Has cut' ] || [] )[ 0 ] );
		if ( song && record && cut ) {
			recordOfCut[ song ] = recordOfCut[ song ] || {};
			recordOfCut[ song ][ cut ] = record;
			if ( saysOmit( printouts ) ) {
				omitted[ song ] = omitted[ song ] || new Set();
				omitted[ song ].add( cut );
			}
		}
	}

	for ( const [ key, value ] of Object.entries( results || {} ) ) {
		// Subobject ids look like "Song:August# 4d6a4d21...".
		const song = key.split( '#' )[ 0 ].trim();
		if ( !song ) {
			continue;
		}

		const printouts = value.printouts || {};
		const instruments = printouts[ 'Has instrument' ] || [];
		const cut = text( ( printouts[ 'Has cut' ] || [] )[ 0 ] );
		if ( cut && omitted[ song ] && omitted[ song ].has( cut ) ) {
			continue;
		}
		const record = cut ? ( ( recordOfCut[ song ] || {} )[ cut ] || cut ) : null;

		for ( const performer of printouts[ 'Has performer' ] || [] ) {
			const name = text( performer );
			if ( !name ) {
				continue;
			}

			band[ song ] = band[ song ] || {};
			band[ song ][ name ] = instruments.slice();

			plays[ name ] = plays[ name ] || [];
			if ( !plays[ name ].includes( song ) ) {
				plays[ name ].push( song );
			}

			if ( record ) {
				records[ song ] = records[ song ] || {};
				records[ song ][ name ] = records[ song ][ name ] || [];
				if ( !records[ song ][ name ].includes( record ) ) {
					records[ song ][ name ].push( record );
				}
			}
		}
	}

	return { band, plays, records };
}

/**
 * The records a person's credits on a song are on, as the graph knows them.
 * Empty when the credit names no cut: then nothing can be ruled out.
 */
export function recordsOn( graph, song, name ) {
	return ( ( graph && graph.records && graph.records[ song ] ) || {} )[ name ] || [];
}

/**
 * How many songs each person is on.
 *
 * @param {Object} graph From buildGraph().
 * @return {Object} person to song count.
 */
export function reach( graph ) {
	const counts = {};
	for ( const [ person, songs ] of Object.entries( graph.plays ) ) {
		counts[ person ] = songs.length;
	}
	return counts;
}

/**
 * Find a trail from one song to another.
 *
 * Not plain shortest-path, and the difference matters. One person can be on
 * nearly every song in the catalogue -- on PickiPedia today Justin Myles
 * Holmes is on 45 of 149 edges -- so the shortest route is almost always one
 * hop through the hub. That is true and it is boring, and a rabbithole that
 * always answers "through Justin" is not a rabbithole.
 *
 * So hops are weighted: a hop through somebody who plays on a lot of songs
 * costs more than a hop through somebody who plays on a few. The cheapest
 * trail is the one that introduces people, rather than the one with fewest
 * steps.
 *
 * @param {Object} graph From buildGraph().
 * @param {string} from Song page title.
 * @param {string} to Song page title.
 * @param {Object} [options]
 * @param {string[]} [options.avoid] People never to route through.
 * @param {number} [options.hubPenalty] How much a well-connected person costs.
 *   0 gives plain shortest-path. The default of 2 is tuned so that two hops
 *   through people on two songs each (1+2, then 1+2, is 6) beats one hop
 *   through somebody on four songs (1+2*3, is 7). At a penalty of 1 those tie
 *   at 4, and a tie goes to the shorter route -- which is the hub, which is
 *   the answer this whole weighting exists to avoid.
 * @param {number} [options.maxHops] Give up past this many hops.
 * @param {boolean} [options.shortest] The fewest hops first, and only among those the
 *   weighting above, a hop into a studio song (a Song page) before one into a tape. What a chase goes by:
 *   Justin, #connectome, 30 Dec 2026, 05:03Z, "chase (after this song, play the shortest path from this song
 *   to the one I've select[ed])", and 05:12Z, "the shortest/highest-priority path".
 * @return {?Array<{from: string, via: string, instrument: string, to: string}>}
 *   The hops in order, or null when there is no route.
 */
export function findTrail( graph, from, to, options = {} ) {
	const { band, plays } = graph;
	const avoid = new Set( options.avoid || [] );
	// Songs the trail may not pass through (it may still end on one).
	const avoidSongs = new Set( options.avoidSongs || [] );
	const hubPenalty = options.hubPenalty === undefined ? 2 : options.hubPenalty;
	const maxHops = options.maxHops || 6;
	// So much for a hop that no saving on whom it goes through buys another; and so much more for a tape.
	const perHop = options.shortest ? 1e7 : 1;
	const perTape = options.shortest ? 1e4 : 0;

	if ( !band[ from ] || !band[ to ] ) {
		return null;
	}
	if ( from === to ) {
		return [];
	}

	// Uniform-cost search. The frontier is small enough that a sorted array
	// beats the ceremony of a heap, and staying simple keeps it testable.
	const best = { [ from ]: 0 };
	const cameBy = {};
	let frontier = [ { song: from, cost: 0, hops: 0 } ];

	while ( frontier.length ) {
		frontier.sort( ( a, b ) => a.cost - b.cost );
		const current = frontier.shift();

		if ( current.song === to ) {
			const hops = [];
			let cursor = to;
			while ( cameBy[ cursor ] ) {
				const step = cameBy[ cursor ];
				hops.push( {
					from: step.from,
					via: step.via,
					instrument: step.instrument,
					to: cursor,
				} );
				cursor = step.from;
			}
			return hops.reverse();
		}

		if ( current.hops >= maxHops ) {
			continue;
		}

		for ( const [ person, instruments ] of Object.entries( band[ current.song ] || {} ) ) {
			if ( avoid.has( person ) ) {
				continue;
			}

			const through = current.cost + perHop + hubPenalty * ( ( plays[ person ] || [] ).length - 1 );

			for ( const nextSong of plays[ person ] || [] ) {
				if ( nextSong === current.song || ( nextSong !== to && avoidSongs.has( nextSong ) ) ) {
					continue;
				}
				const cost = through + ( nextSong !== to && ! nextSong.startsWith( 'Song:' ) ? perTape : 0 );
				if ( best[ nextSong ] !== undefined && best[ nextSong ] <= cost ) {
					continue;
				}

				best[ nextSong ] = cost;
				cameBy[ nextSong ] = {
					from: current.song,
					via: person,
					instrument: instruments[ 0 ] || '',
				};
				frontier.push( { song: nextSong, cost, hops: current.hops + 1 } );
			}
		}
	}

	return null;
}

/**
 * The graph with more places in it: each a band, { name: [instruments] }, keyed by whatever names it -- a tape on
 * archive.org named whole, a track that has no Song page (Justin, #connectome, 15 Dec 2026, 23:12Z: "even if
 * there's no _song_ page, we can still craft a rabbithole to get there"). A key the graph has already is
 * the graph's own, and stays as it is. Pure: the graph is not changed, a new one comes back.
 *
 * @param {Object} graph From buildGraph().
 * @param {Object} places { key: band }.
 * @return {Object} { band, plays, records }, with the places in band and in each of their people's plays.
 */
export function widened( graph, places ) {
	const band = Object.assign( {}, graph.band );
	const plays = {};
	for ( const [ name, songs ] of Object.entries( graph.plays || {} ) ) {
		plays[ name ] = songs.slice();
	}
	for ( const [ key, cast ] of Object.entries( places || {} ) ) {
		if ( band[ key ] || ! cast || ! Object.keys( cast ).length ) {
			continue;
		}
		band[ key ] = cast;
		for ( const name of Object.keys( cast ) ) {
			plays[ name ] = plays[ name ] || [];
			plays[ name ].push( key );
		}
	}
	return { band, plays, records: graph.records || {} };
}

/**
 * The songs a trail passes through, in playing order.
 *
 * @param {string} from The song the trail starts at.
 * @param {Array} hops From findTrail().
 * @return {string[]} Song titles, starting with `from`.
 */
export function trailSongs( from, hops ) {
	return [ from, ...( hops || [] ).map( ( hop ) => hop.to ) ];
}
