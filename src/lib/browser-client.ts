/**
 * Typed view of the `browser` tRPC router for the client. The panel uses
 * this instead of trpc.browser.* directly so it compiles before the
 * router is wired into src/server/trpc.ts (see integration notes);
 * shapes mirror src/server/browser.ts exactly.
 */

export interface BrowserHistoryEntry {
  id: number;
  url: string;
  title: string;
  faviconUrl: string | null;
  visitCount: number;
  lastVisitedAt: string;
}

export interface BrowserBookmark {
  id: number;
  url: string;
  title: string;
  faviconUrl: string | null;
  folder: string;
  sortOrder: number;
  createdAt: string;
}

export interface BrowserDownload {
  id: number;
  url: string;
  filename: string;
  path: string;
  mimeType: string | null;
  sizeBytes: number | null;
  status: string;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface BrowserSessionTab {
  id: string;
  url: string;
  title: string;
  private: boolean;
}

interface Query<TInput, TOutput> {
  query: (input?: TInput) => Promise<TOutput>;
}
interface Mutation<TInput, TOutput> {
  mutate: (...args: [TInput] extends [undefined] ? [] : [TInput]) => Promise<TOutput>;
}

export interface BrowserRouterClient {
  history: {
    list: Query<{ query?: string; limit?: number }, BrowserHistoryEntry[]>;
    add: Mutation<{ url: string; title?: string; faviconUrl?: string | null }, BrowserHistoryEntry>;
    remove: Mutation<{ id: number }, { ok: boolean }>;
    clear: Mutation<undefined, { ok: boolean }>;
  };
  bookmarks: {
    list: Query<void, BrowserBookmark[]>;
    add: Mutation<
      { url: string; title?: string; faviconUrl?: string | null; folder?: string },
      BrowserBookmark
    >;
    update: Mutation<
      { id: number; title?: string; folder?: string; sortOrder?: number },
      BrowserBookmark
    >;
    remove: Mutation<{ id: number }, { ok: boolean }>;
    clear: Mutation<undefined, { ok: boolean }>;
  };
  downloads: {
    list: Query<void, BrowserDownload[]>;
    create: Mutation<
      { url: string; filename?: string; adBlock?: boolean; allowLocalNetwork?: boolean },
      { id: number; filename: string; path: string; sizeBytes: number }
    >;
    remove: Mutation<{ id: number }, { ok: boolean }>;
    clear: Mutation<undefined, { ok: boolean }>;
  };
  session: {
    get: Query<
      void,
      { tabs: BrowserSessionTab[]; restoreOnLaunch: boolean; updatedAt: string | null }
    >;
    save: Mutation<
      { tabs: BrowserSessionTab[]; restoreOnLaunch?: boolean },
      { tabs: BrowserSessionTab[]; updatedAt: string }
    >;
    clear: Mutation<undefined, { ok: boolean }>;
  };
  clearData: Mutation<
    { history?: boolean; bookmarks?: boolean; downloads?: boolean; session?: boolean },
    { ok: boolean }
  >;
}

/** Extract the browser router from the app tRPC client (post-integration). */
export function browserClient(client: unknown): BrowserRouterClient {
  return (client as { browser: BrowserRouterClient }).browser;
}
