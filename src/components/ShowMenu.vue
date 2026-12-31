<script setup>
/*
 * A show's menu (stores/showmenu.js): the full show from the top, the rest of it after the song on now, and each of
 * its songs, every one with now, next and chase (Justin, #connectome, 17 Dec 2026, 04:50Z: "for full shows, wherever
 * they appear, let's have a dropdown menu. In it, you'll have "full show" at the top, and then all the tracks, and
 * each option (the full show or any song) having a "now, next, chase" menu"). "Rest of the show", next, is the way to
 * keep a show you landed on playing to its end ("ooo I like this show, keep playing this show to the end").
 *
 * On the show already (a song of this tape on, or of its night on another tape), chase is left off: there is no way
 * to find to where you are (Justin, 04:52Z: "if you're already on the show in question, "chase" makes less sense").
 * Unless songs are lined up: then a chase goes from the last of them, wherever that is (30 Dec 2026, 17:50Z).
 * With nothing on, a row only plays. Whatever follows a row's first song is marked as the next that night ('show'),
 * as a show played whole always was; on the show already, its first is too, so the rabbithole goes on through it.
 *
 * And a record's (Justin, #connectome, 29 Dec 2026, 03:59Z: "when you get to a record and click its play button,
 * rather than just playing right away, it makes more sense to show the track list with now/next/chase, like we do for
 * a show"): the same rows, said of the record, what follows marked as the next on it ('record').
 *
 * Now is this in the place of the song on now, which the rabbithole then never came to, and what is lined up stays
 * (Justin, #connectome, 30 Dec 2026, 17:50Z: "let's just make the "now" button perform the "instead" function";
 * queue.js playInstead). On the song on now itself, or a show that begins with it, now is from its top again.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import ChoiceHelp from './ChoiceHelp.vue';
import WhereNext from './WhereNext.vue';
import { useShowMenuStore } from '../stores/showmenu.js';
import { usePlayerStore } from '../stores/player.js';
import { usePickerStore } from '../stores/picker.js';
import { useWalkStore } from '../stores/walk.js';
import { linedUp, playInstead, playTrackInDock, queueBehind, queueTrack, trailToTrack } from '../wiki/queue.js';
import { archiveParts, titleKey } from '../wiki/archive.js';
import { choicesSay } from '../wiki/choices.js';

const shows = useShowMenuStore();
const player = usePlayerStore();

const busy = ref( '' );
/** Chase goes after everything lined up, not after this song (WhereNext.vue). Asked anew as the menu opens. */
const last = ref( true );

/** Something on (playing or paused): next and chase have a song to go after. */
const on = computed( () => !! ( player.song && player.song._trackCid ) );

/** What is offered, in words, and what joins one song of it to the next on the walk (walk.js WHOLE_WHY). */
const kind = computed( () => ( shows.menu && shows.menu.record ? 'record' : 'show' ) );

/** The song on now is this show's: of this tape, or of the night this tape draws (its `_night`). Or this record's. */
const onShow = computed( () => {
	const m = shows.menu, s = player.song;
	if ( ! m || ! s || ! s._trackCid ) {
		return false;
	}
	if ( m.record ) {
		return m.songs.some( ( t ) => t.cid === s._trackCid );
	}
	return archiveParts( s._trackCid ).item === m.item || ( !! s._night && s._night === 'lma:' + m.item );
} );

/** Where the song on now stands in the show: by its name on this tape, else by its title (another tape of the night). */
const here = computed( () => {
	const m = shows.menu, s = player.song;
	if ( ! onShow.value || ! m ) {
		return -1;
	}
	const at = m.songs.findIndex( ( t ) => t.cid === s._trackCid );
	return at >= 0 || m.record ? at : m.songs.findIndex( ( t ) => titleKey( t.title ) === titleKey( s.title || '' ) );
} );

/** What each answer does, for the words over its button and the legend (wiki/choices.js). */
const says = computed( () => choicesSay( player.song && player.song.title, last.value, linedUp().length ) );
/** Somewhere to chase from: a song that isn't of this show, or songs lined up after it. */
const chases = computed( () => ! onShow.value || linedUp().length > 0 );
const offered = computed( () => ( chases.value ? [ 'now', 'next', 'chase' ] : [ 'now', 'next' ] ) );

const count = ( n ) => n + ( n === 1 ? ' song' : ' songs' );

/** The rows: the full show, the rest of it after the song on now, and each song; each a list of tracks in order. */
const rows = computed( () => {
	const m = shows.menu;
	if ( ! m || ! m.songs.length ) {
		return [];
	}
	const all = m.songs.map( ( t ) => t.cid );
	const out = [ { key: 'full', label: 'full ' + kind.value, sub: 'from the top, ' + count( all.length ), list: all, whole: true } ];
	if ( here.value >= 0 && here.value < all.length - 1 ) {
		const rest = all.slice( here.value + 1 );
		out.push( { key: 'rest', label: 'rest of the ' + kind.value, sub: 'after this song, ' + count( rest.length ), list: rest, whole: true, rest: true } );
	}
	m.songs.forEach( ( t, i ) => out.push( { key: t.cid, label: t.title || 'track ' + ( i + 1 ), n: i + 1, list: [ t.cid ], now: i === here.value } ) );
	return out;
} );

async function playNow( row ) {
	const [ first, ...after ] = row.list;
	busy.value = 'now';
	const why = kind.value, m = shows.menu, was = player.song && player.song._trackCid;   // read before the menu closes, which is what says so
	shows.close();
	if ( ! was ) {
		if ( m.via ) {
			useWalkStore().mark( first, m.via );                      // somebody was followed to the show (queue.js askOrPlay)
		}
		await playTrackInDock( first );
		await queueBehind( after, why, { after: first } );
	} else if ( first === was ) {
		player.model.seekToTime( 0 );                                // the song on now: from its top, and the rest after it
		player.model.play();
		await queueBehind( after, why, { after: null } );
	} else {
		// In the place of the song on now. The hop before it is of this show, and it is the next that night; or it isn't, and
		// who is on the two says how they join. A show asked for whole has the song sent away in it still, where it comes.
		const here = ( hop ) => !! hop && ( m.record ? m.songs.some( ( t ) => t.cid === hop.cid ) : archiveParts( hop.cid ).item === m.item );
		await playInstead( first, { why: ( hop ) => ( here( hop ) ? why : 'now' ), rest: after, restWhy: why } );
	}
	busy.value = '';
}

async function playNext( row ) {
	const [ first, ...after ] = row.list, why = kind.value;
	busy.value = 'next';
	if ( row.rest ) {
		// The rest of the show, after this song: each the next that night, the rabbit's own pick standing aside.
		usePickerStore().giveWay();
		await queueBehind( row.list, why, { after: null } );
	} else {
		await queueTrack( first );
		await queueBehind( after, why, { after: first } );
	}
	busy.value = '';
	shows.close();
}

async function chaseHere( row ) {
	const [ first, ...after ] = row.list, why = kind.value;
	busy.value = 'chase';
	const found = await trailToTrack( first, ( message ) => {
		shows.said = message;
	}, { last: last.value } );
	if ( found ) {
		await queueBehind( after, why, last.value ? {} : { after: found.end } );
	}
	busy.value = '';
	if ( found ) {
		shows.close();
	}
}

function onKey( e ) {
	if ( e.key === 'Escape' ) {
		shows.close();
	}
}
watch( () => !! shows.menu, ( open ) => {
	if ( open ) {
		last.value = true;
		window.addEventListener( 'keydown', onKey );
	} else {
		window.removeEventListener( 'keydown', onKey );
	}
} );
onBeforeUnmount( () => window.removeEventListener( 'keydown', onKey ) );
</script>

<template>
	<div v-if="shows.menu" class="listen-choice-veil" @click.self="shows.close()">
		<div class="listen-choice show-menu" role="dialog" aria-modal="true" :aria-label="'This ' + kind + ': ' + ( shows.menu.title || 'a ' + kind )">
			<p class="listen-choice-says" v-if="on"><strong>{{ player.song.title }}</strong> is {{ player.playing ? 'playing' : 'paused' }}.</p>
			<p class="listen-choice-asks show-menu-title">{{ shows.menu.title || 'This ' + kind }}</p>
			<ChoiceHelp v-if="on && ! shows.menu.loading && rows.length" :title="player.song.title" :last="last" :which="offered" rabbit />
			<WhereNext v-if="on && ! shows.menu.loading && rows.length" v-model="last" />
			<p v-if="shows.menu.loading" class="listen-choice-said">Listing the show…</p>
			<p v-else-if="shows.menu.failed || ! rows.length" class="listen-choice-said">archive.org won't list this show's songs.</p>
			<ol v-else class="show-menu-rows">
				<li v-for="row in rows" :key="row.key" :class="{ whole: row.whole, now: row.now }">
					<span class="show-menu-name">
						<span v-if="row.n" class="show-menu-n">{{ row.n }}</span>{{ row.label }}<span v-if="row.now" class="show-menu-here"> · on now</span>
						<small v-if="row.sub">{{ row.sub }}</small>
					</span>
					<span class="show-menu-acts">
						<template v-if="on">
							<button type="button" :disabled="!!busy" :title="row.now ? 'Plays it from the top again' : row.rest ? 'Skip to the next song ' + ( kind === 'record' ? 'on it' : 'of the night' ) + ', and the rest after it' : says.now" @click="playNow( row )">now</button>
							<button type="button" :disabled="!!busy" :title="row.rest ? 'Keep playing this ' + kind + ' to its end, after this song' : says.next" @click="playNext( row )">next</button>
							<!-- Chase is the rabbit's: a white button, the rabbit in outline in it (Justin, #connectome,
							     18 Dec 2026, 23:39Z). The outline is the automatic rabbit's own (App.vue's filters). -->
							<button v-if="chases" type="button" class="show-menu-chase" :disabled="!!busy" aria-label="Chase to here"
								:title="says.chase"
								@click="chaseHere( row )"><span class="show-menu-rabbit" aria-hidden="true">🐇</span></button>
						</template>
						<button v-else type="button" :disabled="!!busy" title="Play it" aria-label="Play it" @click="playNow( row )">▶</button>
					</span>
				</li>
			</ol>
			<p v-if="shows.said" class="listen-choice-said">{{ shows.said }}</p>
			<button class="listen-choice-close" type="button" title="Leave it alone" @click="shows.close()">×</button>
		</div>
	</div>
</template>
