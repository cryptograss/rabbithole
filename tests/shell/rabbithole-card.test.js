/*
 * The card a shared Rabbithole link shows (Justin, #connectome, 16 Dec 2026,
 * 03:51Z: "the social card here oughta say the name of the vid and have an
 * image preview"). public/rabbithole.html is a Caddy template, served for
 * /rabbithole/ to a link-preview reader: it asks the wiki which release the
 * address names and writes its name and picture over index.html's title and
 * description. Caddy is not run here (the template was run on Caddy 2.11.7,
 * the server's, against the live wiki before it was merged); what is held
 * here is what would break it without a word: the lines it swaps, the CID
 * shapes it shares with the app, what it asks, and that it escapes.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = ( rel ) => fileURLToPath( new URL( '../../' + rel, import.meta.url ) );
const index = readFileSync( at( 'index.html' ), 'utf8' );
const template = readFileSync( at( 'public/rabbithole.html' ), 'utf8' );
const cid = readFileSync( at( 'src/cid.js' ), 'utf8' );

describe( 'a shared Rabbithole link\'s social card', () => {
	it( 'swaps the app\'s title and its description, each found once in index.html as written', () => {
		const last = template.slice( template.lastIndexOf( 'readFile "index.html" | replace' ) );
		const found = [ ...last.matchAll( /replace (?:"((?:[^"\\]|\\.)*)"|`([^`]*)`) \$/g ) ].map( ( m ) => m[ 1 ] ?? m[ 2 ] );
		expect( found ).toEqual( [ '<title>Rabbithole</title>', '<meta name="description" content="Discover music by connections, not algorithms.">' ] );
		for ( const text of found ) {
			expect( index.split( text ).length - 1, text ).toBe( 1 );
		}
	} );

	it( 'knows a CID, whole or begun, by the shapes the app writes and reads (src/cid.js)', () => {
		const shape = cid.match( /CID_SHAPE = \/\^(.+)\$\// )[ 1 ];
		const start = cid.match( /CID_START = \/\^(.+)\$\// )[ 1 ];
		expect( template ).toContain( `regexMatch "^${ shape }$" $said` );
		expect( template ).toContain( `regexMatch "^${ start }$" $said` );
	} );

	it( 'asks only the wiki\'s api.php, and only with what has passed for a CID or an article\'s title', () => {
		const asks = [ ...template.matchAll( /httpInclude \(printf "([^"]+)" ([^)]+)\)/g ) ].map( ( m ) => [ m[ 1 ].split( '?' )[ 0 ], m[ 2 ].trim() ] );
		expect( asks.map( ( a ) => a[ 0 ] ) ).toEqual( [ '/api.php', '/api.php', '/api.php', '/api.php' ] );
		expect( asks.map( ( a ) => a[ 1 ] ) ).toEqual( [ '$said', '$cid', '$record', '(urlquery $article' ] );
		expect( template.match( /httpInclude \(/g ) ).toHaveLength( 4 );
	} );

	// Justin, #connectome, 29 Dec 2026, 04:37Z: "wanting to send a track to a friend that you heard a few tracks ago"
	it( 'names a tape\'s song by the maps bacon.html reads, in its words', () => {
		const bacon = readFileSync( at( 'public/bacon.html' ), 'utf8' );
		const maps = ( t ) => [ ...new Set( [ ...t.matchAll( /httpInclude "([^"]+)"/g ) ].map( ( m ) => m[ 1 ] ) ) ].sort();
		expect( maps( template ) ).toEqual( [ '/assets/connectome/card-songs.json', '/assets/connectome/card-titles.json' ] );
		expect( maps( bacon ) ).toEqual( maps( template ) );
		// a file nobody named is told by the same two shapes in both
		for ( const shape of [ '"^[0-9]+[ ._-]+"', '"^\\\\S*[0-9]\\\\S*$"' ] ) {
			expect( template.split( shape ).length - 1, shape ).toBe( 1 );
			expect( bacon.split( shape ).length - 1, shape ).toBe( 1 );
		}
	} );

	it( 'names a picture that is there where the release has none', () => {
		const png = readFileSync( at( 'public/icons/icon-512.png' ) );
		expect( png.subarray( 1, 4 ).toString( 'latin1' ) ).toBe( 'PNG' );
		expect( template ).toContain( '"%s/rabbithole/icons/icon-512.png"' );
	} );

	it( 'escapes every word it writes into the head', () => {
		const [ , format, args ] = template.slice( template.indexOf( '$head := printf' ), template.indexOf( '$desc := printf' ) ).split( '`' );
		// As many words as the head has places for, every one through html.
		expect( args.match( /\(html \$\w+\)/g ) ).toHaveLength( format.split( '%s' ).length - 1 );
		expect( args.replace( /\(html \$\w+\)/g, '' ).trim() ).toBe( '-}}\n\t{{-' );
		expect( template ).toContain( '$desc := printf `<meta name="description" content="%s">` (html $say)' );
	} );

	it( 'serves index.html as it is when the address names no release it can find', () => {
		expect( template.trimEnd().endsWith( '{{- else -}}\n\t{{- readFile "index.html" -}}\n{{- end -}}' ) ).toBe( true );
	} );
} );
