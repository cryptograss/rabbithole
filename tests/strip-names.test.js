/**
 * What the folded strip calls each of a band (instruments.js, stripNames).
 *
 * Justin, #connectome, 7 Dec 2026, 21:46Z: "the musician cards are waaaay to
 * small ... Very awkwardly abbreviated." They were initials. A band goes by
 * first names; these are the cases where a first name alone would not do.
 */
import { describe, it, expect } from 'vitest';
import { stripNames } from '../src/instruments.js';

describe( 'what the folded strip calls each of a band', () => {
	it( 'is their first names, in the band\'s order', () => {
		expect( stripNames( [ 'Justin Holmes', 'Kyle Tuttle', 'Harry Clark', 'Maddie Denton', 'Skyler Golden', 'Jake Stargel' ] ) )
			.toEqual( [ 'Justin', 'Kyle', 'Harry', 'Maddie', 'Skyler', 'Jake' ] );
	} );
	it( 'tells two of a first name apart by the first letter of the last', () => {
		expect( stripNames( [ 'Jerry Garcia', 'Jerry Douglas', 'David Grisman' ] ) ).toEqual( [ 'Jerry G', 'Jerry D', 'David' ] );
		// whatever the case they were typed in
		expect( stripNames( [ 'jerry Garcia', 'Jerry Douglas' ] ) ).toEqual( [ 'jerry G', 'Jerry D' ] );
	} );
	it( 'tells two that still say the same apart by their last names', () => {
		expect( stripNames( [ 'John Hartford', 'John Herald', 'Vassar Clements' ] ) ).toEqual( [ 'Hartford', 'Herald', 'Vassar' ] );
	} );
	it( 'falls back to initials only where the name is too long for the strip', () => {
		expect( stripNames( [ 'Christopher Henry', 'Maddie Denton' ] ) ).toEqual( [ 'CH', 'Maddie' ] );
		expect( stripNames( [ 'Dominick Leslie' ] ) ).toEqual( [ 'Dominick' ] );
		expect( stripNames( [ 'Dominick Leslie' ], 5 ) ).toEqual( [ 'DL' ] );
	} );
	it( 'reads past a title, and a middle name or a nickname', () => {
		expect( stripNames( [ 'Dr. Ralph Stanley', 'David "Dawg" Grisman', 'Justin Myles Holmes' ] ) ).toEqual( [ 'Ralph', 'David', 'Justin' ] );
	} );
	it( 'says a one-word name as it is, and nothing for nobody', () => {
		expect( stripNames( [ 'Fibonacc', 'Dr' ] ) ).toEqual( [ 'Fibonacc', 'Dr' ] );
		// and too long a one by its one initial
		expect( stripNames( [ 'Fibonacci' ] ) ).toEqual( [ 'F' ] );
		expect( stripNames( [] ) ).toEqual( [] );
	} );
} );
