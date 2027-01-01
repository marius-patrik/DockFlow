import { APP_VERSION } from '@dockflow/client/lib/help/app-version';
import packageJson from '../../../package.json';
import { deriveAppVersion } from './derive-app-version';

/**
 * Server-side app version: derived live from the git commit count at
 * first use (.agents/requirements/commit-count-versioning.md), so ACP/LSP/MCP
 * client identities report the exact commit the server runs from.
 * Deployments without a .git directory fall back to the stamped
 * package.json version. `DOCKFLOW_COMMIT_COUNT` overrides for packaged
 * builds that know their count.
 */
let cached: string | null = null;

export function serverAppVersion(): string {
  cached ??= deriveAppVersion({
    baseVersion: packageJson.version,
    cwd: process.cwd(),
    fallback: APP_VERSION,
    timeoutMs: 5000,
  });
  return cached;
}
