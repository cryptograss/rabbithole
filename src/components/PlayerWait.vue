<script setup>
/*
 * The player on its way: a rabbit hopping after a carrot, and what it is waiting for, over Webamp's box (WebampDock).
 * Justin, #connectome, 15 Dec 2026, 21:13Z: "When clicking 'Play this rabbithole' or a green rabbit next to a song
 * title, it first appears to thud ... We need a loading graphic for this situation. Also, once it does load, it sits
 * there on idle and at '00:00' for what can be a long time ... Any time we're loading an audio file but the audio
 * hasn't begun yet, we need a loading graphic over webamp."
 *
 * It lets every press through to Webamp under it (pause, the bar), and it comes in after a moment, so a song that is
 * quick to come never flashes it.
 */
defineProps( { says: { type: String, required: true } } );
</script>

<template>
	<div class="player-wait" role="status" :aria-label="says">
		<svg class="player-wait-art" viewBox="-4 -26 92 46" aria-hidden="true">
			<g class="player-wait-carrot">
				<path class="greens" d="M3 -2 C 0 -7, -2 -10, -3 -12 C 1 -10, 3 -6, 3 -2 Z M3 -2 C -1 -3, -3 -2, -4 0 C -1 1, 1 0, 3 -2 Z" />
				<path class="body" d="M3 -7 L 24 -2 L 3 3 Z" />
			</g>
			<g class="player-wait-rabbit">
				<g transform="translate(62 0)">
					<ellipse cx="-5" cy="-12" rx="2.2" ry="6.5" transform="rotate(-8 -5 -12)" />
					<ellipse cx="-1" cy="-11" rx="2.2" ry="6.5" transform="rotate(22 -1 -11)" />
					<ellipse cx="3" cy="5" rx="9" ry="6.5" />
					<circle cx="7" cy="5" r="6" />
					<circle cx="-6" cy="-2" r="5.2" />
					<circle cx="13" cy="2" r="2.6" />
					<ellipse cx="-2" cy="11" rx="4.5" ry="1.8" />
					<circle class="eye" cx="-7.6" cy="-3" r="1" />
				</g>
			</g>
			<ellipse class="player-wait-ground" cx="62" cy="15" rx="11" ry="1.6" />
		</svg>
		<span class="player-wait-says">{{ says }}<span class="player-wait-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></span>
	</div>
</template>

<style scoped>
.player-wait {
	position: absolute;
	inset: 0;
	z-index: 10000;                          /* over Webamp's windows (zindex 9999, model.js) */
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 4px;
	pointer-events: none;
	background: rgba( 16, 22, 18, 0.62 );
	border-radius: 4px;
	color: #e8f0e4;
	font: 20px/1 'VT323', ui-monospace, monospace;
	letter-spacing: 0.04em;
	opacity: 0;
	animation: player-wait-in 0.25s ease-out 0.3s forwards;
}
.player-wait-art {
	width: 120px;
	height: 60px;
	overflow: visible;
}
.player-wait-carrot .body { fill: #ff6b35; }
.player-wait-carrot .greens { fill: #6fae7e; }
.player-wait-rabbit {
	fill: #f4f1ea;
	animation: player-wait-hop 0.62s cubic-bezier( 0.3, 0, 0.5, 1 ) infinite;
}
.player-wait-rabbit .eye { fill: #1d2a20; }
.player-wait-ground {
	fill: rgba( 0, 0, 0, 0.35 );
	transform-origin: 62px 15px;
	animation: player-wait-shadow 0.62s cubic-bezier( 0.3, 0, 0.5, 1 ) infinite;
}
.player-wait-dots i {
	font-style: normal;
	animation: player-wait-dot 1.2s steps( 1 ) infinite;
}
.player-wait-dots i:nth-child( 2 ) { animation-delay: 0.2s; }
.player-wait-dots i:nth-child( 3 ) { animation-delay: 0.4s; }
@keyframes player-wait-in { to { opacity: 1; } }
@keyframes player-wait-hop {
	0%, 100% { transform: translate( 0, 0 ); }
	45% { transform: translate( -3px, -11px ); }
	80% { transform: translate( 0, 0 ) scale( 1.04, 0.96 ); }
}
@keyframes player-wait-shadow {
	0%, 100% { transform: scale( 1 ); opacity: 1; }
	45% { transform: scale( 0.6 ); opacity: 0.5; }
}
@keyframes player-wait-dot {
	0% { opacity: 0; }
	30%, 100% { opacity: 1; }
}
@media ( prefers-reduced-motion: reduce ) {
	.player-wait-rabbit, .player-wait-ground, .player-wait-dots i { animation: none; }
	.player-wait { animation-duration: 0s; }
}
</style>
