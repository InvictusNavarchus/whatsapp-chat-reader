import { get, writable } from 'svelte/store';

type InstallPrompt = Event & { prompt(): Promise<unknown> };

export function createInstallPrompt() {
	const prompt = writable<InstallPrompt | null>(null);

	function listen(browser: Window) {
		if (browser.matchMedia('(display-mode: standalone)').matches) return;
		browser.addEventListener('beforeinstallprompt', (event) => {
			if (!('prompt' in event) || typeof event.prompt !== 'function') return;
			event.preventDefault();
			prompt.set(event as InstallPrompt);
		});
		browser.addEventListener('appinstalled', () => prompt.set(null));
	}

	async function install() {
		const event = get(prompt);
		if (!event) return;
		// A browser prompt can only be used once, even after dismissal.
		prompt.set(null);
		await event.prompt();
	}

	return { subscribe: prompt.subscribe, listen, install };
}

export const installPrompt = createInstallPrompt();
