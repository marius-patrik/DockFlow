import type {
  BrowserBookmark,
  BrowserDownload,
  BrowserHistoryEntry,
} from '../components/browser-host/browser-host-types';

/**
 * Browser router entry types, projected from the browser router into
 * the browser-host contract (issue #319). Call sites use the host
 * API directly.
 */
export type { BrowserBookmark, BrowserDownload, BrowserHistoryEntry };
