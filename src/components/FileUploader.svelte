<script lang="ts">
import { AlertCircle, BookOpen, FileText, Upload } from '@lucide/svelte';
import { onDestroy } from 'svelte';
import type { ChatMetadata } from '../utils/db';
import { offline } from '../utils/offline-updates';
import { SAMPLE_CHAT } from '../utils/sampleChat';
import Backup from './Backup.svelte';
import SavedChatList from './SavedChatList.svelte';
import StorageStatus from './StorageStatus.svelte';

interface Props {
	onRestore: () => void;
	onChatLoaded: (
		text: string,
		fileName: string,
		source?: 'file' | 'sample',
	) => void;
	savedStatus: 'pending' | 'success' | 'error';
	savedChats: ChatMetadata[];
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
		if ($offline.applying) return;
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
	onChatLoaded(SAMPLE_CHAT, 'Weekend Plans (Sample Chat).txt', 'sample');
};

const openSavedChat = (id: string) => {
	cancelActiveRead();
	onLoadSavedChat(id);
};
</script>

{#if $offline.applying}<span role="status" class="sr-only">Updating Chat Reader…</span>{/if}
<div
	id="file-uploader-container"
	inert={$offline.applying}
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
	<SavedChatList
		{savedStatus}
		{savedChats}
		onLoadSavedChat={openSavedChat}
		{onDeleteSavedChat}
		{onRenameSavedChat}
	/>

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
