/** The wiki's own icon for what somebody plays, a person's initials, and what the folded strip calls each of a band. */

/** Where the wiki keeps an instrument's icon, by its name there: File:Instrument-icon-<name>.png. */
export const iconUrl = ( name ) => '/index.php?title=Special:Redirect/file/Instrument-icon-' + encodeURIComponent( name ) + '.png';

/** What a player's instrument is filed under, where the wiki files it under another name: a violin is a fiddle here. */
const FILED_AS = { violin: 'fiddle', 'six-whistle': 'tin_whistle' };

/**
 * The wiki's icon for what somebody has in hand: its name ("mandolin", "tin_whistle"), or '' where the wiki keeps
 * none for it.
 *
 * Justin, #connectome, 20 Dec 2026, 05:28Z, of the folded strip: "if we left the collapsed left pane to local
 * emojis, we get electrics guitars, which is a buzzkill for a bluegrass graph." The strip drew an emoji for each
 * of a band, and one emoji, a guitar, for a guitar, a mandolin, a bass and a dobro alike; whose guitar that is,
 * the reader's own computer decides, and on his it is electric. The wiki keeps a picture of each instrument a
 * bluegrass band plays, and the bacon graphs already draw those: so does the strip, and nothing here is left to a
 * font.
 *
 * The first of what they have in hand that the wiki has an icon for, found as the bacon graphs' build finds it
 * (pickipedia's tools/connectome_graph.py, icon_for): the instrument as named; then without how many strings it
 * has ("5-string banjo" is a banjo); then the longest tail of its words ("upright bass" is a bass, "harmony
 * vocals" vocals); then what it is filed as (FILED_AS). A voice, however it is written, is vocals.
 *
 * @param {string|string[]} instruments What they have in hand, as the song's ensemble says it.
 * @param {Set<string>} icons The names the wiki keeps an icon for (wiki/api.js, fetchInstrumentIcons).
 */
export function instrumentIcon( instruments, icons ) {
	const list = Array.isArray( instruments ) ? instruments : ( instruments ? [ instruments ] : [] );
	if ( ! icons || ! icons.size ) {
		return '';
	}
	for ( const said of list ) {
		for ( const one of String( said ).split( /[/,&+]|\band\b/ ) ) {
			const role = one.trim().toLowerCase();
			if ( ! role ) {
				continue;
			}
			const words = role.replace( /^\d+-string\s+/, '' ).split( /[\s-]+/ );
			const tries = [ role.replace( /\s+/g, '_' ), ...words.map( ( _, i ) => words.slice( i ).join( '_' ) ), FILED_AS[ role ] || '',
				isVoice( role ) ? 'vocals' : '' ];
			const found = tries.find( ( name ) => name && icons.has( name ) );
			if ( found ) {
				return found;
			}
		}
	}
	return '';
}

/**
 * Whether what somebody has in hand is their voice.
 *
 * A chart says somebody is singing the way it says everything else: they
 * take it (`solo`), and what they have in hand at that moment
 * (`instrumentChanges`) is their voice. The names are whatever a person
 * typed -- "vocals", "harmony vocals", "throatsinging", "throat singing"
 * and "guitar/ throatsinging" are all on the wiki's charts or in the
 * editor's list -- so each thing in hand is asked, and it is a voice when
 * it ends in vocals or voice, or in singing. Ends in, not contains: a
 * single-row melodeon, a singing saw and a voice flute are instruments
 * (re, #visual-effects, 15 Nov 2026: a looser test read "single" as
 * singing).
 */
export function isVoice( instrument ) {
	return String( instrument || '' ).toLowerCase().split( /[/,&+]|\band\b/ )
		.some( ( one ) => /(?:^|\s)(?:vocals?|voice|vox)$|singing$/.test( one.trim() ) );
}

export function initials( fullName ) {
	return String( fullName ).split( ' ' ).map( ( n ) => n[ 0 ] ).join( '' );
}

const HONORIFIC = /^(?:dr|rev|mr|mrs|ms)\.?$/i;

/**
 * What the folded strip calls each of a band, in the band's order.
 *
 * It said initials, in 9px type, and cut even those: "M.." for Maddie Denton
 * (Justin, #connectome, 7 Dec 2026, 21:46Z: "the musician cards are waaaay to
 * small ... Very awkwardly abbreviated"). A band on a stage goes by first
 * names, so that is what the strip says: Justin, Kyle, Harry, Maddie. Two of
 * a name take the first letter of their last ("Jerry G", "Jerry D"); two that
 * still say the same go by their last names. A name too long for the strip
 * (`most` letters) falls back to initials, which is the one thing left that
 * is abbreviated. The whole name is the card's tooltip, as it was.
 *
 * @param {string[]} names The band, as their cards name them.
 * @param {number} most The most letters the strip has room for: eight, at the strip's width (--rh-mini, styles/app.css).
 * @return {string[]} What to call each, in the same order.
 */
export function stripNames( names, most = 8 ) {
	const words = names.map( ( name ) => {
		const w = String( name ).trim().split( /\s+/ ).filter( Boolean );
		return w.length > 1 && HONORIFIC.test( w[ 0 ] ) ? w.slice( 1 ) : w;
	} );
	const key = ( s ) => s.toLowerCase();
	const twice = ( list, i ) => list.filter( ( x ) => key( x ) === key( list[ i ] ) ).length > 1;
	const firsts = words.map( ( w ) => w[ 0 ] || '' );
	const lettered = words.map( ( w, i ) => ( twice( firsts, i ) && w.length > 1 ? w[ 0 ] + ' ' + w[ w.length - 1 ][ 0 ] : firsts[ i ] ) );
	return names.map( ( name, i ) => {
		const w = words[ i ];
		const said = twice( lettered, i ) && w.length > 1 ? w[ w.length - 1 ] : lettered[ i ];
		return said && [ ...said ].length <= most ? said : initials( name );
	} );
}
