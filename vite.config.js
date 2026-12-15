import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

/*
 * Rabbithole is an installable app, served at /rabbithole/ on pickipedia.xyz
 * from the dist/ this builds (maybelle-config, rabbithole-shell role). The
 * wiki's API is same-origin there, so every request in the app is a relative
 * path; in development the same paths are proxied to the real wiki below.
 */

const WIKI = 'https://pickipedia.xyz';

const proxied = ( paths, extra = {} ) => Object.fromEntries(
	paths.map( ( p ) => [ p, { target: WIKI, changeOrigin: true, secure: true, ...extra } ] )
);

/*
 * The app's other addresses, in development, as the wiki's Caddy serves them (maybelle-config, pickipedia-vps):
 * /delivery-kid (the deliveries; src/shell.js FEED_PATH) and /bacon (the graph's; src/shell.js) are the app
 * itself. A frame asks for the graph's own page by naming its host (?host=), and that goes on to the wiki through
 * the proxy below. Without this a reload at /bacon here was answered by the deployed app, not the one being built.
 */
const otherDoors = {
	name: 'rabbithole-other-doors',
	configureServer( server ) {
		server.middlewares.use( ( req, res, next ) => {
			const url = new URL( req.url || '/', 'http://dev' );
			const graph = /^\/bacon(\/|$)/.test( url.pathname ) && ! url.searchParams.has( 'host' );
			if ( graph || /^\/delivery-kid\/?$/.test( url.pathname ) ) {
				req.url = '/rabbithole/' + url.search;
			}
			next();
		} );
	},
};

export default defineConfig( {
	base: '/rabbithole/',

	plugins: [
		otherDoors,
		vue(),
		VitePWA( {
			registerType: 'autoUpdate',
			includeAssets: [ 'icons/apple-touch-icon.png' ],
			manifest: {
				name: 'Rabbithole',
				short_name: 'Rabbithole',
				description: 'Discover music by connections, not algorithms. Follow the people who played on a record down the rabbithole.',
				theme_color: '#4a7c59',
				background_color: '#f5f5f5',
				display: 'standalone',
				orientation: 'any',
				icons: [
					{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
					{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
					{ src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
				],
			},
			workbox: {
				// Webamp's vendored bundle is 1.6 MB; the default cap is 2 MB,
				// which leaves no room for it to grow.
				maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
				globPatterns: [ '**/*.{js,css,html,png,svg,ico,woff2}' ],
				// hls.js plays a video's picture, which needs the network anyway: it is fetched when a video is
				// first played (VideoStage.vue), not kept ahead of time for every reader.
				globIgnores: [ 'vendor/hls.min.js' ],
				// A deep link inside the app's own scope opens the app. The
				// wiki's paths (/wiki/, /api.php) are outside /rabbithole/ and
				// never reach this worker.
				navigateFallback: '/rabbithole/index.html',
				runtimeCaching: [
					{
						// Release pages, metadata, parsed articles: fresh when
						// the network is there, the last copy when it is not.
						urlPattern: ( { url } ) => url.pathname === '/api.php',
						handler: 'NetworkFirst',
						method: 'GET',
						options: {
							cacheName: 'wiki-api',
							networkTimeoutSeconds: 6,
							expiration: { maxEntries: 400, maxAgeSeconds: 7 * 24 * 3600 },
						},
					},
					{
						// MediaWiki's stylesheets for the pane, and its images.
						urlPattern: ( { url } ) => url.pathname === '/load.php' || url.pathname.startsWith( '/images/' ),
						handler: 'StaleWhileRevalidate',
						options: { cacheName: 'wiki-assets', expiration: { maxEntries: 200 } },
					},
					{
						// Waveform peaks from delivery-kid never change for a CID.
						urlPattern: ( { url } ) => url.hostname === 'delivery-kid.pickipedia.xyz' && url.pathname.startsWith( '/peaks/' ),
						handler: 'CacheFirst',
						options: { cacheName: 'peaks', expiration: { maxEntries: 200, maxAgeSeconds: 90 * 24 * 3600 } },
					},
					{
						// The web fonts.
						urlPattern: ( { url } ) => url.hostname.endsWith( 'gstatic.com' ) || url.hostname.endsWith( 'googleapis.com' ),
						handler: 'CacheFirst',
						options: { cacheName: 'fonts', expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 3600 } },
					},
					// The audio itself is not cached by the worker: it streams
					// from the IPFS gateway with range requests, and a 30 MB
					// FLAC in the cache is a decision a person should make.
					// Bring-your-own-files and remoteStorage come next.
				],
			},
		} ),
	],

	build: {
		outDir: 'dist',
		sourcemap: true,
	},

	server: {
		port: 5173,
		allowedHosts: [
			'justin0.hunter.pickipedia.xyz',
			'justin1.hunter.pickipedia.xyz',
			'justin2.hunter.pickipedia.xyz',
			'skyler0.hunter.pickipedia.xyz',
			'skyler1.hunter.pickipedia.xyz',
			'skyler2.hunter.pickipedia.xyz',
			'magent0.hunter.pickipedia.xyz',
			'localhost',
			'127.0.0.1',
		],
		proxy: {
			...proxied( [ '/api.php', '/index.php', '/load.php', '/wiki', '/images', '/resources', '/extensions', '/assets', '/bacon', '/skins' ] ),
			'/piki': {
				target: WIKI,
				changeOrigin: true,
				secure: true,
				rewrite: ( path ) => path.replace( /^\/piki/, '' ),
			},
		},
	},
} );
