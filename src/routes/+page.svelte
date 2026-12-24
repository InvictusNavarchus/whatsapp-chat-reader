<script lang="ts">
import {
	ChevronDown,
	ChevronUp,
	Loader2,
	Search,
	ShieldCheck,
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
import ParticipantSelector from '../components/ParticipantSelector.svelte';
import SearchPanel from '../components/SearchPanel.svelte';
import StarredPanel from '../components/StarredPanel.svelte';
import VirtualMessageList from '../components/VirtualMessageList.svelte';
import type { DateMapEntry, Message } from '../types';
import { createChunkReader } from '../utils/chunk-reader.svelte';
import {
	type ChatMetadata,
	DB_CHUNK_SIZE,
	deleteChat,
	getChatMessages,
	getChatMetadata,
	listChats,
	saveChat,
	updateChatMetadata,
} from '../utils/db';
import {
	findSearchMatches,
	findStarredMessages,
	MIN_SEARCH_LENGTH,
} from '../utils/search';

type AppStep = 'UPLOAD' | 'SELECT_IDENTITY' | 'READER';

const buildCommit = __BUILD_COMMIT__;
let chunks = $state.raw<ReturnType<typeof createChunkReader>>();
let step = $state<AppStep>('UPLOAD');
let messages = $state.raw<Message[]>([]);
const visible = $derived(chunks?.messages ?? messages);
let dateMap = $state.raw<DateMapEntry[]>([]);
let fileName = $state<string>('');
let participants = $state<string[]>([]);
let senderCounts = $state<Record<string, number>>({});
let me = $state<string | null>(null);

// Saved chats state
let savedChats = $state.raw<ChatMetadata[]>([]);
let savedStatus = $state<'pending' | 'success' | 'error'>('pending');
let currentChatId = $state<string | null>(null);

// Starred messages state
let isStarredOpen = $derived(page.state.panel === 'starred');
const starredMessageIds = new SvelteSet<number>();

// Search and Scroll Navigation coordination
let isSearchOpen = $derived(page.state.panel === 'search');
function togglePanel(panel: 'search' | 'starred') {
	if (page.state.panel === panel) history.back();
	else if (page.state.panel)
		void goto('', { state: { panel }, shallow: true, replace: true });
	else void goto('', { state: { panel }, shallow: true });
}
let searchQuery = $state('');
let jumpToIndex = $state<{ index: number } | null>(null);

// Background parsing states
let isParsing = $state(false);
let parseProgress = $state<number | null>(null);
let loadSeq = 0;
let activeWorker: Worker | null = null;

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

onMount(() => {
	loadSavedChats();
	return () => {
		loadSeq++;
		activeWorker?.terminate();
		activeWorker = null;
	};
});

const handleChatLoaded = (text: string, name: string) => {
	const seq = ++loadSeq;
	activeWorker?.terminate();
	isParsing = true;
	parseProgress = 0;

	const worker = new Worker(
		new URL('../utils/parser.worker.ts', import.meta.url),
		{ type: 'module' },
	);
	activeWorker = worker;

	worker.postMessage({ text });

	worker.onmessage = async (
		e: MessageEvent<{
			type: 'progress' | 'complete' | 'error';
			progress?: number;
			messages?: Message[];
			dateMap?: DateMapEntry[];
			participants?: string[];
			senderCounts?: Record<string, number>;
			error?: string;
		}>,
	) => {
		if (seq !== loadSeq) {
			worker.terminate();
			return;
		}

		const {
			type,
			progress,
			messages: parsed,
			dateMap: parsedDateMap,
			participants: parsedParticipants,
			senderCounts: parsedSenderCounts,
			error,
		} = e.data;

		if (type === 'progress' && typeof progress === 'number') {
			parseProgress = progress;
		} else if (type === 'complete' && parsed) {
			worker.terminate();
			if (activeWorker === worker) activeWorker = null;

			if (parsed.length === 0) {
				isParsing = false;
				parseProgress = null;
				alert(
					'Unable to extract any messages. Please check if this is a standard WhatsApp chat log export.',
				);
				return;
			}

			const participantList = parsedParticipants || [];
			let savedId: string;
			try {
				savedId = await saveChat(
					name,
					parsed,
					parsedDateMap ?? [],
					participantList,
					parsedSenderCounts ?? {},
					null,
				);
			} catch {
				if (seq !== loadSeq) return;
				isParsing = false;
				parseProgress = null;
				alert('Could not save the chat. Check available storage.');
				return;
			}

			if (seq !== loadSeq) return;

			chunks = undefined;
			starredMessageIds.clear();
			selected = -1;
			navMode = null;
			searchQuery = '';
			jumpToIndex = null;
			if (page.state.panel) history.back();

			messages = parsed;
			dateMap = parsedDateMap || [];
			participants = participantList;
			senderCounts = parsedSenderCounts || {};
			fileName = name;
			me = null;
			currentChatId = savedId;
			parseProgress = null;
			isParsing = false;
			loadSavedChats();

			// If there are clear participants, let the user pick their own identity,
			// otherwise jump straight to the reader view.
			if (participantList.length > 0) {
				step = 'SELECT_IDENTITY';
			} else {
				isConversationReady = false;
				step = 'READER';
			}
		} else if (type === 'error') {
			worker.terminate();
			if (activeWorker === worker) activeWorker = null;
			isParsing = false;
			parseProgress = null;
			alert(`Failed to parse chat log: ${error}`);
		}
	};

	worker.onerror = (err) => {
		console.error('Worker error:', err);
		worker.terminate();
		if (activeWorker === worker) activeWorker = null;
		if (seq !== loadSeq) return;
		isParsing = false;
		parseProgress = null;
		alert('An error occurred in the parser background thread.');
	};
};

const handleIdentitySelected = (name: string | null) => {
	me = name;
	isConversationReady = false;
	step = 'READER';

	if (currentChatId) {
		updateChatMetadata(currentChatId, { me: name })
			.then(() => loadSavedChats())
			.catch((err) => console.error('Failed to update me identity:', err));
	}
};

const handleBackToUpload = () => {
	if (window.confirm('Are you sure you want to unload the current chat log?')) {
		loadSeq++;
		activeWorker?.terminate();
		activeWorker = null;
		selected = -1;
		chunks = undefined;
		navMode = null;
		step = 'UPLOAD';
		isConversationReady = false;
		messages = [];
		dateMap = [];
		fileName = '';
		participants = [];
		senderCounts = {};
		me = null;
		currentChatId = null;
		searchQuery = '';
		jumpToIndex = null;
		starredMessageIds.clear();
		if (page.state.panel) history.back();
		loadSavedChats(); // Refresh on back
	}
};

const handleLoadSavedChat = async (id: string) => {
	const seq = ++loadSeq;
	activeWorker?.terminate();
	activeWorker = null;
	isParsing = true;
	parseProgress = 0;
	try {
		const metadata = await getChatMetadata(id);
		if (seq !== loadSeq) return;
		if (!metadata) {
			alert('Saved chat metadata not found.');
			isParsing = false;
			parseProgress = null;
			return;
		}

		parseProgress = 30;
		let nextChunks: ReturnType<typeof createChunkReader> | undefined;
		let nextMessages: Message[] = [];
		let nextDateMap: DateMapEntry[] = [];

		if (metadata.chunkCount) {
			const loader = createChunkReader(id, metadata.messageCount);
			await loader.load([0]);
			if (seq !== loadSeq) return;
			if (loader.failed) throw Error('Missing first message chunk');
			nextChunks = loader;
			nextDateMap = metadata.dateMap ?? [];
		} else {
			const legacy = await getChatMessages(id);
			if (seq !== loadSeq) return;
			if (!legacy) throw Error('Missing saved chat');
			await saveChat(
				metadata.fileName,
				legacy.messages,
				legacy.dateMap,
				metadata.participants,
				metadata.senderCounts,
				metadata.me,
				id,
				metadata.starredMessageIds,
			);
			if (seq !== loadSeq) return;
			nextMessages = legacy.messages;
			nextDateMap = legacy.dateMap;
		}
		await updateChatMetadata(id, { lastOpened: Date.now() });
		if (seq !== loadSeq) return;

		chunks = nextChunks;
		messages = nextMessages;
		dateMap = nextDateMap;
		participants = metadata.participants;
		senderCounts = metadata.senderCounts;
		fileName = metadata.fileName;
		me = metadata.me;
		currentChatId = id;
		selected = -1;
		navMode = null;
		searchQuery = '';
		jumpToIndex = null;
		if (page.state.panel) history.back();

		starredMessageIds.clear();
		if (metadata.starredMessageIds) {
			for (const mId of metadata.starredMessageIds) {
				starredMessageIds.add(mId);
			}
		}

		isParsing = false;
		parseProgress = null;

		// If me is set, skip SELECT_IDENTITY and go straight to READER
		if (metadata.me) {
			isConversationReady = false;
			step = 'READER';
		} else if (metadata.participants.length > 0) {
			step = 'SELECT_IDENTITY';
		} else {
			me = null;
			isConversationReady = false;
			step = 'READER';
		}
	} catch (err) {
		if (seq !== loadSeq) return;
		chunks = undefined;
		console.error('Error loading saved chat:', err);
		alert('Failed to load saved chat.');
		isParsing = false;
		parseProgress = null;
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
	const chatId = currentChatId;
	if (!chatId) {
		fileName = newName;
		return;
	}
	try {
		await updateChatMetadata(chatId, { fileName: newName });
		if (currentChatId === chatId) {
			fileName = newName;
		}
		loadSavedChats();
	} catch (err) {
		console.error('Failed to rename current chat:', err);
		alert('Failed to rename saved chat.');
	}
};

const handleToggleStarMessage = (messageId: number) => {
	if (starredMessageIds.has(messageId)) {
		starredMessageIds.delete(messageId);
	} else {
		starredMessageIds.add(messageId);
	}

	if (currentChatId) {
		updateChatMetadata(currentChatId, {
			starredMessageIds: Array.from(starredMessageIds),
		})
			.then(() => loadSavedChats())
			.catch((err) => console.error('Failed to update starred messages:', err));
	}
};

let navMode = $state<'search' | 'starred' | null>(null);
let selected = $state(-1);
const matches = $derived(findSearchMatches(visible, searchQuery));
const starredMessages = $derived(
	findStarredMessages(visible, starredMessageIds),
);
const results = $derived(
	navMode === 'search' ? matches : navMode === 'starred' ? starredMessages : [],
);
let prev = $derived(results.findLast((r) => r.index < selected));
let next = $derived(results.find((r) => r.index > selected));
let position = $derived(results.findIndex((r) => r.index === selected));
$effect(() => {
	const reader = chunks;
	if (reader && step === 'READER') return reader.prefetch();
});
const handleJumpToMessage = (index: number) => {
	selected = index;
	void chunks?.load([Math.floor(index / DB_CHUNK_SIZE)]);
	jumpToIndex = { index };
	// On mobile, close search sidebar after jumping to keep things uncluttered
	if (window.innerWidth < 768) {
		if (page.state.panel) history.back();
	}
};
</script>

<div class="min-h-screen bg-surface-backdrop flex flex-col antialiased selection:bg-brand-surface-hover selection:text-text-brand-hover">
	{#if isParsing}
		<div
			transition:fade={{ duration: 250 }}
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
	{:else if step === 'UPLOAD'}
		<div
			transition:fade={{ duration: 200 }}
			class="flex-1 flex flex-col justify-center py-6"
		>
			<FileUploader
				onRestore={loadSavedChats}
				onChatLoaded={handleChatLoaded}
				savedStatus={savedStatus}
				savedChats={savedChats}
				onLoadSavedChat={handleLoadSavedChat}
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
 {:else if step === 'SELECT_IDENTITY'}
		<div
			transition:fade={{ duration: 200 }}
			class="flex-1 flex flex-col justify-center py-6"
		>
			<ParticipantSelector
				participants={participants}
				senderCounts={senderCounts}
				onSelectMe={handleIdentitySelected}
				fileName={fileName}
			/>
		</div>
	{:else if step === 'READER'}
		<div
			transition:fade={{ duration: 250 }}
			class="flex-none flex flex-col h-dvh overflow-hidden"
		>
			<!-- Header Area -->
			<ChatHeader
				fileName={fileName}
				messages={visible}
				participants={participants}
				me={me}
				onBack={handleBackToUpload}
				onSearchToggle={() => {
					togglePanel('search');
				}}
				isSearchOpen={isSearchOpen}
				onJumpToMessage={handleJumpToMessage}
				dateMap={dateMap}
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
						me={me}
						searchQuery={searchQuery}
						jumpToIndex={jumpToIndex}
						onLoad={(index)=>void chunks?.load([Math.floor(index/DB_CHUNK_SIZE)])}
						starredMessageIds={starredMessageIds}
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
								activeIndex={selected}
								isLoadingHistory={Boolean(chunks && chunks.pending)}
								historyFailed={Boolean(chunks?.failed)}
								searchQuery={searchQuery}
								onSearchQueryChange={(query) => {
									searchQuery = query;
if(query.trim().length>=MIN_SEARCH_LENGTH)navMode='search';
else if(navMode==='search')navMode=null;
								}}
								onSelectMatch={(i)=>{navMode='search';handleJumpToMessage(i)}}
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
								activeIndex={selected}
								isLoadingHistory={Boolean(chunks && chunks.pending)}
								totalStarredCount={starredMessageIds.size}
								onSelectMessage={(i)=>{navMode='starred';handleJumpToMessage(i)}}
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
			{#if navMode && results.length && !page.state.panel}
				<nav
					class="shrink-0 border-t border-border-base bg-surface px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center gap-1 font-sans z-30"
					aria-label="Result navigation"
				>
					<button
						type="button"
						class="flex-1 min-w-0 min-h-[40px] flex items-center gap-2 px-2 rounded-lg hover:bg-surface-active active:bg-surface-active transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand text-left touch-manipulation"
						title="Show all results"
						onclick={() => navMode && togglePanel(navMode)}
					>
						{#if navMode === 'starred'}
							<Star class="w-4 h-4 shrink-0 text-text-star fill-star" />
						{:else}
							<Search class="w-4 h-4 shrink-0 text-text-tertiary" />
						{/if}
						<span class="text-sm font-medium text-text-primary truncate">
							{navMode === 'search' ? `"${searchQuery}"` : 'Starred'}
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
						onclick={() => {
							if (navMode === 'search') searchQuery = '';
							navMode = null;
						}}
						aria-label={navMode === 'search'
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
