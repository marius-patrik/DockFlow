import type { RouterOutputs } from './trpc';

/**
 * Browser router entry types, derived from the inferred tRPC router
 * (.agents/notes/requirements/typed-trpc-boundaries.md). Call sites use
 * `useTRPCClient().browser` directly.
 */

export type BrowserHistoryEntry = RouterOutputs['browser']['history']['list']['items'][number];
export type BrowserBookmark = RouterOutputs['browser']['bookmarks']['list']['items'][number];
export type BrowserDownload = RouterOutputs['browser']['downloads']['list']['items'][number];
