import type { SearchMatch } from '../types';
import { MIN_SEARCH_LENGTH } from './search';

type Mode = 'search' | 'starred';

export function createReaderNavigation() {
	return {
		query: '',
		mode: null as Mode | null,
		selected: -1,
		target: null as { index: number } | null,

		search(query: string) {
			this.query = query;
			if (query.trim().length >= MIN_SEARCH_LENGTH) this.mode = 'search';
			else if (this.mode === 'search') this.mode = null;
		},

		jump(index: number, mode?: Mode) {
			if (mode) this.mode = mode;
			this.selected = index;
			// A second jump to the same message must still retrigger scrolling.
			this.target = { index };
		},

		stop() {
			if (this.mode === 'search') this.query = '';
			this.mode = null;
		},

		reset() {
			this.mode = null;
			this.query = '';
			this.selected = -1;
			this.target = null;
		},
	};
}

export function resultPosition(results: SearchMatch[], selected: number) {
	return {
		prev: results.findLast((r) => r.index < selected),
		next: results.find((r) => r.index > selected),
		position: results.findIndex((r) => r.index === selected),
	};
}
