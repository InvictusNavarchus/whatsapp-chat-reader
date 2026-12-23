<script lang="ts">
import { Download } from '@lucide/svelte';
import { decodeBackup, encodeBackup } from '../utils/backup';
import { getChatMessages, getChatMetadata, saveChat } from '../utils/db';

let { id, onRestore }: { id?: string; onRestore?: () => void } = $props();
let busy = $state(false);
let input = $state<HTMLInputElement>();
let notice = $state('');
async function download(chatId: string) {
	if (
		!confirm(
			'Download an unencrypted backup? Anyone with the file can read the messages.',
		)
	)
		return;
	busy = true;
	try {
		const meta = await getChatMetadata(chatId);
		const chat = await getChatMessages(chatId);
		if (!meta || !chat) throw Error('Missing chat');
		const link = document.createElement('a');
		link.href = URL.createObjectURL(
			new Blob([encodeBackup(meta, chat.messages)], {
				type: 'application/json',
			}),
		);
		link.download = `chat-${meta.fileName.replace(/\.txt$/i, '')}.json`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 60000);
	} catch {
		alert('Could not back up the full chat.');
	} finally {
		busy = false;
	}
}
async function restore(file: File) {
	busy = true;
	notice = '';
	try {
		const chat = decodeBackup(await file.text());
		try {
			await saveChat(
				chat.fileName,
				chat.messages,
				chat.dateMap,
				chat.participants,
				chat.senderCounts,
				chat.me,
				undefined,
				chat.starredMessageIds,
			);
			onRestore?.();
			notice = 'Restored a new copy. Existing chats are unchanged.';
		} catch {
			notice =
				'Couldn’t save the restored chat. Check available storage and site permissions.';
		}
	} catch {
		notice =
			'Couldn’t read this backup. Choose a valid Chat Reader JSON backup.';
	} finally {
		busy = false;
	}
}
</script>
{#if id}
    <button
        type="button"
        aria-label="Download chat backup"
        title="Download chat backup"
        class="p-2 text-text-brand hover:bg-surface-active rounded-lg disabled:opacity-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand"
        disabled={busy}
        onclick={(event) => {
            event.stopPropagation();
            if (id) void download(id);
        }}
    >
        <Download class="w-4 h-4"/>
    </button>
{:else}
    <div class="mt-2 w-full text-sm text-text-secondary">
        <input
            hidden
            type="file"
            accept=".json,application/json"
            bind:this={input}
            onchange={() => {
                if (!input) return;
                const file = input.files?.[0];
                input.value = '';
                if (file) void restore(file);
            }}
        />
        <button
            type="button"
            class="text-text-brand underline font-medium min-h-11 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand rounded"
            disabled={busy}
            onclick={() => input?.click()}
        >
            {busy ? 'Restoring…' : 'Restore chat from backup'}
        </button>
        {#if notice}
            <p role="status" class="mt-1">{notice}</p>
        {/if}
    </div>
{/if}
