import type { Message } from '../types';

export function assembleMessages(
	totalMessages: number,
	chunkSize: number,
	chunkData: (Message[] | undefined)[],
) {
	const arr = new Array<Message>(totalMessages);
	chunkData.forEach((data, i) => {
		if (data) {
			const startIdx = i * chunkSize;
			for (let j = 0; j < data.length; j++) {
				arr[startIdx + j] = data[j];
			}
		}
	});
	return arr;
}
