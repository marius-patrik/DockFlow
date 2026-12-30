/**
 * Server browser API the Browser panel calls, named as in the browser
 * router, with input/output types projected from that router
 * (issue #319). The client registers the tRPC-backed implementation;
 * the plugin never imports the client, the auth client or the router
 * type (multipackage dependency direction).
 */
export interface BrowserHistoryEntry {
  id: number;
  uuidId: string | null;
  userId: string;
  url: string;
  title: string;
  faviconUrl: string | null;
  visitCount: number;
  lastVisitedAt: string;
  createdAt: string;
}

export interface BrowserBookmark {
  id: number;
  uuidId: string | null;
  userId: string;
  url: string;
  title: string;
  faviconUrl: string | null;
  folder: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface BrowserDownload {
  id: number;
  uuidId: string | null;
  userId: string;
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

type Query<Input, Output> = {
  query: (input: Input) => Promise<Output>;
};
type Mutation<Input, Output> = {
  mutate: (input: Input) => Promise<Output>;
};
type NoInputQuery<Output> = { query: () => Promise<Output> };
type NoInputMutation<Output> = { mutate: () => Promise<Output> };

export interface BrowserApi {
  history: {
    list: Query<
      | { query?: string | undefined; cursor?: string | undefined; limit?: number | undefined }
      | undefined,
      { items: BrowserHistoryEntry[]; nextCursor: string | null }
    >;
    add: Mutation<
      { url: string; title?: string | undefined; faviconUrl?: string | null | undefined },
      BrowserHistoryEntry
    >;
    remove: Mutation<{ id: number }, { ok: boolean }>;
    clear: NoInputMutation<{ ok: boolean }>;
  };
  bookmarks: {
    list: Query<
      { cursor?: string | undefined; limit?: number | undefined } | undefined,
      { items: BrowserBookmark[]; nextCursor: string | null }
    >;
    add: Mutation<
      {
        url: string;
        title?: string | undefined;
        faviconUrl?: string | null | undefined;
        folder?: string | undefined;
      },
      BrowserBookmark
    >;
    update: Mutation<
      {
        id: number;
        title?: string | undefined;
        folder?: string | undefined;
        sortOrder?: number | undefined;
      },
      BrowserBookmark
    >;
    remove: Mutation<{ id: number }, { ok: boolean }>;
    clear: NoInputMutation<{ ok: boolean }>;
  };
  downloads: {
    list: Query<
      { cursor?: string | undefined; limit?: number | undefined } | undefined,
      { items: BrowserDownload[]; nextCursor: string | null }
    >;
    create: Mutation<
      {
        url: string;
        filename?: string | undefined;
        adBlock?: boolean | undefined;
        allowLocalNetwork?: boolean | undefined;
      },
      { id: number; filename: string; path: string; sizeBytes: number }
    >;
    remove: Mutation<{ id: number }, { ok: boolean }>;
    clear: NoInputMutation<{ ok: boolean }>;
  };
  session: {
    get: NoInputQuery<{
      tabs: BrowserSessionTab[];
      restoreOnLaunch: boolean;
      updatedAt: string | null;
    }>;
    save: Mutation<
      { tabs: BrowserSessionTab[]; restoreOnLaunch?: boolean | undefined },
      { tabs: BrowserSessionTab[]; updatedAt: string }
    >;
    clear: NoInputMutation<{ ok: boolean }>;
  };
  clearData: Mutation<
    {
      history?: boolean | undefined;
      bookmarks?: boolean | undefined;
      downloads?: boolean | undefined;
      session?: boolean | undefined;
    },
    { ok: boolean }
  >;
}

/** Signed-in user the Browser panel gate needs. */
export interface BrowserSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * The client shell's half of the Browser panel, registered by the
 * client before the panel loads (store/register-browser-host):
 * session, the server browser API, shell navigation and the
 * app-store selected-file state. Every member has a signed-out /
 * unregistered default, so the panel degrades before registration
 * and core boots with the plugin absent.
 */
export interface BrowserHost {
  useSession: () => { data: BrowserSession | null | undefined; isPending: boolean };
  useApi: () => BrowserApi;
  openPanel: (id: string) => void;
  openFileInEditor: (path: string, options?: { permanent?: boolean }) => void;
  openDocumentFile: (path: string) => void;
  isDocumentPath: (path: string) => boolean;
  setSelectedFile: (path: string) => void;
}
