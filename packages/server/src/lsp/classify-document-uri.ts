import { isEnvFile } from '../workspace-path';
import { documentKey } from './document-key';
import { fileUriToPath } from './file-uri-to-path';
import { languageIdForPath } from './language-id-for-path';
import { pathToFileUri } from './path-to-file-uri';
import { relativeToRoot } from './relative-to-root';

/**
 * Canonical URI + relative path for a client-supplied URI, or null
 * when the document is outside this workspace, an env file, or a
 * language this server does not serve. Monaco syncs every model;
 * the host forwards only documents the server owns.
 */
export function classifyDocumentUri(
  workspaceRoot: string,
  languages: string[],
  documents: Map<string, { uri: string }>,
  uri: string,
  languageId?: string,
): { uri: string; relPath: string; languageId: string } | null {
  const abs = fileUriToPath(uri);
  if (!abs) return null;
  const relPath = relativeToRoot(workspaceRoot, abs);
  if (!relPath || isEnvFile(relPath)) return null;
  const lang = languageId || languageIdForPath(relPath);
  if (!languages.includes(lang)) return null;
  // Real-case path: an already-open document wins; otherwise rebuild
  // from the workspace root + relative path as supplied.
  const existing = documents.get(documentKey(uri));
  return { uri: existing?.uri ?? pathToFileUri(abs), relPath, languageId: lang };
}
