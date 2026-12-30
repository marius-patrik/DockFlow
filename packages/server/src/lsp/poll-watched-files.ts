import path from 'node:path';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { pathToFileUri } from './path-to-file-uri';
import { remoteDocumentMtimes } from './remote-document-mtimes';
import type { WatchedPollOptions } from './session-io';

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
