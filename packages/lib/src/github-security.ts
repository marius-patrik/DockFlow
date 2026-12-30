/**
 * Pure helpers for GitHub security surfaces (parity slice 12,
 * .agents/notes/requirements/github.md §15): SPDX SBOM parsing for the dependency
 * graph, dependency-review change summaries, Dependabot config
 * validation, advisory input parsing, and push-protection bypass
 * request normalisation (that endpoint family has no Octokit method
 * yet, so the server maps the raw payload defensively here).
 * Shared by the server router and the security tab UI.
 */

/** Locations GitHub recognises for a security policy, in lookup order. */
export const SECURITY_POLICY_PATHS = [
  'SECURITY.md',
  '.github/SECURITY.md',
  'docs/SECURITY.md',
] as const;

export const DEPENDABOT_CONFIG_PATH = '.github/dependabot.yml';

/** Starter security policy offered when a repository has none. */
export function defaultSecurityPolicy(): string {
  return [
    '# Security policy',
    '',
    '## Supported versions',
    '',
    'Security fixes are applied to the latest release.',
    '',
    '## Reporting a vulnerability',
    '',
    'Please report vulnerabilities privately through GitHub private',
    'vulnerability reporting (Security tab → Report a vulnerability),',
    'rather than opening a public issue. We aim to acknowledge reports',
    'within a few days and will keep you updated on the fix.',
    '',
  ].join('\n');
}

/** Starter Dependabot config for one ecosystem. */
export function defaultDependabotConfig(ecosystem = 'github-actions'): string {
  return [
    'version: 2',
    'updates:',
    `  - package-ecosystem: "${ecosystem}"`,
    '    directory: "/"',
    '    schedule:',
    '      interval: "weekly"',
    '',
  ].join('\n');
}

/**
 * Validate the shape GitHub requires of dependabot.yml well enough to
 * catch the common mistakes before a commit: version 2, an updates
 * list, and ecosystem/directory/schedule on every entry. Returns
 * human-readable problems; empty means the config is plausible.
 */
export function validateDependabotConfig(text: string): string[] {
  const problems: string[] = [];
  if (!/^version:\s*2\s*$/m.test(text)) problems.push('Missing "version: 2" at the top level.');
  if (!/^updates:\s*$/m.test(text)) {
    problems.push('Missing top-level "updates:" list.');
    return problems;
  }
  const entries = text.split(/^\s*-\s+package-ecosystem:/m).slice(1);
  if (entries.length === 0) {
    problems.push('No update entries: add at least one "- package-ecosystem:" item.');
    return problems;
  }
  entries.forEach((entry, index) => {
    const label = `Update entry ${index + 1}`;
    if (!/^\s*["']?[A-Za-z0-9-]+["']?\s*$/m.test(entry.split('\n')[0] ?? '')) {
      problems.push(`${label}: package-ecosystem needs a value such as "npm" or "github-actions".`);
    }
    if (!/^\s*directory:/m.test(entry) && !/^\s*directories:/m.test(entry)) {
      problems.push(`${label}: missing "directory:" (use "/" for the repository root).`);
    }
    if (!/^\s*schedule:/m.test(entry)) {
      problems.push(`${label}: missing "schedule:" with an interval.`);
    } else if (!/interval:\s*["']?(daily|weekly|monthly)["']?/.test(entry)) {
      problems.push(`${label}: schedule interval must be daily, weekly, or monthly.`);
    }
  });
  return problems;
}

/** Parse "CWE-79, cwe-89  CWE-352" into canonical CWE ids, deduped. */
export function parseCweIds(text: string): string[] {
  const ids = new Set<string>();
  for (const match of text.matchAll(/cwe-(\d{1,6})/gi)) ids.add(`CWE-${match[1]}`);
  return [...ids].slice(0, 20);
}

export interface SbomPackage {
  name: string;
  version: string;
  /** Package URL (purl) when the SBOM carries one. */
  purl: string | null;
  license: string | null;
  supplier: string | null;
}

export interface ParsedSbom {
  documentName: string;
  packages: SbomPackage[];
  /** Total packages in the SBOM, before any caller-side cap. */
  total: number;
}

interface RawSbomPackage {
  name?: unknown | undefined;
  versionInfo?: unknown;
  licenseConcluded?: unknown;
  licenseDeclared?: unknown;
  supplier?: unknown;
  externalRefs?: Array<{ referenceType?: unknown; referenceLocator?: unknown }>;
}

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

export interface DependencyChangeSummary {
  added: number;
  removed: number;
  vulnerable: number;
  /** Added dependencies carrying a known vulnerability. */
  vulnerableAdded: string[];
}

/** Summarise a dependency-review diff (dependencyGraph.diffRange). */
export function summariseDependencyChanges(
  changes: Array<{
    change_type?: string | undefined;
    name?: string | undefined;
    vulnerabilities?: unknown[] | undefined;
  }>,
): DependencyChangeSummary {
  let added = 0;
  let removed = 0;
  let vulnerable = 0;
  const vulnerableAdded: string[] = [];
  for (const change of changes) {
    const vulns = Array.isArray(change.vulnerabilities) ? change.vulnerabilities.length : 0;
    if (vulns > 0) vulnerable += 1;
    if (change.change_type === 'added') {
      added += 1;
      if (vulns > 0 && change.name) vulnerableAdded.push(change.name);
    } else if (change.change_type === 'removed') {
      removed += 1;
    }
  }
  return { added, removed, vulnerable, vulnerableAdded };
}

export interface BypassRequest {
  id: number;
  number: number;
  status: string;
  requester: string;
  comment: string;
  secretTypes: string[];
  locations: string[];
  createdAt: string | null;
  expiresAt: string | null;
  responses: Array<{ id: number; reviewer: string; status: string; createdAt: string | null }>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function actorName(value: unknown): string {
  const actor = asRecord(value);
  if (typeof actor.actor_name === 'string') return actor.actor_name;
  if (typeof actor.login === 'string') return actor.login;
  return 'unknown';
}

/**
 * Normalise one delegated-bypass request from the raw REST payload
 * (GET /repos/{owner}/{repo}/bypass-requests/secret-scanning).
 * Secret values never appear in that payload — only secret types and
 * file locations — and only those are carried through.
 */
export function mapBypassRequest(raw: unknown): BypassRequest {
  const request = asRecord(raw);
  const data = Array.isArray(request.data) ? request.data.map(asRecord) : [];
  const secretTypes = data
    .map((item) => item.secret_type)
    .filter((value): value is string => typeof value === 'string');
  const locations = data.flatMap((item) =>
    (Array.isArray(item.locations) ? item.locations.map(asRecord) : [])
      .map((location) => location.path)
      .filter((value): value is string => typeof value === 'string'),
  );
  const responses = (Array.isArray(request.responses) ? request.responses.map(asRecord) : []).map(
    (response) => ({
      id: typeof response.id === 'number' ? response.id : 0,
      reviewer: actorName(response.reviewer),
      status: typeof response.status === 'string' ? response.status : '',
      createdAt: typeof response.created_at === 'string' ? response.created_at : null,
    }),
  );
  return {
    id: typeof request.id === 'number' ? request.id : 0,
    number: typeof request.number === 'number' ? request.number : 0,
    status: typeof request.status === 'string' ? request.status : 'open',
    requester: actorName(request.requester),
    comment: typeof request.requester_comment === 'string' ? request.requester_comment : '',
    secretTypes,
    locations,
    createdAt: typeof request.created_at === 'string' ? request.created_at : null,
    expiresAt: typeof request.expires_at === 'string' ? request.expires_at : null,
    responses,
  };
}
