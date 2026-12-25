import { expect, mock, test } from 'bun:test';
import { get } from 'svelte/store';
import { createInstallPrompt } from '../src/utils/install';

function setup(standalone = false) {
	const browser = Object.assign(new EventTarget(), {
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

test('the app waits for an install offer and consumes it once on click', async () => {
	const { install, offer } = setup();
	expect(get(install)).toBeNull();
	const event = offer();
	expect(event.defaultPrevented).toBe(true);
	expect(event.prompt).not.toHaveBeenCalled();
	expect(get(install)).toBe(event);
	await Promise.all([install.install(), install.install()]);
	expect(event.prompt).toHaveBeenCalledTimes(1);
	expect(get(install)).toBeNull();
	const next = offer();
	expect(get(install)).toBe(next);
});

test('installation from the browser menu clears a pending offer', () => {
	const { browser, install, offer } = setup();
	offer();
	browser.dispatchEvent(new Event('appinstalled'));
	expect(get(install)).toBeNull();
});

test('standalone windows never offer to install again', () => {
	const { install, offer } = setup(true);
	expect(offer().defaultPrevented).toBe(false);
	expect(get(install)).toBeNull();
});
