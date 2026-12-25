import { beforeEach, expect, mock, test } from 'bun:test';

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
		keys: async () => [
			'wa-reader-old',
			'wa-reader-previous',
			'wa-reader-skipped',
			'wa-reader-current',
			'unrelated',
			'wa-reader-installing',
		],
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

beforeEach(() => {
	worker.caches.delete.mockClear();
});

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

test('another reader tab prevents immediate activation', async () => {
	const source = { id: 'home', postMessage: mock() };
	const apply = () => dispatch('message', { data: 'apply-update', source });
	worker.clients.matchAll.mockResolvedValue([source, { id: 'reader' }]);
	await apply();
	expect(source.postMessage).toHaveBeenCalledWith('other-tabs');
	expect(worker.skipWaiting).not.toHaveBeenCalled();
	worker.clients.matchAll.mockResolvedValue([source]);
	await apply();
	expect(worker.skipWaiting).toHaveBeenCalledTimes(1);
});

test('activation keeps the last active release across skipped builds and limits fallback to hashed assets', async () => {
	const marker = '/.wa-reader-previous';
	const parser = '/_app/immutable/workers/old-parser.js';
	const entries = new Map([
		['wa-reader-old', new Map([[marker, '']])],
		[
			'wa-reader-previous',
			new Map([
				[marker, 'wa-reader-old'],
				[parser, 'old parser'],
				['/', 'old page'],
			]),
		],
		['wa-reader-current', new Map([['/', 'new page']])],
	]);
	worker.caches.match.mockImplementation(async (path, { cacheName }) => {
		const body = entries.get(cacheName)?.get(path);
		if (body !== undefined) return new Response(body);
	});
	worker.caches.open.mockImplementation(async (name) => ({
		put: async (key, response) =>
			entries.get(name).set(key, await response.text()),
	}));
	await dispatch('activate');
	expect(worker.caches.delete.mock.calls).toEqual([
		['wa-reader-skipped'],
		['wa-reader-old'],
	]);
	const read = async (path) => {
		let response;
		listeners.fetch({
			request: new Request(new URL(path, origin)),
			respondWith: (result) => {
				response = result;
			},
		});
		return (await response).text();
	};
	expect(await read(parser)).toBe('old parser');
	expect(await read('/')).toBe('new page');
});
