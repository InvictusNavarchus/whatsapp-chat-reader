/// <reference types="vite/client" />

declare const __BUILD_COMMIT__: {
	sha: string;
	date?: string;
	hasLocalChanges: boolean;
} | null;
