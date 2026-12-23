<script lang="ts">
import { onMount } from 'svelte';

function size(bytes: number) {
	return bytes >= 2 ** 30
		? `${(bytes / 2 ** 30).toFixed(1)} GiB`
		: bytes >= 2 ** 20
			? `${(bytes / 2 ** 20).toFixed(1)} MiB`
			: `${Math.ceil(bytes / 1024)} KiB`;
}

let { chatCount }: { chatCount: number } = $props();
let persistent = $state<boolean>(),
	usage = $state('Estimate unavailable'),
	requesting = $state(false),
	notice = $state('');
let storage = $state<StorageManager>();
onMount(() => {
	storage = navigator.storage;
	storage
		?.persisted?.()
		.then((value) => {
			persistent = value;
		})
		.catch(() => {});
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

async function request() {
	requesting = true;
	try {
		const granted = await navigator.storage.persist();
		persistent = granted;
		notice = granted
			? ''
			: 'Your browser declined. Keep a separate copy of important chats.';
	} catch {
		notice =
			'Couldn’t request persistent storage. Check your browser settings.';
	} finally {
		requesting = false;
	}
}
</script>
<section class="mt-6 w-full rounded-2xl border border-border-base bg-surface p-4 text-sm text-text-secondary">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h3 class="font-semibold text-text-primary">Browser storage</h3>
				<span class="text-xs">{usage}</span>
			</div>
			<p aria-live="polite" class="mt-2">
				{persistent
					? 'Persistent storage enabled. Clearing site data still removes chats.'
					: persistent === false
						? 'Best effort. Your browser may remove chats to free up space.'
						: 'Persistence status unavailable.'}
			</p>
			{#if !persistent && typeof storage?.persist === 'function'}
				<button
					type="button"
					class="min-h-11 font-medium text-text-brand underline"
					disabled={requesting}
					onclick={request}
				>
					{requesting ? 'Requesting…' : 'Request persistent storage'}
				</button>
			{/if}
{#if !persistent && notice}<p role="status">{notice}</p>{/if}
		</section>
