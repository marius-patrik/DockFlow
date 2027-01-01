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

// npm overrides nest: { parent: { pkg: spec } } and { pkg: { '.': spec } }.
function jsonSpecHolders(
  record: Record<string, unknown>,
  packageName: string,
): Array<{ holder: Record<string, unknown>; allowDot: boolean }> {
  const holders = [{ holder: record, allowDot: false }];
  for (const [name, value] of Object.entries(record)) {
    if (value && typeof value === 'object') {
      holders.push({ holder: value as Record<string, unknown>, allowDot: name === packageName });
    }
  }
  return holders;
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
  let bumped: { from: string; to: string } | null = null;
  let refusal: string | null = null;
  for (const section of sections) {
    const table = parsed[section];
    if (!table || typeof table !== 'object') continue;
    const record = table as Record<string, unknown>;
    for (const { holder, allowDot } of jsonSpecHolders(record, packageName)) {
      const key = typeof holder[packageName] === 'string' ? packageName : '.';
      const current = key === packageName || allowDot ? holder[key] : undefined;
      if (typeof current !== 'string') continue;
      // A protocol/path spec (workspace:, file:, git+, https:, npm: alias…)
      // is not a registry version: replacing it would silently re-source the
      // dependency, so refuse plainly instead of bumping.
      if (
        /^[a-z][a-z0-9+.-]*:/i.test(current) ||
        current.startsWith('.') ||
        current.startsWith('/')
      ) {
        refusal ??=
          `${packageName} is pinned to ${current}, not a registry version, ` +
          'so there is no version to bump in this manifest.';
        continue;
      }
      const next = withPrefix(current, patchedVersion);
      if (next === current) {
        refusal ??= `${packageName} is already at ${current}.`;
        continue;
      }
      holder[key] = next;
      bumped ??= { from: current, to: next };
    }
  }
  if (!bumped) {
    return {
      ok: false,
      reason:
        refusal ??
        `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
    };
  }
  const indent = content.match(/\n(\s+)"/)?.[1] ?? '  ';
  const trailingNewline = content.endsWith('\n') ? '\n' : '';
  return {
    ok: true,
    content: `${JSON.stringify(parsed, null, indent)}${trailingNewline}`,
    from: bumped.from,
    to: bumped.to,
  };
}

function bumpRequirements(
  content: string,
  packageName: string,
  patchedVersion: string,
): ManifestBump {
  // PEP 503: names compare case-insensitively with -_. runs equivalent, and
  // the whole name must match — `requests` must never rewrite `requests-foo`.
  const normalise = (name: string) => name.toLowerCase().replace(/[-_.]+/g, '-');
  const wanted = normalise(packageName);
  const lineRe = /^(\s*)([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)(\s*\[[^\]]*\])?\s*(.*)$/;
  const to = `==${patchedVersion}`;
  const lines = content.split('\n');
  let bumped: { from: string } | null = null;
  let refusal: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index]?.match(lineRe);
    if (!match || normalise(match[2] ?? '') !== wanted) continue;
    const rest = (match[4] ?? '').trim();
    if (rest.endsWith('\\')) {
      refusal ??=
        `${packageName} is hash-pinned in this manifest, ` +
        'so its version cannot be bumped without regenerating the hashes.';
      continue;
    }
    // Split the version spec from an environment marker / comment suffix.
    const suffixAt = rest.search(/;|\s#/);
    const spec = (suffixAt === -1 ? rest : rest.slice(0, suffixAt)).trim();
    const suffix = suffixAt === -1 ? '' : ` ${rest.slice(suffixAt).trim()}`;
    if (spec.startsWith('@')) {
      refusal ??=
        `${packageName} is a direct reference (${spec.slice(1).trim()}), ` +
        'not a registry version, so there is no version to bump in this manifest.';
      continue;
    }
    if (spec !== '' && !/^(===|==|~=|>=|<=|!=|>|<)/.test(spec)) {
      refusal ??= `${packageName} has an unrecognised requirement (${spec}) that cannot be bumped safely.`;
      continue;
    }
    const from = spec === '' ? '(unpinned)' : spec;
    if (from === to) {
      refusal ??= `${packageName} is already at ${to}.`;
      continue;
    }
    lines[index] = `${match[1]}${match[2]}${match[3] ?? ''}${to}${suffix}`;
    bumped ??= { from };
  }
  if (!bumped) {
    return {
      ok: false,
      reason:
        refusal ??
        `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
    };
  }
  return { ok: true, content: lines.join('\n'), from: bumped.from, to };
}

function bumpCargo(content: string, packageName: string, patchedVersion: string): ManifestBump {
  const name = escapeRe(packageName);
  // Only dependency tables count: a `version = "…"` under [package] (or any
  // other table) is not this dependency. Bare entries before any table and
  // dotted `dependencies.<pkg>` keys are dependency entries too.
  const dependencyTable = /(^|\.)(dev-dependencies|build-dependencies|dependencies)$/;
  const stringForm = new RegExp(`^(\\s*${name}\\s*=\\s*")([^"]+)(".*)$`);
  const tableForm = new RegExp(`^(\\s*${name}\\s*=\\s*\\{[^}]*?version\\s*=\\s*")([^"]+)(".*)$`);
  const renamedForm = new RegExp(
    `^(\\s*[A-Za-z0-9_-]+\\s*=\\s*\\{[^}]*?package\\s*=\\s*"${name}"[^}]*?version\\s*=\\s*")([^"]+)(".*)$`,
  );
  const renamedAltForm = new RegExp(
    `^(\\s*[A-Za-z0-9_-]+\\s*=\\s*\\{[^}]*?version\\s*=\\s*")([^"]+)("[^}]*?package\\s*=\\s*"${name}"[^}]*\\}.*)$`,
  );
  const dottedForm = new RegExp(
    `^(\\s*(?:[A-Za-z0-9_-]+\\.)*dependencies\\.${name}(?:\\.version)?\\s*=\\s*")([^"]+)(".*)$`,
  );
  const ownVersionForm = /^(\s*version\s*=\s*")([^"]+)(".*)$/;
  const lines = content.split('\n');
  let table = '';
  let bumped: { from: string; to: string } | null = null;
  let refusal: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const header = line.match(/^\s*\[([^\]]+)\]\s*(?:#.*)?$/);
    if (header) {
      table = (header[1] ?? '').trim().replace(/["']/g, '');
      continue;
    }
    const inDependencyTable = table === '' || dependencyTable.test(table);
    const ownTable =
      dependencyTable.test(table.replace(new RegExp(`\\.${name}$`), '')) &&
      table.endsWith(`.${packageName}`);
    if (
      inDependencyTable &&
      new RegExp(`^\\s*${name}\\s*=`).test(line) &&
      /\b(git|path)\s*=/.test(line)
    ) {
      refusal ??=
        `${packageName} is pinned to a git/path source in this manifest, ` +
        'so there is no registry version to bump.';
      continue;
    }
    const patterns = ownTable
      ? [ownVersionForm]
      : inDependencyTable
        ? [stringForm, tableForm, renamedForm, renamedAltForm, dottedForm]
        : [dottedForm];
    let matched = false;
    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (!match) continue;
      matched = true;
      const current = match[2] ?? '';
      const next = withPrefix(current, patchedVersion);
      if (next === current) {
        refusal ??= `${packageName} is already at ${current}.`;
      } else {
        lines[index] = line.replace(pattern, `$1${next}$3`);
        bumped ??= { from: current, to: next };
      }
      break;
    }
    if (
      !matched &&
      inDependencyTable &&
      new RegExp(`^\\s*${name}(\\.workspace\\s*=|=\\s*\\{[^}]*workspace\\s*=\\s*true)`).test(line)
    ) {
      refusal ??=
        `${packageName} inherits its version from the workspace, ` +
        'so bump it in the workspace root manifest instead.';
    }
  }
  if (!bumped) {
    return {
      ok: false,
      reason:
        refusal ??
        `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
    };
  }
  return { ok: true, content: lines.join('\n'), from: bumped.from, to: bumped.to };
}

function bumpGoMod(content: string, packageName: string, patchedVersion: string): ManifestBump {
  const version = patchedVersion.startsWith('v') ? patchedVersion : `v${patchedVersion}`;
  // Only require entries count: a replace directive naming the module is a
  // source substitution, never a version to bump.
  const entryRe = new RegExp(`^(\\s*${escapeRe(packageName)}\\s+)(\\S+)(.*)$`);
  const lines = content.split('\n');
  let inRequireBlock = false;
  let bumped: { from: string } | null = null;
  let refusal: string | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (/^\s*require\s*\(\s*(?:\/\/.*)?$/.test(line)) {
      inRequireBlock = true;
      continue;
    }
    if (inRequireBlock && /^\s*\)\s*$/.test(line)) {
      inRequireBlock = false;
      continue;
    }
    const single = line.match(/^\s*require\s+(.+)$/);
    const candidate = inRequireBlock ? line : single?.[1];
    if (candidate === undefined) continue;
    const match = candidate.match(entryRe);
    if (!match || (match[3] ?? '').includes('=>')) continue;
    const current = match[2] ?? '';
    if (current === version) {
      refusal ??= `${packageName} is already at ${version}.`;
      continue;
    }
    const replaced = candidate.replace(entryRe, `$1${version}$3`);
    lines[index] = inRequireBlock ? replaced : line.replace(single?.[1] ?? '', replaced);
    bumped ??= { from: current };
  }
  if (!bumped) {
    return {
      ok: false,
      reason:
        refusal ??
        `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
    };
  }
  return { ok: true, content: lines.join('\n'), from: bumped.from, to: version };
}

function bumpGemfile(content: string, packageName: string, patchedVersion: string): ManifestBump {
  const next = `~> ${patchedVersion}`;
  const lineRe = new RegExp(`^(\\s*gem\\s+(['"])${escapeRe(packageName)}\\2)(.*)$`, 'm');
  const match = content.match(lineRe);
  if (!match) {
    return {
      ok: false,
      reason: `${packageName} is not a direct entry in this manifest (transitive dependency?).`,
    };
  }
  const rest = match[3] ?? '';
  if (/\b(git|github|path|source)\s*:/.test(rest)) {
    return {
      ok: false,
      reason:
        `${packageName} is pinned to a non-registry source in the Gemfile, ` +
        'so there is no version to bump in this manifest.',
    };
  }
  // Replace the first quoted version constraint and drop any further quoted
  // constraints (they can only conflict with the patched version); a gem
  // with no constraint gains one. Options after the constraints stay.
  const constraintRe = /,\s*(['"])(?:~>|>=|<=|>|<|=|!=)?\s*[^'"]*\1/g;
  const constraints = [...rest.matchAll(constraintRe)];
  const first = constraints[0];
  if (
    first &&
    (first[0].includes(next) || first[0].replace(/['"\s,]/g, '') === `~>${patchedVersion}`)
  ) {
    if (constraints.length === 1) {
      return { ok: false, reason: `${packageName} is already at ${next}.` };
    }
  }
  const from = first ? first[0].replace(/^\s*,\s*['"]|['"]$/g, '') : '(unconstrained)';
  let replacedRest: string;
  if (first) {
    replacedRest = rest.replace(constraintRe, (_whole, _quote, offset: number) =>
      offset === first.index ? `, '${next}'` : '',
    );
  } else {
    replacedRest = `, '${next}'${rest}`;
  }
  return {
    ok: true,
    content: content.replace(lineRe, `$1${replacedRest.replace(/\$/g, '$$$$')}`),
    from,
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
  // Git ref rules: no `..`, no component starting/ending with `.`, no
  // trailing `.lock` — collapse dot runs and strip edge punctuation, also
  // after truncating (truncation itself can create a trailing dot/.lock).
  let slug = `${packageName}-${patchedVersion}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80)
    .replace(/[-.]+$/g, '');
  while (slug.endsWith('.lock')) slug = slug.slice(0, -'.lock'.length).replace(/[-.]+$/g, '');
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
