<script lang="ts">
import {
	ChevronDown,
	ChevronUp,
	Loader2,
	Search,
	Star,
	X,
} from '@lucide/svelte';
import { onMount } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { fade, fly } from 'svelte/transition';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import ChatHeader from '../components/ChatHeader.svelte';
import FileUploader from '../components/FileUploader.svelte';
import ParsingProgress from '../components/ParsingProgress.svelte';
import ParticipantSelector from '../components/ParticipantSelector.svelte';
import SearchPanel from '../components/SearchPanel.svelte';
import StarredPanel from '../components/StarredPanel.svelte';
import VirtualMessageList from '../components/VirtualMessageList.svelte';
import { createChatLoader, type LoadedChat } from '../utils/chat-loader';
import {
	type ChatMetadata,
	DB_CHUNK_SIZE,
	deleteChat,
	listChats,
	updateChatMetadata,
} from '../utils/db';
import {
	createReaderNavigation,
	resultPosition,
} from '../utils/reader-navigation';
import { findSearchMatches, findStarredMessages } from '../utils/search';

import { protection } from '../utils/storage-protection';

type AppStep = 'UPLOAD' | 'SELECT_IDENTITY' | 'READER';

type ActiveChat = Omit<LoadedChat, 'starredMessageIds'> & {
	starredMessageIds: SvelteSet<number>;
};

const buildCommit = __BUILD_COMMIT__;
let step = $state<AppStep>('UPLOAD');
let activeChat = $state.raw<ActiveChat | null>(null);
// Metadata updates keep the same reader, so prefetch can continue uninterrupted.
const chunks = $derived(activeChat?.chunks);
const visible = $derived(chunks?.messages ?? activeChat?.messages ?? []);
const starredMessageIds = $derived(activeChat?.starredMessageIds);

// Saved chats state
let savedChats = $state.raw<ChatMetadata[]>([]);
let savedStatus = $state<'pending' | 'success' | 'error'>('pending');

let isStarredOpen = $derived(page.state.panel === 'starred');

// Search and Scroll Navigation coordination
let isSearchOpen = $derived(page.state.panel === 'search');
function togglePanel(panel: 'search' | 'starred') {
	if (page.state.panel === panel) history.back();
	else if (page.state.panel)
		void goto('', { state: { panel }, shallow: true, replace: true });
	else void goto('', { state: { panel }, shallow: true });
}
const nav = $state(createReaderNavigation());

// Background parsing states
let parseProgress = $state<number | null>(null);

// Defer mounting heavy VirtualMessageList to let loading view paint first
let isConversationReady = $state(false);

// Automatically set conversation as ready shortly after entering the reader step
$effect(() => {
	if (step === 'READER') {
		const timer = setTimeout(() => {
			isConversationReady = true;
		}, 100);
		return () => clearTimeout(timer);
	} else {
		isConversationReady = false;
	}
});

const loadSavedChats = () => {
	listChats()
		.then((chats) => {
			savedChats = chats;
			savedStatus = 'success';
		})
		.catch((err) => {
			console.error('Failed to load saved chats:', err);
			savedStatus = 'error';
		});
};

const loader = createChatLoader({
	onProgress(progress) {
		parseProgress = progress;
	},
	onError(message) {
		parseProgress = null;
		alert(message);
	},
	onOpen(chat, source) {
		nav.reset();
		if (page.state.panel) history.back();
		activeChat = {
			...chat,
			starredMessageIds: new SvelteSet(chat.starredMessageIds),
		};
		parseProgress = null;
		if (source === 'file') void protection.check('automatic');
		if (source !== 'saved') loadSavedChats();

		isConversationReady = false;
		step = !chat.me && chat.participants.length ? 'SELECT_IDENTITY' : 'READER';
	},
});

onMount(() => {
	loadSavedChats();
	return loader.cancel;
});

const handleIdentitySelected = (name: string | null) => {
	if (!activeChat) return;
	activeChat = { ...activeChat, me: name };
	isConversationReady = false;
	step = 'READER';

	updateChatMetadata(activeChat.id, { me: name })
		.then(() => loadSavedChats())
		.catch((err) => console.error('Failed to update me identity:', err));
};

const handleBackToUpload = () => {
	if (window.confirm('Are you sure you want to unload the current chat log?')) {
		loader.cancel();
		nav.reset();
		activeChat = null;
		step = 'UPLOAD';
		isConversationReady = false;
		if (page.state.panel) history.back();
		loadSavedChats(); // Refresh on back
	}
};

const handleDeleteSavedChat = async (id: string) => {
	if (
		window.confirm(
			'Are you sure you want to permanently delete this saved chat log?',
		)
	) {
		try {
			await deleteChat(id);
			loadSavedChats();
		} catch (err) {
			console.error('Failed to delete saved chat:', err);
			alert('Failed to delete saved chat.');
		}
	}
};

const handleRenameSavedChat = async (id: string, newName: string) => {
	try {
		await updateChatMetadata(id, { fileName: newName });
		loadSavedChats();
	} catch (err) {
		console.error('Failed to rename saved chat:', err);
		alert('Failed to rename saved chat.');
	}
};

const handleRenameCurrentChat = async (newName: string) => {
	if (!activeChat) return;
	const chatId = activeChat.id;
	try {
		await updateChatMetadata(chatId, { fileName: newName });
		if (activeChat?.id === chatId) {
			activeChat = { ...activeChat, fileName: newName };
		}
		loadSavedChats();
	} catch (err) {
		console.error('Failed to rename current chat:', err);
		alert('Failed to rename saved chat.');
	}
};

const handleToggleStarMessage = (messageId: number) => {
	if (!activeChat) return;
	const { id, starredMessageIds: stars } = activeChat;
	if (stars.has(messageId)) stars.delete(messageId);
	else stars.add(messageId);

	updateChatMetadata(id, { starredMessageIds: Array.from(stars) })
		.then(() => loadSavedChats())
		.catch((err) => console.error('Failed to update starred messages:', err));
};

const matches = $derived(findSearchMatches(visible, nav.query));
const starredMessages = $derived(
	starredMessageIds ? findStarredMessages(visible, starredMessageIds) : [],
);
const results = $derived(
	nav.mode === 'search'
		? matches
		: nav.mode === 'starred'
			? starredMessages
			: [],
);
const { prev, next, position } = $derived(
	resultPosition(results, nav.selected),
);
$effect(() => {
	const reader = chunks;
	if (reader && step === 'READER') return reader.prefetch();
});
const handleJumpToMessage = (index: number, mode?: 'search' | 'starred') => {
	nav.jump(index, mode);
	void chunks?.load([Math.floor(index / DB_CHUNK_SIZE)]);
	// On mobile, close search sidebar after jumping to keep things uncluttered
	if (window.innerWidth < 768) {
		if (page.state.panel) history.back();
	}
};
</script>

<div class="min-h-screen bg-surface-backdrop flex flex-col antialiased selection:bg-brand-surface-hover selection:text-text-brand-hover">
	{#if parseProgress !== null}
		<ParsingProgress {parseProgress} />
	{:else if step === 'UPLOAD'}
		<div
			transition:fade={{ duration: 200 }}
			class="flex-1 flex flex-col justify-center py-6"
		>
			<FileUploader
				onRestore={() => {
					void protection.check('automatic');
					loadSavedChats();
				}}
				onChatLoaded={loader.upload}
				savedStatus={savedStatus}
				savedChats={savedChats}
				onLoadSavedChat={loader.restore}
				onDeleteSavedChat={handleDeleteSavedChat}
				onRenameSavedChat={handleRenameSavedChat}
			/>
		</div>
		<footer class="px-4 pb-4 text-center text-xs text-text-muted">
			{#if buildCommit}
				Commit{' '}
				<a
					class="font-mono underline underline-offset-2 hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand rounded"
					href={`https://github.com/InvictusNavarchus/whatsapp-chat-reader/commit/${buildCommit.sha}`}
					aria-label={`Commit ${buildCommit.sha} on GitHub`}
				>
					{buildCommit.sha.slice(0, 7)}
				</a>
				{#if buildCommit.date}
					{' · '}
					<time datetime={buildCommit.date}>{buildCommit.date}</time>
				{/if}
				{#if buildCommit.hasLocalChanges}
					{' · Local changes'}
				{/if}
			{:else}
				Commit unavailable
			{/if}
		</footer>
	{:else if step === 'SELECT_IDENTITY' && activeChat}
		<div
			transition:fade={{ duration: 200 }}
			class="flex-1 flex flex-col justify-center py-6"
		>
			<ParticipantSelector
				participants={activeChat.participants}
				senderCounts={activeChat.senderCounts}
				onSelectMe={handleIdentitySelected}
				fileName={activeChat.fileName}
			/>
		</div>
	{:else if step === 'READER' && activeChat}
		<div
			transition:fade={{ duration: 250 }}
			class="flex-none flex flex-col h-dvh overflow-hidden"
		>
			<!-- Header Area -->
			<ChatHeader
				fileName={activeChat.fileName}
				messages={visible}
				participants={activeChat.participants}
				me={activeChat.me}
				onBack={handleBackToUpload}
				onSearchToggle={() => {
					togglePanel('search');
				}}
				isSearchOpen={isSearchOpen}
				onJumpToMessage={handleJumpToMessage}
				dateMap={activeChat.dateMap}
				onRename={handleRenameCurrentChat}
				onChangeIdentity={() => {
					step = 'SELECT_IDENTITY';
				}}
				isStarredOpen={isStarredOpen}
				onStarredToggle={() => {
					togglePanel('starred');
				}}
			/>

			{#if chunks?.failed}
				<p role="alert" class="bg-error-surface text-text-error text-sm p-3">
					Some messages could not be read. Reload the page and reopen this chat.
				</p>
			{/if}
			{#if chunks?.pending}
				<p role="status" class="bg-surface-hover text-text-secondary text-sm px-4 py-2">
					Loading message history…
				</p>
			{/if}
			<!-- Chat Area Content Workspace -->
			<div class="flex-1 flex flex-row overflow-hidden relative justify-center items-stretch">
				{#if isConversationReady}
					<!-- Main Scrolling Viewer -->
					<VirtualMessageList
						messages={visible}
						me={activeChat.me}
						searchQuery={nav.query}
						jumpToIndex={nav.target}
						onLoad={(index)=>void chunks?.load([Math.floor(index/DB_CHUNK_SIZE)])}
						starredMessageIds={activeChat.starredMessageIds}
						onToggleStarMessage={handleToggleStarMessage}
					/>

					<!-- Collapsible Slide-out Search Panel -->
					{#if isSearchOpen}
						<div
							transition:fly={{ x: 380, duration: 250 }}
							class="absolute right-0 top-0 bottom-0 w-full md:w-auto md:relative h-full shadow-2xl md:shadow-none z-40 max-w-full"
						>
							<SearchPanel
								{matches}
								activeIndex={nav.selected}
								isLoadingHistory={Boolean(chunks && chunks.pending)}
								historyFailed={Boolean(chunks?.failed)}
								searchQuery={nav.query}
								onSearchQueryChange={(query) => nav.search(query)}
								onSelectMatch={(i) => handleJumpToMessage(i, 'search')}
								onClose={() => {
									if(isSearchOpen)history.back();
								}}
							/>
						</div>
					{/if}

					<!-- Collapsible Slide-out Starred Messages Panel -->
					{#if isStarredOpen}
						<div
							transition:fly={{ x: 380, duration: 250 }}
							class="absolute right-0 top-0 bottom-0 w-full md:w-auto md:relative h-full shadow-2xl md:shadow-none z-40 max-w-full"
						>
							<StarredPanel
								{starredMessages}
								activeIndex={nav.selected}
								isLoadingHistory={Boolean(chunks && chunks.pending)}
								totalStarredCount={activeChat.starredMessageIds.size}
								onSelectMessage={(i) => handleJumpToMessage(i, 'starred')}
								onClose={() => {
									if(isStarredOpen)history.back();
								}}
								onToggleStar={handleToggleStarMessage}
							/>
						</div>
					{/if}
				{:else}
					<div class="flex flex-col items-center justify-center gap-3 py-12">
						<Loader2 class="w-10 h-10 text-text-brand animate-spin" />
						<p class="text-text-tertiary font-sans text-sm font-medium animate-pulse">
							Loading conversation...
						</p>
					</div>
				{/if}
			</div>
			{#if nav.mode && results.length && !page.state.panel}
				<nav
					class="shrink-0 border-t border-border-base bg-surface px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center gap-1 font-sans z-30"
					aria-label="Result navigation"
				>
					<button
						type="button"
						class="flex-1 min-w-0 min-h-[40px] flex items-center gap-2 px-2 rounded-lg hover:bg-surface-active active:bg-surface-active transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand text-left touch-manipulation"
						title="Show all results"
						onclick={() => nav.mode && togglePanel(nav.mode)}
					>
						{#if nav.mode === 'starred'}
							<Star class="w-4 h-4 shrink-0 text-text-star fill-star" />
						{:else}
							<Search class="w-4 h-4 shrink-0 text-text-tertiary" />
						{/if}
						<span class="text-sm font-medium text-text-primary truncate">
							{nav.mode === 'search' ? `"${nav.query}"` : 'Starred'}
						</span>
						<span class="ml-auto pl-1 text-xs font-mono text-text-muted shrink-0">
							{position >= 0
								? `${position + 1} / ${results.length}`
								: `${results.length}`}
						</span>
					</button>
					<button
						type="button"
						class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-text-tertiary hover:bg-surface-active hover:text-text-primary active:bg-surface-active disabled:opacity-35 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand touch-manipulation"
						disabled={!prev}
						onclick={() => prev && handleJumpToMessage(prev.index)}
						aria-label="Previous (older) result"
					>
						<ChevronUp class="w-5 h-5" />
					</button>
					<button
						type="button"
						class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-text-tertiary hover:bg-surface-active hover:text-text-primary active:bg-surface-active disabled:opacity-35 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand touch-manipulation"
						disabled={!next}
						onclick={() => next && handleJumpToMessage(next.index)}
						aria-label="Next (newer) result"
					>
						<ChevronDown class="w-5 h-5" />
					</button>
					<button
						type="button"
						class="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-text-tertiary hover:bg-surface-active hover:text-text-primary active:bg-surface-active disabled:opacity-35 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand touch-manipulation"
						onclick={() => nav.stop()}
						aria-label={nav.mode === 'search'
							? 'Clear search'
							: 'Stop browsing starred'}
					>
						<X class="w-5 h-5" />
					</button>
				</nav>
			{/if}
		</div>
	{/if}
</div>
