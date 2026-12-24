import type { Message } from '../types';
import { assembleMessages } from './chunks';
import { DB_CHUNK_SIZE, getChatChunk } from './db';

export function createChunkReader(id: string, total: number) {
	const count = Math.ceil(total / DB_CHUNK_SIZE);
	const data: Message[][] = [];
	const reads = new Map<number, Promise<void>>();
	let messages = $state.raw<Message[]>(new Array(total));
	let failed = $state(false);
	let loaded = $state(0);
	let settled = $state(0);
	async function load(indices: number[]) {
		if (indices.every((i) => reads.has(i))) return;
		await Promise.all(
			indices.map((index) => {
				if (!reads.has(index)) {
					reads.set(
						index,
						getChatChunk(id, index)
							.then((rows) => {
								if (
									!rows ||
									rows.length !==
										Math.min(DB_CHUNK_SIZE, total - index * DB_CHUNK_SIZE)
								)
									throw Error('Incomplete chunk');
								data[index] = rows;
								loaded++;
							})
							.catch(() => {
								failed = true;
							})
							.finally(() => {
								settled++;
							}),
					);
				}
				return reads.get(index);
			}),
		);
		messages = assembleMessages(total, DB_CHUNK_SIZE, data);
	}
	function prefetch() {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		async function batch() {
			if (stopped) return;
			const next: number[] = [];
			for (let i = 0; i < count && next.length < 10; i++)
				if (!reads.has(i)) next.push(i);
			if (!next.length) return;
			await load(next);
			if (!stopped) timer = setTimeout(batch, 150);
		}
		timer = setTimeout(batch, 150);
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	}
	return {
		load,
		prefetch,
		get messages() {
			return messages;
		},
		get failed() {
			return failed;
		},
		get complete() {
			return loaded === count;
		},
		get pending() {
			return settled < count;
		},
	};
}
