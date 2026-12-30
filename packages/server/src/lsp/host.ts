import type { LspSession } from './session';

/**
 * Session registry: one LspSession per (user, host, workspace root,
 * server), shared by editor WebSocket connections and agent lsp.*
 * calls. The workspace is the active repo on the selected host
 * (slice 4: SSH hosts spawn remotely, root resolved by probe).
 */
export const sessions = new Map<string, LspSession>();

export interface LanguageServerStatus {
  id: string;
  label: string;
  languages: string[];
  state: 'running' | 'stopped' | 'failed' | 'unavailable';
  source: string | null;
  version: string | null;
  workspaceRoot: string;
  hostId: string | number;
  hostName: string;
  openDocuments: number;
  diagnostics: { errors: number; warnings: number; files: number };
  lastError: string | null;
  stderrTail: string[];
  /** Managed-install recipe, when Dockflow can install this server. */
  installable: boolean;
  installHint: string | null;
}
