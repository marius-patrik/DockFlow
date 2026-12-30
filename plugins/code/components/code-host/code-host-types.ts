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
 * client before the Problems panel loads
 * (store/register-code-host): session, server diagnostics API, and
 * the editor navigation a diagnostic click performs. Every member
 * has a signed-out/local-only default, so the panel degrades
 * before/without registration.
 */
export interface CodeHost {
  useSession: () => { data: CodeSession | null | undefined };
  useCodeApi: () => CodeApi;
  openFileInEditor: (path: string) => void;
  requestLineReveal: (path: string, line: number) => void;
}
