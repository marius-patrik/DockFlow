/**
 * Registry key for a document URI. Monaco's LSP client lowercases the
 * URI in didOpen/didChange/didClose but not in requests, so identity is
 * case-insensitive here and the canonical (real-case) URI is stored on
 * the document record.
 */
export function documentKey(uri: string): string {
  return uri.toLowerCase();
}
