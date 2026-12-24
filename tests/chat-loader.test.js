import { expect, test } from 'bun:test';
import { createChatLoader } from '../src/utils/chat-loader';

const metadata = {
	id: 'chat',
	fileName: 'chat.txt',
	participants: ['Alice'],
	senderCounts: { Alice: 1 },
	me: 'Alice',
	starredMessageIds: [1],
	messageCount: 1,
};

const complete = {
	data: {
		type: 'complete',
		messages: [{ id: 1 }],
		participants: [],
		dateMap: [],
		senderCounts: {},
	},
};

function setup(overrides = {}) {
	const opened = [];
	const errors = [];
	const progress = [];
	const worker = { terminate() {}, postMessage() {} };
	const loader = createChatLoader(
		{
			onOpen: (chat) => opened.push(chat),
			onError: (message) => errors.push(message),
			onProgress: (value) => progress.push(value),
		},
		{
			createWorker: () => worker,
			getChatMetadata: async () => metadata,
			updateChatMetadata: async () => {},
			...overrides,
		},
	);
	return { loader, opened, errors, progress, worker };
}

test('legacy migration preserves identity and stars when saving chunks', async () => {
	const messages = [{ id: 1 }];
	const dateMap = [{ index: 0 }];
	let saved;
	const { loader, opened } = setup({
		getChatMessages: async () => ({ messages, dateMap }),
		saveChat: async (...args) => {
			saved = args;
		},
	});
	await loader.restore('chat');
	expect(saved).toEqual([
		'chat.txt',
		messages,
		dateMap,
		['Alice'],
		{ Alice: 1 },
		'Alice',
		'chat',
		[1],
	]);
	expect(opened[0].messages).toBe(messages);
	expect(opened[0].starredMessageIds).toEqual([1]);
});

test('a new upload supplies the active chat without copying message data', async () => {
	const { loader, worker, opened } = setup({ saveChat: async () => 'new' });
	loader.upload('text', 'new.txt');
	await worker.onmessage(complete);
	const [chat] = opened;
	expect(chat.id).toBe('new');
	expect(chat.fileName).toBe('new.txt');
	expect(chat.me).toBeNull();
	expect(chat.messages).toBe(complete.data.messages);
	expect(chat.dateMap).toBe(complete.data.dateMap);
	expect(chat.starredMessageIds ?? []).toEqual([]);
	expect(chat.chunks).toBeUndefined();
});

test('an older restore cannot replace a new upload or its progress', async () => {
	const { loader, opened, errors, progress, worker } = setup({
		saveChat: async () => 'new',
	});
	const pending = loader.restore('chat');
	loader.upload('text', 'new.txt');
	await pending;
	worker.onmessage({ data: { type: 'progress', progress: 75 } });
	await worker.onmessage(complete);
	expect(progress).toEqual([0, 0, 75]);
	expect(errors).toEqual([]);
	expect(opened.map((chat) => chat.id)).toEqual(['new']);
});

test('opening a chunked chat initially reads only the first chunk', async () => {
	const reads = [];
	const chunks = {
		load: async (indices) => reads.push(indices),
		failed: false,
	};
	const { loader, opened } = setup({
		getChatMetadata: async () => ({ ...metadata, chunkCount: 3 }),
		createChunkReader: () => chunks,
	});
	await loader.restore('chat');
	expect(reads).toEqual([[0]]);
	expect(opened[0].chunks).toBe(chunks);
	expect(opened[0].me).toBe(metadata.me);
	expect(opened[0].starredMessageIds).toEqual(metadata.starredMessageIds);
	expect(opened[0].messages).toEqual([]);
});

test('cancel during persistence suppresses a stale upload completion', async () => {
	const { loader, worker, opened, errors } = setup({
		saveChat: async () => 'old',
	});
	loader.upload('text', 'old.txt');
	const pending = worker.onmessage(complete);
	loader.cancel();
	await pending;
	expect(opened).toEqual([]);
	expect(errors).toEqual([]);
});

test('a storage failure reports the error without opening the chat', async () => {
	const { loader, worker, opened, errors } = setup({
		saveChat: async () => {
			throw Error('quota');
		},
	});
	loader.upload('text', 'chat.txt');
	await worker.onmessage(complete);
	expect(opened).toEqual([]);
	expect(errors).toEqual(['Could not save the chat. Check available storage.']);
});
