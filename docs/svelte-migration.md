# Svelte migration: trial first, then decide

**Status:** not started. Written 2026-12-23; recheck versions and compiler status before starting.

## Context
- The app is a static, client-only React 19 SPA with its data in IndexedDB. It has no routes or server code.
- The slow parts weren't caused by React and were fixed separately: date formatting (`ea9b07b`) and chunk loading (`ba37b0f`).
- Only backups have tests. Scrolling, jumping and highlighting have none.

## Reason
- The goal is simpler code, not speed. React needs 18 manual memoization calls here, plus workarounds such as `areChunkPropsEqual` and `combineChunkData`.
- React Compiler adds memoization, not granular reactivity. v1.0.0 (October 2025) was still its only real stable release, and in a trial run it skipped code in five of our files, including `App` and `VirtualMessageList`. Most causes were unsupported syntax, such as `throw` inside `try`.
- Use plain Svelte 5 + Vite. SvelteKit's routing and server features have nothing to do here.

## Phase 1: trial on `spike/svelte-reader`
1. Write down the reader behaviour to preserve: jump to an unloaded message, repeat jumps, highlight fade, re-centring, height reset on width change, failed chunks.
2. Add Svelte beside React with a separate entry page, so the current app keeps working.
3. Port `useChunkedMessages` to a Svelte state module, without TanStack Query. Keep the batches of ten.
4. Port `VirtualMessageList`. Hold messages in `$state.raw`, because deep reactivity on 100k messages would be costly.
5. Reuse the parser, worker, database and search code unchanged.
6. Compare both versions on the same 100k-message chat: code size, workarounds left, scrolling on a phone, and every behaviour from step 1.

## Decision
- **Migrate** if the Svelte reader is clearly simpler, keeps every behaviour, and scrolls at least as well.
- **Otherwise stay on React**, delete the trial, and simplify there: split up `App` and reconsider TanStack Query.

## Phase 2: full migration, only if approved
1. Add tests for the parser, search and chunk loading before replacing any UI.
2. Replace the Zustand store with a `$state` module, then port the upload, identity, header, search and starred screens.
3. Replace Motion with Svelte transitions, and swap the icon package for its Svelte version.
4. Remove React and its packages, then update the README, the Biome setup and the React Doctor workflow.

## Risks
- **Saved chats:** keep the same site address, database name and record format, or users lose access to their chats.
- **Regressions:** the jump and scroll code holds many past fixes, so port its comments and reasoning too.
- **Security headers and build info:** the Cloudflare setup, `cfHeaders` and the commit footer must still work.

## Out of scope
- New features, visual redesign, and changes to the backup format.
