import type { ParsedSbom, RawSbomPackage } from '@dockflow/plugin-forge/functions/github-security';

/** Parse an SPDX JSON SBOM (GitHub dependency-graph export shape). */
export function parseSbom(raw: unknown): ParsedSbom {
  const sbom = (raw ?? {}) as { name?: unknown | undefined; packages?: unknown };
  const rawPackages = Array.isArray(sbom.packages) ? (sbom.packages as RawSbomPackage[]) : [];
  const packages = rawPackages
    .filter((pkg) => typeof pkg?.name === 'string' && pkg.name.length > 0)
    .map((pkg) => {
      const purl = (pkg.externalRefs ?? []).find(
        (ref) => ref.referenceType === 'purl' && typeof ref.referenceLocator === 'string',
      )?.referenceLocator;
      const license =
        typeof pkg.licenseConcluded === 'string' && pkg.licenseConcluded !== 'NOASSERTION'
          ? pkg.licenseConcluded
          : typeof pkg.licenseDeclared === 'string' && pkg.licenseDeclared !== 'NOASSERTION'
            ? pkg.licenseDeclared
            : null;
      return {
        name: String(pkg.name),
        version: typeof pkg.versionInfo === 'string' ? pkg.versionInfo : '',
        purl: typeof purl === 'string' ? purl : null,
        license,
        supplier:
          typeof pkg.supplier === 'string'
            ? pkg.supplier.replace(/^(Organization|Person):\s*/, '')
            : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  return {
    documentName: typeof sbom.name === 'string' ? sbom.name : '',
    packages,
    total: packages.length,
  };
}
