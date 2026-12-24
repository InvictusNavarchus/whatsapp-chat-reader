<script lang="ts">
import {
	CornerDownRight,
	Loader2,
	MessageSquare,
	Search,
	X,
} from '@lucide/svelte';
import { onMount } from 'svelte';
import type { SearchMatch } from '../types';
import { centerInScrollContainer } from '../utils/scroll';
import { MIN_SEARCH_LENGTH } from '../utils/search';

const escapeRegExp = (str: string) =>
	str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Props {
	matches: SearchMatch[];
	activeIndex: number;
	isLoadingHistory: boolean;
	historyFailed: boolean;
	onSelectMatch: (index: number) => void;
	onClose: () => void;
	searchQuery: string;
	onSearchQueryChange: (query: string) => void;
}

let {
	matches,
	activeIndex,
	isLoadingHistory,
	historyFailed,
	onSelectMatch,
	onClose,
	searchQuery,
	onSearchQueryChange,
}: Props = $props();

let inputRef = $state<HTMLInputElement | null>(null);
let draftQuery = $state('');

// Sync draftQuery with parent searchQuery when it updates
$effect(() => {
	draftQuery = searchQuery;
});

// Focus search input on mount only for a fresh search so reopening
// existing results on mobile does not pop the keyboard over the list.
onMount(() => {
	if (!searchQuery) inputRef?.focus({ preventScroll: true });
});

const pageSize = 200;
// Earlier chunks can move the selected message within or across result pages.
const activePosition = $derived(
	activeIndex < 0
		? -1
		: matches.findIndex((item) => item.index === activeIndex),
);

let manualStart = $state<number | null>(null);
let prevQuery: string | undefined;
let prevActive: number | undefined;
$effect(() => {
	const query = searchQuery;
	const index = activeIndex;
	if (query !== prevQuery || index !== prevActive) {
		prevQuery = query;
		prevActive = index;
		manualStart = null;
	}
});

const autoStart = $derived(
	activePosition < 0 ? 0 : Math.floor(activePosition / pageSize) * pageSize,
);
const start = $derived(manualStart ?? autoStart);
const maxStart = $derived(
	matches.length === 0
		? 0
		: Math.floor((matches.length - 1) / pageSize) * pageSize,
);
const currentStart = $derived(Math.min(start, maxStart));
function changePage(offset: number) {
	manualStart = Math.max(0, Math.min(currentStart + offset, maxStart));
	if (container) container.scrollTop = 0;
}
$effect(() => {
	if (draftQuery === searchQuery) return;
	const timer = setTimeout(() => onSearchQueryChange(draftQuery), 180);
	return () => clearTimeout(timer);
});
const slicedMatches = $derived(
	matches.slice(currentStart, currentStart + pageSize),
);

const handleInputChange = (e: Event) => {
	const target = e.target as HTMLInputElement;
	draftQuery = target.value;
};

const handleSearchSubmit = (e: SubmitEvent | Event) => {
	e.preventDefault();
	onSearchQueryChange(draftQuery);
	inputRef?.blur();
};

const clearSearch = () => {
	draftQuery = '';
	onSearchQueryChange('');
	inputRef?.focus();
};

const historyNotice = $derived(
	historyFailed
		? 'Some messages could not be read. Search results are incomplete.'
		: isLoadingHistory
			? 'Still loading messages. Results may be incomplete.'
			: '',
);
const searchStatus = $derived.by(() => {
	if (searchQuery.trim().length < MIN_SEARCH_LENGTH) return '';
	const count = matches.length;
	if (!count && !historyNotice) return `No results for "${searchQuery}".`;
	const summary = count
		? `${count} ${count === 1 ? 'match' : 'matches'}.`
		: `No matches for "${searchQuery}" in loaded messages.`;
	return `${summary} ${historyNotice}`.trim();
});

// For highlighting matched queries in Svelte template
const searchRegex = $derived(
	searchQuery ? new RegExp(`(${escapeRegExp(searchQuery)})`, 'gi') : null,
);
let container = $state<HTMLDivElement>();
$effect(() => {
	const panel = container;
	if (!panel || manualStart !== null || activePosition < 0) return;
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
			<Search class="w-4 h-4 text-text-tertiary" />
			Search Messages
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

	<!-- Input area -->
	<div class="p-4 border-b border-border-subtle shrink-0">
		<form onsubmit={handleSearchSubmit}>
			<div class="relative">
				<!-- type="text" + inputmode="search" gets the mobile search key
				     without the native clear button duplicating ours. -->
				<input
					type="text"
					inputmode="search"
					enterkeyhint="search"
					bind:this={inputRef}
					value={draftQuery}
					oninput={handleInputChange}
					placeholder="Search words, phrases..."
					class="w-full pl-9 pr-11 py-2.5 border border-border-base rounded-xl font-sans text-sm focus:outline-none focus:ring-2 focus:ring-ring-brand focus:border-transparent transition-all placeholder:text-text-muted bg-surface-hover/50"
				/>
				<Search class="absolute left-3 top-3 w-4 h-4 text-text-muted pointer-events-none" />
				{#if draftQuery}
					<button
						type="button"
						onclick={clearSearch}
						aria-label="Clear search"
						class="absolute right-0 top-0 h-full px-3 flex items-center text-text-muted hover:text-text-secondary transition-colors touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand rounded-r-xl"
					>
						<X class="w-4 h-4" />
					</button>
				{/if}
			</div>
		</form>
		<p role="status" class="sr-only">{searchStatus}</p>
		<p class="text-[11px] text-text-muted font-sans mt-2">
			Type at least {MIN_SEARCH_LENGTH} characters. Matches are highlighted in the
			conversation.
		</p>
	</div>

	<!-- Results panel -->
	<div
		bind:this={container}
		class="flex-1 overflow-y-auto overscroll-contain scrollbar-thin"
	>
		{#if historyNotice}
			<div class="px-4 py-2 flex items-center gap-2 bg-surface-hover border-b border-border-subtle text-[11px] font-sans text-text-tertiary">
				{#if isLoadingHistory}
					<Loader2 class="w-3.5 h-3.5 animate-spin shrink-0" />
				{/if}
				<span>{historyNotice}</span>
			</div>
		{/if}
		{#if searchQuery.trim().length < MIN_SEARCH_LENGTH}
			<div class="p-8 text-center text-text-muted">
				<MessageSquare class="w-10 h-10 mx-auto mb-3 text-icon-muted" />
				<p class="font-sans text-sm font-medium">Search History</p>
				<p class="font-sans text-xs mt-1">
					Enter a keyword above to find conversations instantly.
				</p>
			</div>
		{:else if matches.length === 0 && isLoadingHistory}
			<div class="p-8 text-center text-text-muted">
				<Loader2 class="w-10 h-10 mx-auto mb-3 text-icon-muted animate-spin" />
				<p class="font-sans text-sm font-medium">Searching loaded messages…</p>
				<p class="font-sans text-xs mt-1">
					No matches for "{searchQuery}" yet while history is still loading.
				</p>
			</div>
		{:else if matches.length === 0}
			<div class="p-8 text-center text-text-muted">
				<X class="w-10 h-10 mx-auto mb-3 text-icon-muted" />
				<p class="font-sans text-sm font-medium">
					{historyFailed ? 'No matches in loaded messages' : 'No results found'}
				</p>
				<p class="font-sans text-xs mt-1">
					{#if historyFailed}
						Messages that could not be read may still match "{searchQuery}".
					{:else}
						No messages match "{searchQuery}" in this chat.
					{/if}
				</p>
			</div>
		{:else}
			<div class="flex flex-col">
				<div class="px-4 py-2 bg-surface-hover text-text-tertiary font-sans text-[11px] font-semibold border-b border-border-subtle flex items-center justify-between">
					<span>MATCHES FOUND</span>
					<span>
						{matches.length > slicedMatches.length
							? `Showing ${currentStart + 1}–${currentStart + slicedMatches.length} of ${matches.length}`
							: `${matches.length} matches`}
					</span>
				</div>

				{#if currentStart > 0}
					<div class="p-3 border-b border-border-subtle">
						<button
							type="button"
							class="w-full py-2.5 px-4 rounded-xl border border-border-base text-sm font-sans font-medium text-text-secondary hover:bg-surface-hover active:bg-surface-active transition-colors touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
							onclick={() => changePage(-pageSize)}
						>
							Previous results
						</button>
					</div>
				{/if}

				<div class="divide-y divide-border-subtle">
					{#each slicedMatches as { index, message } (message.id)}
						{const messageTime = $derived(message.formattedDateShort || message.rawTimestamp.split(',')[0] || '')}
						{const parts = $derived(searchRegex ? message.content.split(searchRegex) : [message.content])}
						{const isActive = $derived(activeIndex === index)}
						<button
							type="button"
							data-active={isActive}
							aria-current={isActive ? 'true' : undefined}
							onclick={() => onSelectMatch(index)}
							class="w-full text-left p-4 border-l-4 transition-colors focus:outline-none flex flex-col gap-1 font-sans {isActive
								? 'border-border-brand bg-brand-surface'
								: 'border-transparent hover:bg-surface-hover active:bg-surface-active focus:bg-surface-hover'}"
						>
							<div class="flex justify-between items-baseline w-full">
								<span class="font-semibold text-xs text-text-primary truncate max-w-[180px]">
									{message.sender}
								</span>
								<span class="text-[10px] text-text-muted font-mono">
									{messageTime}
								</span>
							</div>

							<p class="text-xs text-text-tertiary line-clamp-2 leading-relaxed break-all">
								{#each parts as part, idx (`${message.id}-part-${idx}`)}
									{#if part.toLowerCase() === searchQuery.toLowerCase()}
										<mark class="bg-star-surface-strong text-text-star-strong font-semibold rounded-[2px] px-0.5">
											{part}
										</mark>
									{:else}
										{part}
									{/if}
								{/each}
							</p>

							<div class="flex items-center gap-1 text-[10px] text-text-brand font-semibold mt-1">
								<CornerDownRight class="w-3 h-3" />
								<span>Jump to message</span>
							</div>
						</button>
					{/each}
				</div>

				{#if currentStart + pageSize < matches.length}
					<div class="p-3 border-t border-border-subtle">
						<button
							type="button"
							class="w-full py-2.5 px-4 rounded-xl border border-border-base text-sm font-sans font-medium text-text-secondary hover:bg-surface-hover active:bg-surface-active transition-colors touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
							onclick={() => changePage(pageSize)}
						>
							Next results
						</button>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>
