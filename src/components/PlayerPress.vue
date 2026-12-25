<script setup>
/*
 * The play button over Webamp when the browser is keeping the song quiet: a link that asks to play, opened with
 * nothing pressed on this site yet (model.js `held`). It takes the press itself.
 *
 * Justin, #connectome, 25 Dec 2026, 10:26Z: "the message ... appears on webamp and kinda inspires the user to click
 * there, which also makes it very easy to accidentally click the time bar and thus put yourself halfway through the
 * song." The words were a see-through layer's (PlayerWait.vue), so a press on them was a press on Webamp under them.
 *
 * It goes slowly (WebampDock's Transition keeps it, and its hold on the pointer, for half a second), so the second
 * press of a double click stays off the time bar too.
 */
defineEmits( [ 'play' ] );
</script>

<template>
	<button type="button" class="player-press" @click="$emit( 'play' )">
		<svg class="player-press-art" viewBox="0 0 48 48" aria-hidden="true">
			<circle cx="24" cy="24" r="22" />
			<path d="M18.5 13.5 L 36 24 L 18.5 34.5 Z" />
		</svg>
		<span class="player-press-says">Play</span>
	</button>
</template>

<style scoped>
.player-press {
	position: absolute;
	inset: 0;
	z-index: 10000;                          /* over Webamp's windows (zindex 9999, model.js) */
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 14px;
	width: 100%;
	margin: 0;
	padding: 0;
	border: 0;
	border-radius: 4px;
	background: rgba( 16, 22, 18, 0.72 );
	color: #e8f0e4;
	font: 34px/1 'VT323', ui-monospace, monospace;
	letter-spacing: 0.04em;
	cursor: pointer;
	touch-action: manipulation;
}
.player-press-art {
	width: 64px;
	height: 64px;
	flex: none;
}
.player-press-art circle { fill: #ff6b35; }
.player-press-art path { fill: #fff; }
.player-press:hover .player-press-art circle { fill: #ff8353; }
.player-press:focus-visible { outline: 3px solid #ff6b35; outline-offset: -3px; }
.player-press-leave-active { transition: opacity 0.5s ease-in; }
.player-press-leave-to { opacity: 0; }

/* Webamp rolled up to its strip: the same button, a strip. */
.shaded > .player-press { gap: 5px; font-size: 14px; }
.shaded > .player-press .player-press-art { width: 13px; height: 13px; }
</style>
