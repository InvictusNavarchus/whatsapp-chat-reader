<script lang="ts">
import { dev } from '$app/env';
import { offline } from '../utils/offline-updates';
</script>

{#if !dev}
	<div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-base pt-3">
		<span role="status">{$offline.status}</span>
		{#if $offline.available || $offline.applying}
			<button type="button" class="min-h-11 font-medium text-text-brand underline"
				disabled={$offline.applying} onclick={offline.apply}>
				{$offline.applying ? 'Updating…' : 'Update now'}
			</button>
		{/if}
	</div>
{/if}
