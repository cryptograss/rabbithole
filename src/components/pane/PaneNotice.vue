<script setup>
/*
 * What the pane says when it has no article: that one is on its way, that
 * it could not be had, or that the wiki has none by that name yet. A page
 * that failed keeps its way out -- the wiki itself may well have it -- and
 * a page nobody has written has the wiki's own offer to write it.
 */
import { computed } from 'vue';
import { wikiPath } from '../../wiki/urls.js';

const props = defineProps( {
	kind: { type: String, required: true },
	title: { type: String, required: true },
} );

const href = computed( () => wikiPath( props.title ) );
</script>

<template>
	<div class="pane-loading">
		<template v-if="kind === 'loading'">Loading {{ title }}…</template>
		<template v-else-if="kind === 'nopage'">PickiPedia has no page for {{ title }} yet — <a :href="href">write one</a>.</template>
		<template v-else>Could not load {{ title }} — <a :href="href">open it directly</a>.</template>
	</div>
</template>
