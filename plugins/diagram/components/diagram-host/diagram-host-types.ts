import type { editor } from 'monaco-editor';

/** A diagram row as the server returns it (diagrams router shape). */
export interface ServerDiagram {
  id: number;
  name: string;
  code: string;
  updatedAt: string;
}

/** Signed-in user the panel needs for merge ownership + comment authorship. */
export interface DiagramSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * Server diagrams API the panel syncs through. The client registers the
 * tRPC-backed implementation; the plugin never imports the client, the
 * auth client or the router type (multipackage dependency direction).
 */
export interface DiagramsApi {
  /** React Query key for the server list (invalidation after merge). */
  listQueryKey: readonly unknown[];
  list: () => Promise<ServerDiagram[]>;
  create: (input: { name: string; code: string }) => Promise<ServerDiagram>;
  update: (input: {
    id: number;
    name: string;
    code: string;
    baseUpdatedAt?: string | undefined;
  }) => Promise<ServerDiagram>;
  delete: (input: { id: number }) => Promise<unknown>;
  get: (id: number) => Promise<ServerDiagram>;
}

/** Monaco editor surface the code editor needs from the shell. */
export interface DiagramMonacoHost {
  useMonacoTheme: () => string;
  useMonacoOptions: (
    overrides: editor.IStandaloneEditorConstructionOptions,
  ) => editor.IStandaloneEditorConstructionOptions;
  registerMonacoClipboard: (editor: editor.IStandaloneCodeEditor) => () => void;
}

/**
 * The client shell's half of the Diagram panel, registered by the client
 * before the panel loads (store/register-diagram-host): session, server
 * diagrams API, open-diagram requests from elsewhere in the shell, and
 * the Monaco setup. Every member has a local-only default, so the panel
 * degrades to local diagrams before/without registration.
 */
export interface DiagramHost {
  useSession: () => { data: DiagramSession | null | undefined };
  useDiagramsApi: () => DiagramsApi;
  useDiagramRequest: () => { key: string | null; name: string; nonce: number } | null;
  /** Lazy: the client's Monaco setup statically pulls monaco-editor,
   * which must stay off the panel-open path (code editor chunk only). */
  loadMonaco: () => Promise<DiagramMonacoHost>;
}
