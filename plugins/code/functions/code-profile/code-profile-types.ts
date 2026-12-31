/**
 * VS Code `.code-profile` document (row 137, approved 2026-12-28):
 * the VS Code file is canonical, Dockflow is a superset. Known slots
 * are typed; every unknown top-level key is preserved verbatim in
 * `extra` so import -> export is lossless (plan: unknown preserved,
 * round-trip identity). `settings`/`keybindings`/`tasks` and each
 * snippet are JSONC *text* in the real format, kept raw here so
 * comments and formatting survive untouched.
 */
export interface CodeProfile {
  name: string;
  settings?: string;
  keybindings?: string;
  snippets?: Record<string, string>;
  tasks?: string;
  extensions?: unknown[];
  globalState?: unknown;
  /** Dockflow extension object: what VS Code has no slot for. */
  dockflow?: unknown;
  /** Unknown top-level keys, preserved verbatim for re-export. */
  extra: Record<string, unknown>;
}

export type CodeProfileParse = { ok: true; profile: CodeProfile } | { ok: false; error: string };
