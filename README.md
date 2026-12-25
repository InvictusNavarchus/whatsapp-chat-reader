# 💬 WhatsApp Chat Reader

A private, local-first web application to read, search, and analyze your exported WhatsApp chats (`.txt` files) in a clean, WhatsApp-style user interface.

![WhatsApp Chat Reader Preview](./public/og-image.png)

## ✨ Features

- 🔒 **100% Private & Secure**: All chat parsing and storage happens entirely in your browser using IndexedDB. No servers, no network requests, and your data never leaves your device.
- ⚡ **Large Chat Support**: Efficiently handles files with hundreds of thousands of messages using a virtualized message list (`@tanstack/svelte-virtual`).
- 🔍 **Powerful Search & Navigation**: Live search with highlighted keywords, jump to any date, and step through results with a docked previous/next bar, so you never lose your place.
- ⭐ **Starred Messages**: Star important messages to keep them bookmarked locally, then browse them with the same previous/next bar.
- 📱 **Mobile-Friendly**: Touch-sized controls, full-screen panels that close with the system Back button, and a side-by-side layout on tablets and desktops.
- 📊 **Participant Stats**: Visual breakdown of participant message counts and activity.
- 🍏🤖 **Cross-Format Support**: Works seamlessly with standard WhatsApp exports from both iOS and Android.

## Browser storage

Chats stay in the current browser profile on this site. The upload screen estimates storage use for the whole site. After the first successful file import or backup restore, the app asks the browser once to protect saved chats when space runs low. The browser may prompt you or decline. Choose **Protect saved chats** to retry where available. Opening the sample or a saved chat never triggers a request. Clearing site data still deletes chats, so keep your original exports.

Use the download icon next to a saved chat to back up its messages, name, selected identity and stars. Keep the **unencrypted JSON file** private. Choose **Restore chat from backup** to add a new copy without overwriting existing chats. Repeated restores create duplicates. Large chats need enough memory to process one full chat at a time.

## 🛠️ Tech Stack

- **Framework**: Svelte 5 + SvelteKit 3, prerendered with adapter-static
- **Bundler**: Vite 8 + TypeScript 7.1
- **Styling**: Tailwind CSS v4
- **Reader state**: Svelte runes and batched IndexedDB reads
- **Database**: IndexedDB (using `idb` wrapper)
- **Animations**: Svelte transitions
- **Formatting & Linting**: Biome

## 🚀 Getting Started

### Prerequisites

Use Node.js 22.17+ (or Node.js 24 LTS) and the Bun version specified in package.json.

### Installation

```bash
bun install
```

### Development

Start the Vite development server:

```bash
bun run dev
```

### Quality Assurance

Run typechecking, linting, formatting checks, and tests:

```bash
bun run typecheck
bun run check
bun test
```

### Production Build

Build the application for production:

```bash
bun run build
```

The upload screen footer shows the commit embedded in the build. Its short hash links to the full commit on GitHub, and the commit date appears when Git metadata is available. Local builds with uncommitted changes are marked `Local changes`.
