<script setup>
/*
 * The deliveries: everything delivery-kid pins, newest first, on shelves,
 * with a search. It was delivery-kid's own front page (Skyler and Justin,
 * 11 Dec 2026); here the player is beside it and stays there, so what is
 * pressed plays in the one player, with its graph (deliveries/config.js).
 */
import { computed, onMounted } from 'vue';

import { SHELVES } from '../../deliveries/catalog.js';
import { feedAddress } from '../../wiki/urls.js';
import { useDeliveriesStore } from '../../stores/deliveries.js';
import ChefArt from '../ChefArt.vue';
import DeliveryTile from './DeliveryTile.vue';

const deliveries = useDeliveriesStore();
onMounted( () => deliveries.load() );

/** The newest video leads, large, on the front of everything; a search or a shelf is a plain list. */
const hero = computed( () => ( deliveries.shelf === 'all' && ! deliveries.q.trim()
	? deliveries.items.find( ( i ) => i.kind === 'video' && ! i.warning && ! i.upright ) || null : null ) );
const rest = computed( () => deliveries.items.filter( ( i ) => i !== hero.value ) );
</script>

<template>
	<div class="dk">
		<header class="dk-head">
			<!--
				delivery-kid's own picture, the one on its button in the bar: this is where that button comes.
				It and the name are the way home from a shelf or a search: the front of everything, the search
				cleared (Justin, #rabbithole, 15 Dec 2026, 22:29Z).
			-->
			<a class="dk-home dk-home-chef" :href="feedAddress( 'all' )" aria-label="Deliveries: the front of everything"
				@click.prevent.stop="deliveries.home()"><ChefArt class="dk-chef" /></a>
			<div class="dk-head-words">
				<h1 class="dk-h1"><a class="dk-home" :href="feedAddress( 'all' )" @click.prevent.stop="deliveries.home()">Deliveries</a></h1>
				<p class="dk-sub">on <a href="/wiki/Cryptograss:Delivery-kid">delivery-kid</a></p>
			</div>
			<input v-model="deliveries.q" class="dk-search" type="search" placeholder="Search titles, pickers, rooms…" aria-label="Search the deliveries">
		</header>
		<nav class="dk-shelves" aria-label="Shelves">
			<button v-for="s in SHELVES" :key="s.key" type="button" class="dk-shelf" :class="{ on: deliveries.shelf === s.key }"
				@click="deliveries.front( s.key )">{{ s.label }}<span v-if="deliveries.counts[ s.key ]" class="dk-count">{{ deliveries.counts[ s.key ] }}</span></button>
			<span class="dk-send">
				<a href="/wiki/Special:DeliverVideo" target="_blank" rel="noopener">＋ Upload</a>
			</span>
		</nav>
		<p v-if="deliveries.failed && !deliveries.catalog" class="dk-note">PickiPedia did not answer ({{ deliveries.failed }}).
			<button type="button" class="dk-link" @click="deliveries.load( { again: true } )">Ask again</button></p>
		<p v-else-if="!deliveries.catalog" class="dk-note">Reading the deliveries…</p>
		<template v-else>
			<DeliveryTile v-if="hero" :key="hero.cid" :item="hero" hero />
			<p v-if="!deliveries.items.length" class="dk-note">Nothing here by that name.</p>
			<div class="dk-grid">
				<DeliveryTile v-for="item in rest" :key="item.cid" :item="item" />
			</div>
		</template>
	</div>
</template>
