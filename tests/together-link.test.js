/**
 * A shared rabbithole's line to its relay (src/together-link.js): opened again when it falls for good, as EventSource
 * leaves it after a 502 (magent, #connectome, 17 Dec 2026, 02:06Z), and left to the browser when it is only trying.
 */
import { describe, it, expect } from 'vitest';
import { link } from '../src/together-link.js';

class Source {
	static CONNECTING = 0;
	static OPEN = 1;
	static CLOSED = 2;
	static made = [];
	constructor( url ) {
		this.url = url;
		this.readyState = Source.CONNECTING;
		this.closed = false;
		Source.made.push( this );
	}
	close() {
		this.closed = true;
		this.readyState = Source.CLOSED;
	}
	up() {
		this.readyState = Source.OPEN;
		this.onopen && this.onopen();
	}
	refused() {                                   // what a 502 does: closed, and no trying again
		this.readyState = Source.CLOSED;
		this.onerror && this.onerror();
	}
	blip() {                                      // a network error: the browser tries again by itself
		this.readyState = Source.CONNECTING;
		this.onerror && this.onerror();
	}
}

function rig() {
	Source.made = [];
	const alarms = [];
	const clock = {
		setTimeout: ( fn, ms ) => {
			alarms.push( { fn, ms, off: false } );
			return alarms.length;
		},
		clearTimeout: ( id ) => {
			alarms[ id - 1 ].off = true;
		},
	};
	const heard = { win: {}, doc: {} };
	const win = {
		addEventListener: ( k, fn ) => ( heard.win[ k ] = fn ),
		removeEventListener: ( k ) => delete heard.win[ k ],
		document: { hidden: false, addEventListener: ( k, fn ) => ( heard.doc[ k ] = fn ), removeEventListener: ( k ) => delete heard.doc[ k ] },
	};
	const ring = () => {
		const a = alarms.filter( ( x ) => ! x.off && ! x.rang ).pop();
		a.rang = true;
		a.fn();
		return a.ms;
	};
	const pending = () => alarms.filter( ( x ) => ! x.off && ! x.rang ).length;
	return { alarms, clock, win, heard, ring, pending };
}

describe( 'link', () => {
	it( 'opens the line again after a 502, the wait doubling, and a second again once it holds', () => {
		const r = rig();
		const log = [];
		link( '/together/abcdef/events', { onOpen: () => log.push( 'open' ), onDown: () => log.push( 'down' ), onSaying: ( d ) => log.push( d ) },
			{ Source, win: r.win, clock: r.clock } );
		expect( Source.made.length ).toBe( 1 );
		Source.made[ 0 ].up();
		Source.made[ 0 ].onmessage( { data: 'x' } );
		Source.made[ 0 ].refused();
		expect( Source.made[ 0 ].closed ).toBe( true );
		expect( r.ring() ).toBe( 1000 );
		expect( Source.made.length ).toBe( 2 );
		Source.made[ 1 ].refused();
		expect( r.ring() ).toBe( 2000 );
		Source.made[ 2 ].refused();
		expect( r.ring() ).toBe( 4000 );
		Source.made[ 3 ].up();
		Source.made[ 3 ].refused();
		expect( r.ring() ).toBe( 1000 );
		expect( Source.made[ 4 ].url ).toBe( '/together/abcdef/events' );
		expect( log ).toEqual( [ 'open', 'x', 'down', 'down', 'down', 'open', 'down' ] );
	} );

	it( 'waits half a minute at most', () => {
		const r = rig();
		link( '/u', {}, { Source, win: r.win, clock: r.clock } );
		const waits = [];
		for ( let i = 0; i < 8; i++ ) {
			Source.made[ Source.made.length - 1 ].refused();
			waits.push( r.ring() );
		}
		expect( waits ).toEqual( [ 1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000 ] );
	} );

	it( 'leaves a line that is only trying to the browser', () => {
		const r = rig();
		link( '/u', {}, { Source, win: r.win, clock: r.clock } );
		Source.made[ 0 ].up();
		Source.made[ 0 ].blip();
		expect( r.pending() ).toBe( 0 );
		expect( Source.made.length ).toBe( 1 );
		expect( Source.made[ 0 ].closed ).toBe( false );
	} );

	it( 'tries at once when the browser is back online or the page is shown again', () => {
		const r = rig();
		link( '/u', {}, { Source, win: r.win, clock: r.clock } );
		Source.made[ 0 ].refused();
		expect( r.pending() ).toBe( 1 );
		r.heard.win.online();
		expect( r.pending() ).toBe( 0 );
		expect( Source.made.length ).toBe( 2 );
		r.heard.win.online();                       // the line is there: not a second one
		expect( Source.made.length ).toBe( 2 );
		Source.made[ 1 ].refused();
		r.win.document.hidden = true;
		r.heard.doc.visibilitychange();             // hidden: its wait goes on
		expect( Source.made.length ).toBe( 2 );
		r.win.document.hidden = false;
		r.heard.doc.visibilitychange();
		expect( Source.made.length ).toBe( 3 );
		expect( r.pending() ).toBe( 0 );
	} );

	it( 'once closed, opens nothing more and stops listening to the page', () => {
		const r = rig();
		const l = link( '/u', {}, { Source, win: r.win, clock: r.clock } );
		Source.made[ 0 ].refused();
		l.close();
		expect( r.pending() ).toBe( 0 );
		expect( r.heard.win.online ).toBeUndefined();
		expect( r.heard.doc.visibilitychange ).toBeUndefined();
		const r2 = rig();
		const l2 = link( '/u', {}, { Source, win: r2.win, clock: r2.clock } );
		const first = Source.made[ 0 ];
		l2.close();
		expect( first.closed ).toBe( true );
		expect( first.onerror ).toBe( null );
		expect( Source.made.length ).toBe( 1 );
	} );
} );
