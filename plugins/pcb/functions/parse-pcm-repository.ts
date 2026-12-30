import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { PCM_TYPES, type PcmPackage, type PcmPackageType } from './library-manager';

export function parsePcmRepository(text: string): { packages: PcmPackage[]; errors: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse pcm repository',
      error,
      'invalid JSON is reported to the user in the errors list',
    );
    return { packages: [], errors: ['Repository metadata is not valid JSON'] };
  }
  const list = (raw as { packages?: unknown[] })?.packages;
  if (!Array.isArray(list)) return { packages: [], errors: ['Repository has no packages array'] };
  const packages: PcmPackage[] = [];
  const errors: string[] = [];
  for (const entry of list) {
    const pkg = entry as Record<string, unknown>;
    const identifier = String(pkg.identifier ?? '');
    if (!identifier) {
      errors.push('Package without identifier skipped');
      continue;
    }
    const type = String(pkg.type ?? '');
    if (!PCM_TYPES.has(type)) {
      errors.push(`${identifier}: unknown package type "${type}" skipped`);
      continue;
    }
    const versions = (Array.isArray(pkg.versions) ? pkg.versions : []).map((version) => {
      const v = version as Record<string, unknown>;
      return {
        version: String(v.version ?? ''),
        kicadVersion: String(v.kicad_version ?? v.kicadVersion ?? ''),
        downloadUrl: String(v.download_url ?? v.downloadUrl ?? ''),
        sha256: String(v.download_sha256 ?? v.sha256 ?? ''),
        downloadSize: Number(v.download_size ?? v.downloadSize ?? 0) || 0,
      };
    });
    if (versions.length === 0 || versions.some((version) => !version.version)) {
      errors.push(`${identifier}: no usable versions skipped`);
      continue;
    }
    const author = pkg.author as { name?: string | undefined } | string | undefined;
    const licence = pkg.license ?? pkg.licence;
    packages.push({
      identifier,
      name: String(pkg.name ?? identifier),
      description: String(pkg.description ?? ''),
      type: type as PcmPackageType,
      author: typeof author === 'string' ? author : (author?.name ?? ''),
      licence: typeof licence === 'string' ? licence : '',
      tags: Array.isArray(pkg.tags) ? pkg.tags.map(String) : [],
      versions,
    });
  }
  return { packages, errors };
}
