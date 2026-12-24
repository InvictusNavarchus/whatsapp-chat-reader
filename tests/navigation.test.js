import { expect, test } from 'bun:test';
import {
	createReaderNavigation,
	resultPosition,
} from '../src/utils/reader-navigation';

test('switching to stars preserves the query until the chat is reset', () => {
	const nav = createReaderNavigation();
	nav.search('a');
	expect(nav.mode).toBeNull();
	nav.search('alice');
	expect(nav.mode).toBe('search');
	nav.jump(500, 'starred');
	nav.stop();
	expect(nav.query).toBe('alice');
	expect(nav.mode).toBeNull();
	nav.reset();
	expect(nav.query).toBe('');
	expect(nav.selected).toBe(-1);
	expect(nav.target).toBeNull();
});

test('repeated jumps trigger fresh targets and a removed result keeps its neighbors', () => {
	const nav = createReaderNavigation();
	nav.search('hello');
	nav.jump(20);
	const target = nav.target;
	nav.jump(20);
	expect(nav.target).not.toBe(target);
	const results = [{ index: 10 }, { index: 30 }];
	expect(resultPosition(results, nav.selected)).toEqual({
		prev: results[0],
		next: results[1],
		position: -1,
	});
	nav.stop();
	expect(nav.query).toBe('');
});
