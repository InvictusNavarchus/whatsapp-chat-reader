import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'whatsapp-chat-reader',
		compatibilityDate: '2026-07-10',
		workersDev: true,
		previewUrls: true,
		observability: { enabled: true },
	},
});
