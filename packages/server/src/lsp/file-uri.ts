import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/** Absolute path -> canonical file:// URI (percent-encoded). */
export function pathToFileUri(absPath: string): string {
  return pathToFileURL(absPath).href;
}

/** file:// URI -> absolute path, or null for any other scheme. */
export function fileUriToPath(uri: string): string | null {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol !== 'file:') return null;
    return decodeURIComponent(parsed.pathname);
  } catch (error) {
    ignoreCaughtError(
      'file uri to path in file uri',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return null;
  }
}

/**
 * Registry key for a document URI. Monaco's LSP client lowercases the
 * URI in didOpen/didChange/didClose but not in requests, so identity is
 * case-insensitive here and the canonical (real-case) URI is stored on
 * the document record.
 */
export function documentKey(uri: string): string {
  return uri.toLowerCase();
}

/** Workspace-relative POSIX path for an absolute path inside root. */
export function relativeToRoot(root: string, absPath: string): string | null {
  const rel = path.relative(root, absPath).split(path.sep).join('/');
  if (!rel || rel.startsWith('../') || rel === '..') return null;
  return rel;
}
