import { expect, test } from 'bun:test';
import { assembleMessages } from '../src/utils/chunks';
import { parseWhatsAppChat } from '../src/utils/parser';
import { findSearchMatches, findStarredMessages } from '../src/utils/search';

test('multiline Android and iOS messages retain their text and sender', () => {
	for (const start of ['24/12/2025, 10:00 - ', '[24/12/2025, 10:00] ']) {
		const [message] = parseWhatsAppChat(start + 'Alice: Hello\nsecond line');
		expect(message.sender).toBe('Alice');
		expect(message.content).toBe('Hello\nsecond line');
	}
});

test('out-of-order chunks retain absolute search and starred jump positions', () => {
	const [message] = parseWhatsAppChat('24/12/2025, 10:00 - Alice: Hello');
	const messages = assembleMessages(501, 500, [undefined, [message]]);
	expect(messages.length).toBe(501);
	expect(0 in messages).toBe(false);
	expect(findSearchMatches(messages, 'HELLO')[0].index).toBe(500);
	expect(findStarredMessages(messages, new Set([message.id]))[0].index).toBe(
		500,
	);
});
