import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { cfHeaders } from '@navarchus/cf-headers/vite';
import { securityHeadersPreset } from '@navarchus/cf-headers';
import { cloudflare } from '@cloudflare/vite-plugin';

function readGit(...args: string[]) {
	try {
		return execFileSync('git', ['--no-optional-locks', ...args], {
			cwd: __dirname,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
		}).trim();
	} catch {
		return undefined;
	}
}

function getBuildCommit() {
	const workersSha = process.env.WORKERS_CI_COMMIT_SHA?.trim();
	const ciSha =
		workersSha && /^[0-9a-f]{40}$/i.test(workersSha) ? workersSha : undefined;
	const gitMetadata = existsSync(path.join(__dirname, '.git'))
		? readGit('show', '-s', '--format=%H%n%cs', ciSha ?? 'HEAD')
		: undefined;
	const [gitSha, date] = gitMetadata?.split('\n') ?? [];
	const sha = ciSha ?? gitSha;
	if (!sha) return null;

	return {
		sha,
		date,
		hasLocalChanges: !ciSha && Boolean(readGit('status', '--porcelain')),
	};
}

export default defineConfig(() => {
	return {
		define: {
			__BUILD_COMMIT__: JSON.stringify(getBuildCommit()),
		},
		plugins: [
			react(),
			tailwindcss(),
			cloudflare(),
			cfHeaders({
				rules: [
					securityHeadersPreset('/*', {
						hsts: {
							preload: true,
						},
					}),
				],
			}),
		],
		resolve: {
			alias: {
				'@': path.resolve(__dirname, './src'),
			},
		},
	};
});
