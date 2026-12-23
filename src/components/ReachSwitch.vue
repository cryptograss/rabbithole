<script setup>
/*
 * The rocker that says where the rabbithole's next song comes from: records, shows, or both (Justin, #connectome,
 * 23 Dec 2026, 01:05Z; reach.js). Shaped as the traverse rocker is, and smaller.
 */
import { usePickerStore } from '../stores/picker.js';
import { REACHES } from '../reach.js';

const picker = usePickerStore();

const TIPS = {
	records: 'What plays next comes from records.',
	shows: 'What plays next comes from live shows.',
	both: 'What plays next comes from records first, then live shows.',
};
</script>

<template>
	<div class="reach-rocker" role="radiogroup" aria-label="What plays next comes from">
		<label v-for="r in REACHES" :key="r" class="traverse-pos reach-pos" :class="{ on: picker.reach === r }" :title="TIPS[ r ]">
			<input type="radio" name="reach-mode" :value="r" :checked="picker.reach === r" @change="picker.setReach( r )">
			<span>{{ r }}</span>
		</label>
	</div>
</template>
