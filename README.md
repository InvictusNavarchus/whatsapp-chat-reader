# 💬 WhatsApp Chat Reader

A private, local-first web application to read, search, and analyze your exported WhatsApp chats (`.txt` files) in a clean, WhatsApp-style user interface.

![WhatsApp Chat Reader Preview](./public/og-image.png)

## ✨ Features

- 🔒 **Private chat processing**. The reader parses files locally and saves chats in IndexedDB. It never uploads your messages.
- ⚡ **Large Chat Support**: Efficiently handles files with hundreds of thousands of messages using a virtualized message list (`@tanstack/svelte-virtual`).
- 🔍 **Powerful Search & Navigation**: Live search with highlighted keywords, jump to any date, and step through results with a docked previous/next bar, so you never lose your place.
- ⭐ **Starred Messages**: Star important messages to keep them bookmarked locally, then browse them with the same previous/next bar.
- 📱 **Mobile-Friendly**: Touch-sized controls, full-screen panels that close with the system Back button, and a side-by-side layout on tablets and desktops.
- 📊 **Participant Stats**: Visual breakdown of participant message counts and activity.
- 🍏🤖 **Cross-Format Support**: Works seamlessly with standard WhatsApp exports from both iOS and Android.

## Offline use and installation

Open the site online once and wait for **Ready to use offline** on the upload screen. **An update is ready** also means the current version is available offline. You can then close and reopen the reader, import new local files, search, star messages and back up or restore chats without a connection. The browser downloads app files and checks for updates when online. External links still need a connection.

Installation is optional. Tap **Install app** beside the offline status. The reader opens the browser’s installation prompt when available. Otherwise it shows instructions for Bare, Chrome, Safari and desktop browsers. Open the installed app online and check its offline status before disconnecting. Browsers may give the installed app separate storage, so keep exports or backups handy.

Updates download in the background. Choose **Update now** on the upload screen to reload when convenient, or close all reader windows and reopen. A failed download leaves the previous version in place. Clearing site data removes both the offline copy and saved chats.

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

The build writes the static site and its security headers to `dist`. Use `bun run preview` for a local Vite preview. Check Cloudflare's `_headers` rules on a deployed version.

Cloudflare Workers Builds runs `bun run build` before each deployment. For a manual release, run it first too. Then use `bun run deploy:preview` to upload a version without changing production traffic, or `bun run deploy` to publish to production. Both commands use the existing `dist` directory and `cloudflare.config.ts`.

The service worker runs in production builds on HTTPS or localhost. To check a release, use a clean browser profile, wait for offline readiness, close the browser, disconnect and relaunch. Import a new export before opening any saved chat to verify the parser worker was cached. Check search, stars and backup restoration, then reconnect and check the next release with two tabs open.

The upload screen footer shows the commit embedded in the build. Its short hash links to the full commit on GitHub, and the commit date appears when Git metadata is available. Local builds with uncommitted changes are marked `Local changes`.
