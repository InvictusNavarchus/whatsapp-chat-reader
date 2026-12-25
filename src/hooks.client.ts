import { dev } from '$app/env';
import { installPrompt } from './utils/install';

export function init() {
	// The browser can offer installation before the uploader mounts or while reading.
	if (!dev) installPrompt.listen(window);
}
