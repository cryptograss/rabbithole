/**
 * The talk of the digs: what others have said, what this listener says to them, and whose path theirs crosses (talk.js
 * says what for; Justin, #connectome, 31 Dec 2026, 22:29Z: "It'd be cool if there was a way to say hey").
 *
 * It comes down the line this listener is counted by (stores/here.js), and for one who isn't counted, by the line of the
 * shared rabbithole they are in (stores/together.js). What is said goes under their PickiPedia name, shown in the list or
 * not, and is kept in a thread of #connectome for anybody to read: the box says so (DigTalk.vue).
 */
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useAccountStore } from './account.js';
import { INITIAL_PARAMS } from '../initial-params.js';
import { useHereStore } from './here.js';
import { useLayoutStore } from './layout.js';
import { useSignInStore } from './signin.js';
import { again, useTogetherStore } from './together.js';
import { AGAIN, ASK, heardOf } from '../talk.js';
import { roomOk } from '../together.js';

export const useTalkStore = defineStore( 'talk', () => {
	const account = useAccountStore();
	const here = useHereStore();
	const signin = useSignInStore();
	const together = useTogetherStore();

	const said = ref( [] );
	/** Those just said by others and not seen yet, shown over the graph for a while (DigTalk.vue); and how many not read. */
	const fresh = ref( [] );
	const unread = ref( 0 );
	/** The digs whose path this one has just come across: [{ id, who }], for as long as that is told. */
	const meets = ref( [] );
	const opened = ref( false );
	const draft = ref( '' );
	const busy = ref( false );
	/** What this listener is to be told of what they said, or tried to. */
	const trouble = ref( '' );
	const met = new Map();
	/** Is this listener asking to dig together? It is said once it can be: signed in, and along with somebody. */
	const asking = ref( false );
	/** Let in by whoever was asked, this listener having gone off on their own since: { room }. */
	const letBy = ref( null );

	const hears = computed( () => ( here.counted && here.said && here.said.hears ) || null );
	/** Is anybody there to hear it? */
	const can = computed( () => !! hears.value && hears.value.n > 0 );
	/** The thread it is kept in, at the last message that was. */
	const thread = computed( () => ( said.value.findLast( ( s ) => s.url ) || {} ).url || null );
	/** Does this dig hear this listener, being another's, or theirs with somebody else in it? */
	const reaches = ( id ) => can.value && ( hears.value.digs.includes( id ) || ( id === here.said.dig && hears.value.n > 0 ) );

	function take( what ) {
		const { said: now, news, why } = heardOf( said.value, what );
		const others = news.filter( ( s ) => s.name !== account.name );
		said.value = now;
		trouble.value = why || trouble.value;
		fresh.value = opened.value ? [] : [ ...fresh.value, ...others ].filter( ( s ) => now.some( ( x ) => x.id === s.id ) );
		meets.value = meets.value.filter( ( m ) => ! others.some( ( s ) => s.dig === m.id ) );          // they have said so themselves
		unread.value = opened.value ? 0 : Math.min( now.length, unread.value + others.length );
	}
	function hear( data ) {
		try {
			const what = JSON.parse( data );
			if ( what && roomOk( what.come ) ) {
				come( what.come );
			} else {
				take( what );
			}
		} catch ( err ) {
			console.warn( 'Could not read what was said:', err );
		}
	}
	here.hearing( hear );
	together.hearing( hear );

	// Another's dig comes onto the song this one is on, or this one onto theirs: said once in a while, and while it is so.
	watch( () => ( here.mine && hears.value ? hears.value.meets : [] ), ( now ) => {
		const at = Date.now(), is = ( m ) => now.some( ( x ) => x.id === m.id );
		const anew = now.filter( ( m ) => ! met.has( m.id ) || at - met.get( m.id ) > AGAIN );
		now.forEach( ( m ) => met.set( m.id, at ) );
		meets.value = opened.value ? [] : [ ...meets.value.filter( is ), ...anew ];
	} );

	function open() {
		opened.value = true;
		here.listed = false;
		quiet();
		unread.value = 0;
		here.look();
		if ( account.name === undefined ) {
			account.refresh();
		}
	}
	function close() {
		opened.value = false;
		trouble.value = '';
		asking.value = false;
	}
	/** What stood over the graph has stood there long enough. */
	function quiet() {
		fresh.value = [];
		meets.value = [];
		letBy.value = null;
	}

	/** Say what is written. Signed in as nobody, the sign-in is asked for first, and what was written waits. */
	async function send() {
		const text = draft.value.trim();
		if ( ! text || busy.value ) {
			return;
		}
		if ( ! account.name ) {
			signin.open( 'talk' );
			return;
		}
		busy.value = true;
		trouble.value = '';
		try {
			const r = await here.speak( text );
			if ( r.ok ) {
				const answer = await r.json();
				take( { said: answer.said } );
				draft.value = '';
				trouble.value = answer.heard ? '' : 'They had gone: nobody heard that.';
			} else if ( r.status === 401 ) {
				trouble.value = 'PickiPedia doesn’t have you signed in any more.';
				await account.refresh();
			} else {
				trouble.value = 'Not said: ' + ( await r.text() ).slice( 0, 200 );
			}
		} catch ( err ) {
			trouble.value = 'That didn’t get through. Try again.';
		} finally {
			busy.value = false;
		}
	}

	/**
	 * Ask whoever this listener is along with to dig together (Justin, #connectome, 1 Jan 2027, 18:09Z: "a way to dig along
	 * / ask to dig together"). It is said as anything is, and in public; what comes of a yes is not: the way into their
	 * room, told to this listener alone.
	 */
	function askTogether() {
		open();
		asking.value = true;
	}
	watch( () => [ asking.value, account.name, can.value, !! together.along, signin.asking ], async ( [ wants, name, heard, along, form ], [ , , , , was ] = [] ) => {
		if ( ! wants || name === undefined ) {
			return;
		}
		if ( ! name ) {
			if ( was && ! form ) {
				asking.value = false;                                      // thought better of signing in
			} else if ( ! form ) {
				signin.open( 'talk' );
			}
			return;
		}
		if ( ! heard || ! along ) {
			return;                                                        // not in it yet
		}
		asking.value = false;
		try {
			const r = await here.speak( ASK, { asks: true } );
			if ( r.ok ) {
				take( { said: ( await r.json() ).said } );
			} else {
				trouble.value = 'Not asked: ' + ( await r.text() ).slice( 0, 200 );
			}
		} catch ( err ) {
			trouble.value = 'That didn’t get through. Try again.';
		}
	} );

	/** Is this somebody asking to dig together, and this listener's to answer? */
	const asksMe = ( s ) => !! s.asks && ! s.done && s.name !== account.name && ! together.along && !! here.said && s.dig === here.said.dig;
	/** Yes: a room of this rabbithole, or the one they are in, its name to whoever asked. */
	async function letIn( s ) {
		said.value = said.value.map( ( x ) => ( x.id === s.id ? { ...x, done: true } : x ) );
		fresh.value = fresh.value.filter( ( x ) => x.id !== s.id );
		await together.share();
		try {
			const r = await here.letIn( s.id, together.room );
			trouble.value = r.ok ? '' : s.name + ' had gone by then. Your link is copied: send them that.';
		} catch ( err ) {
			trouble.value = 'That didn’t get through to ' + s.name + '. Your link is copied: send them that.';
		}
		if ( trouble.value ) {
			open();
		}
	}
	/** Let in by whoever was asked: into their room, or, off on a way of their own by now, when they say so. */
	function come( room ) {
		if ( together.along ) {
			enter( room );
		} else if ( together.room !== room ) {
			letBy.value = { room };
		}
	}
	function enter( room ) {
		letBy.value = null;
		together.join( room );
	}

	/*
	 * Come by a link to a dig, as its thread on magenta has one (Justin, 1 Jan 2027, 18:09Z: "the threads here in magenta
	 * need a way to dig along / ask to dig together"): /rabbithole/?dig=<its id>, and &ask. Its id is all the thread knows
	 * of it, and no way into it: the key to hear it by is in the relay's list, for as long as it goes on.
	 */
	const digBy = ! again() && INITIAL_PARAMS.get( 'dig' );
	if ( digBy ) {
		const stop = watch( () => here.said, ( now ) => {
			if ( ! now || together.room ) {
				return;
			}
			Promise.resolve().then( () => stop() );
			const d = now.digs.find( ( x ) => x.id === digBy );
			if ( ! d || ! d.along ) {
				together.parted = { name: null, how: 'over' };                // and what digs there are
				here.listed = true;
			} else if ( d.id !== now.dig ) {
				useLayoutStore().openDock();
				together.follow( { key: d.along, name: d.by } );
				if ( INITIAL_PARAMS.has( 'ask' ) ) {
					askTogether();
				}
			}
		}, { immediate: true } );
	}

	return { said, fresh, unread, meets, opened, draft, busy, trouble, hears, can, thread, asking, letBy, reaches, hear, open, close, quiet, send, askTogether, asksMe, letIn, enter };
} );
