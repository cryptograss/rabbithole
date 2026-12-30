/**
 * What now, next, instead and chase each do, said once: the legend behind the question mark (components/ChoiceHelp.vue)
 * and the words that come up over each button are these, wherever the four are offered.
 *
 * Justin, #connectome, 30 Dec 2026, 17:33Z: "I think we need some kind of tooltip / help for the 'now, next, instead,
 * chase' menu - it's a lot."
 *
 * What each says is what wiki/queue.js does: playTrackInDock, queueTrack, playInstead, trailToTrack.
 *
 * @param {?string} [title] The song on now.
 * @param {boolean} [last] Next and chase go behind everything lined up (components/WhereNext.vue).
 * @return {{now: string, next: string, instead: string, chase: string}}
 */
export function choicesSay( title, last = false ) {
	const on = title || 'this song';
	return {
		now: 'Plays right away. Anything lined up is cleared.',
		next: last ? 'Plays after everything lined up.' : 'Plays when ' + on + ' ends. Anything lined up comes after it.',
		instead: 'Plays right away, in the place of ' + on + '. This rabbithole leaves ' + on + ' out and won\'t pick it again. Anything you lined up stays.',
		chase: 'Digs a way there: songs in between, each sharing a picker with the one before. Starts ' +
			( last ? 'after everything lined up.' : 'when ' + on + ' ends.' ),
	};
}
