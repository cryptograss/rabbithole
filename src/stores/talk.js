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
import { useHereStore } from './here.js';
import { useSignInStore } from './signin.js';
import { useTogetherStore } from './together.js';
import { AGAIN, heardOf } from '../talk.js';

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
			take( JSON.parse( data ) );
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
	}
	/** What stood over the graph has stood there long enough. */
	function quiet() {
		fresh.value = [];
		meets.value = [];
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

	return { said, fresh, unread, meets, opened, draft, busy, trouble, hears, can, thread, reaches, hear, open, close, quiet, send };
} );
