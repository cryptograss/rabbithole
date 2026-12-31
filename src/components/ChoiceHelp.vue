<script setup>
/*
 * A question mark by the ×, and behind it what now, next and chase each do, a line apiece (Justin, #connectome, 30 Dec
 * 2026, 17:33Z: "I think we need some kind of tooltip / help for the 'now, next, instead, chase' menu - it's a lot"; now
 * does what instead did since 17:50Z). The buttons had words of their own only under a mouse held still, so a phone had
 * none.
 *
 * Folded each time the question is asked: whoever knows the three isn't made to read them again.
 */
import { computed, ref } from 'vue';
import { choicesSay } from '../wiki/choices.js';
import { linedUp } from '../wiki/queue.js';

const props = defineProps( {
	/** The song on now, by name. */
	title: { type: String, default: null },
	/** Chase goes behind everything lined up (WhereNext.vue). */
	last: { type: Boolean, default: true },
	/** Which of the three are offered, in the order they stand. */
	which: { type: Array, default: () => [ 'now', 'next', 'chase' ] },
	/** Chase's button is the rabbit (ShowMenu.vue), so the rabbit stands by its word here. */
	rabbit: { type: Boolean, default: false },
} );

const open = ref( false );
const says = computed( () => choicesSay( props.title, props.last, linedUp().length ) );
</script>

<template>
	<button class="choice-help-ask" type="button" title="What each of these does" aria-label="What each of these does"
		:aria-expanded="open" @click="open = ! open">?</button>
	<dl v-if="open" class="choice-help">
		<template v-for="k in which" :key="k">
			<dt>{{ k }}<span v-if="rabbit && k === 'chase'" class="choice-help-rabbit" aria-hidden="true"><span class="show-menu-rabbit">🐇</span></span></dt>
			<dd>{{ says[ k ] }}</dd>
		</template>
	</dl>
</template>
