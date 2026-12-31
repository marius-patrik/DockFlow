import { compareVersions } from './compare-versions';
import type { InstalledPackage, PcmPackage, PcmPlan } from './library-manager';

export function planPcmOperation(
  installed: InstalledPackage[],
  pkg: PcmPackage,
  options: {
    version?: string | undefined;
    remove?: boolean | undefined;
    kicadVersion?: string | undefined;
  } = {},
): PcmPlan {
  const current = installed.find((entry) => entry.identifier === pkg.identifier);
  if (options.remove) {
    return {
      action: current ? 'remove' : 'none',
      identifier: pkg.identifier,
      fromVersion: current?.version ?? null,
      toVersion: null,
      compatible: true,
      reason: current ? 'Remove installed package' : 'Package is not installed',
    };
  }
  const kicadVersion = options.kicadVersion ?? '9.0';
  const candidates = [...pkg.versions]
    .filter(
      (version) =>
        !version.kicadVersion || compareVersions(version.kicadVersion, kicadVersion) <= 0,
    )
    .sort((a, b) => compareVersions(b.version, a.version));
  const target = options.version
    ? pkg.versions.find((version) => version.version === options.version)
    : candidates[0];
  if (!target) {
    return {
      action: 'none',
      identifier: pkg.identifier,
      fromVersion: current?.version ?? null,
      toVersion: null,
      compatible: false,
      reason: options.version
        ? `Version ${options.version} not in repository`
        : `No version compatible with KiCad ${kicadVersion}`,
    };
  }
  const compatible =
    !target.kicadVersion || compareVersions(target.kicadVersion, kicadVersion) <= 0;
  if (current && compareVersions(current.version, target.version) === 0) {
    return {
      action: 'none',
      identifier: pkg.identifier,
      fromVersion: current.version,
      toVersion: target.version,
      compatible,
      reason: 'Already at the selected version',
    };
  }
  return {
    action: current ? 'update' : 'install',
    identifier: pkg.identifier,
    fromVersion: current?.version ?? null,
    toVersion: target.version,
    compatible,
    reason: compatible
      ? current
        ? `Update ${current.version} → ${target.version}`
        : `Install ${target.version}`
      : `Needs KiCad ${target.kicadVersion}`,
  };
}
