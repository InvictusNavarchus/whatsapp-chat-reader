import type { Message } from '../types';
import { buildDateMap, computeSenderStats } from './aggregate';
import type { ChatMetadata } from './db';
import { finalizeMessage } from './parser';

const format = 'whatsapp-chat-reader/v1';

export function encodeBackup(
	{
		fileName,
		me,
		starredMessageIds = [],
		messageCount,
	}: Pick<
		ChatMetadata,
		'fileName' | 'me' | 'starredMessageIds' | 'messageCount'
	>,
	messages: Message[],
) {
	if (!messageCount || messageCount !== messages.length)
		throw new Error('Incomplete chat');
	return JSON.stringify(
		{ format, fileName, me, starredMessageIds, messageCount, messages },
		(key, value) =>
			['contentLower', 'formattedTime', 'formattedDateShort'].includes(key)
				? undefined
				: value,
	);
}

function invalid(): never {
	throw new Error('Invalid chat backup');
}

function decodeMessage(value: unknown, id: number): Message {
	if (!value || typeof value !== 'object') return invalid();
	const row = value as Record<string, unknown>;
	const {
		rawTimestamp,
		sender,
		content,
		isEdited,
		isSystem,
		isAttachment,
		attachmentType,
	} = row;
	if (
		row.id !== id ||
		typeof rawTimestamp !== 'string' ||
		typeof sender !== 'string' ||
		typeof content !== 'string' ||
		typeof isEdited !== 'boolean' ||
		typeof isSystem !== 'boolean' ||
		typeof isAttachment !== 'boolean' ||
		(attachmentType !== null &&
			attachmentType !== 'image' &&
			attachmentType !== 'video' &&
			attachmentType !== 'audio' &&
			attachmentType !== 'document' &&
			attachmentType !== 'sticker')
	)
		return invalid();
	const timestamp =
		row.timestamp === null
			? null
			: typeof row.timestamp === 'string'
				? new Date(row.timestamp)
				: invalid();
	if (timestamp && !Number.isFinite(timestamp.getTime())) return invalid();
	return finalizeMessage({
		id,
		rawTimestamp,
		timestamp,
		sender,
		content,
		isEdited,
		isSystem,
		isAttachment,
		attachmentType,
		contentLower: '',
		formattedTime: '',
		formattedDateShort: '',
	});
}

export function decodeBackup(text: string) {
	const data: unknown = JSON.parse(text);
	if (!data || typeof data !== 'object') return invalid();
	const {
		format: version,
		fileName,
		me,
		starredMessageIds,
		messageCount,
		messages: rows,
	} = data as Record<string, unknown>;
	if (
		version !== format ||
		typeof fileName !== 'string' ||
		!fileName.trim() ||
		(me !== null && typeof me !== 'string') ||
		!Array.isArray(rows) ||
		!rows.length ||
		rows.length !== messageCount ||
		!Array.isArray(starredMessageIds) ||
		!starredMessageIds.every(
			(id) => Number.isSafeInteger(id) && id >= 0 && id < rows.length,
		)
	)
		return invalid();
	const messages = rows.map(decodeMessage);
	const stats = computeSenderStats(messages);
	if (me !== null && !stats.participants.includes(me)) return invalid();
	return {
		fileName,
		me,
		starredMessageIds,
		messages,
		dateMap: buildDateMap(messages),
		...stats,
	};
}
