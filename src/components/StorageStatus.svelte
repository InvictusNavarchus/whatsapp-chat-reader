<script lang="ts">
import { onMount } from 'svelte';
import { protection } from '../utils/storage-protection';
import OfflineStatus from './OfflineStatus.svelte';

function size(bytes: number) {
	return bytes >= 2 ** 30
		? `${(bytes / 2 ** 30).toFixed(1)} GiB`
		: bytes >= 2 ** 20
			? `${(bytes / 2 ** 20).toFixed(1)} MiB`
			: `${Math.ceil(bytes / 1024)} KiB`;
}

let { chatCount }: { chatCount: number } = $props();
let usage = $state('Estimate unavailable');
let storage = $state<StorageManager>();
onMount(() => {
	storage = navigator.storage;
	void protection.check();
});
// A save or deletion changes the site-wide estimate.

$effect(() => {
	void chatCount;
	let active = true;
	storage
		?.estimate?.()
		.then(({ usage: used, quota }) => {
			if (active && used !== undefined && quota)
				usage = `About ${size(used)} of ${size(quota)} used`;
		})
		.catch(() => {
			if (active) usage = 'Estimate unavailable';
		});
	return () => {
		active = false;
	};
});
</script>
<section class="mt-6 w-full rounded-2xl border border-border-base bg-surface p-4 text-sm text-text-secondary">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h3 class="font-semibold text-text-primary">Browser storage</h3>
				<span class="text-xs">{usage}</span>
			</div>
			<p aria-live="polite" class="mt-2">
				{#if $protection === 'protected'}
					Your chats are protected when space runs low. Clearing site data still removes them.
				{:else if $protection === 'checking'}
					Checking storage protection…
				{:else if chatCount}
					{#if $protection === 'denied'}Your browser declined the request.
					{:else if $protection === 'error'}Couldn’t request storage protection.
					{:else if $protection === 'unknown'}Storage protection status unavailable.
					{/if}
					Your browser may remove saved chats to free up space. Keep a backup of important chats.
				{:else}
					Chats are saved in this browser on this device.
				{/if}
			</p>
			{#if chatCount && $protection !== 'protected' && $protection !== 'checking' && typeof storage?.persist === 'function'}
				<button
					type="button"
					class="min-h-11 font-medium text-text-brand underline"
					onclick={() => void protection.check('retry')}
				>
					Protect saved chats
				</button>
			{/if}
			<OfflineStatus />
		</section>
