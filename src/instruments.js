/** An emoji for an instrument list's first entry, a person's initials, and what the folded strip calls each of a band. */

const ICONS = {
	guitar: '🎸',
	mandolin: '🎸',
	banjo: '🪕',
	'5-string banjo': '🪕',
	fiddle: '🎻',
	violin: '🎻',
	bass: '🎸',
	dobro: '🎸',
	cello: '🎻',
	'tin whistle': '🎵',
	vocals: '🎤',
	throatsinging: '🎤',
};

export function instrumentIcon( instruments ) {
	const list = Array.isArray( instruments ) ? instruments : ( instruments ? [ instruments ] : [] );
	if ( ! list.length ) {
		return '🎵';
	}
	const inst = String( list[ 0 ] ).toLowerCase();
	for ( const [ key, icon ] of Object.entries( ICONS ) ) {
		if ( inst.includes( key ) ) {
			return icon;
		}
	}
	return '🎵';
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
