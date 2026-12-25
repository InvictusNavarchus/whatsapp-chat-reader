import { version } from '$app/env';
import { assets, immutable, prerendered } from '$app/manifest';
import { self } from '$app/service-worker';

const prefix = 'wa-reader-';
const name = prefix + version;
const paths = new Set(
	[...immutable, ...assets, ...prerendered]
		.map(({ path }) => new URL(path, self.registration.scope).pathname)
		.filter((path) => path !== '/og-image.png'),
);

self.addEventListener('install', (event) => {
	// A partial download must never replace a working offline copy.
	const requests = Array.from(
		paths,
		(path) =>
			new Request(new URL(path, self.location.origin), { cache: 'reload' }),
	);
	event.waitUntil(
		self.caches.open(name).then((cache) => cache.addAll(requests)),
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			await self.clients.claim();
			const names = await self.caches.keys();
			await Promise.all(
				names
					.filter((key) => key.startsWith(prefix) && key !== name)
					.map((key) => self.caches.delete(key)),
			);
		})(),
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (
		request.method !== 'GET' ||
		url.origin !== self.location.origin ||
		!paths.has(url.pathname)
	)
		return;
	event.respondWith(
		self.caches
			.match(url.pathname, { cacheName: name })
			.then((response) => response ?? fetch(request)),
	);
});

self.addEventListener('message', (event) => {
	const source = event.source;
	if (event.data !== 'apply-update' || !source || !('id' in source)) return;
	event.waitUntil(
		(async () => {
			// Other tabs may still need the old parser bundle for a new import.
			const windows = await self.clients.matchAll({
				type: 'window',
				includeUncontrolled: true,
			});
			if (windows.some((client) => client.id !== source.id)) {
				source.postMessage('other-tabs');
				return;
			}
			await self.skipWaiting();
		})(),
	);
});
