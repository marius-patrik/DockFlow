import type { RouterOutputs } from './trpc';

/**
 * Browser router entry types, derived from the inferred tRPC router
 * (docs/plans/typed-trpc-boundaries.md). Call sites use
 * `useTRPCClient().browser` directly.
 */

export type BrowserHistoryEntry = RouterOutputs['browser']['history']['list'][number];
export type BrowserBookmark = RouterOutputs['browser']['bookmarks']['list'][number];
export type BrowserDownload = RouterOutputs['browser']['downloads']['list'][number];
export type BrowserSessionTab = RouterOutputs['browser']['session']['get']['tabs'][number];
