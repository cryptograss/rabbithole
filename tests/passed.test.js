import { describe, it, expect } from 'vitest';
import { passedSays } from '../src/passed.js';

describe( 'passedSays: what a chase passed over for its record, said', () => {
	it( 'names the songs and both records', () => {
		expect( passedSays( [
			{ song: 'Song:August', record: [ 'Justin Holmes - Vowel Sounds' ], credited: [ 'Vowel Sounds' ] },
			{ song: 'Song:Cicada Song', record: [ 'Justin Holmes - Vowel Sounds' ], credited: [ 'Vowel Sounds' ] },
		] ) ).toBe( 'Passed over August, Cicada Song: the recording is on Justin Holmes - Vowel Sounds, but the credit is on Vowel Sounds.' );
	} );
	it( 'names three songs and counts the rest', () => {
		const p = [ 'A', 'B', 'C', 'D', 'E' ].map( ( song ) => ( { song, record: [ 'R' ], credited: [ 'C' ] } ) );
		expect( passedSays( p ) ).toBe( 'Passed over A, B, C and 2 more: the recording is on R, but the credit is on C.' );
	} );
	it( 'says nothing when nothing was passed over', () => {
		expect( passedSays( [] ) ).toBe( '' );
		expect( passedSays( undefined ) ).toBe( '' );
	} );
} );
