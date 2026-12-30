import type { InstalledPackage, PcmPackage, PcmPlan } from './library-manager';

export function applyPcmPlan(
  installed: InstalledPackage[],
  pkg: PcmPackage,
  plan: PcmPlan,
  now: number,
): InstalledPackage[] {
  if (plan.action === 'none') return installed;
  const rest = installed.filter((entry) => entry.identifier !== pkg.identifier);
  if (plan.action === 'remove') return rest;
  if (!plan.compatible || !plan.toVersion) {
    throw new Error(`Cannot ${plan.action} ${pkg.identifier}: ${plan.reason}`);
  }
  return [
    ...rest,
    { identifier: pkg.identifier, version: plan.toVersion, type: pkg.type, installedAt: now },
  ];
}
