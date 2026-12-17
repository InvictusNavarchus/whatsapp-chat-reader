import {
	type UIEvent,
	useEffect,
	memo,
	useRef,
	useState,
	useCallback,
	useMemo,
} from 'react';
import { DB_CHUNK_SIZE } from '../utils/db';
// UI render chunk size — tuned for viewport coverage (~2 screens worth of messages).
// Intentionally separate from DB_CHUNK_SIZE (500) which is an IndexedDB IO concern.
const RENDER_CHUNK_SIZE = 30;
import {
	ChevronDown,
	Image,
	Film,
	Music,
	FileText,
	Smile,
	Info,
	Star,
	Loader2,
} from 'lucide-react';
import type { Message } from '../types';

interface VirtualMessageListProps {
	messages: Message[];
	me: string | null;
	searchQuery: string;
	jumpToIndex: number | null;
	onJumpDone: () => void;
	starredMessageIds: Set<number>;
	onToggleStarMessage: (id: number) => void;
	onLoadChunk: (index: number) => void;
}

// Escape helper for regex search highlights
const escapeRegExp = (str: string) =>
	str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Helper to generate consistent readable pastel colors for sender names (cached for performance)
const senderColorCache = new Map<string, string>();
function getSenderColor(sender: string): string {
	const cached = senderColorCache.get(sender);
	if (cached) return cached;

	let hash = 0;
	for (let i = 0; i < sender.length; i++) {
		hash = sender.charCodeAt(i) + ((hash << 5) - hash);
	}
	const hues = [340, 20, 145, 195, 240, 280, 315];
	const hue = hues[Math.abs(hash) % hues.length];
	const color = `hsl(${hue}, 70%, 35%)`;
	senderColorCache.set(sender, color);
	return color;
}

// Text highlighting helper component
function HighlightedText({ text, search }: { text: string; search: string }) {
	if (!search || search.trim().length < 2) {
		return <span className="whitespace-pre-wrap">{text}</span>;
	}
	// Fast path: if the text doesn't contain the search query, avoid RegExp allocations completely
	if (!text.toLowerCase().includes(search.toLowerCase())) {
		return <span className="whitespace-pre-wrap">{text}</span>;
	}
	const parts = text.split(new RegExp(`(${escapeRegExp(search)})`, 'gi'));
	const items = parts.map((part, i) => ({
		id: `${i}-${part}`,
		part,
	}));
	return (
		<span className="whitespace-pre-wrap">
			{items.map((item) =>
				item.part.toLowerCase() === search.toLowerCase() ? (
					<mark
						key={item.id}
						className="bg-star-surface-strong text-text-star-strong rounded-[2px] font-medium px-0.5"
					>
						{item.part}
					</mark>
				) : (
					item.part
				),
			)}
		</span>
	);
}

// Media placeholder component
function MediaAttachment({
	type,
	content,
}: {
	type: Message['attachmentType'];
	content: string;
}) {
	const getIcon = () => {
		switch (type) {
			case 'image':
				return <Image className="w-5 h-5 text-text-brand" />;
			case 'video':
				return <Film className="w-5 h-5 text-text-video" />;
			case 'audio':
				return <Music className="w-5 h-5 text-text-star" />;
			case 'sticker':
				return <Smile className="w-5 h-5 text-text-sticker" />;
			default:
				return <FileText className="w-5 h-5 text-text-document" />;
		}
	};

	const getLabel = () => {
		switch (type) {
			case 'image':
				return 'Photo';
			case 'video':
				return 'Video';
			case 'audio':
				return 'Voice note / Audio';
			case 'sticker':
				return 'Sticker';
			default:
				return 'Document';
		}
	};

	return (
		<div className="flex items-center gap-3 bg-surface-hover/80 border border-border-subtle rounded-lg p-2.5 my-1.5 max-w-[260px] md:max-w-[320px]">
			<div className="p-2 bg-surface rounded-md shadow-sm shrink-0">
				{getIcon()}
			</div>
			<div className="min-w-0">
				<p className="font-sans font-medium text-xs text-text-primary">
					{getLabel()}
				</p>
				<p className="font-sans text-[11px] text-text-muted truncate">
					{content}
				</p>
			</div>
		</div>
	);
}

// Memoized message bubble to prevent unneeded re-renders on scroll or search
const MessageBubble = memo(function MessageBubble({
	message,
	isMe,
	searchQuery,
	isHighlighted,
	isStarred,
	onToggleStar,
}: {
	message: Message;
	isMe: boolean;
	searchQuery: string;
	isHighlighted: boolean;
	isStarred: boolean;
	onToggleStar: (id: number) => void;
}) {
	const isSystem = message.isSystem;

	if (isSystem) {
		return (
			<div
				className="w-full flex justify-center my-1.5 focus:outline-none"
				id={`message-${message.id}`}
			>
				<div className="max-w-[85%] bg-surface/70 border border-border-subtle text-text-tertiary font-sans text-[11px] md:text-xs py-1 px-3 rounded-lg shadow-sm text-center flex items-center gap-1.5 leading-relaxed">
					<Info className="w-3.5 h-3.5 text-text-muted shrink-0" />
					<span>{message.content}</span>
					{message.formattedTime && (
						<span className="text-[9px] text-text-muted font-mono shrink-0 ml-1">
							({message.formattedTime})
						</span>
					)}
				</div>
			</div>
		);
	}

	return (
		<div
			id={`message-${message.id}`}
			className={`w-full flex ${isMe ? 'justify-end' : 'justify-start'} transition-all group/msg`}
		>
			<div
				className={`max-w-[82%] md:max-w-[72%] rounded-2xl relative shadow-sm transition-all duration-500 ${
					isMe
						? 'bg-surface-message-out border border-border-message-out text-text-primary rounded-tr-none'
						: 'bg-surface-message-in border border-border-message-in text-text-primary rounded-tl-none'
				} ${
					isHighlighted
						? 'ring-4 ring-star-surface scale-[1.01] shadow-md z-10'
						: ''
				}`}
			>
				<div className="px-3.5 py-2 flex flex-col">
					{/* Participant Name Header */}
					{!isMe && (
						<span
							className="font-sans font-semibold text-[12px] md:text-xs mb-0.5 truncate"
							style={{ color: getSenderColor(message.sender) }}
						>
							{message.sender}
						</span>
					)}

					{/* Attachment Container */}
					{message.isAttachment ? (
						<MediaAttachment
							type={message.attachmentType}
							content={message.content}
						/>
					) : (
						/* Text Message Content */
						<p className="font-sans text-[14px] md:text-base leading-[1.4] tracking-normal wrap-break-word pr-8">
							<HighlightedText text={message.content} search={searchQuery} />
						</p>
					)}

					{/* Timestamp Footer */}
					<div className="text-[10px] text-text-muted font-mono text-right mt-1 self-end leading-none select-none flex items-center gap-1.5 min-h-[16px]">
						<button
							type="button"
							onClick={() => onToggleStar(message.id)}
							// -m-2 p-2 enlarges the tap target to ~30px without
							// changing the footer layout.
							className={`-m-2 p-2 rounded transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand ${
								isStarred
									? 'text-text-star hover:text-text-star scale-100'
									: 'text-border-strong hover:text-text-star opacity-0 group-hover/msg:opacity-100 focus:opacity-100 touch:opacity-100 touch:text-text-muted hover:scale-110 cursor-pointer'
							}`}
							title={isStarred ? 'Unstar message' : 'Star message'}
						>
							<Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-star' : ''}`} />
						</button>
						{message.isEdited && <span>Edited</span>}
						<span>{message.formattedTime}</span>
					</div>
				</div>
			</div>
		</div>
	);
});

interface MessageChunkProps {
	chunkIndex: number;
	dbChunkIndex: number;
	messages: Message[];
	me: string | null;
	searchQuery: string;
	starredMessageIds: Set<number>;
	onToggleStarMessage: (id: number) => void;
	isForceRendered: boolean;
	onMeasured: (index: number, height: number) => void;
	cachedHeight: number | null;
	highlightedId: number | null;
	onLoadChunk: (index: number) => void;
}

// Render chunks are re-sliced from the sparse array whenever any DB chunk
// loads, so `messages` is a new array even when its 30 items are identical.
// Compare items by reference so unaffected chunks skip re-rendering.
function areChunkPropsEqual(
	prev: MessageChunkProps,
	next: MessageChunkProps,
): boolean {
	for (const key of Object.keys(next) as (keyof MessageChunkProps)[]) {
		if (key === 'messages') continue;
		if (prev[key] !== next[key]) return false;
	}
	if (prev.messages === next.messages) return true;
	if (prev.messages.length !== next.messages.length) return false;
	for (let i = 0; i < next.messages.length; i++) {
		if (prev.messages[i] !== next.messages[i]) return false;
	}
	return true;
}

const MessageChunk = memo(function MessageChunk({
	chunkIndex,
	dbChunkIndex,
	messages,
	me,
	searchQuery,
	starredMessageIds,
	onToggleStarMessage,
	isForceRendered,
	onMeasured,
	cachedHeight,
	highlightedId,
	onLoadChunk,
}: MessageChunkProps) {
	const [isIntersecting, setIsIntersecting] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);

	const isMounted = isIntersecting || isForceRendered;
	const estimatedHeight = cachedHeight ?? messages.length * 72; // Avg message height estimate

	const isEmpty = messages.length === 0 || messages[0] === undefined;

	useEffect(() => {
		const el = containerRef.current;
		if (!el) return;

		const observer = new IntersectionObserver(
			([entry]) => {
				setIsIntersecting(entry.isIntersecting);
				if (!entry.isIntersecting) {
					const rect = el.getBoundingClientRect();
					if (rect.height > 100) {
						onMeasured(chunkIndex, rect.height);
					}
				}
			},
			{
				rootMargin: '600px 0px 600px 0px', // Pre-load viewport margin
			},
		);

		observer.observe(el);

		return () => {
			observer.disconnect();
		};
	}, [chunkIndex, onMeasured]);

	// Load chunk when it comes into view (or is force rendered) and its messages are empty/undefined
	useEffect(() => {
		if (isMounted && isEmpty) {
			onLoadChunk(dbChunkIndex);
		}
	}, [isMounted, isEmpty, dbChunkIndex, onLoadChunk]);

	if (!isMounted) {
		return (
			<div
				ref={containerRef}
				data-chunk-index={chunkIndex}
				style={{ height: `${estimatedHeight}px` }}
				className="w-full"
			/>
		);
	}

	if (isEmpty) {
		return (
			<div
				ref={containerRef}
				data-chunk-index={chunkIndex}
				style={{ height: `${estimatedHeight}px` }}
				className="w-full flex items-center justify-center py-8"
			>
				<Loader2 className="w-6 h-6 text-text-muted animate-spin" />
			</div>
		);
	}

	return (
		<div
			ref={containerRef}
			data-chunk-index={chunkIndex}
			className="w-full flex flex-col"
			style={{ minHeight: cachedHeight ? `${cachedHeight}px` : undefined }}
		>
			{messages.map((message) => {
				const isMe = me !== null && message.sender === me;
				const isHighlighted = highlightedId === message.id;
				const isStarred = starredMessageIds.has(message.id);

				return (
					<div key={message.id} className="py-1.5 px-4 md:px-8">
						<div className="w-full max-w-4xl mx-auto">
							<MessageBubble
								message={message}
								isMe={isMe}
								searchQuery={searchQuery}
								isHighlighted={isHighlighted}
								isStarred={isStarred}
								onToggleStar={onToggleStarMessage}
							/>
						</div>
					</div>
				);
			})}
		</div>
	);
}, areChunkPropsEqual);

export default function VirtualMessageList({
	messages,
	me,
	searchQuery,
	jumpToIndex,
	onJumpDone,
	starredMessageIds,
	onToggleStarMessage,
	onLoadChunk,
}: VirtualMessageListProps) {
	const parentRef = useRef<HTMLDivElement>(null);
	const [showScrollBottom, setShowScrollBottom] = useState(false);
	// `seq` makes a repeat jump to the same message restart the highlight.
	const [highlight, setHighlight] = useState<{
		id: number;
		seq: number;
	} | null>(null);
	const highlightedId = highlight?.id ?? null;
	const [forceRenderChunkIndex, setForceRenderChunkIndex] = useState<
		number | null
	>(null);
	const [chunkHeights, setChunkHeights] = useState<Record<number, number>>({});

	// Split messages into render chunk groups.
	// Each chunk also carries its startIndex so we can translate to a DB chunk index
	// when onLoadChunk fires (render index ≠ DB index since RENDER_CHUNK_SIZE ≠ DB_CHUNK_SIZE).
	const chunks = useMemo(() => {
		const result: { id: string; messages: Message[]; startIndex: number }[] =
			[];
		let chunkIndex = 0;
		for (let i = 0; i < messages.length; i += RENDER_CHUNK_SIZE) {
			result.push({
				id: `chunk-${chunkIndex}`,
				messages: messages.slice(i, i + RENDER_CHUNK_SIZE),
				startIndex: i,
			});
			chunkIndex++;
		}
		return result;
	}, [messages]);

	const handleChunkMeasured = useCallback((index: number, height: number) => {
		setChunkHeights((prev) => {
			if (prev[index] === height) return prev;
			return { ...prev, [index]: height };
		});
	}, []);

	// Cached heights depend only on the list's width (text wrapping).
	// Height-only resizes, such as mobile URL bar or keyboard changes,
	// must not discard them: placeholders would snap back to estimates and
	// shift the content. Observing the container rather than the window
	// also catches width changes that come from layout (e.g. a docked panel).
	useEffect(() => {
		const el = parentRef.current;
		if (!el) return;
		let lastWidth = el.clientWidth;
		const observer = new ResizeObserver(() => {
			const width = el.clientWidth;
			if (width !== lastWidth) {
				lastWidth = width;
				setChunkHeights({});
			}
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	// Handle scrolling to bottom and showing/hiding the button
	const handleScroll = (e: UIEvent<HTMLDivElement>) => {
		const target = e.currentTarget;
		const isUp =
			target.scrollHeight - target.scrollTop - target.clientHeight > 400;
		setShowScrollBottom(isUp);
	};

	// Jump to message logic.
	// Only scrolling lives here. Timers that must outlive the jump (highlight
	// fade, re-centering) live in the highlight effect below: onJumpDone()
	// clears jumpToIndex, which re-runs this effect, and its cleanup would
	// otherwise cancel them (that bug left the highlight stuck forever).
	useEffect(() => {
		if (jumpToIndex === null) return;
		const targetMessage = messages[jumpToIndex];
		if (!targetMessage) {
			// Target's DB chunk isn't loaded yet (e.g. a calendar jump far ahead
			// of background prefetch). Request it; this effect re-runs once
			// `messages` includes it.
			onLoadChunk(Math.floor(jumpToIndex / DB_CHUNK_SIZE));
			return;
		}

		// A render chunk (30) can straddle two DB chunks (500), e.g. 990–1019.
		// MessageChunk shows a spinner while its first message is missing, so
		// the target can't appear until that DB chunk is loaded too. Wait for
		// it rather than burning the retry budget below and dropping the jump.
		const renderChunkIndex = Math.floor(jumpToIndex / RENDER_CHUNK_SIZE);
		const renderChunkStart = renderChunkIndex * RENDER_CHUNK_SIZE;
		if (!messages[renderChunkStart]) {
			onLoadChunk(Math.floor(renderChunkStart / DB_CHUNK_SIZE));
			return;
		}

		setForceRenderChunkIndex(renderChunkIndex);

		let rafId = 0;
		let attempts = 0;
		const tryScroll = () => {
			const el = document.getElementById(`message-${targetMessage.id}`);
			if (!el) {
				// The forced chunk needs a commit (and on mobile the panel is
				// animating out), so retry for ~0.5s before giving up.
				if (++attempts < 30) {
					rafId = requestAnimationFrame(tryScroll);
				} else {
					// No highlight is set on this path, so the highlight effect
					// won't release the forced chunk; do it here.
					setForceRenderChunkIndex(null);
					onJumpDone();
				}
				return;
			}
			el.scrollIntoView({ block: 'center', behavior: 'auto' });
			setHighlight((prev) => ({
				id: targetMessage.id,
				seq: (prev?.seq ?? 0) + 1,
			}));
			onJumpDone();
		};
		tryScroll();

		return () => cancelAnimationFrame(rafId);
	}, [jumpToIndex, messages, onJumpDone, onLoadChunk]);

	useEffect(() => {
		if (!highlight) return;
		// Neighbouring chunks mount right after the jump and swap estimated
		// heights for real ones, which can push the target off-centre (scroll
		// anchoring doesn't cover this everywhere, e.g. older iOS Safari).
		// Re-centre once after they've settled.
		const settleTimer = setTimeout(() => {
			document
				.getElementById(`message-${highlight.id}`)
				?.scrollIntoView({ block: 'center', behavior: 'auto' });
		}, 150);
		const clearTimer = setTimeout(() => {
			setHighlight(null);
			setForceRenderChunkIndex(null);
		}, 2500);
		return () => {
			clearTimeout(settleTimer);
			clearTimeout(clearTimer);
		};
	}, [highlight]);

	const scrollToBottom = () => {
		if (parentRef.current) {
			parentRef.current.scrollTo({
				top: parentRef.current.scrollHeight,
				behavior: 'smooth',
			});
		}
	};

	return (
		<div className="relative flex-1 bg-surface-canvas overflow-hidden flex flex-col h-full">
			{/* Decorative WhatsApp Background Pattern overlay */}
			<div
				className="absolute inset-0 opacity-[0.06] pointer-events-none"
				style={{
					backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Cg fill='%23000000' fill-opacity='0.4'%3E%3Cpath d='M50 50c0-5.523 4.477-10 10-10s10 4.477 10 10-4.477 10-10 10c0 5.523-4.477 10-10 10s-10-4.477-10-10 4.477-10 10-10zM10 10c0-5.523 4.477-10 10-10s10 4.477 10 10-4.477 10-10 10c0 5.523-4.477 10-10 10S0 25.523 0 20s4.477-10 10-10zm10 8c4.418 0 8-3.582 8-8s-3.582-8-8-8-8 3.582-8 8 3.582 8 8 8zm40 0c4.418 0 8-3.582 8-8s-3.582-8-8-8-8 3.582-8 8 3.582 8 8 8z'/%3E%3C/g%3E%3C/svg%3E")`,
					backgroundSize: '120px 120px',
				}}
			/>

			{/* Main Scroll Container */}
			<div
				ref={parentRef}
				onScroll={handleScroll}
				className="flex-1 overflow-y-auto overscroll-contain relative py-4 focus:outline-none scrollbar-thin scrollbar-thumb-neutral-300"
				style={{ overflowAnchor: 'auto' }}
			>
				{chunks.map((chunk, index) => {
					const dbChunkIndex = Math.floor(chunk.startIndex / DB_CHUNK_SIZE);
					return (
						<MessageChunk
							key={chunk.id}
							chunkIndex={index}
							dbChunkIndex={dbChunkIndex}
							messages={chunk.messages}
							me={me}
							searchQuery={searchQuery}
							starredMessageIds={starredMessageIds}
							onToggleStarMessage={onToggleStarMessage}
							isForceRendered={forceRenderChunkIndex === index}
							onMeasured={handleChunkMeasured}
							cachedHeight={chunkHeights[index] ?? null}
							highlightedId={highlightedId}
							onLoadChunk={onLoadChunk}
						/>
					);
				})}
			</div>

			{/* Floating Scroll-to-Bottom Widget */}
			{showScrollBottom && (
				<button
					type="button"
					onClick={scrollToBottom}
					className="absolute bottom-6 right-6 w-11 h-11 bg-surface hover:bg-surface-hover border border-border-subtle rounded-full shadow-lg flex items-center justify-center text-text-tertiary hover:text-text-primary transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-ring-brand touch-manipulation z-20"
				>
					<ChevronDown className="w-5 h-5 animate-bounce" />
				</button>
			)}
		</div>
	);
}
