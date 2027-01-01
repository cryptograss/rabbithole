<script setup>
/*
 * How many people are listening, in the bar; pressed, what they are listening to.
 *
 * Justin, #connectome, 29 Dec 2026, 01:12Z: "I'd like for rabbithole to be a
 * little more multiplayer-by-default. For example, if others are listening,
 * I'd like to see what they're listening to. And I'd like to show how many
 * total people are listening."
 *
 * The count is everybody with a song playing, you too. The list hangs under
 * the bar as the search's answers do, and has the digs going (Justin, 30 Dec
 * 2026, 02:39Z: "if I click the headphones can I see all the current "digs"?
 * I think that's the model: a playlist is a rabbithole, and a dig is the
 * activity of one or more people / devices playing that rabbithole"): others'
 * first, each with its rabbithole's name, the song it is on, how it came
 * there and what comes after it, who is in it, a play button and its bacon
 * graph. Play is the play button
 * there is everywhere (queue.js askOrPlay): over a song of yours, it asks.
 *
 * Paused ones are listed too, after the rest and saying so, and each opens
 * whole, "Rabbithole": where it has been, where it is, what is ahead, as they
 * dig it (DigView.vue; your own opens in the player). Justin, 30 Dec, 02:56Z:
 * "Why paused digs not listed? Why don't we just list them as paused? Why only
 * see what's next? Isn't the whole point to share the rabbithole, including
 * the experience of digging it?"
 *
 * And "Dig along", once on each dig but your own: from then you hear what they
 * hear, song after song, until you put on something of your own
 * or press Stop here (along.js; Justin, 01:46Z the same night: "let's
 * definitely give people the option to show their names, and to listening
 * along"; and its name, 16:38Z: "Oh dig along is good!"). It doesn't ask: it
 * says what it does. The boxes at the foot are what others get of you
 * (stores/here.js).
 *
 * It is there whenever the relay answers, a 0 on it with nobody listening. It
 * stood only while somebody was, and so on a quiet night there was no sign in
 * the bar that any of this existed (Justin, 30 Dec 2026, 02:09Z: "I'm still
 * not seeing dig-together or a listener count or anything").
 *
 * And under the songs, the two ways to hear the same thing as somebody else,
 * side by side since they are so alike (Justin, 29 Dec, 03:38Z): along, they
 * pick; together, a link, and any of you picks (stores/together.js). That one
 * was only in the drawer, over a walk begun, and on a phone nowhere.
 *
 * Digging along, "Dig together" is a dig of your own, off theirs, and says so.
 * It said the same as ever, and whoever pressed it to be together with the one
 * they were along with was listed apart from then on, as one more dig (Justin,
 * 30 Dec, 16:19Z: "this new tab shows as a separate dig instead of another
 * listener on the first one").
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { alongSays, digsOn, headline, named, people } from '../here.js';
import { hearSays } from '../talk.js';
import { searchFiles } from '../wiki/search.js';
import { askOrPlay } from '../wiki/queue.js';
import { useAccountStore } from '../stores/account.js';
import { useHereStore } from '../stores/here.js';
import { useLayoutStore } from '../stores/layout.js';
import { useLookStore } from '../stores/look.js';
import { usePaneStore } from '../stores/pane.js';
import { useSongStore } from '../stores/song.js';
import { useTalkStore } from '../stores/talk.js';
import { useTogetherStore } from '../stores/together.js';

const account = useAccountStore();
const here = useHereStore();
const layout = useLayoutStore();
const look = useLookStore();
const pane = usePaneStore();
const songs = useSongStore();
const talk = useTalkStore();
const together = useTogetherStore();

const files = ref( null );
const box = ref( null );

const shown = computed( () => here.listed || here.listening !== null );
const known = computed( () => ( { ...files.value, charted: songs.charted } ) );
const list = computed( () => ( files.value ? digsOn( here.said, known.value, together.along && together.along.key ) : { rows: [], more: 0 } ) );
const says = computed( () => headline( here.listening, !! here.mine, here.said ? here.said.going : 0, here.said ? here.said.resting : 0 ) );
/** Is there any dig but this listener's own to dig along with? */
const others = computed( () => !! here.said && here.said.digs.some( ( d ) => d.along && d.id !== here.said.dig ) );
const digging = computed( () => ( together.many > 1 ? 'Digging together, ' + together.many + ' of you' : 'Digging together: nobody has opened the link yet' ) );
/** The link just copied, or not: this browser wouldn't, and it is there to copy by hand. */
const copied = ref( null );
const alongIs = computed( () => alongSays( { along: together.along, is: together.alongIs, parted: together.parted,
	paused: !! ( together.heard && together.heard.now && ! together.heard.now.playing ) } ) );

const doing = computed( () => ( talk.unread ? talk.unread + ' not read. ' : '' ) + ( together.along ? alongIs.value + '. ' : together.room ? digging.value + '. ' : '' ) );

// Opened by its button, or by a graph's tag for listeners in several digs (stores/look.js show).
watch( () => here.listed, async ( now ) => {
	if ( ! now ) {
		return;
	}
	here.look();
	if ( account.name === undefined ) {
		account.refresh();
	}
	files.value = await searchFiles();
} );
function close() {
	here.listed = false;
	together.parted = null;                                                    // said, and seen
	copied.value = null;
}

// A cut the graph has no line for is named by the wiki's own list, asked only where there is one.
watch( () => files.value && here.said && here.said.digs.some( ( r ) => /^(Qm|ba)/.test( r.cid ) && ! named( r, files.value ) ), ( asked ) => {
	if ( asked ) {
		songs.chartedList();
	}
} );

function play( r ) {
	close();
	askOrPlay( r.cid ).catch( ( err ) => console.warn( 'Could not play it:', err ) );
}

/** Dig along with one of the digs: the player opens, and is where it is from then on. The list stays, saying so. */
function follow( r ) {
	layout.openDock();
	together.follow( { key: r.along, name: r.by } );
}

/** The whole of its rabbithole: yours in the pane, as its card in the player opens it; another's over the page. */
function whole( r ) {
	if ( r.you ) {
		pane.openWalk();
	} else {
		look.open( r );
	}
	close();
}

/** One rabbithole for all of you: its link made and copied, or copied again. */
async function dig() {
	copied.value = await together.share();
}
function leaveIt() {
	copied.value = null;
	together.leave();
}

/** Whose name it is, in the pane: their page on the wiki. */
function visit( name ) {
	layout.stopTraversing();
	pane.open( 'User:' + name );
	close();
}

/** Its bacon graph, in the pane. Going somewhere yourself ends traverse mode. */
function go( r ) {
	layout.stopTraversing();
	pane.openGraph( '/bacon' + r.graph, {}, { step: true } );
	close();
}

function onOutside( e ) {
	if ( here.listed && box.value && ! box.value.contains( e.target ) ) {
		close();
	}
}
onMounted( () => document.addEventListener( 'pointerdown', onOutside, true ) );
onBeforeUnmount( () => document.removeEventListener( 'pointerdown', onOutside, true ) );
</script>

<template>
	<div v-if="shown" ref="box" class="rh-here" @keydown.esc="close">
		<button type="button" class="rh-bar-btn rh-here-btn" :class="{ along: !! together.along || !! together.room }" :aria-expanded="here.listed" :title="doing + says + ': what’s on'"
			:aria-label="doing + says + ': what’s on'" @click="here.listed ? close() : here.listed = true">
			<!-- The number, with headphones on. -->
			<span class="rh-here-n"><svg viewBox="0 0 24 22" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M2.6 12v-1.5a9.4 9 0 0 1 18.8 0V12" /><rect x="1" y="10.5" width="3.6" height="8" rx="1.5" /><rect x="19.4" y="10.5" width="3.6" height="8" rx="1.5" /></svg>{{ here.listening || 0 }}</span>
			<span class="rh-here-word">listening</span>
			<i v-if="talk.unread" class="rh-here-unread" aria-hidden="true">{{ talk.unread }}</i>
		</button>
		<div v-if="here.listed" class="rh-search-results rh-here-list">
			<p class="rh-here-head" aria-live="polite">{{ says }}<span v-if="here.along" class="rh-here-with">{{ people( here.along ) }} digging along with you</span></p>
			<p v-if="alongIs" class="rh-here-along" role="status"><span>🎧 {{ alongIs }}</span><button v-if="together.along" type="button" class="rh-search-act" @click="together.part()">Stop</button></p>
			<p v-if="! files && here.listening" class="rh-search-note">reading the songs…</p>
			<div v-for="r in list.rows" :key="r.id" class="rh-search-row">
				<span class="rh-search-kind">{{ r.who }}<i v-if="r.paused" class="rh-here-paused">paused</i></span>
				<span class="rh-search-what">
					<span v-if="r.name" class="rh-here-name">🐇 {{ r.name }}</span>
					<span class="rh-search-title">{{ r.title }}</span>
					<span v-if="r.line" class="rh-search-line">{{ r.line }}</span>
					<span v-if="r.came || r.next.length" class="rh-search-line rh-here-way-of">{{ [ r.came, r.next.length ? 'then ' + r.next.join( ', ' ) : '' ].filter( Boolean ).join( '; ' ) }}</span>
					<span v-if="r.folk.length || r.together" class="rh-here-folk">
						<span v-for="p in r.folk" :key="p.name" class="rh-here-one"><a :href="'/wiki/User:' + encodeURIComponent( p.name.replace( / /g, '_' ) )" @click.prevent="visit( p.name )">{{ p.name }}</a><i v-if="p.on > 1">on {{ p.on }} devices</i></span>
						<i v-if="r.folk.length && r.others">and {{ r.others }} more</i>
						<i v-if="r.together" title="A shared rabbithole: any of them picks">digging together</i>
					</span>
				</span>
				<span class="rh-search-acts">
					<button v-if="r.along" type="button" class="rh-search-act along" :title="'Hear what ' + ( r.by || 'they' ) + ( r.by ? ' hears' : ' hear' ) + ', song after song, until you play something else'" :aria-label="'Dig along' + ( r.by ? ' with ' + r.by : '' )" @click="follow( r )">Dig along</button>
					<button v-if="r.songs && ( r.you || r.key )" type="button" class="rh-search-act whole" :title="( r.you ? 'Your' : 'Their' ) + ' whole rabbithole, ' + r.songs + ( r.songs === 1 ? ' song' : ' songs' ) + ' in: the way it came, and what is ahead'" @click="whole( r )">Rabbithole</button>
					<button v-if="! r.you" type="button" class="rh-search-act play" title="Play this song here, in a dig of your own" @click="play( r )">▶ Play</button>
					<button v-if="r.graph" type="button" class="rh-search-act" title="Its bacon graph, in the pane" @click="go( r )">Graph</button>
				</span>
			</div>
			<p v-if="files && list.more" class="rh-search-note rh-search-more">{{ list.rows.length ? 'and ' + list.more + ' more' : people( list.more ) }}, on something the bacon graphs don’t know</p>
			<div class="rh-here-ways">
				<p v-if="talk.can || talk.said.length" class="rh-here-way talk"><span><b>{{ hearSays( talk.hears ) || 'What was said' }}</b>{{ talk.unread ? ', and ' + talk.unread + ' not read' : talk.can ? ': in your dig, or on the song you’re on' : '' }}</span><button type="button" class="rh-search-act dig" @click="talk.open()">{{ talk.said.length ? 'Talk' : 'Say hey' }}</button></p>
				<p v-if="! others && ! together.along" class="rh-here-way"><span><b>Dig along</b> with anybody: whatever digs are going show up here, and you hear what they pick, song after song.</span></p>
				<p v-if="together.along" class="rh-here-way own"><span>You’re in {{ together.along.name ? together.along.name + '’s' : 'their' }} dig, and they pick. <b>Ask to dig together</b>, and any of you picks; or start one of your own from this song.</span><span class="rh-search-acts"><button type="button" class="rh-search-act dig" :disabled="talk.asking" @click="talk.askTogether()">Ask</button><button type="button" class="rh-search-act dig" @click="dig">Start my own</button></span></p>
				<p v-else-if="! together.room" class="rh-here-way"><span><b>Dig together</b> with a friend: send them a link, and any of you picks.</span><button type="button" class="rh-search-act dig" @click="dig">Dig together</button></p>
				<div v-else class="rh-here-way on">
					<span role="status">👥 {{ digging }}<input readonly class="rh-here-link" aria-label="The link to this rabbithole" :value="together.link" @focus="$event.target.select()"></span>
					<span class="rh-search-acts"><button type="button" class="rh-search-act dig" @click="dig">{{ copied ? 'Copied' : 'Copy link' }}</button><button type="button" class="rh-search-act leave" @click="leaveIt">Leave</button></span>
				</div>
			</div>
			<div class="rh-here-mine">
				<label class="rh-here-count"><input type="checkbox" :checked="here.counted" @change="here.count( $event.target.checked )"> Count me: others see my rabbithole, and can dig along</label>
				<label v-if="account.name" class="rh-here-count name"><input type="checkbox" :checked="here.shows" :disabled="! here.counted" @change="here.showName( $event.target.checked )"> <span>Show my name with it, <b>{{ account.name }}</b></span></label>
				<button v-else-if="account.name === null" type="button" class="rh-here-count name" :disabled="! here.counted" @click="here.showName( true )">Sign in to show my name with it</button>
			</div>
		</div>
	</div>
</template>

<style>
.rh-here { flex: none; display: flex; align-items: center; }
.rh-here-btn { position: relative; gap: 4px; padding-left: 5px; }
/* How many said and not read, on the button's corner: it takes none of the bar. */
.rh-here-unread { position: absolute; top: -6px; right: -6px; min-width: 15px; box-sizing: border-box; padding: 0 3px; border-radius: 8px; background: #fff3cd; color: #2d5016; font: 700 10px/15px system-ui, sans-serif; text-align: center; }
.rh-here-n { position: relative; min-width: 24px; box-sizing: border-box; height: 22px; padding: 7px 6px 0; font-size: 10.5px; line-height: 12px; letter-spacing: -.02em; text-align: center; font-variant-numeric: tabular-nums; }
.rh-here-n svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.rh-here-n path { fill: none; stroke: currentColor; stroke-width: 1.7; }
.rh-here-n rect { fill: currentColor; }
.rh-here-head { margin: 0; padding: 8px 10px; border-bottom: 1px solid #efe6da; font-weight: 600; }
.rh-here-list .rh-search-row { grid-template-columns: 4.2rem minmax( 0, 1fr ) auto; }
.rh-here-with { margin-left: 8px; font-weight: 400; color: #3f6b4c; }
/* Along with somebody: the number turned about, light round it, and not a pixel wider. */
.rh-here-btn.along .rh-here-n { background: #f4fbf5; color: #2d5016; border-radius: 7px; }
.rh-here-along { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0; padding: 7px 10px; background: #eaf1ea; color: #2f5039; }
.rh-here-folk { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 3px; }
.rh-here-one { display: inline-flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; }
.rh-here-one a { color: inherit; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rh-here-folk i { color: #6b4f3a; font-size: 12px; }
.rh-here-way-of { font-style: italic; }
.rh-here-name { display: block; color: #3f6b4c; font-size: 12px; font-weight: 600; }
.rh-here-paused { display: block; font-style: normal; font-weight: 600; }
.rh-search-act.along, .rh-search-act.dig { border-color: #4a7c59; color: #3f6b4c; }
.rh-here-ways { border-top: 1px solid #efe6da; }
.rh-here-way { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0; padding: 7px 10px; font-size: 12.5px; line-height: 1.4; }
.rh-here-way > span:first-child { min-width: 0; flex: 1; }
.rh-here-way .rh-search-act { flex: none; }
.rh-here-way.on { background: #eaf1ea; color: #2f5039; }
.rh-here-link { display: block; width: 100%; box-sizing: border-box; margin-top: 4px; padding: 2px 5px; border: 1px solid #c4d6c6; border-radius: 4px; background: #fff; color: inherit; font: inherit; font-size: 11.5px; text-overflow: ellipsis; }
.rh-here-mine { padding: 5px 0; border-top: 1px solid #efe6da; }
.rh-here-count { display: flex; align-items: flex-start; gap: 6px; padding: 4px 10px; color: #6b4f3a; font-size: 12px; line-height: 1.35; cursor: pointer; }
.rh-here-count input { flex: none; margin: 1px 0 0; }
button.rh-here-count { border: 0; background: none; font: inherit; font-size: 12px; text-align: left; text-decoration: underline; padding-left: 29px; }
button.rh-here-count:disabled { opacity: .5; cursor: default; }
.rh-here-count:has( input:disabled ) { opacity: .5; cursor: default; }
.rh-night .rh-here-head { border-bottom-color: #2e2721; }
.rh-night .rh-here-with, .rh-night .rh-here-name { color: #9cc7a8; }
.rh-night .rh-here-along { background: #1f2a22; color: #b5d6be; }
.rh-night .rh-here-folk i { color: #b9a58f; }
.rh-night .rh-search-act.along, .rh-night .rh-search-act.dig { border-color: #5f9670; color: #9cc7a8; }
.rh-night .rh-here-mine, .rh-night .rh-here-ways { border-top-color: #2e2721; }
.rh-night .rh-here-way.on { background: #1f2a22; color: #b5d6be; }
.rh-night .rh-here-link { background: #161310; border-color: #3d5443; }
.rh-night .rh-here-count { color: #b9a58f; }
/* A bar short of room: the headphones and what they are on, with no chip round them. */
@media ( max-width: 1100px ) {
	.rh-here-word { display: none; }
	.rh-here-btn { padding: 0; min-width: 0; border: 0; background: none; }
}
/* The narrowest phones: the three ways home stay (Justin, 15 Dec 2026), and the FAQ gives this its place, as it did
   under 340px for the link that was in the bar once. */
@media ( max-width: 400px ) {
	.rh-bar-end:has( .rh-here ) { gap: 3px; }
	.rh-here-n { min-width: 22px; padding: 7px 4px 0; }
}
/* "Log in" is its mark a little sooner than at 400 (styles/app.css). */
@media ( min-width: 401px ) and ( max-width: 430px ) {
	.rabbithole-header:has( .rh-here ) .rh-login-word { display: none; }
	.rabbithole-header:has( .rh-here ) .rh-login-mark { display: block; }
	.rabbithole-header:has( .rh-here ) .rh-account.signed-out { padding: 2px 4px; }
}
@media ( max-width: 374px ) {
	.rabbithole-header:has( .rh-here ) { gap: 3px; }
	.rabbithole-header:has( .rh-here ) .traverse-pos { padding-left: 5px; padding-right: 5px; }
	.rabbithole-header:has( .rh-here ) .rh-account.signed-out { padding: 0 3px; }
	.rabbithole-header:has( .rh-here ) .rh-homes { gap: 1px; }
	.rabbithole-header:has( .rh-here ) #rh-bar-faq { padding: 0 2px; }
}
@media ( max-width: 359px ) {
	.rabbithole-header:has( .rh-here ) .traverse-pos { padding-left: 4px; padding-right: 4px; }
}
@media ( max-width: 339px ) {
	.rabbithole-header:has( .rh-here ) #rh-bar-faq { display: none; }
}
/* Just wide enough for the rocker's whole words: whoever is signed in is what is cut short, as on a phone, not "Bacon". */
@media ( min-width: 761px ) and ( max-width: 820px ) {
	.rabbithole-header:has( .rh-here ) { grid-template-columns: auto minmax( min-content, 1fr ) minmax( 0, auto ); }
}
@media ( max-width: 520px ) {
	.rh-here-list .rh-search-row { grid-template-columns: 3.6rem minmax( 0, 1fr ); }
}
</style>
