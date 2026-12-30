import packageJson from '../../../../../package.json';
import { commitCountFromVersion } from './commit-count-from-version';

/**
 * Single source for the app version shown in Settings, About, diagnostics
 * and the app-version shell element.
 *
 * Commit-count versioning (.agents/requirements/commit-count-versioning.md):
 * semver parts sum to the total git commit count and never reset, e.g.
 * commit 2315 at base `0.1.x` is `0.1.2314`. The client bundle gets the exact count injected at
 * dev/build start by rsbuild.config.ts (`__DOCKFLOW_APP_VERSION__`), so
 * the displayed version always equals the commit it was built from —
 * committing a stamped count would self-increment and lag by one.
 * Outside the bundle (tests, server fallback) the stamped package.json
 * version is used; the server derives the live count itself
 * (packages/server/src/app-version.ts).
 */
declare const __DOCKFLOW_APP_VERSION__: string | undefined;

export const APP_VERSION: string =
  typeof __DOCKFLOW_APP_VERSION__ === 'string' && __DOCKFLOW_APP_VERSION__
    ? __DOCKFLOW_APP_VERSION__
    : packageJson.version;

/** Total commit count the running build came from (sum of version parts). */
export const APP_COMMIT_COUNT: number | null = commitCountFromVersion(APP_VERSION);
