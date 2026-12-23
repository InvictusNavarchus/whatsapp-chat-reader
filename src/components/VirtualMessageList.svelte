<script lang="ts">
import {
	ChevronDown,
	FileText,
	Film,
	Image,
	Info,
	Music,
	Smile,
	Star,
} from '@lucide/svelte';
import { createVirtualizer } from '@tanstack/svelte-virtual';
import { untrack } from 'svelte';
import type { Message } from '../types';
import { centerInScrollContainer } from '../utils/scroll';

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

const escapeRegExp = (str: string) =>
	str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

<!-- Snippets for Reusable Layouts -->

{#snippet HighlightedText(text: string, search: string)}
	{#if !search || search.trim().length < 2 || !text.toLowerCase().includes(search.toLowerCase())}
		<span class="whitespace-pre-wrap">{text}</span>
	{:else}
		{const parts = $derived(text.split(new RegExp(`(${escapeRegExp(search)})`, 'gi')))}
		<span class="whitespace-pre-wrap">
			{#each parts as part, i (`${i}-${part}`)}
				{#if part.toLowerCase() === search.toLowerCase()}
					<mark class="bg-star-surface-strong text-text-star-strong rounded-[2px] font-medium px-0.5">
						{part}
					</mark>
				{:else}
					{part}
				{/if}
			{/each}
		</span>
	{/if}
{/snippet}

{#snippet MediaAttachmentSnippet(type: Message['attachmentType'], content: string)}
	<div class="flex items-center gap-3 bg-surface-hover/80 border border-border-subtle rounded-lg p-2.5 my-1.5 max-w-[260px] md:max-w-[320px]">
		<div class="p-2 bg-surface rounded-md shadow-sm shrink-0">
			{#if type === 'image'}
				<Image class="w-5 h-5 text-text-brand" />
			{:else if type === 'video'}
				<Film class="w-5 h-5 text-text-video" />
			{:else if type === 'audio'}
				<Music class="w-5 h-5 text-text-star" />
			{:else if type === 'sticker'}
				<Smile class="w-5 h-5 text-text-sticker" />
			{:else}
				<FileText class="w-5 h-5 text-text-document" />
			{/if}
		</div>
		<div class="min-w-0">
			<p class="font-sans font-medium text-xs text-text-primary">
				{#if type === 'image'}
					Photo
				{:else if type === 'video'}
					Video
				{:else if type === 'audio'}
					Voice note / Audio
				{:else if type === 'sticker'}
					Sticker
				{:else}
					Document
				{/if}
			</p>
			<p class="font-sans text-[11px] text-text-muted truncate">
				{content}
			</p>
		</div>
	</div>
{/snippet}

{#snippet MessageBubbleSnippet(message: Message, isMe: boolean, isHighlighted: boolean, isStarred: boolean)}
	{const isSystem = $derived(message.isSystem)}

	{#if isSystem}
		<div
			class="{isHighlighted ? 'ring-4' : ''} w-full flex justify-center my-1.5 focus:outline-none ring-star transition-shadow"
			id="message-{message.id}"
		>
			<div class="max-w-[85%] bg-surface/70 border border-border-subtle text-text-tertiary font-sans text-[11px] md:text-xs py-1 px-3 rounded-lg shadow-sm text-center flex items-center gap-1.5 leading-relaxed">
				<Info class="w-3.5 h-3.5 text-text-muted shrink-0" />
				<span>{message.content}</span>
				{#if message.formattedTime}
					<span class="text-[9px] text-text-muted font-mono shrink-0 ml-1">
						({message.formattedTime})
					</span>
				{/if}
			</div>
		</div>
	{:else}
		<div
			id="message-{message.id}"
			class="w-full flex {isMe ? 'justify-end' : 'justify-start'} transition-all group/msg"
		>
			<div
				class="max-w-[82%] md:max-w-[72%] rounded-2xl relative shadow-sm transition-all duration-500 {
					isMe
						? 'bg-surface-message-out border border-border-message-out text-text-primary rounded-tr-none'
						: 'bg-surface-message-in border border-border-message-in text-text-primary rounded-tl-none'
				} {
					isHighlighted
						? 'ring-4 ring-star scale-[1.01] shadow-md z-10'
						: ''
				}"
			>
				<div class="px-3.5 py-2 flex flex-col">
					<!-- Participant Name Header -->
					{#if !isMe}
						<span
							class="font-sans font-semibold text-[12px] md:text-xs mb-0.5 truncate"
							style="color: {getSenderColor(message.sender)}"
						>
							{message.sender}
						</span>
					{/if}

					<!-- Attachment Container -->
					{#if message.isAttachment}
						{@render MediaAttachmentSnippet(message.attachmentType, message.content)}
					{:else}
						<!-- Text Message Content -->
						<p class="font-sans text-[14px] md:text-base leading-[1.4] tracking-normal wrap-break-word pr-8">
							{@render HighlightedText(message.content, searchQuery)}
						</p>
					{/if}

					<!-- Timestamp Footer -->
					<div class="text-[10px] text-text-muted font-mono text-right mt-1 self-end leading-none select-none flex items-center gap-1.5 min-h-[16px]">
						<button
							type="button"
							onclick={() => onToggleStarMessage(message.id)}
							class="-m-2 p-2 rounded transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand {
								isStarred
									? 'text-text-star hover:text-text-star scale-100'
									: 'text-border-strong hover:text-text-star opacity-0 touch:opacity-100 touch:text-text-muted group-hover/msg:opacity-100 focus:opacity-100 hover:scale-110 cursor-pointer'
							}"
							title={isStarred ? 'Unstar message' : 'Star message'}
						>
							<Star
								class="w-3.5 h-3.5 {isStarred ? 'fill-star' : ''}"
							/>
						</button>
						{#if message.isEdited}
							<span>Edited</span>
						{/if}
						<span>{message.formattedTime}</span>
					</div>
				</div>
			</div>
		</div>
	{/if}
{/snippet}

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
								{@render MessageBubbleSnippet(message, isMe, isHighlighted, isStarred)}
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
