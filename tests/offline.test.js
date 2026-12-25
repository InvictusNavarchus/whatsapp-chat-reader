import { expect, mock, test } from 'bun:test';

const listeners = {};
const origin = 'https://reader.example';
const worker = {
	location: { origin },
	registration: { scope: `${origin}/` },
	addEventListener: (type, listener) => {
		listeners[type] = listener;
	},
	clients: { claim: mock(), matchAll: mock() },
	skipWaiting: mock(),
	caches: {
		open: mock(),
		match: mock(),
		keys: async () => ['wa-reader-old', 'wa-reader-current', 'unrelated'],
		delete: mock(),
	},
};

mock.module('$app/env', () => ({ version: 'current' }));
mock.module('$app/service-worker', () => ({ self: worker }));
mock.module('$app/manifest', () => ({
	prerendered: [{ path: '' }],
	immutable: [{ path: '_app/immutable/workers/parser.js' }],
	assets: [{ path: 'site.webmanifest' }, { path: 'og-image.png' }],
}));
// Resolve at runtime so the DOM typechecker does not load the WebWorker entry.
await import(new URL('../src/service-worker/index.ts', import.meta.url).href);

function dispatch(type, data = {}) {
	let work;
	listeners[type]({
		...data,
		waitUntil: (promise) => {
			work = promise;
		},
	});
	return work;
}

test('offline installation requires the home page and parser to download together', async () => {
	const addAll = mock(async () => {
		throw Error('missing parser');
	});
	worker.caches.open.mockResolvedValue({ addAll });
	await expect(dispatch('install')).rejects.toThrow('missing parser');
	expect(addAll.mock.calls[0][0].map((r) => r.url)).toEqual([
		`${origin}/_app/immutable/workers/parser.js`,
		`${origin}/site.webmanifest`,
		`${origin}/`,
	]);
	expect(worker.caches.delete).not.toHaveBeenCalled();
});

test('only app assets and the home page use the release cache', async () => {
	const respondWith = mock();
	worker.caches.match.mockResolvedValue(new Response('cached'));
	for (const url of [
		`${origin}/?source=home`,
		`${origin}/other`,
		'https://other.example/',
	]) {
		listeners.fetch({ request: new Request(url), respondWith });
	}
	expect(respondWith).toHaveBeenCalledTimes(1);
	expect(worker.caches.match).toHaveBeenCalledWith('/', {
		cacheName: 'wa-reader-current',
	});
});

test('another reader tab prevents immediate activation and only obsolete app caches are removed', async () => {
	const source = { id: 'home', postMessage: mock() };
	const apply = () => dispatch('message', { data: 'apply-update', source });
	worker.clients.matchAll.mockResolvedValue([source, { id: 'reader' }]);
	await apply();
	expect(source.postMessage).toHaveBeenCalledWith('other-tabs');
	expect(worker.skipWaiting).not.toHaveBeenCalled();
	worker.clients.matchAll.mockResolvedValue([source]);
	await apply();
	expect(worker.skipWaiting).toHaveBeenCalledTimes(1);
	await dispatch('activate');
	expect(worker.caches.delete.mock.calls).toEqual([['wa-reader-old']]);
});
