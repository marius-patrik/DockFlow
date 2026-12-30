import { isExcludedPath } from './is-excluded-path';
import { parseFilesExclude } from './parse-files-exclude';

/**
 * `files.watcherExclude`: a watch broadcast invalidates queries unless
 * every reported path matches the exclude globs. A broadcast without
 * paths stays conservative and invalidates.
 */
export function watchBroadcastMatters(paths: unknown, setting: unknown): boolean {
  if (!Array.isArray(paths) || paths.length === 0) return true;
  const patterns = parseFilesExclude(setting);
  if (patterns.length === 0) return true;
  return paths.some((path) => typeof path !== 'string' || !isExcludedPath(path, patterns));
}
