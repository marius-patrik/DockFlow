/**
 * VS Code settings batch 4 (.agents/requirements/vscode-settings-batch4.md):
 * watcher exclude, welcome walkthroughs, telemetry level, update
 * channel, extensions auto-update / ignore recommendations. Pure
 * resolvers; junk resolves to the stock Dockflow default, never throws.
 */
import { isExcludedPath, parseFilesExclude } from './match-files-exclude';

export type TelemetryLevel = 'off' | 'error' | 'crash' | 'all';

export function resolveTelemetryLevel(value: unknown): TelemetryLevel {
  return value === 'error' || value === 'crash' || value === 'all' ? value : 'off';
}

/**
 * Whether a telemetry kind may be sent at a level: `off` sends
 * nothing, `error`/`crash` send only their own kind, `all` sends
 * everything. Dockflow has no telemetry sender yet; this predicate is
 * the contract a future sender reads.
 */
export function telemetryAllows(value: unknown, kind: 'error' | 'crash' | 'usage'): boolean {
  const level = resolveTelemetryLevel(value);
  if (level === 'all') return true;
  if (level === 'off') return false;
  return level === kind;
}

/**
 * Auto-update defaults (maintainer decision 2026-12-30, D2): stable
 * is the default channel and its launch check is on; insider (dev)
 * is opt-in only, reached only by explicitly setting it; an explicit
 * `none` wins and turns the check off. Unset/junk resolves to stable.
 */
export type UpdateChannel = 'none' | 'stable' | 'insider';

export function resolveUpdateChannel(value: unknown): UpdateChannel {
  return value === 'none' || value === 'insider' ? value : 'stable';
}

export type ExtensionsAutoUpdate = 'true' | 'false' | 'onlyEnabledExtensions';

export function resolveExtensionsAutoUpdate(value: unknown): ExtensionsAutoUpdate {
  if (value === false || value === 'false') return 'false';
  if (value === 'onlyEnabledExtensions') return 'onlyEnabledExtensions';
  return 'true';
}

export function resolveIgnoreRecommendations(value: unknown): boolean {
  return value === true;
}

export function resolveWalkthroughsOpenOnInstall(value: unknown): boolean {
  return value !== false;
}

/** First-run welcome extras (picker + checklist) show only while on. */
export function welcomeExtrasVisible(value: unknown, returning: boolean): boolean {
  return !returning && resolveWalkthroughsOpenOnInstall(value);
}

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
