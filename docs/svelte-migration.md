# SvelteKit migration

**Status:** complete. [PR #4](https://github.com/InvictusNavarchus/whatsapp-chat-reader/pull/4) merged into `master` on 2026-12-24. The SvelteKit reader is live and passed a manual test on a physical phone.

The reader uses SvelteKit 3.7, TypeScript 7.1 with the Svelte content mapper, and TanStack Svelte Virtual for row measurement. The safety tests landed first on the feature branch. The build writes static files and a CSP with the bootstrap hash to `dist`. The old Statcounter script was blocked by the live policy and has been removed.

In Chromium, the SvelteKit reader reopened a 100,000-message chat saved by the React reader on the same origin. Checks covered repeated date jumps, highlight removal, browser Back, search, starring, backup restore, and missing chunks. The original migration plan follows.

## Context

- The app is a static, client-only React 19 SPA with its data in IndexedDB. It has one page and no server code.
- The slow parts weren't caused by React and were fixed separately: date formatting (`ea9b07b`) and chunk loading (`ba37b0f`).
- Only backups have tests. Scrolling, jumping and highlighting have none.

## Reason

- **Simpler code, not speed.** React needs 18 manual memoization calls here, plus workarounds such as `areChunkPropsEqual` and `combineChunkData`.
- **React Compiler isn't the answer.** It adds memoization, not granular reactivity. v1.0.0 (October 2025) was still its only real stable release, and in a trial run it skipped code in five files, including `App` and `VirtualMessageList`.
- **Why SvelteKit over plain Svelte:** it is Svelte's recommended setup, it can prerender the upload screen for faster first paint and better indexing, and it leaves room for more pages. The cost is keeping browser-only code out of the build.

## Approach

- Work on a `feat/sveltekit` branch. `master` stays on React until the new app matches it.
- Use `adapter-static` with `prerender = true` and no fallback page. Leave `ssr` on, or prerendering only outputs an empty shell.
- Reuse the parser, worker, search and backup code as is. Drop TanStack Query, Zustand and Motion.

## Steps

1. **Safety net, on `master`:** add tests for the parser, search and chunk loading. Write down the reader behaviour to preserve: jump to an unloaded message, repeat jumps, highlight fade, re-centring, height reset on width change, failed chunks.
2. **Scaffold:** set up SvelteKit, Tailwind, fonts, page metadata and the build commit. SvelteKit 3.7 needs TypeScript 6 or 7.1+, and the repo is on 7.0; confirm `svelte-check` supports the version chosen.
3. **Browser-only code:** `src/utils/db.ts` opens IndexedDB on import, which would break prerendering. Open it on first use instead.
4. **Reader first, because it is the hardest part:** port `useChunkedMessages` to a state module, keeping batches of ten, then `VirtualMessageList`. Hold messages in `$state.raw`, because deep reactivity on 100k messages would be costly.
5. **Remaining screens:** upload, identity, header, search, starred, backup and storage status.
6. **Back button:** replace `usePanelHistory` with SvelteKit's shallow routing, because calling `history.pushState` directly can conflict with its router.
7. **Tooling:** move typecheck and the Lefthook job to `svelte-check`, check Biome's Svelte support, replace the React Doctor workflow, and update the README.
8. **Cutover:** compare both apps on the same 100k-message chat, including on a phone, then merge and remove React.

## Risks

- **Content Security Policy:** the build sends `default-src 'self'`, which blocks inline scripts, and SvelteKit starts the app with one. Allow it by hash in the header; a page-level policy cannot loosen the header. Test the production build, not just dev.
- **Analytics:** that same policy should also block the current Statcounter script. Check the live site, then fix or remove it.
- **Saved chats:** keep the same site address, database name and record format, or users lose access to their chats.
- **Deployment:** the static adapter, `scripts/headers.ts` and both `cf` deploy commands must use `dist`. Confirm `_headers` ends up in the deployed files.
- **Regressions:** the jump and scroll code holds many past fixes, so port its comments and reasoning too.

## Out of scope

- New features, visual redesign, server features, and changes to the backup format.
