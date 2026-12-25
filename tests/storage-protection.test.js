import { expect, mock, test } from 'bun:test';
import { get } from 'svelte/store';
import { createProtection } from '../src/utils/storage-protection';

function setup(granted = false) {
	const flags = new Map();
	const persist = mock(async () => false);
	const browser = {
		navigator: { storage: { persisted: async () => granted, persist } },
		localStorage: {
			getItem: (key) => flags.get(key),
			setItem: (key, value) => flags.set(key, value),
		},
	};
	return { browser, persist, protection: createProtection(browser) };
}

test('inspection is silent and a denied request needs a manual retry, even after reload', async () => {
	const { browser, protection, persist } = setup();
	await protection.check();
	expect(persist).not.toHaveBeenCalled();
	await Promise.all([
		protection.check('automatic'),
		protection.check('automatic'),
	]);
	expect(get(protection)).toBe('denied');
	const next = createProtection(browser);
	await next.check('automatic');
	expect(persist).toHaveBeenCalledTimes(1);
	persist.mockResolvedValue(true);
	await next.check('retry');
	expect(get(next)).toBe('protected');
});

test('already protected storage never needs a request', async () => {
	const { protection, persist } = setup(true);
	await protection.check('automatic');
	expect(get(protection)).toBe('protected');
	expect(persist).not.toHaveBeenCalled();
});

test('blocked storage and permission errors do not prevent reading', async () => {
	const { protection, browser, persist } = setup();
	browser.localStorage = undefined;
	persist.mockRejectedValue(new Error('blocked'));
	await protection.check('automatic');
	await protection.check('automatic');
	expect(persist).toHaveBeenCalledTimes(1);
	expect(get(protection)).toBe('error');
});
