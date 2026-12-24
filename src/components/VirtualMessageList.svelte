<script lang="ts">
import { ChevronDown } from '@lucide/svelte';
import { createVirtualizer } from '@tanstack/svelte-virtual';
import { untrack } from 'svelte';
import type { Message } from '../types';
import { centerInScrollContainer } from '../utils/scroll';
import MessageBubble from './MessageBubble.svelte';

interface Props {
	messages: Message[];
	me: string | null;
	searchQuery: string;
	jumpToIndex: { index: number } | null;
	onLoad: (index: number) => void;
	starredMessageIds: Set<number>;
	onToggleStarMessage: (id: number) => void;
}

let {
	messages,
	me,
	searchQuery,
	jumpToIndex,
	onLoad,
	starredMessageIds,
	onToggleStarMessage,
}: Props = $props();

// Helper to generate consistent readable pastel colors for sender names
const senderColorCache = new Map<string, string>();
function getSenderColor(sender: string): string {
	const cached = senderColorCache.get(sender);
	if (cached) return cached;

	let hash = 0;
	for (let i = 0; i < sender.length; i++) {
		hash = sender.charCodeAt(i) + ((hash << 5) - hash);
	}
	const hues = [340, 20, 145, 195, 240, 280, 315];
	const hue = hues[Math.abs(hash) % hues.length];
	const color = `hsl(${hue}, 70%, 35%)`;
	senderColorCache.set(sender, color);
	return color;
}

let parentRef = $state<HTMLDivElement | null>(null);
let showScrollBottom = $state(false);
let highlightedId = $state<number | null>(null);

// Initialize TanStack Virtualizer
const virtualizer = createVirtualizer({
	getScrollElement: () => parentRef,
	get count() {
		return messages.length;
	},
	estimateSize: () => 80,
	getItemKey: (index) => index,
	overscan: 10,
});

// Keep virtualizer options updated reactively
$effect(() => {
	// Track messages.length and parentRef reactively
	const count = messages.length;
	const ref = parentRef;

	untrack(() => {
		$virtualizer.setOptions({
			getScrollElement: () => ref,
			count,
			estimateSize: () => 80,
			getItemKey: (index) => index,
			overscan: 10,
		});
	});
});

function measureElement(node: HTMLElement) {
	const frame = requestAnimationFrame(() =>
		untrack(() => $virtualizer.measureElement(node)),
	);
	return () => cancelAnimationFrame(frame);
}
// Only width changes invalidate text wrapping. A mobile keyboard changes height alone.
let width = $state(0);
$effect(() => {
	if (width > 0) untrack(() => $virtualizer.measure());
});
$effect(() => {
	const rows = $virtualizer.getVirtualItems();
	for (const row of rows) if (!messages[row.index]) onLoad(row.index);
});
// Handle scrolling to bottom and showing/hiding the button
const handleScroll = (e: Event) => {
	const target = e.currentTarget as HTMLDivElement;
	const isUp =
		target.scrollHeight - target.scrollTop - target.clientHeight > 400;
	showScrollBottom = isUp;
};

// Wait for the target chunk, then centre again after the virtual row is measured.
let jumpTarget = $derived(
	jumpToIndex ? messages[jumpToIndex.index] : undefined,
);
$effect(() => {
	const request = jumpToIndex;
	const target = jumpTarget;
	if (!request || !target) return;
	// Keep each request distinct so repeated jumps restart the highlight.
	// Background batches preserve the target object and must not reset these timers.
	const index = request.index;
	const id = target.id;
	const list = untrack(() => $virtualizer);
	function centre() {
		list.scrollToIndex(index, { align: 'center' });
		const el = document.getElementById(`message-${id}`);
		if (el && parentRef) centerInScrollContainer(parentRef, el);
	}
	untrack(centre);
	const frame = requestAnimationFrame(centre);
	const timer = setTimeout(centre, 150);
	highlightedId = target.id;
	const fade = setTimeout(() => {
		highlightedId = null;
	}, 2500);
	return () => {
		cancelAnimationFrame(frame);
		clearTimeout(timer);
		clearTimeout(fade);
	};
});
const scrollToBottom = () => {
	if (parentRef) {
		parentRef.scrollTo({
			top: parentRef.scrollHeight,
			behavior: 'smooth',
		});
	}
};
</script>

<div class="relative flex-1 bg-surface-canvas overflow-hidden flex flex-col h-full">
	<!-- Decorative WhatsApp Background Pattern overlay -->
	<div
		class="absolute inset-0 opacity-[0.06] pointer-events-none"
		style="background-image: url(&quot;data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Cg fill='%23000000' fill-opacity='0.4'%3E%3Cpath d='M50 50c0-5.523 4.477-10 10-10s10 4.477 10 10-4.477 10-10 10c0 5.523-4.477 10-10 10s-10-4.477-10-10 4.477-10 10-10zM10 10c0-5.523 4.477-10 10-10s10 4.477 10 10-4.477 10-10 10c0 5.523-4.477 10-10 10S0 25.523 0 20s4.477-10 10-10zm10 8c4.418 0 8-3.582 8-8s-3.582-8-8-8-8 3.582-8 8 3.582 8 8 8zm40 0c4.418 0 8-3.582 8-8s-3.582-8-8-8-8 3.582-8 8 3.582 8 8 8z'/%3E%3C/g%3E%3C/svg%3E&quot;); background-size: 120px 120px;"
	></div>

	<!-- Main Scroll Container -->
	<div
		bind:this={parentRef} bind:clientWidth={width}
		onscroll={handleScroll}
		class="flex-1 overflow-y-auto relative py-4 focus:outline-none scrollbar-thin scrollbar-thumb-neutral-300"
	>
		{#if $virtualizer}
			<div
				style="height: {$virtualizer.getTotalSize()}px; width: 100%; position: relative;"
			>
				{#each $virtualizer.getVirtualItems() as virtualRow (virtualRow.key)}
					{const message = $derived(messages[virtualRow.index])}
					{#if message}
						{const isMe = $derived(me !== null && message.sender === me)}
						{const isHighlighted = $derived(highlightedId === message.id)}
						{const isStarred = $derived(starredMessageIds.has(message.id))}

						<div
							{@attach measureElement}
							data-index={virtualRow.index}
							style="position: absolute; top: 0; left: 0; width: 100%; transform: translateY({virtualRow.start}px);"
							class="py-1.5 px-4 md:px-8"
						>
							<div class="w-full max-w-4xl mx-auto">
								<MessageBubble
									{message}
									{isMe}
									{isHighlighted}
									{isStarred}
									senderColor={isMe || message.isSystem ? undefined : getSenderColor(message.sender)}
									{searchQuery}
									{onToggleStarMessage}
								/>
							</div>
						</div>
					{/if}
				{/each}
			</div>
		{/if}
	</div>

	<!-- Floating Scroll-to-Bottom Widget -->
	{#if showScrollBottom}
		<button
			type="button"
			aria-label="Scroll to bottom"
			onclick={scrollToBottom}
			class="absolute bottom-6 right-6 w-11 h-11 bg-surface hover:bg-surface-hover border border-border-subtle rounded-full shadow-lg flex items-center justify-center text-text-tertiary hover:text-text-primary transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-ring-brand touch-manipulation z-20"
		>
			<ChevronDown class="w-5 h-5 animate-bounce" />
		</button>
	{/if}
</div>
