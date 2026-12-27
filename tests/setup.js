/**
 * Every test starts with the order the rabbithole reaches for records, shows and talks in fixed: records, then
 * shows, then talks, as the rocker's "both" was (src/reach.js drawBy). A test of the draw itself fixes its own.
 */
import { beforeEach } from 'vitest';
import { drawBy } from '../src/reach.js';

beforeEach( () => {
	drawBy( () => 0 );
} );
