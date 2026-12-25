import { writable } from 'svelte/store';
import { offlineStatus, setupFailed } from './offline-status';

export function createOfflineUpdates() {
	const { subscribe, set } = writable({
		status: 'Preparing offline access…',
		available: false,
		applying: false,
	});
	let apply = () => {};

	function start(browser: Window) {
		const workers = browser.navigator.serviceWorker;
		if (!workers) {
			set({
				status: 'Offline access unavailable in this browser.',
				available: false,
				applying: false,
			});
			return;
		}
		const controller = new AbortController();
		const { signal } = controller;

		function observe(registration: ServiceWorkerRegistration) {
			if (signal.aborted) return;
			let pending: ServiceWorker | undefined;
			let timer: number | undefined;

			function refresh(notice?: string) {
				if (pending?.state === 'redundant') reset();
				set({
					status: notice ?? offlineStatus(registration),
					available:
						!!registration.active &&
						registration.waiting?.state === 'installed',
					applying: !!pending,
				});
			}

			function reset() {
				browser.clearTimeout(timer);
				pending = undefined;
			}

			const watched = new WeakSet<ServiceWorker>();
			function watch() {
				for (const worker of [
					registration.installing,
					registration.waiting,
					registration.active,
				]) {
					if (!worker || watched.has(worker)) continue;
					watched.add(worker);
					worker.addEventListener('statechange', () => refresh(), { signal });
				}
				refresh();
			}

			apply = () => {
				const worker = registration.waiting;
				if (pending || !worker || worker.state !== 'installed') return;
				pending = worker;
				watch();
				const retry = () => {
					reset();
					refresh('Couldn’t apply the update. Try again.');
				};
				timer = browser.setTimeout(retry, 15000);
				try {
					worker.postMessage('apply-update');
				} catch {
					retry();
				}
			};
			workers.addEventListener(
				'controllerchange',
				() => {
					if (pending && workers.controller === pending) {
						reset();
						browser.location.reload();
					}
				},
				{ signal },
			);
			workers.addEventListener(
				'message',
				(event) => {
					if (
						pending &&
						event.source === pending &&
						event.data === 'other-tabs'
					) {
						reset();
						refresh('Close other Chat Reader windows and try again.');
					}
				},
				{ signal },
			);
			signal.addEventListener('abort', reset);
			registration.addEventListener('updatefound', watch, { signal });
			browser.addEventListener(
				'online',
				() => {
					void registration.update().catch(() => {
						// A failed download leaves the current offline copy in place.
					});
				},
				{ signal },
			);
			watch();
		}

		const registration = workers.controller
			? workers.ready
			: workers.register('/service-worker.js');
		registration.then(observe).catch(() => {
			if (!signal.aborted)
				set({ status: setupFailed, available: false, applying: false });
		});
		return () => {
			controller.abort();
			apply = () => {};
		};
	}

	return { subscribe, start, apply: () => apply() };
}

export const offline = createOfflineUpdates();
