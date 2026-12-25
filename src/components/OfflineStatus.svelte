<script lang="ts">
import { dev } from '$app/env';
import { installPrompt } from '../utils/install';
import { offline } from '../utils/offline-updates';

let instructions: HTMLDialogElement;

async function install() {
	if (
		(await installPrompt.install()) === 'manual' &&
		$installPrompt !== 'hidden'
	) {
		instructions?.showModal();
	}
}
</script>

{#if !dev}
	<div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-base pt-3">
		<span role="status">{$offline.status}</span>
		{#if $installPrompt !== 'hidden'}
			<button type="button" class="min-h-11 font-medium text-text-brand underline" onclick={install}>
				Install app
			</button>
			<dialog bind:this={instructions} aria-labelledby="install-title"
				class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-5 text-sm leading-relaxed text-text-secondary shadow-xl backdrop:bg-black/50">
				<h3 id="install-title" class="font-display text-lg font-semibold text-text-primary">Install Chat Reader</h3>
				<dl class="mt-4 space-y-3">
					<div>
						<dt class="font-semibold text-text-primary">Bare on Android</dt>
						<dd>Open the menu and tap <strong>Install and create a shortcut</strong>. Choose <strong>Install</strong> if offered.</dd>
					</div>
					<div>
						<dt class="font-semibold text-text-primary">Chrome on Android</dt>
						<dd>Open the menu, tap <strong>Add to Home screen</strong>, then choose <strong>Install</strong>.</dd>
					</div>
					<div>
						<dt class="font-semibold text-text-primary">Safari on iPhone or iPad</dt>
						<dd>Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. Turn on <strong>Open as Web App</strong> if shown and tap <strong>Add</strong>.</dd>
					</div>
					<div>
						<dt class="font-semibold text-text-primary">Desktop</dt>
						<dd>Look for the install icon in the address bar. In Safari, choose <strong>File → Add to Dock</strong>.</dd>
					</div>
				</dl>
				<form method="dialog" class="mt-4 flex justify-end">
					<button class="min-h-11 rounded-xl bg-text-primary px-5 font-medium text-text-inverse" type="submit">Close</button>
				</form>
			</dialog>
		{/if}
		{#if $offline.available || $offline.applying}
			<button type="button" class="min-h-11 font-medium text-text-brand underline"
				disabled={$offline.applying} onclick={offline.apply}>
				{$offline.applying ? 'Updating…' : 'Update now'}
			</button>
		{/if}
	</div>
{/if}
