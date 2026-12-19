/*
 * What a chase passed over, as a person reads it (components/RabbitMoved.vue). Pure.
 */

/** A song as a person says it: its page's title without the namespace. */
const songName = ( song ) => String( song || '' ).replace( /^Song:/, '' );

/**
 * The songs of the picker who ran out that were passed over for their record (stores/picker.js, passedOver),
 * said so a dry rabbithole is never a mystery (blu, #connectome, 19 Dec 2026: a silent skip of Vowel Sounds' ten
 * cost Justin a night of listening before anyone knew). One sentence per mismatch, three songs named in each.
 */
export function passedSays( passed ) {
	const by = new Map();
	for ( const p of passed || [] ) {
		const key = p.record.join( ' / ' ) + '\n' + p.credited.join( ' / ' );
		by.set( key, [ ...( by.get( key ) || [] ), songName( p.song ) ] );
	}
	return [ ...by ].map( ( [ key, songs ] ) => {
		const [ record, credited ] = key.split( '\n' );
		const named = songs.length > 3 ? `${ songs.slice( 0, 3 ).join( ', ' ) } and ${ songs.length - 3 } more` : songs.join( ', ' );
		return `Passed over ${ named }: the recording is on ${ record }, but the credit is on ${ credited }.`;
	} ).join( ' ' );
}
