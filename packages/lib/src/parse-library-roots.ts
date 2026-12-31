import { type LibraryRoot, MAX_LIBRARY_ROOTS } from '@dockflow/lib/music/music-settings-depth';
import { safeParse } from '@dockflow/lib/music-settings-depth-safe-parse';
import { validateLibraryRootPath } from '@dockflow/lib/validate-library-root-path';

export function parseLibraryRoots(value: unknown): LibraryRoot[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  if (!Array.isArray(raw)) return [];
  const out: LibraryRoot[] = [];
  for (const entry of raw) {
    const candidate =
      typeof entry === 'string'
        ? { path: entry, enabled: true }
        : entry && typeof entry === 'object'
          ? {
              path: String((entry as { path?: unknown }).path ?? ''),
              enabled: (entry as { enabled?: unknown }).enabled !== false,
            }
          : null;
    if (!candidate) continue;
    const valid = validateLibraryRootPath(candidate.path);
    if (!valid.ok) continue;
    if (out.some((root) => root.path === valid.path)) continue;
    out.push({ path: valid.path, enabled: candidate.enabled });
    if (out.length >= MAX_LIBRARY_ROOTS) break;
  }
  return out;
}
