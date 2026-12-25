export const setupFailed =
	'Offline setup failed. Reload while online to retry.';

export function offlineStatus({
	active,
	installing,
	waiting,
}: ServiceWorkerRegistration) {
	if (active?.state === 'activated') {
		return waiting?.state === 'installed'
			? 'An update is ready.'
			: 'Ready to use offline';
	}
	// The first worker passes through waiting without an active predecessor.
	if (
		active?.state === 'activating' ||
		waiting ||
		installing?.state === 'installing'
	) {
		return 'Preparing offline access…';
	}
	return setupFailed;
}
