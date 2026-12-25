import { expect, mock, test } from 'bun:test';
import { get } from 'svelte/store';
import { createOfflineUpdates } from '../src/utils/offline-updates';

function waitingWorker() {
	return Object.assign(new EventTarget(), {
		state: 'installed',
		postMessage: mock(),
	});
}

async function setup() {
	const waiting = waitingWorker();
	const registration = Object.assign(new EventTarget(), {
		active: Object.assign(new EventTarget(), { state: 'activated' }),
		waiting,
	});
	const workers = Object.assign(new EventTarget(), {
		controller: registration.active,
		ready: Promise.resolve(registration),
	});
	const reload = mock();
	let timeout;
	const browser = Object.assign(new EventTarget(), {
		navigator: { serviceWorker: workers },
		location: { reload },
		setTimeout: (retry) => {
			timeout = retry;
		},
		clearTimeout: () => {
			timeout = undefined;
		},
	});
	const updates = createOfflineUpdates();
	const stop = updates.start(browser);
	await workers.ready;
	updates.apply();
	expect(waiting.postMessage).toHaveBeenCalledWith('apply-update');
	expect(get(updates).applying).toBe(true);
	return {
		updates,
		waiting,
		registration,
		workers,
		reload,
		stop,
		expire: () => timeout(),
	};
}

test('an update survives the uploader unsubscribing through activation', async () => {
	const { updates, workers, waiting, reload, stop } = await setup();
	const unsubscribe = updates.subscribe(() => {});
	unsubscribe();
	waiting.state = 'activating';
	waiting.dispatchEvent(new Event('statechange'));
	expect(get(updates).applying).toBe(true);
	workers.controller = waiting;
	workers.dispatchEvent(new Event('controllerchange'));
	expect(reload).toHaveBeenCalledTimes(1);
	stop();
});

test('a worker already waiting at startup can be superseded during an update', async () => {
	const { updates, waiting, registration } = await setup();
	registration.installing = waitingWorker();
	registration.installing.state = 'installing';
	registration.dispatchEvent(new Event('updatefound'));
	waiting.state = 'redundant';
	waiting.dispatchEvent(new Event('statechange'));
	expect(get(updates).applying).toBe(false);
	registration.waiting = registration.installing;
	registration.installing = null;
	registration.waiting.state = 'installed';
	registration.waiting.dispatchEvent(new Event('statechange'));
	expect(get(updates).available).toBe(true);
	updates.apply();
	expect(registration.waiting.postMessage).toHaveBeenCalledTimes(1);
});

test('a missing response releases the uploader and a late controller change does not reload', async () => {
	const { updates, waiting, workers, expire, reload } = await setup();
	expire();
	expect(get(updates).applying).toBe(false);
	workers.controller = waiting;
	workers.dispatchEvent(new Event('controllerchange'));
	expect(reload).not.toHaveBeenCalled();
});
