import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

function readGit(...args: string[]) {
	try {
		return execFileSync('git', ['--no-optional-locks', ...args], {
			cwd: import.meta.dirname,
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
	const gitMetadata = existsSync(path.join(import.meta.dirname, '.git'))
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

export default defineConfig({
	define: { __BUILD_COMMIT__: JSON.stringify(getBuildCommit()) },
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter({ pages: 'dist', assets: 'dist' }),
			files: { assets: 'public' },
			serviceWorker: { register: false },
		}),
	],
});
