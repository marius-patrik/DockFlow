/**
 * VS Code extensions parity (§14, PLAN row 49): the pure engine
 * behind extension updates — auto-update options
 * (`extensions.autoUpdate`: all / only enabled / never), Update All,
 * and Ignore Update for a specific version.
 *
 * Pure and shared client/server. There is no extension host and no
 * marketplace client yet: nothing here downloads or installs an
 * update — it decides, from installed/latest version data a caller
 * supplies, which extensions update automatically, which wait for a
 * manual Update All, which are ignored, and what the Extensions
 * activity-bar badge counts, so those surfaces share one contract.
 *
 * Fail-closed with named issues: a malformed extension id or
 * version, or a duplicate id, is reported by name and excluded from
 * every update list, never silently guessed at. Built-in extensions
 * update with the product and are never individually updatable.
 * Pre-release versions are only offered to extensions opted into
 * the pre-release channel; a stable install is never offered a
 * pre-release, and no plan ever downgrades.
 */
import {
  type ExtensionsAutoUpdate,
  resolveExtensionsAutoUpdate,
} from '@dockflow/lib/workbench-options/resolve-settings-batch4';

export type { ExtensionsAutoUpdate };

export interface ExtensionUpdateIssue {
  code: 'invalid-id' | 'invalid-version' | 'duplicate-id';
  message: string;
  /** The offending id/version text, when known. */
  entry?: string | undefined;
}

export interface ExtensionUpdateCandidate {
  /** `publisher.name`, case-insensitive. */
  id: string;
  installedVersion: string;
  /** Latest stable version the marketplace offers, when known. */
  latestStableVersion?: string | undefined;
  /** Latest pre-release version, when known. */
  latestPrereleaseVersion?: string | undefined;
  /** Opted into pre-release updates for this extension. */
  prereleaseOptIn?: boolean | undefined;
  /** Defaults to enabled when omitted. */
  enabled?: boolean | undefined;
  /** Built-in extensions update with the product, never alone. */
  builtin?: boolean | undefined;
}

export type ExtensionUpdateDecision =
  'auto-update' | 'manual-update' | 'ignored' | 'up-to-date' | 'builtin' | 'blocked';

export interface ExtensionUpdateEntry {
  /** Normalised lowercase id (verbatim text when malformed). */
  id: string;
  installedVersion: string;
  /** Channel-selected version an update would install, when newer. */
  targetVersion?: string | undefined;
  /** Whether the target came from the pre-release channel. */
  targetPrerelease: boolean;
  decision: ExtensionUpdateDecision;
  /** Named reason, e.g. `ignored-version`, `installed-newer`. */
  reason: string;
}

export interface ExtensionUpdatePlan {
  /** Resolved `extensions.autoUpdate` mode the plan was made under. */
  autoUpdate: ExtensionsAutoUpdate;
  entries: ExtensionUpdateEntry[];
  /** Ids to update now without asking, sorted. */
  autoUpdateIds: string[];
  /** Every available, non-ignored update (auto + manual), sorted:
   * the Update All set. */
  updateAllIds: string[];
  /** Available updates held back by an ignored version, sorted. */
  ignoredIds: string[];
  /** Extensions activity-bar badge: available, non-ignored updates. */
  badgeCount: number;
  issues: ExtensionUpdateIssue[];
}

// Publisher and name: alphanumeric segments joined by single dashes,
// as the marketplace requires (no leading/trailing/double dashes).
const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normaliseId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.trim().toLowerCase();
  const dot = text.indexOf('.');
  if (dot <= 0 || dot !== text.lastIndexOf('.')) return undefined;
  if (!SEGMENT.test(text.slice(0, dot)) || !SEGMENT.test(text.slice(dot + 1))) return undefined;
  return text;
}

interface ParsedVersion {
  core: [number, number, number];
  prerelease: string[];
}

const VERSION =
  /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function parseVersion(raw: unknown): ParsedVersion | undefined {
  if (typeof raw !== 'string') return undefined;
  const match = VERSION.exec(raw.trim());
  if (!match) return undefined;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

function comparePrerelease(a: string[], b: string[]): -1 | 0 | 1 {
  // A release outranks any of its pre-releases.
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0) return 1;
  if (b.length === 0) return -1;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const left = a[i];
    const right = b[i];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    if (left === right) continue;
    const leftNumeric = /^\d+$/.test(left);
    const rightNumeric = /^\d+$/.test(right);
    if (leftNumeric && rightNumeric) return Number(left) < Number(right) ? -1 : 1;
    // Numeric identifiers rank below alphanumeric ones.
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
    return left < right ? -1 : 1;
  }
  return 0;
}

function compareParsed(a: ParsedVersion, b: ParsedVersion): -1 | 0 | 1 {
  const [aMajor, aMinor, aPatch] = a.core;
  const [bMajor, bMinor, bPatch] = b.core;
  if (aMajor !== bMajor) return aMajor < bMajor ? -1 : 1;
  if (aMinor !== bMinor) return aMinor < bMinor ? -1 : 1;
  if (aPatch !== bPatch) return aPatch < bPatch ? -1 : 1;
  // Build metadata never affects precedence.
  return comparePrerelease(a.prerelease, b.prerelease);
}

/**
 * Semver precedence of two extension versions: -1, 0 or 1, or
 * `undefined` when either is not a valid `x.y.z[-pre][+build]`.
 */
export function compareExtensionVersions(a: string, b: string): -1 | 0 | 1 | undefined {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return undefined;
  return compareParsed(left, right);
}

/** Ignored-version state: normalised id → ignored version text. */
export type IgnoredExtensionVersions = Record<string, string>;

/**
 * Record Ignore Update for one extension version. The ignored
 * version suppresses that version and anything older; a newer
 * release is offered again. Malformed input is a named issue and
 * leaves the state unchanged.
 */
export function ignoreExtensionUpdate(
  ignored: IgnoredExtensionVersions,
  id: string,
  version: string,
): { ignoredVersions: IgnoredExtensionVersions; issues: ExtensionUpdateIssue[] } {
  const normalised = normaliseId(id);
  if (!normalised) {
    return {
      ignoredVersions: { ...ignored },
      issues: [{ code: 'invalid-id', message: `"${id}" is not a publisher.name id`, entry: id }],
    };
  }
  if (!parseVersion(version)) {
    return {
      ignoredVersions: { ...ignored },
      issues: [
        {
          code: 'invalid-version',
          message: `"${version}" is not a valid extension version`,
          entry: version,
        },
      ],
    };
  }
  return { ignoredVersions: { ...ignored, [normalised]: version.trim() }, issues: [] };
}

/** Stop ignoring updates for one extension (idempotent). */
export function clearIgnoredExtensionUpdate(
  ignored: IgnoredExtensionVersions,
  id: string,
): IgnoredExtensionVersions {
  const normalised = normaliseId(id);
  if (!normalised || !(normalised in ignored)) return { ...ignored };
  const next = { ...ignored };
  delete next[normalised];
  return next;
}

interface UpdateTarget {
  version: string;
  parsed: ParsedVersion;
  prerelease: boolean;
}

/** Channel selection: pre-release only when opted in, newest wins. */
function selectTarget(candidate: ExtensionUpdateCandidate): UpdateTarget | undefined {
  const stable =
    candidate.latestStableVersion === undefined
      ? undefined
      : parseVersion(candidate.latestStableVersion);
  let target: UpdateTarget | undefined =
    stable && candidate.latestStableVersion !== undefined
      ? { version: candidate.latestStableVersion, parsed: stable, prerelease: false }
      : undefined;
  const prerelease =
    candidate.latestPrereleaseVersion === undefined
      ? undefined
      : parseVersion(candidate.latestPrereleaseVersion);
  if (candidate.prereleaseOptIn && prerelease && candidate.latestPrereleaseVersion !== undefined) {
    if (!target || compareParsed(prerelease, target.parsed) > 0) {
      target = { version: candidate.latestPrereleaseVersion, parsed: prerelease, prerelease: true };
    }
  }
  return target;
}

function malformedVersion(candidate: ExtensionUpdateCandidate): string | undefined {
  const versions = [
    candidate.installedVersion,
    candidate.latestStableVersion,
    candidate.latestPrereleaseVersion,
  ];
  return versions.find((version) => version !== undefined && !parseVersion(version));
}

function classifyCandidate(
  candidate: ExtensionUpdateCandidate,
  id: string,
  autoUpdate: ExtensionsAutoUpdate,
  ignored: IgnoredExtensionVersions,
  issues: ExtensionUpdateIssue[],
): ExtensionUpdateEntry {
  const entry = (
    decision: ExtensionUpdateDecision,
    reason: string,
    target?: UpdateTarget,
  ): ExtensionUpdateEntry => ({
    id,
    installedVersion: candidate.installedVersion,
    targetVersion: target?.version,
    targetPrerelease: target?.prerelease ?? false,
    decision,
    reason,
  });
  const malformed = malformedVersion(candidate);
  if (malformed !== undefined) {
    issues.push({
      code: 'invalid-version',
      message: `"${id}" has a malformed version: ${JSON.stringify(malformed)}`,
      entry: malformed,
    });
    return entry('blocked', 'invalid-version');
  }
  if (candidate.builtin) return entry('builtin', 'updates-with-product');
  const installed = parseVersion(candidate.installedVersion) as ParsedVersion;
  const target = selectTarget(candidate);
  if (!target) return entry('up-to-date', 'no-latest-known');
  if (compareParsed(target.parsed, installed) <= 0) {
    return entry('up-to-date', 'installed-newer-or-equal');
  }
  const ignoredVersion = ignored[id];
  const ignoredParsed = ignoredVersion === undefined ? undefined : parseVersion(ignoredVersion);
  if (ignoredParsed && compareParsed(target.parsed, ignoredParsed) <= 0) {
    return entry('ignored', 'ignored-version', target);
  }
  const automatic =
    autoUpdate === 'true' ||
    (autoUpdate === 'onlyEnabledExtensions' && candidate.enabled !== false);
  if (automatic) return entry('auto-update', 'auto-update-enabled', target);
  return entry(
    'manual-update',
    autoUpdate === 'false' ? 'auto-update-off' : 'disabled-extension',
    target,
  );
}

/**
 * Plan extension updates under an `extensions.autoUpdate` value
 * (raw setting value; junk resolves through the canonical settings
 * resolver) and the ignored-version state.
 */
export function planExtensionUpdates(
  candidates: readonly ExtensionUpdateCandidate[],
  options: {
    autoUpdate?: unknown;
    ignoredVersions?: IgnoredExtensionVersions | undefined;
  } = {},
): ExtensionUpdatePlan {
  const autoUpdate = resolveExtensionsAutoUpdate(options.autoUpdate);
  const ignored = options.ignoredVersions ?? {};
  const issues: ExtensionUpdateIssue[] = [];
  const entries: ExtensionUpdateEntry[] = [];
  const seen = new Set<string>();

  for (const candidate of candidates) {
    const id = normaliseId(candidate.id);
    if (!id || seen.has(id)) {
      const code = id ? 'duplicate-id' : 'invalid-id';
      issues.push({
        code,
        message: id
          ? `"${id}" is listed more than once`
          : `"${candidate.id}" is not a publisher.name id`,
        entry: id ?? String(candidate.id),
      });
      entries.push({
        id: id ?? String(candidate.id),
        installedVersion: candidate.installedVersion,
        targetPrerelease: false,
        decision: 'blocked',
        reason: code,
      });
      continue;
    }
    seen.add(id);
    entries.push(classifyCandidate(candidate, id, autoUpdate, ignored, issues));
  }

  const idsFor = (decisions: ExtensionUpdateDecision[]): string[] =>
    entries
      .filter((entry) => decisions.includes(entry.decision))
      .map((entry) => entry.id)
      .sort();
  const updateAllIds = idsFor(['auto-update', 'manual-update']);
  return {
    autoUpdate,
    entries,
    autoUpdateIds: idsFor(['auto-update']),
    updateAllIds,
    ignoredIds: idsFor(['ignored']),
    badgeCount: updateAllIds.length,
    issues,
  };
}
