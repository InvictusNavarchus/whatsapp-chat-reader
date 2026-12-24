<script lang="ts">
import {
	FileText,
	Film,
	Image,
	Info,
	Music,
	Smile,
	Star,
} from '@lucide/svelte';
import type { Message } from '../types';

interface Props {
	message: Message;
	isMe: boolean;
	isHighlighted: boolean;
	isStarred: boolean;
	senderColor: string | undefined;
	searchQuery: string;
	onToggleStarMessage: (id: number) => void;
}

let {
	message,
	isMe,
	isHighlighted,
	isStarred,
	senderColor,
	searchQuery,
	onToggleStarMessage,
}: Props = $props();

const escapeRegExp = (str: string) =>
	str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
</script>

{#snippet HighlightedText(text: string, search: string)}
	{#if !search || search.trim().length < 2 || !text.toLowerCase().includes(search.toLowerCase())}
		<span class="whitespace-pre-wrap">{text}</span>
	{:else}
		{const parts = $derived(text.split(new RegExp(`(${escapeRegExp(search)})`, 'gi')))}
		<span class="whitespace-pre-wrap">
			{#each parts as part, i (`${i}-${part}`)}
				{#if part.toLowerCase() === search.toLowerCase()}
					<mark class="bg-star-surface-strong text-text-star-strong rounded-[2px] font-medium px-0.5">
						{part}
					</mark>
				{:else}
					{part}
				{/if}
			{/each}
		</span>
	{/if}
{/snippet}

{#snippet MediaAttachmentSnippet(type: Message['attachmentType'], content: string)}
	<div class="flex items-center gap-3 bg-surface-hover/80 border border-border-subtle rounded-lg p-2.5 my-1.5 max-w-[260px] md:max-w-[320px]">
		<div class="p-2 bg-surface rounded-md shadow-sm shrink-0">
			{#if type === 'image'}
				<Image class="w-5 h-5 text-text-brand" />
			{:else if type === 'video'}
				<Film class="w-5 h-5 text-text-video" />
			{:else if type === 'audio'}
				<Music class="w-5 h-5 text-text-star" />
			{:else if type === 'sticker'}
				<Smile class="w-5 h-5 text-text-sticker" />
			{:else}
				<FileText class="w-5 h-5 text-text-document" />
			{/if}
		</div>
		<div class="min-w-0">
			<p class="font-sans font-medium text-xs text-text-primary">
				{#if type === 'image'}
					Photo
				{:else if type === 'video'}
					Video
				{:else if type === 'audio'}
					Voice note / Audio
				{:else if type === 'sticker'}
					Sticker
				{:else}
					Document
				{/if}
			</p>
			<p class="font-sans text-[11px] text-text-muted truncate">
				{content}
			</p>
		</div>
	</div>
{/snippet}

{#if message.isSystem}
	<div
		class="{isHighlighted ? 'ring-4' : ''} w-full flex justify-center my-1.5 focus:outline-none ring-star transition-shadow"
		id="message-{message.id}"
	>
		<div class="max-w-[85%] bg-surface/70 border border-border-subtle text-text-tertiary font-sans text-[11px] md:text-xs py-1 px-3 rounded-lg shadow-sm text-center flex items-center gap-1.5 leading-relaxed">
			<Info class="w-3.5 h-3.5 text-text-muted shrink-0" />
			<span>{message.content}</span>
			{#if message.formattedTime}
				<span class="text-[9px] text-text-muted font-mono shrink-0 ml-1">
					({message.formattedTime})
				</span>
			{/if}
		</div>
	</div>
{:else}
	<div
		id="message-{message.id}"
		class="w-full flex {isMe ? 'justify-end' : 'justify-start'} transition-all group/msg"
	>
		<div
			class="max-w-[82%] md:max-w-[72%] rounded-2xl relative shadow-sm transition-all duration-500 {
				isMe
					? 'bg-surface-message-out border border-border-message-out text-text-primary rounded-tr-none'
					: 'bg-surface-message-in border border-border-message-in text-text-primary rounded-tl-none'
			} {
				isHighlighted
					? 'ring-4 ring-star scale-[1.01] shadow-md z-10'
					: ''
			}"
		>
			<div class="px-3.5 py-2 flex flex-col">
				<!-- Participant Name Header -->
				{#if !isMe}
					<span
						class="font-sans font-semibold text-[12px] md:text-xs mb-0.5 truncate"
						style="color: {senderColor}"
					>
						{message.sender}
					</span>
				{/if}

				<!-- Attachment Container -->
				{#if message.isAttachment}
					{@render MediaAttachmentSnippet(message.attachmentType, message.content)}
				{:else}
					<!-- Text Message Content -->
					<p class="font-sans text-[14px] md:text-base leading-[1.4] tracking-normal wrap-break-word pr-8">
						{@render HighlightedText(message.content, searchQuery)}
					</p>
				{/if}

				<!-- Timestamp Footer -->
				<div class="text-[10px] text-text-muted font-mono text-right mt-1 self-end leading-none select-none flex items-center gap-1.5 min-h-[16px]">
					<button
						type="button"
						onclick={() => onToggleStarMessage(message.id)}
						class="-m-2 p-2 rounded transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring-brand {
							isStarred
								? 'text-star hover:text-text-star scale-100'
								: 'text-border-strong hover:text-text-star opacity-0 touch:opacity-100 touch:text-text-muted group-hover/msg:opacity-100 focus:opacity-100 hover:scale-110 cursor-pointer'
						}"
						title={isStarred ? 'Unstar message' : 'Star message'}
					>
						<Star
							class="w-3.5 h-3.5 {isStarred ? 'fill-star' : ''}"
						/>
					</button>
					{#if message.isEdited}
						<span>Edited</span>
					{/if}
					<span>{message.formattedTime}</span>
				</div>
			</div>
		</div>
	</div>
{/if}
