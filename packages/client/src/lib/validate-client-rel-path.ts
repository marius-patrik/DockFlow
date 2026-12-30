/**
 * Client-device manifest paths: the server only ever sees a
 * relative path. Absolute POSIX/Windows/UNC paths, drive letters,
 * `..` segments and NUL are refused; backslashes normalise to `/`.
 */
export function validateClientRelPath(
  value: string,
): { ok: true; path: string } | { ok: false; reason: string } {
  if (value.includes('\0')) return { ok: false, reason: 'Path contains NUL' };
  const normalised = value.replace(/\\/g, '/').trim();
  if (!normalised) return { ok: false, reason: 'Path is empty' };
  if (normalised.startsWith('/')) {
    return { ok: false, reason: 'Absolute paths never leave the device' };
  }
  if (/^[a-zA-Z]:/.test(normalised)) {
    return { ok: false, reason: 'Drive paths never leave the device' };
  }
  const segments = normalised.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.some((segment) => segment === '..')) {
    return { ok: false, reason: 'Path traversal refused' };
  }
  if (!segments.length) return { ok: false, reason: 'Path is empty' };
  return { ok: true, path: segments.join('/') };
}
