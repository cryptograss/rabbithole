/**
 * The line about who is listening (src/here-line.js): said while a song plays, asked while the page is looked at,
 * silent otherwise, and quieter the longer the relay is away.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { hereLine } from '../src/here-line.js';

let win, clock, sent, heard, lost, mine, answers, beacons, lines;

function target( more ) {
	const on = {};
	return { ...more, addEventListener: ( k, f ) => ( on[ k ] = f ), removeEventListener: ( k ) => delete on[ k ], fire: ( k, e = {} ) => on[ k ] && on[ k ]( e ), on };
}
const settle = async () => {
	for ( let i = 0; i < 12; i++ ) {
		await Promise.resolve();
	}
};
const open = () => hereLine( '/together/here', { by: 'listener1', saying: () => mine, onHeard: ( a ) => heard.push( a ), onLost: () => lost.push( 1 ) },
	{ win, clock, ask: async ( url, how ) => {
		sent.push( how.body ? JSON.parse( how.body ) : 'asked' );
		const answer = answers.length > 1 ? answers.shift() : answers[ 0 ];
		return answer === 200 ? { ok: true, status: 200, json: async () => ( { listening: 3, now: [] } ) } : { ok: false, status: answer };
	}, hold: ( url, on ) => {
		const line = { url, on, close: () => lines.splice( lines.indexOf( line ), 1 ) };
		lines.push( line );
		return line;
	} } );
/** The clock's alarm goes off. */
async function ring() {
	const { f } = clock.at;
	clock.at = null;
	f();
	await settle();
}
const song = ( cid ) => ( { by: 'listener1', cid, song: cid } );

beforeEach( () => {
	sent = [];
	heard = [];
	lost = [];
	beacons = [];
	lines = [];
	mine = null;
	answers = [ 200 ];
	win = target( { document: target( { hidden: false } ), navigator: { sendBeacon: ( url, body ) => beacons.push( JSON.parse( body ) ) } } );
	clock = { at: null, setTimeout: ( f, ms ) => ( clock.at = { f, ms } ), clearTimeout: () => ( clock.at = null ) };
} );

describe( 'the line about who is listening', () => {
	it( 'says a song while it plays, on a beat, and that it has stopped, once', async () => {
		mine = song( 'QmA' );
		const line = open();
		await settle();
		expect( clock.at.ms ).toBe( 25000 );
		await ring();
		mine = song( 'QmB' );
		line.tell();
		await settle();
		mine = null;
		line.tell();
		await settle();
		await ring();
		expect( sent ).toEqual( [ song( 'QmA' ), song( 'QmA' ), song( 'QmB' ), { by: 'listener1', cid: null }, 'asked' ] );
		expect( heard ).toHaveLength( 5 );
		expect( clock.at.ms ).toBe( 45000 );
	} );

	// Justin, #connectome, 30 Dec 2026, 02:56Z: "Why paused digs not listed? Why don't we just list them as paused?"
	it( 'goes on saying a song that is paused, and seldom while the page is out of sight', async () => {
		mine = { ...song( 'QmA' ), paused: true };
		open();
		await settle();
		expect( clock.at.ms ).toBe( 45000 );
		win.document.hidden = true;
		await ring();
		expect( clock.at.ms ).toBe( 60000 );
		await ring();
		expect( sent ).toEqual( [ mine, mine, mine ] );
		win.fire( 'pagehide' );
		expect( beacons ).toEqual( [ { by: 'listener1', cid: null } ] );
	} );

	// Justin, #connectome, 30 Dec 2026, 16:19Z: "I closed the tab like 10 minutes ago and it's still showing."
	it( 'hands on what comes down the stream, but a word to look, which it looks at', async () => {
		const said = [];
		mine = song( 'QmA' );
		hereLine( '/together/here', { by: 'listener1', saying: () => mine, onHeard: () => {}, onSaid: ( data ) => said.push( data ) },
			{ win, clock, ask: async () => ( sent.push( 1 ), { ok: true, json: async () => ( {} ) } ), hold: ( url, on ) => ( lines.push( { on } ), lines[ 0 ] ) } );
		await settle();
		lines[ 0 ].on.onSaying( '{"said":{"id":"m1"}}' );
		await settle();
		expect( [ said.length, sent.length ] ).toEqual( [ 1, 1 ] );
		lines[ 0 ].on.onSaying( '{"look":true}' );
		await settle();
		expect( [ said.length, sent.length ] ).toEqual( [ 1, 2 ] );
	} );

	it( 'holds a stream open from the first song said, to fall with the page, and lets go of it when there is nothing more to say', async () => {
		const line = open();
		await settle();
		expect( lines ).toEqual( [] );                                       // only looking: nobody to be counted out
		mine = song( 'QmA' );
		line.tell();
		await settle();
		mine = { ...mine, paused: true };
		line.tell();
		await settle();
		expect( lines.map( ( l ) => l.url ) ).toEqual( [ '/together/here/listener1/events' ] );
		const { on } = lines[ 0 ], told = sent.length;
		on.onOpen();
		await settle();
		expect( sent ).toHaveLength( told );
		on.onDown();
		on.onOpen();                                                         // the relay started again, and has forgotten everybody
		await settle();
		expect( sent.slice( told ) ).toEqual( [ mine ] );
		mine = null;
		line.tell();
		await settle();
		expect( lines ).toEqual( [] );
	} );

	it( 'says nothing more once the page is left, whatever the player does as it goes, until it is come back to', async () => {
		mine = song( 'QmA' );
		const line = open();
		await settle();
		win.fire( 'pagehide' );
		mine = { ...mine, paused: true };
		line.tell();
		await settle();
		expect( [ sent.length, beacons.length, lines.length ] ).toEqual( [ 1, 1, 0 ] );
		win.fire( 'pageshow', { persisted: true } );
		await settle();
		expect( [ sent.length, lines.length ] ).toEqual( [ 2, 1 ] );
	} );

	it( 'goes on saying it while the page is out of sight, and asks nothing there while nothing plays, until it is looked at', async () => {
		win.document.hidden = true;
		const line = open();
		await settle();
		expect( [ sent, clock.at ] ).toEqual( [ [], null ] );
		mine = song( 'QmA' );
		line.tell();
		await settle();
		await ring();
		expect( sent ).toHaveLength( 2 );
		mine = null;
		line.tell();
		await settle();
		await ring();
		expect( [ sent.length, clock.at ] ).toEqual( [ 3, null ] );
		win.document.hidden = false;
		win.document.fire( 'visibilitychange' );
		await settle();
		expect( sent[ 3 ] ).toBe( 'asked' );
	} );

	it( 'asks once at a time, and once more where something changed meanwhile', async () => {
		mine = song( 'QmA' );
		const line = open();
		mine = song( 'QmB' );
		line.tell();
		mine = song( 'QmC' );
		line.tell();
		await settle();
		expect( sent ).toEqual( [ song( 'QmA' ), song( 'QmC' ) ] );
	} );

	it( 'asks a relay that is away less and less, takes the count down at the second miss, and is back when it answers', async () => {
		answers = [ 502 ];
		mine = song( 'QmA' );
		open();
		await settle();
		const waits = [ clock.at.ms ];
		expect( lost ).toHaveLength( 0 );
		for ( let i = 0; i < 6; i++ ) {
			await ring();
			waits.push( clock.at.ms );
		}
		expect( waits ).toEqual( [ 25000, 50000, 100000, 200000, 300000, 300000, 300000 ] );
		expect( lost ).toHaveLength( 1 );
		answers = [ 200 ];
		await ring();
		expect( [ heard.length, clock.at.ms ] ).toEqual( [ 1, 25000 ] );
	} );

	it( 'says a listener has gone as the page goes, where it had said they were here; and says them again if it comes back', async () => {
		mine = song( 'QmA' );
		const line = open();
		await settle();
		win.fire( 'pagehide' );
		win.fire( 'pagehide' );
		expect( beacons ).toEqual( [ { by: 'listener1', cid: null } ] );
		win.fire( 'pageshow', { persisted: true } );
		await settle();
		expect( sent ).toEqual( [ song( 'QmA' ), song( 'QmA' ) ] );
		line.close();
		expect( [ beacons.length, clock.at, Object.keys( win.on ) ] ).toEqual( [ 2, null, [] ] );
		expect( beacons[ 1 ] ).toEqual( { by: 'listener1', cid: null, left: true } );   // for good: not a page that may be back
	} );
} );
