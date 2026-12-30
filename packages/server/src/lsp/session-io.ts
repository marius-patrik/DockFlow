import path from 'node:path';
import type { HostInfo } from '@dockflow/client/lib/host-types';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import type { LspConnection } from './connection';
import { pathToFileUri } from './file-uri';
import { remoteDocumentMtimes } from './remote-documents';

/** Process stream pumps and watched-files polling for
 * LspSession (see session.ts). */

export async function pumpLspStdout(
  proc: ReturnType<typeof Bun.spawn>,
  connection: LspConnection,
): Promise<void> {
  const stdout = proc.stdout as ReadableStream<Uint8Array> | undefined;
  if (!stdout) return;
  const reader = stdout.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    if (value) connection.feed(value);
  }
}

export async function pumpLspStderr(
  proc: ReturnType<typeof Bun.spawn>,
  stderrLines: string[],
  ringLines: number,
): Promise<void> {
  const stderr = proc.stderr as ReadableStream<Uint8Array> | undefined;
  if (!stderr) return;
  const reader = stderr.getReader();
  const decoder = new TextDecoder();
  let partial = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    partial += decoder.decode(value, { stream: true });
    const lines = partial.split('\n');
    partial = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim()) stderrLines.push(line);
    }
    if (stderrLines.length > ringLines) {
      stderrLines.splice(0, stderrLines.length - ringLines);
    }
  }
}

export interface WatchedPollOptions {
  host: HostInfo;
  workspaceRoot: string;
  documentRelPaths: string[];
  watchedMtimes: Map<string, number | null>;
  notify(method: string, params: unknown): void;
  refreshAllDiagnostics(): Promise<void>;
}

/** One watched-files poll: mtime-diff open documents plus root
 * config files, notify the server and refresh diagnostics. */
export async function pollWatchedFiles(options: WatchedPollOptions): Promise<void> {
  const rels = [
    ...new Set([...options.documentRelPaths, 'tsconfig.json', 'jsconfig.json', 'package.json']),
  ];
  const mtimes = await remoteDocumentMtimes(options.host, rels);
  const changes: { uri: string; type: number }[] = [];
  for (const [rel, mtime] of mtimes) {
    const previous = options.watchedMtimes.get(rel);
    if (previous !== undefined && previous !== mtime) {
      changes.push({
        uri: pathToFileUri(path.posix.join(options.workspaceRoot, rel)),
        type: mtime === null ? 3 : previous === null ? 1 : 2,
      });
    }
    options.watchedMtimes.set(rel, mtime);
  }
  if (changes.length > 0) {
    options.notify('workspace/didChangeWatchedFiles', { changes });
    fireAndForget('refresh all diagnostics in session io', options.refreshAllDiagnostics());
  }
}
