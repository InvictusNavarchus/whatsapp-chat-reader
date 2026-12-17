import { create } from 'zustand';
import type { DateMapEntry } from '../types';
import { MIN_SEARCH_LENGTH } from '../utils/search';

export type AppStep = 'UPLOAD' | 'SELECT_IDENTITY' | 'READER';
export type NavMode = 'search' | 'starred';

interface ChatState {
	step: AppStep;
	fileName: string;
	participants: string[];
	senderCounts: Record<string, number>;
	me: string | null;
	currentChatId: string | null;
	dateMap: DateMapEntry[];
	isConversationReady: boolean;
	totalMessages: number;
	loadedChunks: Set<number>;

	// Search & navigation panel states
	isSearchOpen: boolean;
	isStarredOpen: boolean;
	searchQuery: string;
	jumpToIndex: number | null;
	// Which result list the navigator steps through, and the message index
	// it steps from (the last jump target).
	navMode: NavMode | null;
	activeIndex: number | null;

	// Setters
	setStep: (step: AppStep) => void;
	setFileName: (name: string) => void;
	setParticipants: (participants: string[]) => void;
	setSenderCounts: (counts: Record<string, number>) => void;
	setMe: (me: string | null) => void;
	setCurrentChatId: (id: string | null) => void;
	setDateMap: (dateMap: DateMapEntry[]) => void;
	setIsConversationReady: (ready: boolean) => void;
	setTotalMessages: (total: number) => void;
	setLoadedChunks: (chunks: Set<number>) => void;

	// UI panels
	setIsSearchOpen: (open: boolean) => void;
	setIsStarredOpen: (open: boolean) => void;
	toggleSearch: () => void;
	toggleStarred: () => void;
	closeAllPanels: () => void;
	setSearchQuery: (query: string) => void;
	setJumpToIndex: (index: number | null) => void;
	setNavMode: (mode: NavMode | null) => void;
	setActiveIndex: (index: number | null) => void;

	// Unload chat / Reset UI store
	reset: () => void;
}

export const useChatStore = create<ChatState>((set) => ({
	step: 'UPLOAD',
	fileName: '',
	participants: [],
	senderCounts: {},
	me: null,
	currentChatId: null,
	dateMap: [],
	isConversationReady: false,
	totalMessages: 0,
	loadedChunks: new Set(),

	isSearchOpen: false,
	isStarredOpen: false,
	searchQuery: '',
	jumpToIndex: null,
	navMode: null,
	activeIndex: null,

	setStep: (step) => set({ step }),
	setFileName: (fileName) => set({ fileName }),
	setParticipants: (participants) => set({ participants }),
	setSenderCounts: (senderCounts) => set({ senderCounts }),
	setMe: (me) => set({ me }),
	setCurrentChatId: (currentChatId) => set({ currentChatId }),
	setDateMap: (dateMap) => set({ dateMap }),
	setIsConversationReady: (isConversationReady) => set({ isConversationReady }),
	setTotalMessages: (totalMessages) => set({ totalMessages }),
	setLoadedChunks: (loadedChunks) => set({ loadedChunks }),

	setIsSearchOpen: (isSearchOpen) => set({ isSearchOpen }),
	setIsStarredOpen: (isStarredOpen) => set({ isStarredOpen }),
	toggleSearch: () =>
		set((s) => ({ isSearchOpen: !s.isSearchOpen, isStarredOpen: false })),
	toggleStarred: () =>
		set((s) => ({ isSearchOpen: false, isStarredOpen: !s.isStarredOpen })),
	closeAllPanels: () => set({ isSearchOpen: false, isStarredOpen: false }),
	// Activate search navigation whenever a searchable query is committed, so
	// closing the search panel without tapping a match still exposes the
	// navigator (and its clear button) instead of stranding chat highlights.
	setSearchQuery: (searchQuery) =>
		set((s) => {
			const hasQuery = searchQuery.trim().length >= MIN_SEARCH_LENGTH;
			return {
				searchQuery,
				navMode: hasQuery
					? 'search'
					: s.navMode === 'search'
						? null
						: s.navMode,
			};
		}),
	setJumpToIndex: (jumpToIndex) => set({ jumpToIndex }),
	setNavMode: (navMode) => set({ navMode }),
	setActiveIndex: (activeIndex) => set({ activeIndex }),

	reset: () =>
		set({
			step: 'UPLOAD',
			fileName: '',
			participants: [],
			senderCounts: {},
			me: null,
			currentChatId: null,
			dateMap: [],
			isConversationReady: false,
			totalMessages: 0,
			loadedChunks: new Set(),
			isSearchOpen: false,
			isStarredOpen: false,
			searchQuery: '',
			jumpToIndex: null,
			navMode: null,
			activeIndex: null,
		}),
}));
