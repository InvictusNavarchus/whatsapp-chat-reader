import { expect, test } from 'bun:test';
import { offlineStatus, setupFailed } from '../src/utils/offline-status';

test('first installation stays pending through waiting and activation', () => {
	for (const registration of [
		{ installing: { state: 'installing' } },
		{ waiting: { state: 'installed' } },
		{ active: { state: 'activating' } },
	]) {
		expect(offlineStatus(registration)).toBe('Preparing offline access…');
	}
	expect(offlineStatus({})).toBe(setupFailed);
	expect(offlineStatus({ installing: { state: 'redundant' } })).toBe(
		setupFailed,
	);
});

test('a waiting update implies a working offline copy only after first activation', () => {
	const active = { state: 'activated' };
	expect(offlineStatus({ active })).toBe('Ready to use offline');
	expect(offlineStatus({ active, waiting: { state: 'installed' } })).toBe(
		'An update is ready.',
	);
});
