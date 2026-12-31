/**
 * What now, next and chase each do, said once: the legend behind the question mark (components/ChoiceHelp.vue) and the
 * words that come up over each button are these, wherever the three are offered.
 *
 * Justin, #connectome, 30 Dec 2026, 17:33Z: "I think we need some kind of tooltip / help for the 'now, next, instead,
 * chase' menu - it's a lot." And 17:50Z: "I don't need "now" - I really only ever want "instead"", so now does what
 * instead did, and there are three; and chase "needs to go at the end of the rabbithole".
 *
 * What each says is what wiki/queue.js does: playInstead, queueTrack, trailToTrack.
 *
 * @param {?string} [title] The song on now.
 * @param {boolean} [last] Chase goes on the end, behind everything lined up (components/WhereNext.vue).
 * @param {number} [lined] How many are lined up: with none, the end is the song on now.
 * @return {{now: string, next: string, chase: string}}
 */
export function choicesSay( title, last = true, lined = 0 ) {
	const on = title || 'this song';
	return {
		now: 'Plays right away, in the place of ' + on + '. This rabbithole leaves ' + on + ' out and won\'t pick it again. Anything you lined up stays.',
		next: 'Plays when ' + on + ' ends. Anything you lined up comes after it.',
		chase: ( last && lined ? 'Goes on the end of your rabbithole, after the ' + ( lined === 1 ? 'one' : lined ) + ' lined up' : 'Goes right after ' + on ) +
			', with songs in between, each sharing a picker with the one before.',
	};
}
