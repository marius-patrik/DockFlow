import { isExcludedPath } from './is-excluded-path';
import { parseFilesExclude } from './parse-files-exclude';

/**
 * `files.watcherExclude` filter for live-watch change frames: paths
 * matching the comma-separated globs (same engine as `files.exclude`)
 * are dropped. A frame with no path list survives untouched
 * (back-compat: invalidate everything).
 */
export function watcherChangeSurvives(value: unknown, paths: unknown): boolean {
  if (!Array.isArray(paths)) return true;
  const patterns = parseFilesExclude(value);
  if (patterns.length === 0) return paths.length > 0;
  return paths.some((path) => typeof path === 'string' && !isExcludedPath(path, patterns));
}
