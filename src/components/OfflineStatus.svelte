<script lang="ts">
import { onMount } from 'svelte';
import { dev } from '$app/env';
import { offlineStatus, setupFailed } from '../utils/offline-status';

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
		status = offlineStatus(registration);
	}

	async function register() {
		// Reuse the current registration even when the network is unavailable.
		const registration = workers.controller
			? await workers.ready
			: await workers.register('/service-worker.js');
		if (signal.aborted) return;
		const watch = () => {
			const worker =
				registration.installing ?? registration.waiting ?? registration.active;
			worker?.addEventListener('statechange', () => refresh(registration), {
				signal,
			});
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
		status = workers.controller ? 'Ready to use offline' : setupFailed;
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
