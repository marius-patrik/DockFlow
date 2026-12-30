/**
 * Dependabot fix-PR engine (Repository slice 44, contract
 * .agents/requirements/github-dependabot-fix.md). Pure: bump one dependency in
 * a manifest's text to the alert's first patched version. Refuses
 * plainly (never a silent no-op) when the manifest kind is
 * unsupported or the package is not a direct entry (transitive).
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type ManifestBump =
  { ok: true; content: string; from: string; to: string } | { ok: false; reason: string };

const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Preserve a leading ^/~ range prefix when bumping a version spec. */
function withPrefix(spec: string, version: string): string {
  const prefix = spec.startsWith('^') || spec.startsWith('~') ? spec[0] : '';
  return `${prefix}${version}`;
}

function bumpJsonManifest(
  content: string,
  packageName: string,
  patchedVersion: string,
  sections: string[],
): ManifestBump {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(content) as Record<string, unknown>;
  } catch (error) {
    ignoreCaughtError('bump json manifest', error, 'unparseable JSON is the invalid-input outcome');
    return { ok: false, reason: 'Manifest is not valid JSON.' };
  }
  for (const section of sections) {
    const table = parsed[section];
    if (!table || typeof table !== 'object') continue;
    const record = table as Record<string, unknown>;
    const current = record[packageName];
    if (typeof current !== 'string') continue;
    const next = withPrefix(current, patchedVersion);
    if (next === current) {
      return { ok: false, reason: `${packageName} is already at ${current}.` };
    }
    record[packageName] = next;
    const indent = content.match(/\n(\s+)"/)?.[1] ?? '  ';
    const trailingNewline = content.endsWith('\n') ? '\n' : '';
    return {
      ok: true,
      content: `${JSON.stringify(parsed, null, indent)}${trailingNewline}`,
      from: current,
      to: next,
    };
  }
  return {
    ok: false,
    reason: `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
  };
}

function bumpRequirements(
  content: string,
  packageName: string,
  patchedVersion: string,
): ManifestBump {
  const nameRe = new RegExp(
    `^(\\s*)(${escapeRe(packageName)})(\\[[^\\]]*\\])?\\s*(===|==|~=|>=|<=|!=|>|<)?\\s*([^\\s;#]+)?(.*)$`,
    'i',
  );
  const lines = content.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index]?.match(nameRe);
    if (!match) continue;
    const from = match[5] ? `${match[4] ?? ''}${match[5]}` : '(unpinned)';
    const to = `==${patchedVersion}`;
    if (from === to) return { ok: false, reason: `${packageName} is already at ${to}.` };
    lines[index] =
      `${match[1]}${match[2]}${match[3] ?? ''}${to}${match[6]?.trim() ? ` ${match[6].trim()}` : ''}`;
    return { ok: true, content: lines.join('\n'), from, to };
  }
  return {
    ok: false,
    reason: `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
  };
}

function bumpCargo(content: string, packageName: string, patchedVersion: string): ManifestBump {
  const name = escapeRe(packageName);
  const stringForm = new RegExp(`^(\\s*${name}\\s*=\\s*")([^"]+)(".*)$`, 'm');
  const tableForm = new RegExp(
    `^(\\s*${name}\\s*=\\s*\\{[^}]*?version\\s*=\\s*")([^"]+)(".*)$`,
    'm',
  );
  for (const pattern of [stringForm, tableForm]) {
    const match = content.match(pattern);
    if (!match) continue;
    const next = withPrefix(match[2] ?? '', patchedVersion);
    if (next === match[2]) {
      return { ok: false, reason: `${packageName} is already at ${match[2]}.` };
    }
    return {
      ok: true,
      content: content.replace(pattern, `$1${next}$3`),
      from: match[2] ?? '',
      to: next,
    };
  }
  return {
    ok: false,
    reason: `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
  };
}

function bumpGoMod(content: string, packageName: string, patchedVersion: string): ManifestBump {
  const version = patchedVersion.startsWith('v') ? patchedVersion : `v${patchedVersion}`;
  const pattern = new RegExp(`^(\\s*(?:require\\s+)?${escapeRe(packageName)}\\s+)(\\S+)(.*)$`, 'm');
  const match = content.match(pattern);
  if (!match) {
    return {
      ok: false,
      reason: `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
    };
  }
  if (match[2] === version) {
    return { ok: false, reason: `${packageName} is already at ${version}.` };
  }
  return {
    ok: true,
    content: content.replace(pattern, `$1${version}$3`),
    from: match[2] ?? '',
    to: version,
  };
}

function bumpGemfile(content: string, packageName: string, patchedVersion: string): ManifestBump {
  const pattern = new RegExp(
    `^(\\s*gem\\s+['"]${escapeRe(packageName)}['"]\\s*,\\s*['"])([^'"]+)(['"].*)$`,
    'm',
  );
  const match = content.match(pattern);
  if (!match) {
    return {
      ok: false,
      reason: `${packageName} has no version constraint in the Gemfile to bump.`,
    };
  }
  const next = `~> ${patchedVersion}`;
  if (match[2] === next) return { ok: false, reason: `${packageName} is already at ${next}.` };
  return {
    ok: true,
    content: content.replace(pattern, `$1${next}$3`),
    from: match[2] ?? '',
    to: next,
  };
}

export function bumpManifestDependency(input: {
  ecosystem: string;
  manifestPath: string;
  content: string;
  packageName: string;
  patchedVersion: string;
}): ManifestBump {
  const base = input.manifestPath.split('/').pop()?.toLowerCase() ?? '';
  const { content, packageName, patchedVersion } = input;
  if (!packageName.trim() || !patchedVersion.trim()) {
    return { ok: false, reason: 'Alert has no package name or patched version.' };
  }
  if (base === 'package.json') {
    return bumpJsonManifest(content, packageName, patchedVersion, [
      'dependencies',
      'devDependencies',
      'peerDependencies',
      'optionalDependencies',
      'overrides',
    ]);
  }
  if (base === 'composer.json') {
    return bumpJsonManifest(content, packageName, patchedVersion, ['require', 'require-dev']);
  }
  if (/^requirements.*\.txt$/.test(base)) {
    return bumpRequirements(content, packageName, patchedVersion);
  }
  if (base === 'cargo.toml') return bumpCargo(content, packageName, patchedVersion);
  if (base === 'go.mod') return bumpGoMod(content, packageName, patchedVersion);
  if (base === 'gemfile') return bumpGemfile(content, packageName, patchedVersion);
  return {
    ok: false,
    reason: `Fix PRs support package.json, composer.json, requirements*.txt, Cargo.toml, go.mod and Gemfile manifests; this alert's manifest is ${input.manifestPath} (${input.ecosystem}).`,
  };
}

export function dependabotFixBranchName(packageName: string, patchedVersion: string): string {
  const slug = `${packageName}-${patchedVersion}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `dockflow/dependabot-${slug || 'fix'}`;
}

export function dependabotFixPrText(input: {
  alertNumber: number;
  packageName: string;
  ecosystem: string;
  manifestPath: string;
  vulnerableRange: string | null;
  patchedVersion: string;
  from: string;
  to: string;
  summary: string | null;
  ghsaId: string | null;
  cveId: string | null;
}): { title: string; body: string } {
  const title = `Bump ${input.packageName} from ${input.from} to ${input.to}`;
  const lines = [
    `Fixes Dependabot alert #${input.alertNumber}: ${input.summary ?? input.packageName}`,
    '',
    `- Package: \`${input.packageName}\` (${input.ecosystem})`,
    `- Manifest: \`${input.manifestPath}\``,
    input.vulnerableRange ? `- Vulnerable: \`${input.vulnerableRange}\`` : null,
    `- Patched in: \`${input.patchedVersion}\``,
    input.ghsaId ? `- Advisory: ${input.ghsaId}` : null,
    input.cveId ? `- CVE: ${input.cveId}` : null,
    '',
    'Created from Dockflow. Lockfiles are not regenerated here; ' + 'install/CI will refresh them.',
  ].filter((line): line is string => line !== null);
  return { title, body: lines.join('\n') };
}
