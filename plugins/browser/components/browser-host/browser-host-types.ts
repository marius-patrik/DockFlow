/** Signed-in user the Browser panel gate needs. */
export interface BrowserSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * Browser router entry types, formerly derived from the inferred
 * tRPC router in the client's lib/browser-client
 * (.agents/requirements/typed-trpc-boundaries.md). The panel declares
 * the fields it reads; the client glue asserts every declared
 * procedure name against the real router, so drift fails typecheck
 * at registration, never at runtime.
 */
export interface BrowserHistoryEntry {
  id: number;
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

export interface BrowserSavedTab {
  id: string;
  url: string;
  title: string;
  private: boolean;
}

export interface BrowserSessionAnswer {
  tabs: BrowserSavedTab[];
  restoreOnLaunch: boolean;
  updatedAt: string | null;
}

export interface BrowserOk {
  ok: boolean;
}

/**
 * Procedure input: the server procedure's own options object, named
 * per procedure in the router; the client glue asserts each
 * procedure exists.
 */
export type BrowserInput = Record<string, unknown>;

/** One imperative browser query (tRPC client shape). */
export interface BrowserQueryProcedure<Output> {
  query: (input?: BrowserInput) => Promise<Output>;
}

/** One imperative browser mutation (tRPC client shape). */
export interface BrowserMutationProcedure<Output> {
  mutate: (input?: BrowserInput) => Promise<Output>;
}

/** Declared browser router outputs, asserted against the real
 * router at registration (client store/register-browser-host). */
export interface BrowserOutputs {
  history: {
    list: { items: BrowserHistoryEntry[]; nextCursor: string | null };
    add: BrowserHistoryEntry;
    remove: BrowserOk;
    clear: BrowserOk;
  };
  bookmarks: {
    list: { items: BrowserBookmark[]; nextCursor: string | null };
    add: BrowserBookmark;
    update: BrowserBookmark;
    remove: BrowserOk;
  };
  downloads: {
    list: { items: BrowserDownload[]; nextCursor: string | null };
    create: { id: number; filename: string; path: string; sizeBytes: number };
    remove: BrowserOk;
  };
  session: {
    get: BrowserSessionAnswer;
    save: { tabs: BrowserSavedTab[]; updatedAt: string };
  };
  clearData: BrowserOk;
}

/**
 * The typed browser tRPC client the panel calls imperatively
 * (4 queries, 11 mutations): history/bookmarks/downloads list and
 * session.get; history add/remove/clear, bookmarks add/update/remove,
 * downloads create/remove, session.save and clearData.
 */
export interface BrowserApi {
  history: {
    list: BrowserQueryProcedure<BrowserOutputs['history']['list']>;
    add: BrowserMutationProcedure<BrowserOutputs['history']['add']>;
    remove: BrowserMutationProcedure<BrowserOutputs['history']['remove']>;
    clear: BrowserMutationProcedure<BrowserOutputs['history']['clear']>;
  };
  bookmarks: {
    list: BrowserQueryProcedure<BrowserOutputs['bookmarks']['list']>;
    add: BrowserMutationProcedure<BrowserOutputs['bookmarks']['add']>;
    update: BrowserMutationProcedure<BrowserOutputs['bookmarks']['update']>;
    remove: BrowserMutationProcedure<BrowserOutputs['bookmarks']['remove']>;
  };
  downloads: {
    list: BrowserQueryProcedure<BrowserOutputs['downloads']['list']>;
    create: BrowserMutationProcedure<BrowserOutputs['downloads']['create']>;
    remove: BrowserMutationProcedure<BrowserOutputs['downloads']['remove']>;
  };
  session: {
    get: BrowserQueryProcedure<BrowserOutputs['session']['get']>;
    save: BrowserMutationProcedure<BrowserOutputs['session']['save']>;
  };
  clearData: BrowserMutationProcedure<BrowserOutputs['clearData']>;
}

/**
 * The shell's half of the Browser panel, registered before the panel
 * loads (client store/register-browser-host): session, the typed
 * browser tRPC client above, the layout openers, the app-store
 * selected-file setter, and plugin-document's isDocumentPath
 * injected (never a plugin->plugin edge). Shell components
 * (AnimatedIcon, PanelSidebar, PanelStates, Tip, ui alert-dialog/
 * button/dialog/input/progress/skeleton/switch/toast) and shell
 * functions (account mirror, caught-error, clipboard, keybindings,
 * microcopy personality copy, omnibar, prompt, remote-server
 * endpoint, settings, toolbar, zoom steps) live in @dockflow/lib
 * and are imported directly. Every member has a signed-out /
 * local-only default, so the panel degrades before/without
 * registration (core boots with the plugin absent); unregistered
 * procedures and helpers error typed.
 */
export interface BrowserHost {
  useSession: () => { data: BrowserSession | null | undefined; isPending: boolean };
  useBrowserApi: () => BrowserApi;
  openDocumentFile: (path: string) => void;
  openFileInEditor: (path: string) => void;
  openPanel: (id: string) => void;
  setSelectedFile: (path: string | null) => void;
  isDocumentPath: (path: string) => boolean;
}
