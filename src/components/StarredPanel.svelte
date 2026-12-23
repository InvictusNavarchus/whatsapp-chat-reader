<script lang="ts">
import { AlertCircle, CornerDownRight, Loader2, Star, X } from '@lucide/svelte';
import type { SearchMatch } from '../types';
import { centerInScrollContainer } from '../utils/scroll';

interface Props {
	starredMessages: SearchMatch[];
	activeIndex: number;
	isLoadingHistory: boolean;
	totalStarredCount: number;

	onSelectMessage: (index: number) => void;
	onClose: () => void;
	onToggleStar: (messageId: number) => void;
}

let {
	starredMessages,
	activeIndex,
	isLoadingHistory,
	totalStarredCount,

	onSelectMessage,
	onClose,
	onToggleStar,
}: Props = $props();

let container = $state<HTMLDivElement>();
$effect(() => {
	const panel = container;
	const index = activeIndex;
	if (!panel || index < 0) return;
	const frame = requestAnimationFrame(() => {
		const item = panel.querySelector<HTMLElement>('[data-active="true"]');
		if (item) centerInScrollContainer(panel, item);
	});
	return () => cancelAnimationFrame(frame);
});
</script>

<div class="w-full md:w-[380px] bg-surface border-l border-border-base flex flex-col h-full shadow-2xl md:shadow-none shrink-0 z-40 relative overflow-hidden">
	<!-- Header -->
	<div class="p-4 border-b border-border-base flex items-center justify-between shrink-0">
		<h3 class="font-sans font-semibold text-text-primary text-sm md:text-base flex items-center gap-2">
			<Star class="w-4 h-4 text-text-star fill-star" />
			Starred Messages
		</h3>
		<button
			type="button"
			aria-label="Close panel"
			onclick={onClose}
			class="p-2.5 -m-1.5 hover:bg-surface-active text-text-muted hover:text-text-secondary rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand touch-manipulation min-h-[40px] min-w-[40px] flex items-center justify-center"
		>
			<X class="w-4 h-4" />
		</button>
	</div>

	<!-- Results panel -->
	<div
		bind:this={container}
		class="flex-1 overflow-y-auto overscroll-contain scrollbar-thin"
	>
		{#if isLoadingHistory && starredMessages.length < totalStarredCount}
			<div class="px-4 py-2 flex items-center gap-2 bg-surface-hover border-b border-border-subtle text-[11px] font-sans text-text-tertiary">
				<Loader2 class="w-3.5 h-3.5 animate-spin shrink-0" />
				<span>Still loading messages. Results may be incomplete.</span>
			</div>
		{:else if !isLoadingHistory && starredMessages.length > 0 && starredMessages.length < totalStarredCount}
			<div
				role="alert"
				class="px-4 py-2 flex items-center gap-2 bg-error-surface border-b border-border-error text-[11px] font-sans text-text-error"
			>
				<AlertCircle class="w-3.5 h-3.5 shrink-0" />
				<span>Some starred messages could not be loaded.</span>
			</div>
		{/if}
		{#if starredMessages.length === 0 && isLoadingHistory && totalStarredCount > 0}
			<div class="p-8 text-center text-text-muted">
				<Loader2 class="w-10 h-10 mx-auto mb-3 text-icon-muted animate-spin" />
				<p class="font-sans text-sm font-medium">Loading starred messages…</p>
				<p class="font-sans text-xs mt-1">
					{totalStarredCount} starred {totalStarredCount === 1 ? 'message is' : 'messages are'} in history still being loaded.
				</p>
			</div>
		{:else if starredMessages.length === 0 && totalStarredCount > 0}
			<div role="alert" class="p-8 text-center text-text-muted">
				<AlertCircle class="w-10 h-10 mx-auto mb-3 text-text-error" />
				<p class="font-sans text-sm font-medium text-text-primary">
					Starred messages unavailable
				</p>
				<p class="font-sans text-xs mt-1">
					Some message history could not be loaded. Reload the page and reopen
					this chat.
				</p>
			</div>
		{:else if starredMessages.length === 0}
			<div class="p-8 text-center text-text-muted">
				<Star class="w-10 h-10 mx-auto mb-3 text-icon-muted" />
				<p class="font-sans text-sm font-medium">No Starred Messages</p>
				<p class="font-sans text-xs mt-1">
					Tap the star next to any message's timestamp to save it here.
				</p>
			</div>
		{:else}
			<div class="flex flex-col">
				<div class="px-4 py-2 bg-surface-hover text-text-tertiary font-sans text-[11px] font-semibold border-b border-border-subtle flex items-center justify-between">
					<span>SAVED MESSAGES</span>
					<span>{starredMessages.length} starred</span>
				</div>

				<div class="divide-y divide-border-subtle">
					{#each starredMessages as { index, message } (message.id)}
						{const messageTime = $derived(message.formattedDateShort || message.rawTimestamp.split(',')[0] || '')}
						{const isActive = $derived(activeIndex === index)}

						<div
							data-active={isActive}
							class="w-full text-left p-4 border-l-4 transition-colors flex flex-col gap-1 font-sans relative group {isActive
								? 'border-border-brand bg-brand-surface'
								: 'border-transparent hover:bg-surface-hover/50'}"
						>
							<!-- Clicking this region jumps to the message -->
							<button
								type="button"
								aria-current={isActive ? 'true' : undefined}
								onclick={() => onSelectMessage(index)}
								class="text-left w-full cursor-pointer flex-1 flex flex-col gap-1 pr-8 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
							>
								<div class="flex justify-between items-baseline w-full">
									<span class="font-semibold text-xs text-text-primary truncate max-w-[180px]">
										{message.sender}
									</span>
									<span class="text-[10px] text-text-muted font-mono">
										{messageTime}
									</span>
								</div>

								<p class="text-xs text-text-tertiary line-clamp-3 leading-relaxed break-all">
									{#if message.isAttachment}
										[Attachment: {message.content}]
									{:else}
										{message.content}
									{/if}
								</p>

								<div class="flex items-center gap-1 text-[10px] text-text-brand font-semibold mt-1">
									<CornerDownRight class="w-3 h-3" />
									<span>Jump to message</span>
								</div>
							</button>

							<!-- Star button to remove from starred list -->
							<button
								type="button"
								onclick={() => onToggleStar(message.id)}
								class="absolute right-2 top-2 p-3 hover:bg-surface-active text-text-star hover:text-text-muted rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand touch-manipulation"
								title="Unstar message"
							>
								<Star class="w-4 h-4 fill-star" />
							</button>
						</div>
					{/each}
				</div>
			</div>
		{/if}
	</div>
</div>
