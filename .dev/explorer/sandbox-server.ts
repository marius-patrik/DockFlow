/**
 * Server sandbox snapshot/restore (issue #1735, integration unit):
 * the `SandboxSnapshotter` contract from `runner.ts` implemented
 * over the real disposable world — Postgres (pg_dump/pg_restore),
 * a files directory (recursive copy), and browser storage state.
 *
 * Fail-closed throughout: a missing DATABASE_URL when the database
 * is required, a failed dump/restore, or an unhealthy server after
 * restore all throw by name. Exploration must never continue on a
 * half-restored sandbox and attribute corrupt-state findings to
 * the app. Only ever point this at a disposable sandbox database;
 * restore drops and recreates its contents.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { SandboxSnapshotter, SnapshotHandle } from './runner';

export interface ServerSandboxOptions {
  /** Postgres connection string of the disposable sandbox database. */
  databaseUrl?: string;
  /** Require the database leg; default true when databaseUrl is set. */
  requireDatabase?: boolean;
  /** Directory whose contents are snapshotted (workspace files). */
  filesDir?: string;
  /** Where snapshot artefacts live; created if missing. */
  snapshotDir: string;
  /** Health endpoint checked by verify(), e.g. http://127.0.0.1:3001/api/health. */
  healthUrl?: string;
  /** Browser storage-state hooks (Playwright context), when wired. */
  storageState?: {
    capture(): Promise<unknown>;
    restore(state: unknown): Promise<void>;
  };
}

interface StoredSnapshot {
  dumpPath?: string;
  filesCopy?: string;
  storageState?: unknown;
}

function run(command: string, args: string[], env: Record<string, string>): void {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  if (result.error) throw new Error(`sandbox: ${command} failed to start: ${result.error.message}`);
  if (result.status !== 0)
    throw new Error(
      `sandbox: ${command} exited ${result.status}: ${(result.stderr ?? '').slice(0, 500)}`,
    );
}

/**
 * pg_dump/pg_restore matching the server major: a client older than
 * the server refuses to dump (CI service is postgres:17, the runner
 * default client is 16). Prefer the newest versioned install under
 * /usr/lib/postgresql/<major>/bin, then PATH. DOCKFLOW_PG_BIN_DIR
 * overrides (directory containing both tools).
 */
export function pgTool(name: 'pg_dump' | 'pg_restore'): string {
  const override = process.env.DOCKFLOW_PG_BIN_DIR;
  if (override) return path.join(override, name);
  const versioned = globSync(`/usr/lib/postgresql/*/bin/${name}`)
    .sort((a, b) => {
      const major = (entry: string) => Number(entry.split('/')[4] ?? 0);
      return major(b) - major(a);
    })
    .at(0);
  return versioned ?? name;
}

/** Split a postgres URL so the password travels via PGPASSWORD, never argv. */
function pgEnv(databaseUrl: string): { args: string[]; env: Record<string, string> } {
  const url = new URL(databaseUrl);
  return {
    args: [
      '-h',
      url.hostname,
      '-p',
      url.port || '5432',
      '-U',
      decodeURIComponent(url.username),
      '-d',
      url.pathname.replace(/^\//, ''),
    ],
    // biome-ignore lint/style/useNamingConvention: libpq env var name
    env: { PGPASSWORD: decodeURIComponent(url.password) },
  };
}

export function createServerSandbox(options: ServerSandboxOptions): SandboxSnapshotter {
  const requireDatabase = options.requireDatabase ?? options.databaseUrl !== undefined;
  if (requireDatabase && !options.databaseUrl)
    throw new Error('sandbox: DATABASE_URL is required for the server sandbox');
  mkdirSync(options.snapshotDir, { recursive: true });
  const snapshots = new Map<string, StoredSnapshot>();
  let counter = 0;

  return {
    async snapshot(label) {
      const handle: SnapshotHandle = {
        id: `server-${++counter}`,
        label,
        createdAt: Date.now(),
      };
      const stored: StoredSnapshot = {};
      if (options.databaseUrl) {
        const dumpPath = path.join(options.snapshotDir, `${handle.id}.dump`);
        const { args, env } = pgEnv(options.databaseUrl);
        run(pgTool('pg_dump'), [...args, '-Fc', '-f', dumpPath], env);
        stored.dumpPath = dumpPath;
      }
      if (options.filesDir && existsSync(options.filesDir)) {
        const filesCopy = path.join(options.snapshotDir, `${handle.id}-files`);
        cpSync(options.filesDir, filesCopy, { recursive: true });
        stored.filesCopy = filesCopy;
      }
      if (options.storageState) stored.storageState = await options.storageState.capture();
      snapshots.set(handle.id, stored);
      return handle;
    },

    async restore(handle) {
      const stored = snapshots.get(handle.id);
      if (!stored) throw new Error(`sandbox: unknown snapshot "${handle.id}"`);
      if (options.databaseUrl) {
        if (!stored.dumpPath || !existsSync(stored.dumpPath))
          throw new Error(`sandbox: snapshot "${handle.label}" has no database dump`);
        const { args, env } = pgEnv(options.databaseUrl);
        run(
          pgTool('pg_restore'),
          [...args, '--clean', '--if-exists', '--no-owner', stored.dumpPath],
          env,
        );
      }
      if (options.filesDir && stored.filesCopy) {
        rmSync(options.filesDir, { recursive: true, force: true });
        cpSync(stored.filesCopy, options.filesDir, { recursive: true });
      }
      if (options.storageState && stored.storageState !== undefined)
        await options.storageState.restore(stored.storageState);
    },

    async discard(handle) {
      const stored = snapshots.get(handle.id);
      snapshots.delete(handle.id);
      if (stored?.dumpPath) rmSync(stored.dumpPath, { force: true });
      if (stored?.filesCopy) rmSync(stored.filesCopy, { recursive: true, force: true });
    },

    async verify(handle) {
      const stored = snapshots.get(handle.id);
      if (!stored) return false;
      if (options.databaseUrl && (!stored.dumpPath || !existsSync(stored.dumpPath))) return false;
      if (options.healthUrl) {
        try {
          const response = await fetch(options.healthUrl, {
            signal: AbortSignal.timeout(10_000),
          });
          if (!response.ok) return false;
        } catch {
          return false;
        }
      }
      return true;
    },
  };
}
