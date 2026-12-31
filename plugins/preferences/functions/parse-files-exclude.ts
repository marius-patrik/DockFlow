/**
 * `files.exclude` glob matching for the Explorer tree.
 *
 * The setting is a comma-separated glob list (VS Code uses an object;
 * Dockflow settings are scalar, like `search.exclude`). Semantics:
 * A leading `**` + `/` matches at any depth, a trailing `/**` matches
 * everything under a folder,
 * `*` matches within one path segment, `?` one non-separator character,
 * and a pattern with no slash matches the basename at any depth.
 * Matching is against the workspace-relative POSIX path.
 */
export function parseFilesExclude(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((pattern) => pattern.trim().replace(/^\.\//, '').replace(/\/+$/, ''))
    .filter((pattern) => pattern.length > 0)
    .slice(0, 64);
}
