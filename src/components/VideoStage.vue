<script setup>
/*
 * The picture of a video that is playing (wiki/video.js, stores/stage.js).
 *
 * One muted <video>, kept to the player's clock (player/picture.js): the
 * sound is Webamp's. It stands on its release's own page while that page
 * is in the pane, and in the corner of the pane everywhere else, where it
 * can be dragged out of the way (player/corner.js), sent back to its page,
 * or stopped and put away.
 *
 * hls.js comes from this app's own files (public/vendor, the same file
 * delivery-kid's player and PickiPedia's load), and only when a video is
 * first played: a reader who never plays one never fetches it.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';

import { captionsOf } from '../deliveries/wiki.js';
import { moved, SLOP } from '../player/corner.js';
import { clockFace, follow, hlsPath } from '../player/picture.js';
import { useDeliveriesStore } from '../stores/deliveries.js';
import { usePlayerStore } from '../stores/player.js';
import { useStageStore } from '../stores/stage.js';

const player = usePlayerStore();
const stage = useStageStore();
const deliveries = useDeliveriesStore();

const video = computed( () => ( player.song && player.song._video ) || null );
const cid = computed( () => ( video.value ? player.song._trackCid : null ) );
/*
 * What was said of it on Tidings, asked when it starts: the corner picture's way to its talk, wherever it
 * was played from -- the deliveries' front, a bacon graph, a queue (Justin, #rabbithole, 15 Dec 2026,
 * 19:34Z). Null until it is known to be shared there.
 */
const talk = computed( () => ( cid.value && deliveries.talks[ cid.value ] ) || null );
watch( cid, ( now ) => now && deliveries.askTalk( now ), { immediate: true } );
/** Its own page is in the pane: the picture stands there. Else the corner. */
const home = computed( () => ( video.value && stage.el && stage.cid === cid.value ? stage.el : null ) );

const el = ref( null );
const frame = ref( null );
const captions = ref( '' );
const stalled = ref( false );
const failed = ref( '' );
let hls = null;
let library = null;

/** hls.js, asked for once. */
function hlsLibrary() {
	if ( window.Hls ) {
		return Promise.resolve( window.Hls );
	}
	if ( ! library ) {
		library = new Promise( ( resolve ) => {
			const script = document.createElement( 'script' );
			script.src = import.meta.env.BASE_URL + 'vendor/hls.min.js';
			script.onload = () => resolve( window.Hls || null );
			script.onerror = () => resolve( null );
			document.head.appendChild( script );
		} );
	}
	return library;
}

function letGo() {
	if ( hls ) {
		hls.destroy();
		hls = null;
	}
	if ( captions.value ) {
		URL.revokeObjectURL( captions.value );
		captions.value = '';
	}
	failed.value = '';
}

async function attach() {
	letGo();
	const v = el.value;
	const what = video.value;
	const mine = cid.value;
	if ( ! v || ! what ) {
		return;
	}
	if ( what.file ) {
		v.src = what.file;
	} else {
		await hlsLibrary();
		if ( cid.value !== mine || ! el.value ) {
			return;
		}
		const path = hlsPath( window, ( type ) => v.canPlayType( type ) !== '' );
		if ( path === 'hls.js' ) {
			// The picture only needs to be as sharp as the box it is in: the corner asks for the small rung.
			hls = new window.Hls( { capLevelToPlayerSize: true } );
			hls.on( window.Hls.Events.ERROR, ( _e, data ) => {
				if ( data && data.fatal ) {
					failed.value = 'This video will not play here.';
				}
			} );
			hls.loadSource( what.hls );
			hls.attachMedia( v );
		} else {
			v.src = what.hls;
		}
	}
	keep();
	// Captions live on the wiki (Release:<cid>/captions), since a pin can't change and captions get corrected.
	captionsOf( { page: 'Release:' + mine } ).then( ( vtt ) => {
		if ( vtt && cid.value === mine ) {
			captions.value = URL.createObjectURL( new Blob( [ vtt ], { type: 'text/vtt' } ) );
		}
	} );
}

/** The picture does what the clock says. */
function keep() {
	const v = el.value;
	if ( ! v || ! video.value ) {
		return;
	}
	if ( player.playing && v.paused ) {
		// Muted and inline, so a browser lets it start without a press of its own.
		const started = v.play();
		if ( started && started.catch ) {
			started.catch( () => {} );
		}
	} else if ( ! player.playing && ! v.paused ) {
		v.pause();
	}
	if ( v.readyState < 1 ) {
		return;
	}
	const to = follow( { clock: player.time, picture: v.currentTime, playing: player.playing, seeking: v.seeking } );
	if ( to.seek !== null ) {
		v.currentTime = to.seek;
	}
	if ( v.playbackRate !== to.rate ) {
		v.playbackRate = to.rate;
	}
}

watch( [ cid, el ], attach, { flush: 'post' } );
watch( () => [ player.time, player.playing ], keep );
// Moved between its page and the corner, the element is the same one, and goes on from where it was.
watch( home, () => nextTick( keep ), { flush: 'post' } );
// A new video starts in sight, wherever the last one was put.
watch( cid, () => {
	stage.away = false;
} );
// And so does one that was stopped and put away, when it is played again: its ✕ stopped it, it did not hide it.
watch( () => player.playing, ( playing ) => {
	if ( playing && video.value ) {
		stage.away = false;
	}
} );

/*
 * ✕ on the corner picture: stop, and clear the corner. It used to put the picture away and leave the sound
 * playing, which is not what a ✕ on a thing that is playing says (Justin, #rabbithole, 15 Dec 2026, 22:29Z:
 * "If I click its "x", I expect it to stop playing, and it doesn't"). To have it out of the way and playing,
 * drag it; to have it large, send it back to its page.
 */
function stop() {
	player.pause();
	stage.away = true;
}

/*
 * The corner picture, dragged (player/corner.js). The press may land anywhere on it that is not a button or
 * the line that seeks. From the press on, the pointer is this picture's: a bacon graph is a frame, and a
 * pointer that got onto it mid-drag would be the frame's, and the picture left hanging. That also means the
 * press that ends here is no click on the <video> (a browser gives the click to whoever held the pointer),
 * so in the corner a press is told from a drag here: lifted within a few pixels of where it landed, on the
 * picture, it plays or pauses; twice quickly, full screen, as on its page.
 */
const corner = ref( null );
const dragging = ref( false );
let drag = null;
let lastPress = 0;

/**
 * What the picture must stay inside: the pane it floats over. On a phone the pane is the window and the
 * picture is fixed over it, so there it is what is left of the window between the bar along the top and
 * where the picture stands by itself, just above the player along the bottom: it covers neither.
 */
function room( box, from ) {
	const over = corner.value && corner.value.offsetParent;
	if ( over ) {
		return over.getBoundingClientRect();
	}
	const bar = document.getElementById( 'rabbithole-header' );
	return { left: 0, top: bar ? bar.getBoundingClientRect().bottom : 0, right: window.innerWidth, bottom: box.bottom - from.y };
}

function place( by ) {
	const box = corner.value && corner.value.querySelector( '.video-corner-box' );
	if ( ! box || home.value || stage.away ) {
		return;
	}
	const from = drag ? drag.from : stage.at;
	const rect = box.getBoundingClientRect();
	// The box as it stood when the drag began: where it is now, less what this drag has moved it so far.
	const moving = { x: stage.at.x - from.x, y: stage.at.y - from.y };
	const then = { left: rect.left - moving.x, top: rect.top - moving.y, right: rect.right - moving.x, bottom: rect.bottom - moving.y };
	stage.at = moved( { box: then, within: room( then, from ), from, by } );
}

function onDown( e ) {
	if ( home.value || ( e.pointerType === 'mouse' && e.button !== 0 ) || e.target.closest( 'button, [role="slider"]' ) ) {
		return;
	}
	drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: { ...stage.at }, onPicture: !! e.target.closest( 'video' ), moved: false };
	if ( e.currentTarget.setPointerCapture ) {
		e.currentTarget.setPointerCapture( e.pointerId );
	}
}

function onMove( e ) {
	if ( ! drag || e.pointerId !== drag.id ) {
		return;
	}
	const by = { x: e.clientX - drag.x, y: e.clientY - drag.y };
	if ( ! drag.moved && Math.hypot( by.x, by.y ) < SLOP ) {
		return;
	}
	drag.moved = true;
	dragging.value = true;
	place( by );
}

function onUp( e ) {
	if ( ! drag || e.pointerId !== drag.id ) {
		return;
	}
	const was = drag;
	drag = null;
	dragging.value = false;
	if ( e.type !== 'pointerup' || was.moved || ! was.onPicture ) {
		return;
	}
	player.togglePlay();
	if ( e.timeStamp - lastPress < 350 ) {
		full();
	}
	lastPress = e.timeStamp;
}

/** On its page a press on the picture plays or pauses it; in the corner that is onUp's, which knows a press from a drag. */
function onPicture() {
	if ( home.value ) {
		player.togglePlay();
	}
}

/** The window changed size, or the picture came back to the corner: it is still all in sight. */
function keepInSight() {
	nextTick( () => place( { x: 0, y: 0 } ) );
}
window.addEventListener( 'resize', keepInSight );
watch( [ home, () => stage.away, cid ], keepInSight, { flush: 'post' } );
onBeforeUnmount( () => window.removeEventListener( 'resize', keepInSight ) );

onBeforeUnmount( letGo );

const eaten = computed( () => ( player.duration > 0 ? Math.max( 0, Math.min( 1, player.time / player.duration ) ) * 100 : 0 ) );

function seek( e ) {
	const box = e.currentTarget.getBoundingClientRect();
	player.seekToFraction( ( e.clientX - box.left ) / box.width );
}

function full() {
	const box = frame.value;
	const v = el.value;
	if ( document.fullscreenElement ) {
		document.exitFullscreen();
	} else if ( box && box.requestFullscreen ) {
		box.requestFullscreen().catch( () => {} );
	} else if ( v && v.webkitEnterFullscreen ) {
		// An iPhone makes only the video itself full.
		v.webkitEnterFullscreen();
	}
}

/*
 * The frame's own look is said here, on the elements, not in a stylesheet: it stands in the pane's shadow
 * root on its page and in the page's own tree in the corner, and no one sheet reaches both.
 */
const S = {
	frame: 'position:relative;width:100%;height:100%;background:#000;overflow:hidden;border-radius:inherit;container-type:inline-size;',
	video: 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;display:block;cursor:pointer;',
	bar: 'position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;gap:8px;padding:18px 10px 8px;'
		+ 'background:linear-gradient(transparent,rgba(0,0,0,.72));color:#fff;font:600 12px/1 system-ui,sans-serif;',
	btn: 'appearance:none;border:0;background:transparent;color:#fff;cursor:pointer;font:inherit;font-size:15px;'
		+ 'padding:4px 6px;border-radius:6px;line-height:1;',
	track: 'flex:1 1 auto;height:14px;display:flex;align-items:center;cursor:pointer;',
	rail: 'position:relative;width:100%;height:4px;border-radius:2px;background:rgba(255,255,255,.28);',
	note: 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff;'
		+ 'font:600 13px/1.3 system-ui,sans-serif;background:rgba(0,0,0,.6);padding:8px 12px;border-radius:8px;text-align:center;',
	top: 'position:absolute;top:6px;right:6px;display:flex;gap:4px;',
	chip: 'appearance:none;border:0;cursor:pointer;min-width:28px;height:28px;padding:0 7px;border-radius:14px;'
		+ 'background:rgba(0,0,0,.6);color:#fff;font:600 14px/1 system-ui,sans-serif;white-space:nowrap;',
};
</script>

<template>
	<!-- The corner: where the picture stands when its own page is not in the pane. -->
	<div v-if="video" ref="corner" class="video-corner" :class="{ away: stage.away, upright: video.upright, home: !!home, dragging }"
		:style="home || stage.away ? null : { transform: 'translate(' + stage.at.x + 'px,' + stage.at.y + 'px)' }">
		<button v-if="stage.away && !home" type="button" class="video-back" title="Show the picture again"
			@click="stage.away = false"><span aria-hidden="true">📺</span><span class="video-back-word">picture</span></button>
		<div v-show="!stage.away || home" class="video-corner-box" :title="home ? null : 'Drag to move it'"
			@pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp">
			<Teleport :to="home" :disabled="!home">
				<div ref="frame" class="rh-video" :class="{ playing: player.playing }" :style="S.frame">
					<video ref="el" :style="S.video + ( home ? '' : 'cursor:' + ( dragging ? 'grabbing' : 'grab' ) + ';' )" muted playsinline preload="auto" :poster="video.poster || undefined"
						crossorigin="anonymous" draggable="false"
						@click="onPicture" @dblclick="home && full()" @waiting="stalled = true" @playing="stalled = false"
						@canplay="stalled = false; keep()" @loadedmetadata="keep">
						<track v-if="captions" kind="subtitles" srclang="en" label="Captions" :src="captions" default>
					</video>
					<div v-if="failed" :style="S.note">{{ failed }}<br>The sound plays on.</div>
					<div v-if="!home" :style="S.top">
						<button v-if="talk" type="button" class="rh-video-talk" :style="S.chip" :title="'On Tidings: ' + talk.comments + ' said. Read it on this video\'s page'"
							:aria-label="'What was said of this video on Tidings: ' + talk.comments + ' comments'"
							@click="deliveries.open( cid, { talk: true } )">💬 {{ talk.comments }}</button>
						<button type="button" class="rh-video-home" :style="S.chip" title="Put it back in its native habitat: this video's own page" aria-label="Back to this video's page"
							@click="deliveries.open( cid )">⤢<span class="rh-video-word"> its page</span></button>
						<button type="button" class="rh-video-stop" :style="S.chip" title="Stop, and put the picture away" aria-label="Stop, and put the picture away"
							@click="stop">✕</button>
					</div>
					<div class="rh-video-bar" :style="S.bar">
						<button type="button" :style="S.btn" :title="player.playing ? 'Pause' : 'Play'" :aria-label="player.playing ? 'Pause' : 'Play'"
							@click="player.togglePlay()">{{ player.playing ? '❚❚' : '▶' }}</button>
						<span v-if="home">{{ clockFace( player.time ) }} / {{ clockFace( player.duration ) }}</span>
						<span :style="S.track" role="slider" aria-label="Where in the video" :aria-valuenow="Math.round( eaten )"
							aria-valuemin="0" aria-valuemax="100" @click="seek">
							<span :style="S.rail"><span :style="'position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:#e8730c;width:' + eaten + '%'"></span></span>
						</span>
						<button type="button" :style="S.btn" title="Full screen" aria-label="Full screen" @click="full">⛶</button>
					</div>
				</div>
			</Teleport>
		</div>
	</div>
</template>
