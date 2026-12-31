/** Normalised in-archive path, or null when the entry is unsafe. */
export function safeArchivePath(path: string): string | null {
  if (!path || path.includes('\\') || path.includes('\0')) return null;
  if (path.startsWith('/') || /^[a-zA-Z]:/.test(path)) return null;
  const segments = path.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.length === 0 || segments.some((segment) => segment === '..')) return null;
  return segments.join('/');
}
