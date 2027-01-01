import type { ReleaseVersion } from './release-version';

/**
 * The canonical version handed to a build job by the release
 * workflow's version job, validated without reading git history:
 * build jobs shallow-checkout, so deriving the count there stamps
 * `0.1.0` (issue #1905). The version must be `<major>.<minor>.<build>`
 * with the major/minor the base package.json carries and a positive
 * build number; anything else refuses before stamping.
 */
export function explicitReleaseVersion(
  version: string,
  baseVersion: string,
  channel: 'stable' | 'dev' = 'stable',
): ReleaseVersion {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) {
    throw new Error(
      `--stamp-version must be <major>.<minor>.<build>, got ${version || '(missing)'}`,
    );
  }
  const base = /^(\d+)\.(\d+)\.\d+$/.exec(baseVersion);
  if (!base || match[1] !== base[1] || match[2] !== base[2]) {
    throw new Error(
      `--stamp-version ${version} major/minor does not match base version ${baseVersion}`,
    );
  }
  const commitCount = Number(match[3]);
  if (commitCount <= 0) {
    throw new Error(`--stamp-version ${version} carries no build number`);
  }
  if (commitCount > 65535) {
    throw new Error(
      `version ${version} patch exceeds the MSI version field cap (65535); ` +
        'the build number no longer fits the installer version field',
    );
  }
  return {
    commitCount,
    version: `${match[1]}.${match[2]}.${commitCount}`,
    tag: channel === 'dev' ? `v${version.trim()}-dev` : `v${version.trim()}`,
  };
}
