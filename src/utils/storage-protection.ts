import { writable } from 'svelte/store';

const attemptKey = 'chat-storage-requested';
type Status =
	'unknown' | 'checking' | 'protected' | 'unprotected' | 'denied' | 'error';

export function createProtection(
	browser: Pick<Window, 'navigator' | 'localStorage'> = globalThis,
) {
	const { subscribe, set } = writable<Status>('unknown');
	let attempted = false;
	let pending = false;
	let revision = 0;

	async function check(action: 'inspect' | 'automatic' | 'retry' = 'inspect') {
		const storage = browser.navigator.storage;
		if (!storage || pending) return;
		// An earlier inspection must not overwrite a newer permission result.
		const inspecting = action === 'inspect';
		if (action === 'automatic' && attempted) return;
		const current = ++revision;
		if (!inspecting) {
			pending = true;
			set('checking');
		}
		try {
			const granted = await storage.persisted?.();
			if (current !== revision) return;
			if (granted) {
				set('protected');
				return;
			}
			const status = granted === false ? 'unprotected' : 'unknown';
			if (inspecting || !storage.persist) {
				set(status);
				return;
			}
			attempted = true;
			try {
				if (
					action === 'automatic' &&
					browser.localStorage.getItem(attemptKey)
				) {
					set(status);
					return;
				}
				browser.localStorage.setItem(attemptKey, '1');
			} catch {
				// When localStorage is blocked, remember the attempt for this page.
			}
			set((await storage.persist()) ? 'protected' : 'denied');
		} catch {
			if (current === revision) set(inspecting ? 'unknown' : 'error');
		} finally {
			if (!inspecting) pending = false;
		}
	}

	return { subscribe, check };
}

export const protection = createProtection();
