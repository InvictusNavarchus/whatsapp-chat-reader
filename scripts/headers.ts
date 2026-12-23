import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { securityHeadersPreset, writeHeadersFile } from '@navarchus/cf-headers';

const html = await readFile('dist/index.html', 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const hashes = scripts
	.filter(([, attributes]) => !/\bsrc=/.test(attributes))
	.map(
		([, , body]) =>
			`'sha256-${createHash('sha256').update(body).digest('base64')}'`,
	);
await writeHeadersFile({
	outDir: 'dist',
	rules: [
		securityHeadersPreset('/*', {
			hsts: { preload: true },
			csp: {
				defaultSrc: ["'self'"],
				fontSrc: ["'self'", 'data:'],
				imgSrc: ["'self'", 'data:'],
				scriptSrc: ["'self'", ...hashes],
				styleSrc: ["'self'", "'unsafe-inline'"],
				objectSrc: ["'none'"],
				baseUri: ["'self'"],
				frameAncestors: ["'none'"],
			},
		}),
	],
});
