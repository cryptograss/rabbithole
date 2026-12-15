/**
 * Where the picture is: one video element, and the two places it can stand.
 *
 * A video that is playing has its picture on its own page, large, while
 * that page is in the pane; anywhere else the reader goes -- a bacon
 * graph, a picker's page, the deliveries -- it follows them, small, in the
 * corner, and can be put away (Justin, #rabbithole, 15 Dec 2026, 18:36Z: "A
 * player that follows you around and gets out of the way, lets you browse
 * bacon graphs"). The page offers its stage here (PaneRelease.vue), and
 * VideoStage.vue moves the one element between the two; it is never made
 * twice, so the picture does not start over when the reader moves.
 */

import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';

export const useStageStore = defineStore( 'stage', () => {
	/** The stage a release's page offers, and whose it is. */
	const el = shallowRef( null );
	const cid = ref( null );
	/** Put away by the reader: the sound goes on, the corner is left clear. */
	const away = ref( false );

	function offer( element, forCid ) {
		el.value = element;
		cid.value = forCid;
	}

	function withdraw( element ) {
		if ( el.value === element ) {
			el.value = null;
			cid.value = null;
		}
	}

	return { el, cid, away, offer, withdraw };
} );
