import { expect, test } from 'bun:test';
import { decodeBackup, encodeBackup } from '../src/utils/backup';
import { parseWhatsAppChat } from '../src/utils/parser';

const messages = parseWhatsAppChat(
	[
		'header',
		...Array(1001).fill('21/12/2025, 10:15 - Alice: Hello!\nsecond line'),
	].join('\n'),
);
const meta = {
	fileName: 'Test.txt',
	me: 'Alice',
	starredMessageIds: [1, 501],
	messageCount: messages.length,
};
const text = encodeBackup(meta, messages);

test('round trips a multi-chunk chat including undated messages and stars', () => {
	const copy = decodeBackup(text);
	expect(copy.messages).toEqual(messages);
	expect(copy.fileName).toBe(meta.fileName);
	expect(copy.starredMessageIds).toEqual(meta.starredMessageIds);
	expect(copy.me).toBe(meta.me);
	expect(copy.dateMap[0].count).toBe(1001);
	expect(copy.senderCounts.Alice).toBe(1001);
});

test('refuses incomplete exports and invalid restores', () => {
	expect(() => encodeBackup(meta, messages.slice(1))).toThrow();
	for (const change of [
		{ format: 'bad' },
		{ messageCount: 1 },
		{ starredMessageIds: [-1] },
		{ me: 'bad' },
		{ messages: [{}], messageCount: 1, starredMessageIds: [] },
	]) {
		const input = JSON.stringify({ ...JSON.parse(text), ...change });
		expect(() => decodeBackup(input)).toThrow();
	}
});
