import type { InstalledPackage, PcmPackage } from './library-manager';
import { planPcmOperation } from './plan-pcm-operation';

export function checkPcmUpdates(
  installed: InstalledPackage[],
  packages: PcmPackage[],
  kicadVersion = '9.0',
): Array<{ identifier: string; name: string; fromVersion: string; toVersion: string }> {
  const updates = [];
  for (const entry of installed) {
    const pkg = packages.find((candidate) => candidate.identifier === entry.identifier);
    if (!pkg) continue;
    const plan = planPcmOperation(installed, pkg, { kicadVersion });
    if (plan.action === 'update' && plan.toVersion) {
      updates.push({
        identifier: entry.identifier,
        name: pkg.name,
        fromVersion: entry.version,
        toVersion: plan.toVersion,
      });
    }
  }
  return updates;
}
