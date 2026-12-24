/*
 * The card a shared bacon graph's link shows (Justin, #connectome, 20 Nov
 * 2026). public/bacon.html is a Caddy template: served for /bacon, it reads
 * the built index.html and writes a head for the address over the app's own
 * title and description, which it finds by their exact text. Caddy is not
 * run here (the template was run on Caddy 2.11.7, the server's, before it was
 * merged); what is held here is what would break it without a word: the two
 * lines it looks for, and the pictures it names.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = ( rel ) => fileURLToPath( new URL( '../../' + rel, import.meta.url ) );
const index = readFileSync( at( 'index.html' ), 'utf8' );
const template = readFileSync( at( 'public/bacon.html' ), 'utf8' );

/** Every string the template swaps out of index.html: the second argument of each `replace`. */
function swapped() {
	const last = template.slice( template.lastIndexOf( 'readFile "index.html"' ) );
	return [ ...last.matchAll( /replace (?:"((?:[^"\\]|\\.)*)"|`([^`]*)`) \$/g ) ].map( ( m ) => m[ 1 ] !== undefined ? m[ 1 ] : m[ 2 ] );
}

describe( 'the bacon graph\'s social card', () => {
	it( 'swaps the app\'s title and its description, each found once in index.html as written', () => {
		const found = swapped();
		expect( found ).toHaveLength( 2 );
		expect( found[ 0 ] ).toBe( '<title>Rabbithole</title>' );
		for ( const text of found ) {
			expect( index.split( text ).length - 1, text ).toBe( 1 );
		}
	} );

	it( 'names pictures that are there, 1200 by 630 as it says', () => {
		const named = [ ...template.matchAll( /\$pic :?= "([a-z-]+)"/g ) ].map( ( m ) => m[ 1 ] );
		expect( [ ...new Set( named ) ].sort() ).toEqual( [ 'oracle', 'six-degrees' ] );
		for ( const name of new Set( named ) ) {
			const png = readFileSync( at( `public/cards/${ name }.png` ) );
			expect( png.subarray( 1, 4 ).toString( 'latin1' ) ).toBe( 'PNG' );
			expect( [ png.readUInt32BE( 16 ), png.readUInt32BE( 20 ) ] ).toEqual( [ 1200, 630 ] );
		}
	} );

	it( 'names one piece from the map pickipedia deploys, by its key, and nothing else', () => {
		// pickipedia: tools/card_titles.mjs writes this file beside graph.json, every music key ->
		// [ kind, the name the graph's page gives it, that name alone ]. Both sides have to say the same path.
		const reads = [ ...template.matchAll( /httpInclude "([^"]+)"/g ) ].map( ( m ) => m[ 1 ] );
		expect( reads ).toEqual( [ '/assets/connectome/card-titles.json', '/assets/connectome/card-titles.json', '/assets/connectome/card-songs.json', '/assets/connectome/card-titles.json' ] );
		expect( template ).toContain( '{{- $m := $q.Get "m" | trunc 120 -}}' );
		// Asked for only where the address names a piece: every other card is written from the address alone.
		const calls = [ ...template.matchAll( /httpInclude "/g ) ].map( ( m ) => template.slice( m.index - 200, m.index ) );
		expect( calls[ 0 ] ).toContain( '{{- else if and $m $m2 ' );
		expect( calls[ 1 ] ).toContain( '{{- else if $m -}}' );
	} );

	it( 'asks how baconated any two ends are: pickers, two pieces, or those of a more complex relationship', () => {
		// Justin, #connectome, 24 Dec 2026, 18:17Z and 18:30Z.
		expect( template ).toContain( '$say = printf "How baconated are %s and %s?" ( initial $ends | join ", " ) ( last $ends )' );
		expect( template ).toContain( '{{- $ends = list $a $b -}}' );
		expect( template ).toContain( '{{- $ends = list $n $n2 -}}' );
		expect( template ).toContain( '{{- $ends = uniq $ends -}}' );
		// Before ?s= and ?m= alone, which two tracks and two records have as well.
		expect( template.indexOf( '{{- else if gt ( len $ends ) 1 -}}' ) ).toBeLessThan( template.indexOf( '{{- else if $s -}}' ) );
	} );

	it( 'reads that map as card_titles.mjs writes it: kind, name, and the name alone', () => {
		const branch = template.slice( template.indexOf( '{{- else if $m -}}' ), template.indexOf( '{{- else if and (hasPrefix "/bacon/"' ) );
		expect( branch ).toContain( '$title = printf "Bluegrass Bacon: %s" ( index $it 1 )' );
		expect( [ ...branch.matchAll( /eq \( index \$it 0 \) "(\w+)"/g ) ].map( ( m ) => m[ 1 ] ) ).toEqual( [ 'show', 'track' ] );
		// Three ways of saying it, one per kind, each round the piece's own name: a record is the last of them.
		expect( branch.match( /\$say = printf "[^"]+" \( index \$it 2 \)/g ) ).toHaveLength( 3 );
	} );

	it( 'gives whatever is shared the picture the map names, of one shape only, and the rest the Oracle\'s', () => {
		// pickipedia: tools/card_picture.py draws a card to cards/<md5>.png; card_titles.mjs names it fourth.
		const shape = 'regexMatch "^cards/[0-9a-f]{32}\\\\.png$" ( index $it 3 )';
		const branch = template.slice( template.indexOf( '{{- else if $m -}}' ), template.indexOf( '{{- else if and (hasPrefix "/bacon/"' ) );
		expect( branch ).toContain( shape );
		// Before the show's own branch, so that a record has its picture too.
		expect( branch.indexOf( shape ) ).toBeLessThan( branch.indexOf( 'eq ( index $it 0 ) "show"' ) );
		expect( template.split( shape ) ).toHaveLength( 3 );
		expect( template.split( '{{- $own = index $it 3 -}}' ) ).toHaveLength( 3 );
		expect( template ).toContain( '{{- $own := "" -}}' );
		expect( template ).toContain( '{{- $img = printf "%s/assets/connectome/%s" $site $own -}}' );
	} );

	it( 'looks a picker, a song and a page up by the key pickipedia files each under, and asks for no other', () => {
		// pickipedia: tools/connectome_card.py, to_picture.
		const keys = [ ...template.matchAll( /\$key = printf "(\w+:)%s" (\$\w+)/g ) ].map( ( m ) => [ m[ 1 ], m[ 2 ] ] );
		expect( keys ).toEqual( [ [ 'p:', '$who' ], [ 's:', '$s' ], [ 'page:', '$pg' ] ] );
		const after = template.slice( template.indexOf( '{{- if $key -}}' ) );
		expect( after ).toContain( '{{- $it := index ( httpInclude "/assets/connectome/card-titles.json" | fromJson ) $key -}}' );
	} );

	it( 'says the song a link plays only where its tape is of the night the link names, and only off the longer rows', () => {
		// Justin, #connectome, 23 Dec 2026, 23:20Z. card_titles.mjs: 4 the night's number, 5 whose, 6 where and when;
		// song_index.py: card-songs.json, which comes of the same deploy, so a 404 there waits behind the row's length.
		const branch = template.slice( template.indexOf( '( regexMatch "^archive' ) - 40, template.indexOf( '{{- else if eq ( index $it 0 ) "track" -}}' ) );
		expect( branch ).toContain( '{{- if and ( gt ( len $it ) 6 ) ( regexMatch "^archive\\\\.org/[^/]+/." $track ) -}}' );
		const read = branch.indexOf( 'httpInclude "/assets/connectome/card-songs.json"' );
		expect( branch.indexOf( '( eq ( index $tape 4 ) ( index $it 4 ) )' ) ).toBeGreaterThan( 0 );
		expect( read ).toBeGreaterThan( branch.indexOf( '( eq ( index $tape 4 ) ( index $it 4 ) )' ) );
		expect( branch ).toContain( '$title = printf "%s - %s" $song $who' );
		expect( branch ).toContain( '$say = printf "%s - %s" $who $song' );
		expect( template ).toContain( '<meta property="og:site_name" content="The Oracle of Bluegrass Bacon">' );
		expect( template ).not.toContain( 'content="PickiPedia"' );
	} );

	it( 'escapes every word it takes from the address', () => {
		// The head is one printf: each of its arguments goes through html.
		const args = template.slice( template.indexOf( '$head := printf' ), template.indexOf( '$desc := printf' ) ).split( '`' ).pop();
		expect( args.match( /\(html \$\w+\)/g ) ).toHaveLength( 9 );
		expect( args.replace( /\(html \$\w+\)/g, '' ).trim() ).toBe( '-}}\n{{-' );
		expect( template ).toContain( '$desc := printf `<meta name="description" content="%s">` (html $say)' );
	} );
} );
