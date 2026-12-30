import { remotePathExpr } from '../hosts/remote-workspace';
import { runOnHost } from '../hosts/run-on-host';
import { type LanguageServerDefinition } from './registry';
import { type ResolvedServerCommand } from './resolve-server-command';
import type { HostInfo } from '@dockflow/client/lib/host-types';

/**
 * Remote workspace + server resolution (.agents/plans/lsp.md slice 4).
 * One SSH probe resolves the absolute workspace root (defaultPath may
 * be relative or `~/…`) and what can serve it on that host: the
 * project's own TypeScript >= 7 via node/bun (`tsc --lsp`), else a
 * `typescript-language-server` on PATH. No silent installs — when
 * neither exists the session fails with the probe facts; managed
 * remote installs ride slice 3's registry work.
 */
export interface RemoteProbe {
  workspaceRoot: string;
  resolved: ResolvedServerCommand | null;
  detail: string;
}

export const probeCache = new Map<string, { at: number; probe: RemoteProbe }>();

export const PROBE_TTL_MS = 30_000;
