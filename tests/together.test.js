/**
 * A shared rabbithole's rules (src/together.js; Justin, #connectome, 17 Dec 2026, 01:23Z: "Share this rabbithole ...
 * the procession of songs will stay consistent, and any change that any of them makes (chase to here, etc) will
 * reflect on everyone else's").
 */
import { describe, it, expect } from 'vitest';
import { BEHIND, nameOf, roomOk, newer, saying, gist, standsAt, toStand, walkOut } from '../src/together.js';

const song = ( cid, title ) => ( { _trackCid: cid, title } );

describe( 'newer', () => {
	it( 'is the higher seq, a tie to the higher by, as the relay decides', () => {
		expect( newer( { seq: 3, by: 'a' }, { seq: 2, by: 'z' } ) ).toBe( true );
		expect( newer( { seq: 2, by: 'b' }, { seq: 2, by: 'a' } ) ).toBe( true );
		expect( newer( { seq: 2, by: 'a' }, { seq: 2, by: 'b' } ) ).toBe( false );
		expect( newer( { seq: 1, by: 'a' }, null ) ).toBe( true );
	} );
} );

describe( 'saying', () => {
	const marks = new Map( [ [ 'Qb', { name: 'Harry Clark', instrument: 'mandolin', why: 'chase' } ], [ 'Qq', { name: 'Kyle Tuttle', why: 'quest' } ],
		[ 'Qs', { step: 3 } ], [ 'Qr', { why: 'record' } ] ] );
	const base = { seq: 4, by: 'me', cid: 'Qa', song: 'August', t: 61.26, playing: true, when: 1000,
		upNext: [ song( 'Qb', 'Silver 44' ), song( 'Qq', 'Victory' ), song( 'Qs', 'Masks' ), song( 'Qr', 'Proximity' ) ], markOf: ( c ) => marks.get( c ) || null };

	it( 'says the song on now, how far in, and the queue with why each comes', () => {
		const s = saying( { ...base, host: true } );
		expect( s.now ).toEqual( { cid: 'Qa', song: 'August', t: 61.3, playing: true, when: 1000, mark: null } );
		expect( s.queue.map( ( q ) => [ q.cid, q.mark && q.mark.why ] ) ).toEqual( [ [ 'Qb', 'chase' ], [ 'Qq', 'quest' ], [ 'Qr', 'record' ] ] );
	} );

	it( "leaves the rabbit's own picks to the host, and a step of a listener's own walk to them", () => {
		expect( saying( base ).queue.map( ( q ) => q.cid ) ).toEqual( [ 'Qb', 'Qr' ] );
	} );

	it( 'says nothing of a rabbithole with nothing on', () => {
		expect( saying( { ...base, cid: null } ).now ).toBe( null );
	} );
} );

describe( 'gist', () => {
	it( 'is the same for two sayings that agree on the song, playing, and the queue, whoever said them and how far in', () => {
		const a = { seq: 1, by: 'a', now: { cid: 'Qa', t: 3, playing: true }, queue: [ { cid: 'Qb' } ] };
		expect( gist( a ) ).toBe( gist( { ...a, seq: 9, by: 'z', now: { ...a.now, t: 90 } } ) );
		expect( gist( a ) ).not.toBe( gist( { ...a, queue: [] } ) );
		expect( gist( a ) ).not.toBe( gist( { ...a, now: { ...a.now, playing: false } } ) );
	} );
} );

describe( 'toStand', () => {
	const said = { seq: 5, by: 'b', now: { cid: 'Qa', t: 30, playing: true, when: 10000, mark: { why: 'chase' } }, queue: [ { cid: 'Qb', mark: null } ] };

	it( 'puts on the song said, as far in as it is by now', () => {
		const plan = toStand( { cid: 'Qz', t: 5, playing: true, queue: [] }, said, 20000 );
		expect( plan.play ).toBe( 'Qa' );
		expect( plan.seek ).toBe( 40 );
		expect( plan.queue ).toEqual( [ { cid: 'Qb', mark: null } ] );
	} );

	it( 'leaves the same song alone within a few seconds, and seeks past them', () => {
		expect( toStand( { cid: 'Qa', t: 41, playing: true, queue: [ 'Qb' ] }, said, 20000 ) ).toEqual( { play: null, seek: null, playing: null, queue: null } );
		expect( toStand( { cid: 'Qa', t: 10, playing: true, queue: [ 'Qb' ] }, said, 20000 ).seek ).toBe( 40 );
	} );

	it( 'pauses or plays as said, and a paused saying stands where it was', () => {
		const paused = { ...said, now: { ...said.now, playing: false } };
		expect( standsAt( paused, 99999 ) ).toBe( 30 );
		expect( toStand( { cid: 'Qa', t: 30, playing: true, queue: [ 'Qb' ] }, paused, 20000 ).playing ).toBe( false );
	} );

	it( 'keeps a queue that begins as said, and fixes one that does not', () => {
		expect( toStand( { cid: 'Qa', t: 40, playing: true, queue: [ 'Qb', 'Qmine' ] }, said, 20000 ).queue ).toBe( null );
		expect( toStand( { cid: 'Qa', t: 40, playing: true, queue: [ 'Qmine', 'Qb' ] }, said, 20000 ).queue ).toEqual( [ { cid: 'Qb', mark: null } ] );
	} );
} );

describe( 'names', () => {
	it( 'makes room names the relay takes', () => {
		expect( roomOk( nameOf( 10 ) ) ).toBe( true );
		expect( roomOk( 'NO' ) ).toBe( false );
		expect( roomOk( '../x' ) ).toBe( false );
	} );
} );

// Justin, #connectome, 30 Dec 2026, 02:56Z: "Why only see what's next? Isn't the whole point to share the rabbithole?"
describe( 'the way a rabbithole came, as it is said', () => {
	const hops = ( n ) => Array.from( { length: n }, ( _, i ) => ( { cid: 'Qm' + i, song: 'S' + i, via: i ? { name: 'Sky', instrument: 'bass' } : null, why: i ? 'chase' : null, at: 5 } ) );
	it( 'is its songs, who was followed to each and why, where it stands, and who is chased', () => {
		expect( walkOut( { hops: hops( 2 ), at: 0, chasing: 'Sky', mode: 'chase' } ) ).toEqual( { hops: [ { cid: 'Qm0', song: 'S0', mark: null }, { cid: 'Qm1', song: 'S1', mark: { name: 'Sky', instrument: 'bass', why: 'chase' } } ],
			at: 0, chasing: 'Sky', mode: 'chase' } );
		expect( walkOut( {} ) ).toBeNull();
		expect( saying( { seq: 1, by: 'x', walk: walkOut( { hops: hops( 1 ) } ) } ).walk.at ).toBe( 0 );
	} );
	it( 'is the last of a long one, with where it stands always in it', () => {
		const long = walkOut( { hops: hops( BEHIND + 50 ), at: BEHIND + 49 } ), back = walkOut( { hops: hops( BEHIND + 50 ), at: 3 } );
		expect( [ long.hops.length, long.hops[ long.at ].cid ] ).toEqual( [ BEHIND, 'Qm' + ( BEHIND + 49 ) ] );
		expect( [ back.hops.length, back.hops[ back.at ].cid ] ).toEqual( [ BEHIND, 'Qm3' ] );
	} );
} );
