<script setup>
/*
 * The flac to keep, under Webamp: this track's, and its whole record's.
 *
 * Justin, #connectome, 8 Dec 2026, 07:06Z: "if you're listening to an ogg
 * track on rabbithole, we need a "Download this track (flac)" button, and a
 * "Download this whole dang record (flac)" button". The words on them are
 * his. Each is a plain link to delivery-kid's gateway, which answers as an
 * attachment (wiki/download.js), so the browser keeps the file and the song
 * plays on.
 *
 * The record's button waits for the gateway to say the record has a folder
 * of flacs; its size comes after, from the tracks' own Release pages, and
 * the button does not wait for it. In the bar along the bottom there is no
 * room for the words: two short ones stand beside the tab of your
 * rabbithole, with the whole of it in their titles.
 */
import { computed, ref, watch } from 'vue';
import { useSongStore } from '../stores/song.js';
import { trackFlac, recordFlac, hasFlacFolder, recordFlacBytes, sizeSaid } from '../wiki/download.js';

const songs = useSongStore();

const track = computed( () => trackFlac( songs.current ) );
const trackSize = computed( () => ( track.value ? sizeSaid( track.value.size ) : '' ) );

const record = ref( null );
watch( () => songs.album, async ( album ) => {
	record.value = null;
	const r = recordFlac( album );
	if ( ! r || ! ( await hasFlacFolder( album.cid ) ) || songs.album !== album ) {
		return;
	}
	record.value = { ...r, size: '' };
	const bytes = await recordFlacBytes( album );
	if ( songs.album === album && record.value ) {
		record.value = { ...record.value, size: sizeSaid( bytes ) };
	}
}, { immediate: true } );

const trackTitle = computed( () => ( track.value
	? 'Download this track (flac): ' + track.value.name + ( trackSize.value ? ', ' + trackSize.value : '' )
	: '' ) );
const recordTitle = computed( () => ( record.value
	? 'Download this whole dang record (flac): ' + record.value.tracks + ' flac files in one .tar'
		+ ( record.value.size ? ', about ' + record.value.size : '' )
	: '' ) );
</script>

<template>
	<div v-if="track || record" class="rh-downloads">
		<a v-if="track" id="rh-download-track" class="rh-download" :href="track.href" :download="track.name"
			:title="trackTitle" :aria-label="trackTitle">
			<span class="rh-download-mark" aria-hidden="true">⬇</span>
			<span class="rh-download-long">Download this track (flac)</span>
			<span class="rh-download-short">track</span>
			<span v-if="trackSize" class="rh-download-size">{{ trackSize }}</span>
		</a>
		<a v-if="record" id="rh-download-record" class="rh-download" :href="record.href" :download="record.name"
			:title="recordTitle" :aria-label="recordTitle">
			<span class="rh-download-mark" aria-hidden="true">⬇</span>
			<span class="rh-download-long">Download this whole dang record (flac)</span>
			<span class="rh-download-short">record</span>
			<span v-if="record.size" class="rh-download-size">{{ record.size }}</span>
		</a>
	</div>
</template>
