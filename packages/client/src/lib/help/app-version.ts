import packageJson from '../../../../../package.json';
import { commitCountFromVersion } from './commit-count-from-version';

/**
 * Single source for the app version shown in Settings, About, diagnostics
 * and the app-version shell element.
 *
 * Commit-count versioning (.agents/requirements/commit-count-versioning.md):
 * `0.1.<build>` where <build> is the total git commit count, e.g.
 * commit 7915 is `0.1.7915` — identical on GitHub, installer,
 * manifests and this display (issue #1900). The client bundle gets the exact count injected at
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

/** Build number (commit count) the running build came from. */
export const APP_COMMIT_COUNT: number | null = commitCountFromVersion(APP_VERSION);
