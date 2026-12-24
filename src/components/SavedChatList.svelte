<script lang="ts">
import {
	Check,
	History,
	MessageSquare,
	Pencil,
	Trash2,
	Users,
	X,
} from '@lucide/svelte';
import type { ChatMetadata } from '../utils/db';
import Backup from './Backup.svelte';

interface Props {
	savedStatus: 'pending' | 'success' | 'error';
	savedChats: ChatMetadata[];
	onLoadSavedChat: (id: string) => void;
	onDeleteSavedChat: (id: string) => void;
	onRenameSavedChat: (id: string, newName: string) => void;
}

let {
	savedStatus,
	savedChats,
	onLoadSavedChat,
	onDeleteSavedChat,
	onRenameSavedChat,
}: Props = $props();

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

const startRename = (e: MouseEvent, chat: ChatMetadata) => {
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
	chat: ChatMetadata,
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
							onclick={() => onLoadSavedChat(chat.id)}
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
