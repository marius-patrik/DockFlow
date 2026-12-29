import { isEnvFile } from '../workspace-path';
import { documentKey, fileUriToPath, pathToFileUri, relativeToRoot } from './file-uri';
import { languageIdForPath } from './language-id-for-path';

/** Document URI classification and text-change helpers
 * for LspSession (see session.ts). */

export interface TextChangeLike {
  range?: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  text: string;
}

/** Apply one LSP content change to a text buffer. */
export function applyTextChange(text: string, change: TextChangeLike): string {
  if (!change.range) return change.text;
  const lines = text.split('\n');
  const offset = (pos: { line: number; character: number }) =>
    lines.slice(0, pos.line).reduce((sum, line) => sum + line.length + 1, 0) + pos.character;
  const start = offset(change.range.start);
  const end = offset(change.range.end);
  return text.slice(0, start) + change.text + text.slice(end);
}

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

/** Canonicalise document URIs inside request params. */
export function canonicaliseDocumentParams(
  documents: Map<string, { uri: string }>,
  params: unknown,
): unknown {
  if (!params || typeof params !== 'object') return params;
  const record = params as Record<string, unknown>;
  const textDocument = record.textDocument as { uri?: string } | undefined;
  if (textDocument?.uri) {
    const doc = documents.get(documentKey(textDocument.uri));
    if (doc) return { ...record, textDocument: { ...textDocument, uri: doc.uri } };
  }
  return params;
}
