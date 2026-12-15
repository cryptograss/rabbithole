/**
 * Where the deliveries read from. Each host named once.
 *
 * This was delivery-kid's own front end, served from its own name
 * (maybelle-config, delivery-kid/frontend). It moved here on 15 Dec 2026
 * (Justin, #rabbithole, 18:36Z: "if you navigate in through the delivery-kid
 * frontend, and you play a video that has metadata, etc., you end up in
 * exactly the same state as if you had played it through rabbithole/bacon"),
 * which a page on another origin could not be: it could not frame a graph,
 * and what it played was not what Rabbithole was playing.
 */

/** PickiPedia: every Release's page, which is the catalog. Asked as anyone, from anywhere (origin=*). */
export const WIKI = 'https://pickipedia.xyz';

/** delivery-kid's IPFS gateway: the streams, the files, the posters. */
export const GATEWAY = 'https://ipfs.delivery-kid.pickipedia.xyz';

/** delivery-kid itself: a video's sound as one file, a video as one file (/download/<cid>/audio, /video). */
export const DELIVERY = 'https://delivery-kid.pickipedia.xyz';

/** magenta: what was said of a release on Tidings (/api/wiki/tiding/, open to any page). */
export const MAGENTA = 'https://magenta.pickipedia.xyz';

/** Rabbithole, on the wiki's origin: kept for the links catalog.js still makes for a page elsewhere. */
export const RABBITHOLE = WIKI + '/rabbithole/';

/** The Release namespace on the wiki. */
export const RELEASE_NS = 3004;
