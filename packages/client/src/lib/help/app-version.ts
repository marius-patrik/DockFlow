import packageJson from '../../../../../package.json';
import { commitCountFromVersion } from './commit-count-from-version';

/**
 * Single source for the app version shown in Settings, About, diagnostics
 * and the app-version shell element.
 *
 * Commit-count versioning (.agents/requirements/commit-count-versioning.md):
 * version is `<major>.<minor>.<build>` with the build number equal
 * to the total git commit count, never resetting, e.g. build 7915 at
 * base `0.1.x` is `0.1.7915`. The client bundle gets the exact count injected at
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

/** Build number (total commit count) the running build came from. */
export const APP_COMMIT_COUNT: number | null = commitCountFromVersion(APP_VERSION);
