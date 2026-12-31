import type { PackageSummaryLike } from '@dockflow/lib/github-insights';

export function filterPackages<T extends PackageSummaryLike>(
  packages: T[],
  options: { query?: string; packageType?: string; repository?: string | null },
): T[] {
  const needle = (options.query ?? '').trim().toLowerCase();
  return packages
    .filter((pkg) => !options.packageType || pkg.packageType === options.packageType)
    .filter((pkg) => !options.repository || pkg.repository === options.repository)
    .filter(
      (pkg) =>
        !needle ||
        pkg.name.toLowerCase().includes(needle) ||
        (pkg.repository ?? '').toLowerCase().includes(needle),
    )
    .sort(
      (a, b) =>
        (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || a.name.localeCompare(b.name),
    );
}
