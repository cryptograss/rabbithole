import { describe, it, expect } from 'vitest';

import { PlayClock, browserOf } from '../../src/player/play-report.js';

const A = 'https://ipfs.example/ipfs/QmAaa', B = 'https://ipfs.example/ipfs/QmBbb';

/** A clock on a hand-set time, and what it sent. */
function rig() {
	const sent = [];
	let t = 0;
	const clock = new PlayClock( { send: ( r ) => sent.push( r ), now: () => t, about: () => ( { os: 'iOS' } ) } );
	const at = ( ms ) => {
		t = ms;
		return clock;
	};
	const state = ( over ) => ( { ready: true, status: 'PLAYING', sounding: false, file: A, track: 'QmT', enc: 'ogg', time: 0, ...over } );
	return { sent, clock, at, state };
}

describe( 'a play report', () => {
	it( 'times a press to its song read, the player built, and the first sound, and is sent when the next file comes', () => {
		const { sent, at, state } = rig();
		at( 1000 ).asked();
		at( 1800 ).saw( state( { ready: false, status: 'STOPPED', file: null } ) );
		at( 1900 ).saw( state( { ready: true, status: 'STOPPED', file: null } ) );
		at( 2000 ).saw( state() );
		at( 5600 ).saw( state( { sounding: true } ) );
		at( 9000 ).saw( state( { sounding: true, time: 3.4 } ) );
		expect( sent ).toEqual( [] );
		at( 200000 ).saw( state( { file: B } ) );
		expect( sent ).toHaveLength( 1 );
		expect( sent[ 0 ] ).toMatchObject( { outcome: 'sounded', how: 'asked', file: 'QmAaa', enc: 'ogg', os: 'iOS',
			read: 1000, ready: 900, sound: 4600, stalls: 0, played: 3 } );
		expect( sent[ 0 ].waited ).toBeUndefined();
	} );

	it( 'reads the song from when the player first shows its file, though it plays later', () => {
		const { sent, at, state } = rig();
		at( 0 ).asked();
		at( 700 ).saw( state( { status: 'STOPPED' } ) );
		at( 2500 ).saw( state() );
		at( 4000 ).saw( state( { sounding: true } ) );
		at( 5000 ).hide();
		expect( sent[ 0 ] ).toMatchObject( { read: 700, sound: 4000 } );
	} );

	it( 'counts the waits for more of the file once it has sounded, and how long they lasted', () => {
		const { sent, at, state } = rig();
		at( 0 ).saw( state() );
		at( 500 ).saw( state( { sounding: true } ) );
		at( 10000 ).saw( state() );
		at( 13000 ).saw( state( { sounding: true } ) );
		at( 20000 ).saw( state() );
		at( 21000 ).saw( state( { sounding: true } ) );
		at( 30000 ).hide();
		expect( sent[ 0 ] ).toMatchObject( { outcome: 'sounded', how: 'moved-on', stalls: 2, stalled: 4000, hidden: true } );
		expect( sent[ 0 ].ready ).toBeUndefined();   // the player was built before this play began
	} );

	it( 'reports a play never heard: the page left, the next file, or the player stopped', () => {
		const { sent, at, state } = rig();
		at( 0 ).asked();
		at( 400 ).saw( state() );
		at( 25000 ).hide();
		at( 30000 ).saw( state( { file: B } ) );
		at( 31000 ).saw( state( { file: A } ) );
		at( 32000 ).saw( state( { file: A, status: 'STOPPED' } ) );
		expect( sent.map( ( r ) => [ r.outcome, r.waited ] ) ).toEqual( [ [ 'left', 25000 ], [ 'next', 1000 ], [ 'stopped', 1000 ] ] );
	} );

	it( 'sends a play once: back on the page, the same file is not a new play', () => {
		const { sent, at, state } = rig();
		at( 0 ).saw( state() );
		at( 300 ).saw( state( { sounding: true } ) );
		at( 5000 ).hide();
		at( 9000 ).saw( state( { sounding: true, time: 9 } ) );
		at( 9500 ).hide();
		expect( sent ).toHaveLength( 1 );
	} );

	it( 'says when a song asked for was never read', () => {
		const { sent, at } = rig();
		at( 100 ).asked();
		at( 15100 ).hide();
		expect( sent ).toHaveLength( 1 );
		expect( sent[ 0 ] ).toMatchObject( { outcome: 'unread', waited: 15000 } );
	} );

	it( 'a pause after the sound is not an end, and a stall ends with it', () => {
		const { sent, at, state } = rig();
		at( 0 ).saw( state() );
		at( 300 ).saw( state( { sounding: true } ) );
		at( 1000 ).saw( state() );
		at( 1500 ).saw( state( { status: 'PAUSED' } ) );
		at( 60000 ).saw( state( { sounding: true } ) );
		at( 70000 ).saw( state( { file: B } ) );
		expect( sent[ 0 ] ).toMatchObject( { outcome: 'sounded', stalls: 1, stalled: 500 } );
	} );
} );

describe( 'browserOf', () => {
	it( 'names the family and system, and no more', () => {
		expect( browserOf( 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' ) )
			.toEqual( { browser: 'Safari 18', os: 'iOS' } );
		expect( browserOf( 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' ) )
			.toEqual( { browser: 'Chrome 131', os: 'Android' } );
		expect( browserOf( 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1' ) )
			.toEqual( { browser: 'Chrome 131', os: 'iOS' } );
		expect( browserOf( 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0' ) )
			.toEqual( { browser: 'Firefox 133', os: 'Linux' } );
	} );
} );
