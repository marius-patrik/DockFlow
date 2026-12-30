import { RECENT_PROJECT_CAP } from './project-home';
import type { RecentProject } from './project-templates';

function nameFromPath(path: string): string {
  const base = path.replace(/\/+$/, '').split('/').pop() ?? path;
  return base.replace(/\.kicad_(pro|sch|pcb)$/i, '') || base || 'untitled';
}

/**
 * Junk-tolerant recent list: drops entries without a path, dedupes by
 * path (newest wins, pinned survives), derives blank names, recomputes
 * `missing` when the existing-paths set is supplied, pinned first then
 * most recent, capped.
 */
export function normalizeRecentProjects(input: unknown, existingPaths?: string[]): RecentProject[] {
  if (!Array.isArray(input)) return [];
  const existing = existingPaths ? new Set(existingPaths) : null;
  const byPath = new Map<string, RecentProject>();
  for (const raw of input) {
    if (typeof raw !== 'object' || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const path = typeof record.path === 'string' ? record.path.trim() : '';
    if (!path) continue;
    const openedAt =
      typeof record.openedAt === 'number' && Number.isFinite(record.openedAt) ? record.openedAt : 0;
    const entry: RecentProject = {
      path,
      name:
        typeof record.name === 'string' && record.name.trim()
          ? record.name.trim()
          : nameFromPath(path),
      pinned: record.pinned === true,
      missing: existing ? !existing.has(path) : record.missing === true,
      openedAt,
    };
    const prior = byPath.get(path);
    if (!prior || entry.openedAt >= prior.openedAt) {
      byPath.set(path, { ...entry, pinned: entry.pinned || (prior?.pinned ?? false) });
    } else if (entry.pinned) {
      byPath.set(path, { ...prior, pinned: true });
    }
  }
  return [...byPath.values()]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt)
    .slice(0, RECENT_PROJECT_CAP);
}
