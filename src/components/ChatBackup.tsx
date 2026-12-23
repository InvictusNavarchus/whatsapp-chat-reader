import { Download } from 'lucide-react';
import { useRef, useState } from 'react';
import { decodeBackup, encodeBackup } from '../utils/backup';
import { getChatMessages, getChatMetadata, saveChat } from '../utils/db';

export function DownloadBackup({ id }: { id: string }) {
	const [busy, setBusy] = useState(false);
	async function download() {
		if (
			!window.confirm(
				'Download an unencrypted backup of this chat? Anyone with the file can read the messages.',
			)
		)
			return;
		setBusy(true);
		try {
			const metadata = await getChatMetadata(id);
			const chat = await getChatMessages(id);
			if (!metadata || !chat) throw new Error('Missing chat');
			const file = new Blob([encodeBackup(metadata, chat.messages)], {
				type: 'application/json',
			});
			const link = document.createElement('a');
			link.href = URL.createObjectURL(file);
			link.download = `chat-${metadata.fileName.replace(/\.txt$/i, '')}.json`;
			setTimeout(() => URL.revokeObjectURL(link.href), 60000);
			link.click();
		} catch {
			alert(
				'Couldn’t back up the full chat. Check that the messages are still available.',
			);
		} finally {
			setBusy(false);
		}
	}
	return (
		<button
			type="button"
			disabled={busy}
			title="Download chat backup"
			aria-label="Download chat backup"
			className="p-2 text-text-brand hover:bg-surface-active rounded-lg disabled:opacity-50"
			onClick={(event) => {
				event.stopPropagation();
				void download();
			}}
		>
			<Download className="w-4 h-4" />
		</button>
	);
}

export function RestoreBackup({ onRestore }: { onRestore: () => void }) {
	const input = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState('');
	async function restore(file: File) {
		setBusy(true);
		setNotice('');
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
				onRestore();
				setNotice('Restored a new copy. Existing chats are unchanged.');
			} catch {
				setNotice(
					'Couldn’t save the restored chat. Check available storage and site permissions.',
				);
			}
		} catch {
			setNotice(
				'Couldn’t read this backup. Choose a valid Chat Reader JSON backup.',
			);
		} finally {
			setBusy(false);
		}
	}
	return (
		<div className="w-full text-sm text-text-secondary">
			<input
				hidden
				ref={input}
				type="file"
				accept=".json,application/json"
				onChange={(event) => {
					const file = event.target.files?.[0];
					event.target.value = '';
					if (file) void restore(file);
				}}
			/>
			<button
				type="button"
				disabled={busy}
				className="text-text-brand underline font-medium min-h-11"
				onClick={() => input.current?.click()}
			>
				{busy ? 'Restoring…' : 'Restore chat from backup'}
			</button>
			{notice && <p role="status">{notice}</p>}
		</div>
	);
}
