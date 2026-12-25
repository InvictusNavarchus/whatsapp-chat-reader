import { get, writable } from 'svelte/store';

type InstallPrompt = Event & { prompt(): Promise<unknown> };

export function createInstallPrompt() {
	// No native offer is normal in browsers that install through their menus.
	const prompt = writable<InstallPrompt | 'manual' | 'hidden'>('hidden');

	function listen(browser: Window) {
		const navigator = browser.navigator;
		if (
			browser.matchMedia('(display-mode: standalone)').matches ||
			('standalone' in navigator && navigator.standalone === true)
		)
			return;

		prompt.set('manual');
		browser.addEventListener('beforeinstallprompt', (event) => {
			if (!('prompt' in event) || typeof event.prompt !== 'function') return;
			event.preventDefault();
			prompt.set(event as InstallPrompt);
		});
		browser.addEventListener('appinstalled', () => prompt.set('hidden'));
	}

	async function install() {
		const event = get(prompt);
		if (typeof event === 'string') return event;
		// A browser prompt can only be used once, even after dismissal.
		prompt.set('manual');
		try {
			await event.prompt();
			return 'prompted';
		} catch {
			return 'manual';
		}
	}

	return { subscribe: prompt.subscribe, listen, install };
}

export const installPrompt = createInstallPrompt();
