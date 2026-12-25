import { expect, mock, test } from 'bun:test';
import { get } from 'svelte/store';
import { createInstallPrompt } from '../src/utils/install';

function setup(standalone = false) {
	const browser = Object.assign(new EventTarget(), {
		navigator: {},
		matchMedia: () => ({ matches: standalone }),
	});
	const install = createInstallPrompt();
	install.listen(browser);
	function offer() {
		const event = Object.assign(
			new Event('beforeinstallprompt', { cancelable: true }),
			{
				prompt: mock(async () => ({ outcome: 'dismissed' })),
			},
		);
		browser.dispatchEvent(event);
		return event;
	}
	return { browser, install, offer };
}

test('manual instructions give way to a native offer and return after dismissal', async () => {
	const { install, offer } = setup();
	expect(await install.install()).toBe('manual');
	const event = offer();
	expect(event.defaultPrevented).toBe(true);
	expect(event.prompt).not.toHaveBeenCalled();
	expect(get(install)).toBe(event);
	expect(await install.install()).toBe('prompted');
	expect(event.prompt).toHaveBeenCalledTimes(1);
	expect(await install.install()).toBe('manual');
	const next = offer();
	expect(get(install)).toBe(next);
});

test('installation from the browser menu clears a pending offer', () => {
	const { browser, install, offer } = setup();
	offer();
	browser.dispatchEvent(new Event('appinstalled'));
	expect(get(install)).toBe('hidden');
});

test('standalone windows never offer to install again', () => {
	const { install, offer } = setup(true);
	expect(offer().defaultPrevented).toBe(false);
	expect(get(install)).toBe('hidden');
});

test('a rejected prompt falls back to installation instructions', async () => {
	const { offer, install } = setup();
	offer().prompt.mockRejectedValue(new Error('unavailable'));
	expect(await install.install()).toBe('manual');
	expect(get(install)).toBe('manual');
});

test('iOS home screen launches hide the installation action', () => {
	const install = createInstallPrompt();
	install.listen({
		navigator: { standalone: true },
		matchMedia: () => ({ matches: false }),
	});
	expect(get(install)).toBe('hidden');
});
