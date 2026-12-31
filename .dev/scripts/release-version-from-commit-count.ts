import { versionForCommitCount } from '../../packages/client/src/lib/help/version-for-commit-count';
import type { ReleaseVersion } from './release-version';

export function releaseVersionFromCommitCount(
  commitCount: number,
  baseVersion: string,
  channel: 'stable' | 'dev' = 'stable',
): ReleaseVersion {
  if (!Number.isInteger(commitCount) || commitCount <= 0) {
    throw new Error(`commit count must be a positive integer, got ${commitCount}`);
  }
  const version = versionForCommitCount(baseVersion, commitCount);
  // Windows MSI caps the third version field at 65535; patch is the
  // remainder, so it is the field that grows with the commit count.
  const patch = Number(version.split('.')[2]);
  if (patch > 65535) {
    throw new Error(
      `version ${version} patch exceeds the MSI version field cap (65535); ` +
        'increment major/minor so the remainder drops',
    );
  }
  return {
    commitCount,
    version,
    tag: channel === 'dev' ? `v${commitCount}-dev` : `v${commitCount}`,
  };
}
