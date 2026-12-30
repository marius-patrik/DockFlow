import { INTERNAL_ROOTS } from '@dockflow/plugin-music/functions/music-settings-depth';

/**
 * A library root is a workspace-relative folder on the server host.
 * Absolute/drive/UNC paths, traversal, env files and internal dirs
 * are refused here and again by the shared server workspace guard.
 */
export function validateLibraryRootPath(
  path: string,
): { ok: true; path: string } | { ok: false; reason: string } {
  const raw = path.trim().replace(/\\/g, '/');
  if (!raw) return { ok: false, reason: 'Enter a workspace-relative folder path.' };
  if (raw.includes('\0')) return { ok: false, reason: 'Path contains a NUL byte.' };
  if (raw.startsWith('/') || raw.startsWith('//') || /^[a-zA-Z]:/.test(raw)) {
    return { ok: false, reason: 'Use a path relative to the workspace, not an absolute path.' };
  }
  const segments = raw.split('/').filter((segment) => segment && segment !== '.');
  if (segments.length === 0) return { ok: false, reason: 'Enter a folder inside the workspace.' };
  if (segments.includes('..')) return { ok: false, reason: 'Path must stay inside the workspace.' };
  if (segments.some((segment) => segment.startsWith('.env'))) {
    return { ok: false, reason: 'Environment files are never library roots.' };
  }
  if (INTERNAL_ROOTS.has(segments[0] ?? '')) {
    return { ok: false, reason: 'That folder is internal to Dockflow.' };
  }
  return { ok: true, path: segments.join('/') };
}
