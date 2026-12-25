<script lang="ts">
import { dev } from '$app/env';
import { installPrompt } from '../utils/install';
import { offline } from '../utils/offline-updates';

let installFailed = $state(false);

async function install() {
	installFailed = false;
	try {
		await installPrompt.install();
	} catch {
		installFailed = true;
	}
}
</script>

{#if !dev}
	<div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-base pt-3">
		<span role="status">{$offline.status}</span>
		{#if $installPrompt}
			<button type="button" class="min-h-11 font-medium text-text-brand underline" onclick={install}>
				Install app
			</button>
		{:else if installFailed}
			<span role="status">Couldn’t open the install prompt. Try your browser’s menu.</span>
		{/if}
		{#if $offline.available || $offline.applying}
			<button type="button" class="min-h-11 font-medium text-text-brand underline"
				disabled={$offline.applying} onclick={offline.apply}>
				{$offline.applying ? 'Updating…' : 'Update now'}
			</button>
		{/if}
	</div>
{/if}
