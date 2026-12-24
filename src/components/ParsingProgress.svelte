<script lang="ts">
import { Loader2, ShieldCheck } from '@lucide/svelte';
import { fade } from 'svelte/transition';

let { parseProgress }: { parseProgress: number | null } = $props();
</script>

<div
	transition:fade|global={{ duration: 250 }}
	class="flex-1 flex flex-col justify-center items-center py-12 px-4 max-w-xl mx-auto w-full"
>
	<div class="w-full bg-surface rounded-2xl border border-border-base/60 p-8 md:p-12 text-center shadow-sm flex flex-col items-center justify-center relative overflow-hidden">
		<!-- Pulse decoration background -->
		<div class="absolute -right-10 -top-10 w-40 h-40 bg-brand-surface rounded-full blur-3xl opacity-70 pointer-events-none"></div>
		<div class="absolute -left-10 -bottom-10 w-40 h-40 bg-surface-hover rounded-full blur-3xl opacity-70 pointer-events-none"></div>

		<!-- Icon and Loading indicator -->
		<div class="relative mb-6">
			<div class="p-4 bg-brand-surface text-text-brand rounded-full inline-flex relative z-10 animate-pulse">
				<Loader2 class="w-8 h-8 animate-spin" />
			</div>
			<div class="absolute inset-0 bg-brand-surface-hover rounded-full blur-md opacity-50 scale-125"></div>
		</div>

		<!-- Text Status -->
		<h2 class="font-display text-2xl font-semibold text-text-primary mb-2">
			Analyzing Chat Log
		</h2>
		<p class="text-text-tertiary font-sans text-sm md:text-base max-w-sm mb-8 leading-relaxed">
			{#if parseProgress !== null && parseProgress < 35}
				Reading file structure...
			{:else if parseProgress !== null && parseProgress >= 35 && parseProgress < 75}
				Parsing timestamps and message contents...
			{:else if parseProgress !== null && parseProgress >= 75 && parseProgress < 100}
				Detecting senders and formatting data...
			{:else}
				Finalizing chat database...
			{/if}
		</p>

		<!-- Progress Bar -->
		<div class="w-full max-w-md mb-3">
			<div class="flex justify-between items-center mb-2">
				<span class="text-xs font-semibold text-text-muted uppercase tracking-wider font-sans">
					Parsing Progress
				</span>
				<span class="text-sm font-bold font-mono text-text-brand">
					{parseProgress ?? 0}%
				</span>
			</div>
			<div class="w-full h-2.5 bg-surface-active rounded-full overflow-hidden border border-border-base/50">
				<div
					class="h-full bg-linear-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-100"
					style="width: {parseProgress ?? 0}%"
				></div>
			</div>
		</div>

		<!-- Security Badge -->
		<div class="mt-8 pt-6 border-t border-border-subtle w-full flex items-center justify-center gap-2 text-xs text-text-muted font-sans">
			<ShieldCheck class="w-4 h-4 text-text-brand" />
			<span>Parsed 100% offline & secure in your browser.</span>
		</div>
	</div>
</div>
