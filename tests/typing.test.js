/**
 * A key typed into a field in the pane is the field's (src/typing.js).
 *
 * Justin, #rabbithole, 15 Dec 2026, 22:29Z: "if I type "l" into the search
 * box, the upload dialogue pops up." L is Webamp's key for opening a file.
 * Webamp lets a key go by when its target is a field, but it listens on the
 * document, where the target of a key typed inside the pane's shadow root
 * is the root's host.
 */
// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { isField, keepTypingIn, KEY_EVENTS } from '../src/typing.js';

/*
 * A listener on the document, as Webamp's is. In a browser it cannot tell a key typed in the pane's field
 * from any other: the target it is shown is the pane's host (seen in Chromium, 15 Dec 2026: "l" in the
 * deliveries' search opened Webamp's file chooser). This test's DOM shows it the field itself, which no
 * browser does, so the listener here asks nothing: whatever reaches the document, Webamp may take.
 */
let taken;
const webamp = ( e ) => taken.push( e.type + ':' + e.key );

let host;
let shadow;
let field;
let words;

const type = ( el, key ) => KEY_EVENTS.forEach( ( kind ) => el.dispatchEvent( new KeyboardEvent( kind, { key, bubbles: true, composed: true } ) ) );

beforeEach( () => {
	taken = [];
	host = document.createElement( 'div' );
	document.body.append( host );
	shadow = host.attachShadow( { mode: 'open' } );
	shadow.innerHTML = '<div class="dk"><input class="dk-search" type="search"><p class="words" tabindex="0">a page</p></div>';
	field = shadow.querySelector( 'input' );
	words = shadow.querySelector( '.words' );
	KEY_EVENTS.forEach( ( kind ) => document.addEventListener( kind, webamp ) );
} );

afterEach( () => {
	KEY_EVENTS.forEach( ( kind ) => document.removeEventListener( kind, webamp ) );
	host.remove();
} );

describe( 'a key typed into a field in the pane', () => {
	it( 'reached the document, left alone', () => {
		type( field, 'l' );
		expect( taken ).toEqual( [ 'keydown:l', 'keypress:l', 'keyup:l' ] );
	} );

	it( 'is the field\'s alone once the pane keeps it', () => {
		keepTypingIn( shadow );
		type( field, 'l' );
		expect( taken ).toEqual( [] );
	} );

	it( 'is still heard by the field and by what is around it in the pane', () => {
		keepTypingIn( shadow );
		const heard = [];
		field.addEventListener( 'keydown', ( e ) => heard.push( 'field:' + e.key ) );
		shadow.querySelector( '.dk' ).addEventListener( 'keydown', ( e ) => heard.push( 'around:' + e.key ) );
		type( field, 'Enter' );
		expect( heard ).toEqual( [ 'field:Enter', 'around:Enter' ] );
	} );

	it( 'leaves the keys that are typed into nothing: the player\'s keys work with the pane in hand', () => {
		keepTypingIn( shadow );
		type( words, 'x' );
		expect( taken ).toEqual( [ 'keydown:x', 'keypress:x', 'keyup:x' ] );
	} );

	it( 'can be taken back', () => {
		keepTypingIn( shadow )();
		type( field, 'l' );
		expect( taken ).toHaveLength( 3 );
	} );
} );

describe( 'where typing goes', () => {
	it( 'is a field, a box of text, a list, or a page being edited; and nothing else', () => {
		const made = ( tag ) => document.createElement( tag );
		expect( [ 'input', 'textarea', 'select' ].map( ( tag ) => isField( made( tag ) ) ) ).toEqual( [ true, true, true ] );
		expect( isField( { tagName: 'DIV', isContentEditable: true } ) ).toBe( true );
		expect( [ 'div', 'button', 'a', 'video' ].map( ( tag ) => isField( made( tag ) ) ) ).toEqual( [ false, false, false, false ] );
		expect( isField( null ) ).toBe( false );
		expect( isField( shadow ) ).toBe( false );
	} );
} );
