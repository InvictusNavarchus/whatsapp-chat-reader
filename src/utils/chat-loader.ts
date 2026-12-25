import type { DateMapEntry, Message } from '../types';
import { createChunkReader } from './chunk-reader.svelte';
import {
	getChatMessages,
	getChatMetadata,
	saveChat,
	updateChatMetadata,
} from './db';

interface ParsedChat {
	messages: Message[];
	dateMap: DateMapEntry[];
	participants: string[];
	senderCounts: Record<string, number>;
}

type WorkerReply =
	| { type: 'progress'; progress: number }
	| { type: 'error'; error: string }
	| ({ type: 'complete' } & ParsedChat);

export interface LoadedChat extends ParsedChat {
	id: string;
	fileName: string;
	me: string | null;
	starredMessageIds?: number[];
	chunks?: ReturnType<typeof createChunkReader>;
}

interface Callbacks {
	onProgress: (progress: number) => void;
	onOpen: (chat: LoadedChat, source: 'file' | 'sample' | 'saved') => void;
	onError: (message: string) => void;
}

const defaults = {
	createWorker: () =>
		new Worker(new URL('./parser.worker.ts', import.meta.url), {
			type: 'module',
		}),
	createChunkReader,
	getChatMessages,
	getChatMetadata,
	saveChat,
	updateChatMetadata,
};

export function createChatLoader(
	{ onProgress, onOpen, onError }: Callbacks,
	services = defaults,
) {
	let worker: Worker | null = null;
	let sequence = 0;

	// Terminating the worker cannot cancel an IndexedDB operation already in flight.
	function cancel() {
		sequence++;
		worker?.terminate();
		worker = null;
	}

	function start() {
		cancel();
		onProgress(0);
		return sequence;
	}

	function upload(
		text: string,
		fileName: string,
		source: 'file' | 'sample' = 'file',
	) {
		const seq = start();
		const parser = services.createWorker();
		worker = parser;
		parser.onerror = (error) => {
			if (worker !== parser) return;
			console.error('Worker error:', error);
			cancel();
			onError('An error occurred in the parser background thread.');
		};
		parser.onmessage = async ({ data }: MessageEvent<WorkerReply>) => {
			if (worker !== parser) return;
			if (data.type === 'progress') {
				onProgress(data.progress);
				return;
			}
			parser.terminate();
			worker = null;
			if (data.type === 'error') {
				onError(`Failed to parse chat log: ${data.error}`);
				return;
			}
			const { messages, dateMap, participants, senderCounts } = data;
			if (!messages.length) {
				onError(
					'Unable to extract any messages. Please check if this is a standard WhatsApp chat log export.',
				);
				return;
			}
			let id: string;
			try {
				id = await services.saveChat(
					fileName,
					messages,
					dateMap,
					participants,
					senderCounts,
					null,
				);
			} catch {
				if (seq === sequence)
					onError('Could not save the chat. Check available storage.');
				return;
			}
			if (seq === sequence)
				onOpen(
					{
						id,
						fileName,
						messages,
						dateMap,
						participants,
						senderCounts,
						me: null,
					},
					source,
				);
		};
		parser.postMessage({ text });
	}

	async function restore(id: string) {
		const seq = start();
		let chat: LoadedChat;
		try {
			const meta = await services.getChatMetadata(id);
			if (seq !== sequence) return;
			if (!meta) {
				onError('Saved chat metadata not found.');
				return;
			}
			onProgress(30);
			chat = { ...meta, id, messages: [], dateMap: meta.dateMap ?? [] };
			if (meta.chunkCount) {
				chat.chunks = services.createChunkReader(id, meta.messageCount);
				await chat.chunks.load([0]);
				if (seq !== sequence) return;
				if (chat.chunks.failed) throw Error('Missing first message chunk');
			} else {
				const legacy = await services.getChatMessages(id);
				if (seq !== sequence) return;
				if (!legacy) throw Error('Missing saved chat');
				chat.messages = legacy.messages;
				chat.dateMap = legacy.dateMap;
				await services.saveChat(
					meta.fileName,
					chat.messages,
					chat.dateMap,
					meta.participants,
					meta.senderCounts,
					meta.me,
					id,
					meta.starredMessageIds,
				);
				if (seq !== sequence) return;
			}
			await services.updateChatMetadata(id, { lastOpened: Date.now() });
		} catch (error) {
			if (seq !== sequence) return;
			console.error('Error loading saved chat:', error);
			onError('Failed to load saved chat.');
			return;
		}
		if (seq === sequence) onOpen(chat, 'saved');
	}

	return { upload, restore, cancel };
}
