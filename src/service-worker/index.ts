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

// Only activated releases get a marker. Its body survives worker restarts and
// points to the version a window could have loaded just before skipWaiting().
const previousKey = '/.wa-reader-previous';

async function activate() {
	const releases = (await self.caches.keys()).filter((key) =>
		key.startsWith(prefix),
	);
	const index = releases.indexOf(name);
	if (index < 0) return;
	const older = releases.slice(0, index).reverse();
	let previous = '';
	for (const cacheName of older) {
		if (await self.caches.match(previousKey, { cacheName })) {
			previous = cacheName;
			break;
		}
	}
	const current = await self.caches.open(name);
	await current.put(previousKey, new Response(previous));
	await self.clients.claim();
	await Promise.all(
		older
			.filter((key) => key !== previous)
			.map((key) => self.caches.delete(key)),
	);
}

self.addEventListener('activate', (event) => {
	event.waitUntil(activate());
});

async function previousAsset(path: string) {
	const marker = await self.caches.match(previousKey, { cacheName: name });
	const previous = await marker?.text();
	if (previous) return self.caches.match(path, { cacheName: previous });
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== self.location.origin) return;
	const path = url.pathname;
	// Only content-hashed bundles can be served from a previous release.
	if (!paths.has(path) && !path.startsWith('/_app/immutable/')) return;
	const cached = paths.has(path)
		? self.caches.match(path, { cacheName: name })
		: previousAsset(path);
	event.respondWith(cached.then((response) => response ?? fetch(request)));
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
