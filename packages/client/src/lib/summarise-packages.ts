import type { PackageSummaryLike } from '@dockflow/lib/github-insights';

export function summarisePackages(packages: PackageSummaryLike[]) {
  const byType: Record<string, number> = {};
  let publicCount = 0;
  for (const pkg of packages) {
    byType[pkg.packageType] = (byType[pkg.packageType] ?? 0) + 1;
    if (pkg.visibility === 'public') publicCount += 1;
  }
  return {
    total: packages.length,
    byType,
    publicCount,
    privateCount: packages.length - publicCount,
  };
}
