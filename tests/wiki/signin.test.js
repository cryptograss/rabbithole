// @vitest-environment happy-dom
/** Signing in through the wiki's API (src/wiki/signin.js). */
import { describe, it, expect, vi } from 'vitest';
import { isSignInPage, readSignIn, signIn, signInAsked } from '../../src/wiki/signin.js';

describe( 'the wiki\'s sign-in page, by its names', () => {
	it( 'is known however it is written', () => {
		for ( const t of [ 'Special:UserLogin', 'Special:Userlogin', 'special:userlogin', 'Special:UserLogin/signup', 'Special:Login', 'Special:Log_in', 'Special:Log in' ] ) {
			expect( isSignInPage( t ), t ).toBe( true );
		}
	} );
	it( 'is not any other page', () => {
		for ( const t of [ 'Special:UserLoginHelp', 'Special:UserLogout', 'Special:CreateAccount', 'UserLogin', 'Special:Search', '', null, undefined ] ) {
			expect( isSignInPage( t ), String( t ) ).toBe( false );
		}
	} );
} );

describe( 'a graph asking for the sign-in', () => {
	it( 'says so outright, with what waits on it', () => {
		expect( signInAsked( { connectome: true, signin: true, why: 'ratings' } ) ).toEqual( { why: 'ratings' } );
		expect( signInAsked( { connectome: true, signin: true } ) ).toEqual( { why: null } );
		expect( signInAsked( { connectome: true, signin: true, why: { x: 1 } } ) ).toEqual( { why: null } );
	} );
	it( 'or, from before it knew to, asks for the sign-in page as a page of the pane', () => {
		expect( signInAsked( { connectome: true, page: 'Special:UserLogin' } ) ).toEqual( { why: null } );
	} );
	it( 'is nothing else: another page, another word, another sender', () => {
		expect( signInAsked( { connectome: true, page: 'Tony Rice' } ) ).toBe( null );
		expect( signInAsked( { connectome: true, page: 'Special:Search' } ) ).toBe( null );
		expect( signInAsked( { connectome: true, signin: 'yes' } ) ).toBe( null );
		expect( signInAsked( { signin: true } ) ).toBe( null );
		expect( signInAsked( { connectome: 'close', signin: true } ) ).toBe( null );
		expect( signInAsked( null ) ).toBe( null );
		expect( signInAsked( 'signin' ) ).toBe( null );
	} );
} );

describe( 'what the wiki\'s answer means', () => {
	it( 'is signed in, by the name the wiki gives', () => {
		expect( readSignIn( { clientlogin: { status: 'PASS', username: 'JMyles' } } ) ).toEqual( { kind: 'in', name: 'JMyles' } );
	} );
	it( 'is a wrong name or password, said the same for either', () => {
		const wrong = readSignIn( { clientlogin: { status: 'FAIL', message: 'Incorrect username or password entered.\nPlease try again.', messagecode: 'wrongpassword' } } );
		expect( wrong ).toEqual( { kind: 'wrong', message: 'PickiPedia knows no such name and password.' } );
		expect( readSignIn( { clientlogin: { status: 'FAIL', message: 'x', messagecode: 'authmanager-authn-no-primary' } } ) ).toEqual( wrong );
	} );
	it( 'is the wiki\'s own sentence for anything else it refuses, without its markup', () => {
		const said = readSignIn( { clientlogin: { status: 'FAIL', messagecode: 'login-throttled',
			message: "You have made '''too many''' recent login attempts.\nPlease wait [[Special:Foo|5 minutes]] before <b>trying</b> again." } } );
		expect( said ).toEqual( { kind: 'wrong', message: 'You have made too many recent login attempts. Please wait 5 minutes before trying again.' } );
		expect( readSignIn( { clientlogin: { status: 'FAIL' } } ) ).toEqual( { kind: 'wrong', message: 'PickiPedia would not take that.' } );
	} );
	it( 'is more than this form has, where the wiki wants another step', () => {
		for ( const status of [ 'UI', 'REDIRECT', 'RESTART' ] ) {
			expect( readSignIn( { clientlogin: { status } } ) ).toEqual( { kind: 'more' } );
		}
	} );
	it( 'is an error where the wiki did not answer the question', () => {
		expect( readSignIn( { error: { code: 'badtoken', info: 'Invalid CSRF token.' } } ) ).toEqual( { kind: 'error', message: 'PickiPedia lost track of this try. Press Sign in again.' } );
		expect( readSignIn( { error: { code: 'readonly', info: 'The wiki is <i>read-only</i>.' } } ) ).toEqual( { kind: 'error', message: 'The wiki is read-only.' } );
		expect( readSignIn( {} ) ).toEqual( { kind: 'error', message: 'PickiPedia gave no answer' } );
		expect( readSignIn( null ) ).toEqual( { kind: 'error', message: 'PickiPedia gave no answer' } );
	} );
} );

describe( 'signing in', () => {
	const wiki = ( answer, token = 'tok+\\' ) => vi.fn( async ( url, init ) => ( {
		json: async () => ( init && init.method === 'POST' ? answer : { query: { tokens: token ? { logintoken: token } : {} } } ),
	} ) );

	it( 'asks the wiki for a token, then sends the name and the password once, in a POST\'s body', async () => {
		const fetcher = wiki( { clientlogin: { status: 'PASS', username: 'JMyles' } } );
		expect( await signIn( 'JMyles', 'correct horse', { fetcher } ) ).toEqual( { kind: 'in', name: 'JMyles' } );
		expect( fetcher ).toHaveBeenCalledTimes( 2 );
		const [ asked, askedWith ] = fetcher.mock.calls[ 0 ];
		expect( asked ).toBe( '/api.php?action=query&meta=tokens&type=login&format=json' );
		expect( askedWith ).toEqual( { credentials: 'include' } );
		const [ to, init ] = fetcher.mock.calls[ 1 ];
		expect( to ).toBe( '/api.php' );                                  // nothing of it in an address
		expect( init.method ).toBe( 'POST' );
		expect( init.credentials ).toBe( 'include' );
		expect( Object.fromEntries( init.body ) ).toEqual( {
			action: 'clientlogin', format: 'json', formatversion: '2', username: 'JMyles', password: 'correct horse',
			logintoken: 'tok+\\', loginreturnurl: window.location.origin + '/rabbithole/',
		} );
	} );
	it( 'asks to be kept signed in only when told to', async () => {
		const fetcher = wiki( { clientlogin: { status: 'PASS', username: 'JMyles' } } );
		await signIn( 'JMyles', 'x', { remember: true, fetcher } );
		expect( fetcher.mock.calls[ 1 ][ 1 ].body.get( 'rememberMe' ) ).toBe( '1' );
	} );
	it( 'sends no password where the wiki gave no token', async () => {
		const fetcher = wiki( {}, null );
		expect( await signIn( 'JMyles', 'x', { fetcher } ) ).toEqual( { kind: 'error', message: 'PickiPedia gave no way to sign in' } );
		expect( fetcher ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'says what the wiki said of a wrong one', async () => {
		const fetcher = wiki( { clientlogin: { status: 'FAIL', messagecode: 'wrongpassword', message: 'no' } } );
		expect( ( await signIn( 'JMyles', 'x', { fetcher } ) ).kind ).toBe( 'wrong' );
	} );
} );
