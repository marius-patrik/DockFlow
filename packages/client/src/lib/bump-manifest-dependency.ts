import type { ManifestBump } from '@dockflow/lib/github-dependabot-fix';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { escapeRe } from './github-dependabot-fix-escape-re';
import { withPrefix } from './github-dependabot-fix-with-prefix';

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
