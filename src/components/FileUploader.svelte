<script lang="ts">
import {
	AlertCircle,
	BookOpen,
	Check,
	FileText,
	History,
	MessageSquare,
	Pencil,
	Trash2,
	Upload,
	Users,
	X,
} from '@lucide/svelte';
import { onDestroy } from 'svelte';
import { SAMPLE_CHAT } from '../utils/sampleChat';
import Backup from './Backup.svelte';
import StorageStatus from './StorageStatus.svelte';

interface SavedChatMetadata {
	id: string;
	fileName: string;
	participants: string[];
	senderCounts: Record<string, number>;
	me: string | null;
	lastOpened: number;
	messageCount: number;
}

interface Props {
	onRestore: () => void;
	onChatLoaded: (text: string, fileName: string) => void;
	savedStatus: 'pending' | 'success' | 'error';
	savedChats: SavedChatMetadata[];
	onLoadSavedChat: (id: string) => void;
	onDeleteSavedChat: (id: string) => void;
	onRenameSavedChat: (id: string, newName: string) => void;
}

let {
	onRestore,
	onChatLoaded,
	savedStatus,
	savedChats,
	onLoadSavedChat,
	onDeleteSavedChat,
	onRenameSavedChat,
}: Props = $props();

let isDragging = $state(false);
let error = $state<string | null>(null);
let fileInputRef = $state<HTMLInputElement | null>(null);
let activeReader: FileReader | null = null;

const cancelActiveRead = () => {
	activeReader?.abort();
	activeReader = null;
};

onDestroy(() => {
	cancelActiveRead();
});

// Inline editing states for saved chats
let editingId = $state<string | null>(null);
let editNameValue = $state('');
let renameInputRef = $state<HTMLInputElement | null>(null);

function formatRelativeTime(timestamp: number): string {
	const now = Date.now();
	const diff = now - timestamp;
	if (diff < 60000) return 'Just now';
	const minutes = Math.floor(diff / 60000);
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(diff / 3600000);
	if (hours < 24) return `${hours}h ago`;
	const days = Math.floor(diff / 86400000);
	if (days === 1) return 'Yesterday';
	if (days < 7) return `${days}d ago`;
	return new Date(timestamp).toLocaleDateString([], {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
	});
}

const handleFile = (file: File) => {
	cancelActiveRead();
	if (!file.name.toLowerCase().endsWith('.txt')) {
		error = 'Please upload a valid WhatsApp export .txt file.';
		return;
	}

	const reader = new FileReader();
	activeReader = reader;
	reader.onload = (e) => {
		if (activeReader !== reader) return;
		activeReader = null;
		const text = e.target?.result as string;
		if (!text || text.trim().length === 0) {
			error = 'The selected file is empty.';
			return;
		}
		error = null;
		onChatLoaded(text, file.name);
	};
	reader.onerror = () => {
		if (activeReader !== reader) return;
		activeReader = null;
		error = 'An error occurred while reading the file.';
	};
	reader.onabort = () => {
		if (activeReader === reader) activeReader = null;
	};
	reader.readAsText(file);
};

const onDragOver = (e: DragEvent) => {
	e.preventDefault();
	isDragging = true;
};

const onDragLeave = () => {
	isDragging = false;
};

const onDrop = (e: DragEvent) => {
	e.preventDefault();
	isDragging = false;
	if (e.dataTransfer?.files?.[0]) {
		handleFile(e.dataTransfer.files[0]);
	}
};

const onFileSelect = (e: Event) => {
	const target = e.target as HTMLInputElement;
	const file = target.files?.[0];
	// Allow the same selection again if validation fails or a drop cancels the read.
	target.value = '';
	if (file) handleFile(file);
};

const loadDemo = () => {
	cancelActiveRead();
	onChatLoaded(SAMPLE_CHAT, 'Weekend Plans (Sample Chat).txt');
};

const openSavedChat = (id: string) => {
	cancelActiveRead();
	onLoadSavedChat(id);
};

const startRename = (e: MouseEvent, chat: SavedChatMetadata) => {
	e.stopPropagation();
	editingId = chat.id;
	// Strip extension for editing
	const displayName = chat.fileName.replace(/\.[^/.]+$/, '');
	editNameValue = displayName;
	setTimeout(() => {
		renameInputRef?.focus();
		renameInputRef?.select();
	}, 50);
};

const cancelRename = (e?: MouseEvent | FocusEvent) => {
	e?.stopPropagation();
	editingId = null;
	editNameValue = '';
};

function handleRenameFocusOut(event: FocusEvent) {
	const form = event.currentTarget as HTMLFormElement;
	const next = event.relatedTarget;
	if (next instanceof Node && form.contains(next)) return;
	if (next) {
		cancelRename();
		return;
	}

	// Safari can blur the input without focusing the clicked button.
	// Let the click finish and ignore stale callbacks after a refocus or remount.
	setTimeout(() => {
		if (form.isConnected && !form.contains(document.activeElement)) {
			cancelRename();
		}
	}, 200);
}

const submitRename = (
	e: MouseEvent | SubmitEvent | Event,
	chat: SavedChatMetadata,
) => {
	e.stopPropagation();
	e.preventDefault();
	const trimmed = editNameValue.trim();
	if (trimmed) {
		const extMatch = chat.fileName.match(/\.[^/.]+$/);
		const ext = extMatch ? extMatch[0] : '';
		const newName = trimmed.endsWith(ext) || !ext ? trimmed : trimmed + ext;
		onRenameSavedChat(chat.id, newName);
	}
	editingId = null;
	editNameValue = '';
};
</script>

<div
	id="file-uploader-container"
	class="w-full max-w-2xl mx-auto px-4 py-8 md:py-16 flex flex-col items-center"
>
	<div class="text-center mb-8">
		<h1 class="font-display text-4xl font-semibold tracking-tight text-text-primary mb-3">
			WhatsApp Chat Reader
		</h1>
		<p class="text-text-tertiary font-sans max-w-md mx-auto text-sm md:text-base leading-relaxed">
			An offline-first, blazing-fast reader designed to render, search, and
			navigate large exported WhatsApp chat logs beautifully.
		</p>
	</div>

	<!-- Main Drag & Drop / Upload Card -->
	<button
		id="dropzone"
		type="button"
		ondragover={onDragOver}
		ondragleave={onDragLeave}
		ondrop={onDrop}
		onclick={() => fileInputRef?.click()}
		class="w-full bg-surface rounded-2xl border-2 border-dashed p-8 md:p-12 text-center cursor-pointer transition-all duration-200 shadow-sm flex flex-col items-center justify-center min-h-[200px] relative overflow-hidden focus:outline-none focus:ring-2 focus:ring-ring-brand focus:ring-offset-2 {
			isDragging
				? 'border-border-brand bg-brand-surface/40 scale-[0.99]'
				: 'border-border-base hover:border-border-strong hover:bg-surface-hover/50'
		}"
	>
		<input
			type="file"
			bind:this={fileInputRef}
			onchange={onFileSelect}
			accept=".txt"
			class="hidden"
		/>

		<span
			class="p-4 rounded-full mb-4 transition-colors inline-flex {isDragging ? 'bg-brand-surface-hover text-text-brand' : 'bg-surface-hover text-text-muted group-hover:bg-surface-active'}"
		>
			<Upload class="w-8 h-8" />
		</span>

		<span class="font-sans font-medium text-text-primary text-base mb-1 block">
			{isDragging
				? 'Drop your chat file here!'
				: 'Drag & drop your chat .txt file here'}
		</span>
		<span class="font-sans text-text-muted text-xs md:text-sm mb-4 block">
			or click to browse your local files
		</span>

		<span class="px-3 py-1 bg-surface-active text-text-secondary font-mono text-[10px] uppercase tracking-wider rounded-md font-semibold inline-block">
			Supports iOS & Android formats
		</span>
	</button>

	{#if error}
		<div class="mt-4 flex items-center gap-2 text-text-error bg-error-surface px-4 py-3 rounded-xl border border-border-error text-sm max-w-full">
			<AlertCircle class="w-4 h-4 shrink-0" />
			<p class="font-sans">{error}</p>
		</div>
	{/if}

	<!-- Demo / Sample Chat Trigger -->
	<div class="mt-6 w-full flex items-center justify-center">
		<button
			type="button"
			onclick={loadDemo}
			class="flex items-center gap-2 px-5 py-2.5 bg-text-primary hover:bg-text-secondary text-text-inverse rounded-xl font-sans font-medium text-sm transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-text-primary focus:ring-offset-2 touch-manipulation min-h-[44px]"
		>
			<BookOpen class="w-4 h-4" />
			Load Sample Weekend Chat
		</button>
	</div>

	<StorageStatus chatCount={savedChats.length} />
	<Backup {onRestore} />
	{#if savedStatus === 'pending'}
		<p class="mt-6 text-sm text-text-secondary">Loading saved chats…</p>
	{/if}
	{#if savedStatus === 'error'}
		<div
			role="alert"
			class="mt-6 text-sm text-text-error bg-error-surface p-4 rounded-xl"
		>
			Couldn’t read saved chats. Your data may still be here.{' '}
			<button
				type="button"
				class="underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand rounded"
				onclick={() => window.location.reload()}
			>
				Reload and retry
			</button>
		</div>
	{/if}
	{#if savedChats.length > 0}
		<div class="mt-10 w-full">
			<h3 class="font-sans font-semibold text-text-primary text-sm md:text-base mb-4 flex items-center gap-2">
				<History class="w-4 h-4 text-text-brand" />
				Recently Read Chats
			</h3>
			<div class="bg-surface rounded-2xl border border-border-base/60 shadow-sm divide-y divide-border-subtle overflow-hidden w-full">
				{#each savedChats as chat (chat.id)}
					{const displayName = $derived(chat.fileName.replace(/\.[^/.]+$/, ''))}
					{const isEditing = $derived(editingId === chat.id)}

					<div class="group hover:bg-surface-hover/50 transition-colors flex items-center justify-between gap-2">
						{#if isEditing}
							<div class="min-w-0 flex-1 p-4">
								<form
									onsubmit={(e) => submitRename(e, chat)}
									onfocusout={handleRenameFocusOut}
									class="flex items-center gap-2"
								>
									<input
										bind:this={renameInputRef}
										type="text"
										bind:value={editNameValue}
										class="font-sans font-semibold text-text-primary text-sm md:text-base leading-tight bg-surface-hover border border-border-strong rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-ring-brand focus:border-border-brand w-full max-w-xs"
									/>
									<button
										type="submit"
										class="p-1.5 hover:bg-brand-surface text-text-brand rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
										title="Confirm rename"
									>
										<Check class="w-4 h-4" />
									</button>
									<button
										type="button"
										onclick={cancelRename}
										class="p-1.5 hover:bg-surface-active text-text-tertiary rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
										title="Cancel"
									>
										<X class="w-4 h-4" />
									</button>
								</form>
							</div>
						{:else}
							<button
								type="button"
								onclick={() => openSavedChat(chat.id)}
								class="min-w-0 flex-1 p-4 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring-brand"
							>
								<h4 class="font-sans font-semibold text-text-primary text-sm md:text-base leading-tight truncate group-hover:text-text-brand-hover transition-colors">
									{displayName}
								</h4>
								<div class="text-text-muted font-sans text-xs flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
									<span class="flex items-center gap-1">
										<Users class="w-3.5 h-3.5" />
										{chat.participants.length}
									</span>
									<span>•</span>
									<span class="flex items-center gap-1">
										<MessageSquare class="w-3.5 h-3.5" />
										{chat.messageCount.toLocaleString()}
									</span>
									<span>•</span>
									<span>
										Opened {formatRelativeTime(chat.lastOpened)}
									</span>
									{#if chat.me}
										<span>•</span>
										<span class="text-text-brand/80 font-medium">
											Me: {chat.me}
										</span>
									{/if}
								</div>
							</button>

							<div class="flex items-center gap-1 shrink-0 pr-4"><Backup id={chat.id}/>
								<button
									type="button"
									onclick={(e) => startRename(e, chat)}
									class="p-2 text-text-muted hover:text-text-secondary hover:bg-surface-active rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
									title="Rename chat log"
								>
									<Pencil class="w-4 h-4" />
								</button>
								<button
									type="button"
									onclick={(e) => {
										e.stopPropagation();
										onDeleteSavedChat(chat.id);
									}}
									class="p-2 text-text-muted hover:text-text-error hover:bg-error-surface rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
									title="Delete saved chat"
								>
									<Trash2 class="w-4 h-4" />
								</button>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Instructions Card -->
	<div class="mt-10 w-full bg-surface-hover rounded-2xl p-6 md:p-8 border border-border-subtle">
		<h3 class="font-sans font-semibold text-text-primary text-sm md:text-base mb-4 flex items-center gap-2">
			<FileText class="w-4 h-4 text-text-brand" />
			How to export your chat from WhatsApp:
		</h3>
		<div class="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs md:text-sm text-text-secondary">
			<div>
				<h4 class="font-sans font-medium text-text-primary mb-1.5">
					For iOS (iPhone)
				</h4>
				<ol class="list-decimal list-inside space-y-1 font-sans leading-relaxed">
					<li>Open WhatsApp and go to the chat.</li>
					<li>Tap on the contact or group name at the top.</li>
					<li>
						Scroll down and tap <strong>Export Chat</strong>.
					</li>
					<li>
						Choose <strong>Without Media</strong> (for a faster, smaller
						export).
					</li>
					<li>
						Save the exported{' '}
						<code class="font-mono bg-surface-active px-1 rounded">
							_chat.txt
						</code>{' '}
						file.
					</li>
				</ol>
			</div>
			<div>
				<h4 class="font-sans font-medium text-text-primary mb-1.5">
					For Android
				</h4>
				<ol class="list-decimal list-inside space-y-1 font-sans leading-relaxed">
					<li>Open WhatsApp and open the chat.</li>
					<li>Tap the three vertical dots (⋮) in the top right.</li>
					<li>
						Select <strong>More</strong> &rarr; <strong>Export chat</strong>.
					</li>
					<li>
						Choose <strong>Without media</strong>.
					</li>
					<li>
						Save the exported{' '}
						<code class="font-mono bg-surface-active px-1 rounded">
							WhatsApp Chat with ....txt
						</code>{' '}
						file.
					</li>
				</ol>
			</div>
		</div>
		<div class="mt-6 pt-4 border-t border-border-subtle flex items-start gap-2.5">
			<AlertCircle class="w-4 h-4 text-text-muted shrink-0 mt-0.5" />
			<p class="font-sans text-xs text-text-muted leading-relaxed">
				<strong>Security & Privacy:</strong> This reader is 100%
				offline-first. Your uploaded chat file is parsed completely inside
				your local browser. No data, text, or file content is ever
				transmitted to any external server or cloud service.
			</p>
		</div>
	</div>
</div>
