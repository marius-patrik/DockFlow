import type { ComponentType } from 'react';
import type { CodeDiagnosticsResult } from '../../functions/code-diagnostics-types';

/** Signed-in user the Problems panel gate needs. */
export interface CodeSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * Server code API the Problems panel reads. The client registers the
 * tRPC-backed implementation (`lsp.diagnostics`, same query key the
 * shell used, so the cache is shared); the plugin never imports the
 * client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface CodeApi {
  diagnosticsQueryKey: readonly unknown[];
  fetchDiagnostics: () => Promise<CodeDiagnosticsResult>;
}

/**
 * The client shell's half of the code surfaces, registered by the
 * client before the Problems panel or editor file panel loads
 * (store/register-code-host): session, server diagnostics API, the
 * editor navigation a diagnostic click performs, and the Explorer
 * reveal + file/folder icons the editor breadcrumbs render (icon
 * themes are shell-owned). Every member has a signed-out/local-only
 * default, so the surfaces degrade before/without registration.
 */
export interface CodeHost {
  useSession: () => { data: CodeSession | null | undefined };
  useCodeApi: () => CodeApi;
  // Full shell tRPC surface (files/git/lsp/...) the editor panels call;
  // typed structurally by the client registration.
  // biome-ignore lint/suspicious/noExplicitAny: host projection of the shell router
  useTrpc: () => any;
  // biome-ignore lint/suspicious/noExplicitAny: host projection of the shell router
  useClient: () => any;
  useOpenFile: () => (path: string, options?: { permanent?: boolean }) => void;
  useRecentFiles: () => string[];
  useDirtyFiles: () => Record<string, boolean>;
  useReadonlyFile: (path: string) => boolean;
  toggleReadonlyFile: (path: string) => 'dirty' | null;
  setDirtyFile: (path: string, dirty: boolean) => void;
  editorPanelId: (path: string) => string;
  closePanelById: (id: string) => void;
  openPanel: (id: string) => void;
  openFileInEditor: (path: string) => void;
  requestLineReveal: (path: string, line: number) => void;
  /** Reveal a path in Explorer and open the Explorer panel. */
  revealInExplorer: (path: string) => void;
  fileTypeIcon: ComponentType<{ name: string; className?: string | undefined }>;
  folderTypeIcon: ComponentType<{
    name?: string | undefined;
    open?: boolean | undefined;
    className?: string | undefined;
  }>;
}
