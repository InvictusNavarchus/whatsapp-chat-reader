<script lang="ts">
import { onMount } from 'svelte';
import { dev } from '$app/env';

const failed = 'Offline setup failed. Reload while online to retry.';
let status = $state('Preparing offline access…');
let update = $state.raw<ServiceWorker>();
let applying = $state(false);

onMount(() => {
	if (dev) return;
	if (!('serviceWorker' in navigator)) {
		status = 'Offline access unavailable in this browser.';
		return;
	}

	const workers = navigator.serviceWorker;
	const controller = new AbortController();
	const { signal } = controller;

	function refresh(registration: ServiceWorkerRegistration) {
		update = registration.active
			? (registration.waiting ?? undefined)
			: undefined;
		if (update) status = 'An update is ready.';
		else if (registration.active) status = 'Ready to use offline';
		else if (!registration.installing) status = failed;
	}

	async function register() {
		// Reuse the current registration even when the network is unavailable.
		const registration = workers.controller
			? await workers.ready
			: await workers.register('/service-worker.js');
		if (signal.aborted) return;
		const watch = () => {
			registration.installing?.addEventListener(
				'statechange',
				() => refresh(registration),
				{ signal },
			);
			refresh(registration);
		};
		registration.addEventListener('updatefound', watch, { signal });
		window.addEventListener(
			'online',
			() => {
				void registration.update().catch(() => {
					// A failed update leaves the current offline copy in place.
				});
			},
			{ signal },
		);
		watch();
	}

	workers.addEventListener(
		'controllerchange',
		() => {
			if (applying) location.reload();
			else status = 'Ready to use offline';
		},
		{ signal },
	);
	workers.addEventListener(
		'message',
		(event) => {
			if (event.data === 'other-tabs') {
				applying = false;
				status = 'Close other Chat Reader windows and try again.';
			}
		},
		{ signal },
	);
	register().catch(() => {
		status = workers.controller ? 'Ready to use offline' : failed;
	});
	return () => controller.abort();
});
</script>

{#if !dev}
	<div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-base pt-3">
		<span role="status">{status}</span>
		{#if update}
			<button type="button" class="min-h-11 font-medium text-text-brand underline" disabled={applying}
				onclick={() => {
					applying = true;
					update?.postMessage('apply-update');
				}}>
				{applying ? 'Updating…' : 'Update now'}
			</button>
		{/if}
	</div>
{/if}
