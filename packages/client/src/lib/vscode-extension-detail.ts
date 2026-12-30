/**
 * VS Code extensions parity (§14, PLAN row 49): the pure engine
 * behind the extension detail page — header, DETAILS / FEATURE
 * CONTRIBUTIONS / CHANGELOG / DEPENDENCIES tabs, contribution-point
 * summary, dependency and extension-pack status, the settings link
 * (`@ext:publisher.name`), which header actions are offered
 * (install, disable/enable, uninstall, switch version), and the
 * version picker list.
 *
 * Pure and shared client/server. There is no extension host and no
 * marketplace client yet: nothing here fetches a readme, downloads
 * or installs — it turns one extension's manifest/detail payload
 * plus installed state into the canonical detail-page model so the
 * view, CLI and MCP surfaces agree. Applying install/uninstall/
 * enable/disable stays with the lifecycle engine; this module only
 * derives which actions the page offers and why not.
 *
 * Fail-closed with named issues: a malformed id, a duplicate or
 * self dependency, an unknown contribution point, a malformed or
 * duplicate picker version, or an out-of-range rating is reported
 * by name and that entry is dropped, never silently guessed at.
 * Extension ids are case-insensitive (`publisher.name`) and
 * normalise to lowercase.
 */
import { omitUndefined } from './omit-undefined';

import { omitUndefined } from './omit-undefined';

export type ExtensionDetailTab = 'details' | 'contributions' | 'changelog' | 'dependencies';

export type ExtensionDetailActionKind =
  'install' | 'uninstall' | 'enable' | 'disable' | 'switch-version';

export interface ExtensionDetailVersion {
  version: string;
  prerelease?: boolean | undefined;
  publishedAt?: string | undefined;
}

export interface ExtensionDetailInput {
  id: string;
  displayName?: string | undefined;
  description?: string | undefined;
  /** Latest/manifest version shown in the header. */
  version?: string | undefined;
  categories?: readonly string[] | undefined;
  keywords?: readonly string[] | undefined;
  license?: string | undefined;
  repository?: string | undefined;
  homepage?: string | undefined;
  readme?: string | undefined;
  changelog?: string | undefined;
  extensionDependencies?: readonly string[] | undefined;
  extensionPack?: readonly string[] | undefined;
  /** Contribution point → contributed ids (commands, views, …). */
  contributes?: Readonly<Record<string, readonly string[]>> | undefined;
  /** Setting keys contributed under `contributes.configuration`. */
  configurationKeys?: readonly string[] | undefined;
  /** Versions the picker can offer (marketplace history). */
  versions?: readonly ExtensionDetailVersion[] | undefined;
  rating?: number | undefined;
  installCount?: number | undefined;
  /** Installed state; absent means not installed. */
  installed?:
    | {
        version?: string | undefined;
        enabled?: boolean | undefined;
        builtin?: boolean | undefined;
      }
    | undefined;
  /** Ids installed alongside, for dependency status. */
  installedIds?: readonly string[] | undefined;
}

export interface ExtensionDetailIssue {
  code:
    | 'invalid-id'
    | 'invalid-dependency-id'
    | 'duplicate-dependency'
    | 'self-dependency'
    | 'unknown-contribution-point'
    | 'duplicate-contribution'
    | 'invalid-version'
    | 'duplicate-version'
    | 'invalid-rating'
    | 'invalid-install-count'
    | 'invalid-link';
  message: string;
  entry?: string | undefined;
}

export interface ExtensionContributionSummary {
  point: string;
  count: number;
  ids: string[];
}

export interface ExtensionDependencyStatus {
  id: string;
  kind: 'dependency' | 'pack';
  /** `unknown` when no installed set was supplied. */
  status: 'installed' | 'missing' | 'unknown';
}

export interface ExtensionDetailAction {
  kind: ExtensionDetailActionKind;
  available: boolean;
  /** Why the action is not offered; absent when available. */
  reason?: string | undefined;
}

export interface ExtensionVersionOption {
  version: string;
  prerelease: boolean;
  publishedAt?: string | undefined;
  /** This is the installed version. */
  current: boolean;
  /** Highest version in the picker. */
  latest: boolean;
  /** Offered in "Install Another Version…" (not the current one). */
  selectable: boolean;
}

export interface ExtensionDetailPage {
  /** Normalised id; `undefined` when the input id is malformed. */
  id?: string | undefined;
  publisher?: string | undefined;
  name?: string | undefined;
  displayName: string;
  description?: string | undefined;
  version?: string | undefined;
  versionLabel?: string | undefined;
  categories: string[];
  keywords: string[];
  license?: string | undefined;
  links: { label: 'Repository' | 'Homepage'; url: string }[];
  rating?: number | undefined;
  installCount?: number | undefined;
  tabs: ExtensionDetailTab[];
  defaultTab: ExtensionDetailTab;
  hasReadme: boolean;
  hasChangelog: boolean;
  contributions: ExtensionContributionSummary[];
  contributionTotal: number;
  dependencies: ExtensionDependencyStatus[];
  settings: { hasSettings: boolean; query?: string | undefined; keys: string[] };
  actions: ExtensionDetailAction[];
  versionOptions: ExtensionVersionOption[];
  issues: ExtensionDetailIssue[];
}

/** Contribution points VS Code recognises in `contributes`. */
const KNOWN_CONTRIBUTION_POINTS: readonly string[] = [
  'authentication',
  'breakpoints',
  'commands',
  'configuration',
  'configurationDefaults',
  'customEditors',
  'debuggers',
  'grammars',
  'iconThemes',
  'icons',
  'jsonValidation',
  'keybindings',
  'languages',
  'menus',
  'notebookRenderer',
  'notebooks',
  'problemMatchers',
  'productIconThemes',
  'semanticTokenModifiers',
  'semanticTokenScopes',
  'semanticTokenTypes',
  'snippets',
  'submenus',
  'taskDefinitions',
  'terminal',
  'themes',
  'views',
  'viewsContainers',
  'viewsWelcome',
  'walkthroughs',
  'webviewEditors',
];

// Publisher and name: alphanumeric segments joined by single dashes,
// as the marketplace requires (no leading/trailing/double dashes).
const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Normalise `publisher.name` to lowercase; `undefined` when malformed. */
export function normaliseDetailExtensionId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const parts = raw.trim().toLowerCase().split('.');
  if (parts.length !== 2) return undefined;
  const [publisher, name] = parts;
  if (!publisher || !name || !SEGMENT.test(publisher) || !SEGMENT.test(name)) return undefined;
  return `${publisher}.${name}`;
}

interface ParsedVersion {
  core: [number, number, number];
  prerelease: string[];
}

/** Parse `major.minor.patch[-prerelease][+build]`; undefined when malformed. */
export function parseDetailVersion(raw: unknown): ParsedVersion | undefined {
  if (typeof raw !== 'string') return undefined;
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim());
  if (!match) return undefined;
  const prerelease = match[4] ? match[4].split('.') : [];
  if (prerelease.some((part) => part.length === 0)) return undefined;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease,
  };
}

function comparePrereleasePart(left: string, right: string): number {
  const leftNumeric = /^\d+$/.test(left);
  const rightNumeric = /^\d+$/.test(right);
  if (leftNumeric && rightNumeric) return Number(left) - Number(right);
  if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function comparePrerelease(a: string[], b: string[]): number {
  // A release outranks every prerelease of the same core version.
  if (a.length === 0 && b.length > 0) return 1;
  if (a.length > 0 && b.length === 0) return -1;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    const diff = comparePrereleasePart(left, right);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Semver precedence: negative when `a` sorts before `b`. */
export function compareDetailVersions(a: string, b: string): number {
  const pa = parseDetailVersion(a);
  const pb = parseDetailVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa.core[i] ?? 0) - (pb.core[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return comparePrerelease(pa.prerelease, pb.prerelease);
}

function dedupePreservingOrder(values: readonly string[] | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values ?? []) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    result.push(trimmed);
  }
  return result;
}

function summariseContributions(
  contributes: ExtensionDetailInput['contributes'],
  issues: ExtensionDetailIssue[],
): ExtensionContributionSummary[] {
  const summaries: ExtensionContributionSummary[] = [];
  for (const point of Object.keys(contributes ?? {}).sort()) {
    if (!KNOWN_CONTRIBUTION_POINTS.includes(point)) {
      issues.push({
        code: 'unknown-contribution-point',
        message: `Unknown contribution point "${point}" is not shown on the detail page.`,
        entry: point,
      });
      continue;
    }
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const raw of contributes?.[point] ?? []) {
      const id = raw.trim();
      if (!id) continue;
      if (seen.has(id)) {
        issues.push({
          code: 'duplicate-contribution',
          message: `Duplicate ${point} contribution "${id}" is listed once.`,
          entry: id,
        });
        continue;
      }
      seen.add(id);
      ids.push(id);
    }
    if (ids.length > 0) summaries.push({ point, count: ids.length, ids: ids.sort() });
  }
  return summaries;
}

function resolveDependencies(
  input: ExtensionDetailInput,
  selfId: string | undefined,
  issues: ExtensionDetailIssue[],
): ExtensionDependencyStatus[] {
  const installedIds =
    input.installedIds === undefined
      ? undefined
      : new Set(
          input.installedIds
            .map((raw) => normaliseDetailExtensionId(raw))
            .filter((id): id is string => id !== undefined),
        );
  const result: ExtensionDependencyStatus[] = [];
  const seen = new Set<string>();
  const groups: { kind: 'dependency' | 'pack'; ids: readonly string[] | undefined }[] = [
    { kind: 'dependency', ids: input.extensionDependencies },
    { kind: 'pack', ids: input.extensionPack },
  ];
  for (const group of groups) {
    for (const raw of group.ids ?? []) {
      const id = normaliseDetailExtensionId(raw);
      if (!id) {
        issues.push({
          code: 'invalid-dependency-id',
          message: `Malformed ${group.kind} id "${raw}" is not shown.`,
          entry: raw,
        });
        continue;
      }
      if (id === selfId) {
        issues.push({
          code: 'self-dependency',
          message: `Extension "${id}" cannot depend on itself.`,
          entry: id,
        });
        continue;
      }
      if (seen.has(id)) {
        issues.push({
          code: 'duplicate-dependency',
          message: `Dependency "${id}" is listed once.`,
          entry: id,
        });
        continue;
      }
      seen.add(id);
      result.push({
        id,
        kind: group.kind,
        status:
          installedIds === undefined ? 'unknown' : installedIds.has(id) ? 'installed' : 'missing',
      });
    }
  }
  return result;
}

function buildVersionOptions(
  input: ExtensionDetailInput,
  issues: ExtensionDetailIssue[],
): ExtensionVersionOption[] {
  const currentVersion = input.installed?.version?.trim();
  const seen = new Set<string>();
  const options: ExtensionVersionOption[] = [];
  for (const entry of input.versions ?? []) {
    const version = entry.version.trim();
    const parsed = parseDetailVersion(version);
    if (!parsed) {
      issues.push({
        code: 'invalid-version',
        message: `Malformed version "${entry.version}" is not offered in the picker.`,
        entry: entry.version,
      });
      continue;
    }
    if (seen.has(version)) {
      issues.push({
        code: 'duplicate-version',
        message: `Version "${version}" is offered once in the picker.`,
        entry: version,
      });
      continue;
    }
    seen.add(version);
    options.push({
      version,
      prerelease: entry.prerelease ?? parsed.prerelease.length > 0,
      ...(entry.publishedAt ? { publishedAt: entry.publishedAt } : {}),
      current: version === currentVersion,
      latest: false,
      selectable: version !== currentVersion,
    });
  }
  options.sort((a, b) => compareDetailVersions(b.version, a.version));
  const first = options[0];
  if (first) first.latest = true;
  return options;
}

function deriveActions(
  input: ExtensionDetailInput,
  versionOptions: ExtensionVersionOption[],
): ExtensionDetailAction[] {
  const installed = input.installed !== undefined;
  const builtin = input.installed?.builtin === true;
  const enabled = input.installed?.enabled !== false;
  const otherVersions = versionOptions.some((option) => option.selectable);
  return [
    installed
      ? { kind: 'install', available: false, reason: 'Already installed.' }
      : { kind: 'install', available: true },
    !installed
      ? { kind: 'uninstall', available: false, reason: 'Not installed.' }
      : builtin
        ? {
            kind: 'uninstall',
            available: false,
            reason: 'Built-in extensions cannot be uninstalled.',
          }
        : { kind: 'uninstall', available: true },
    !installed
      ? { kind: 'enable', available: false, reason: 'Not installed.' }
      : enabled
        ? { kind: 'enable', available: false, reason: 'Already enabled.' }
        : { kind: 'enable', available: true },
    !installed
      ? { kind: 'disable', available: false, reason: 'Not installed.' }
      : !enabled
        ? { kind: 'disable', available: false, reason: 'Already disabled.' }
        : { kind: 'disable', available: true },
    !installed
      ? { kind: 'switch-version', available: false, reason: 'Not installed.' }
      : builtin
        ? {
            kind: 'switch-version',
            available: false,
            reason: 'Built-in extensions update with the product.',
          }
        : otherVersions
          ? { kind: 'switch-version', available: true }
          : { kind: 'switch-version', available: false, reason: 'No other versions available.' },
  ];
}

function validateHeaderStats(
  input: ExtensionDetailInput,
  issues: ExtensionDetailIssue[],
): { links: ExtensionDetailPage['links']; rating?: number; installCount?: number } {
  const links: ExtensionDetailPage['links'] = [];
  const linkInputs: { label: 'Repository' | 'Homepage'; url: string | undefined }[] = [
    { label: 'Repository', url: input.repository },
    { label: 'Homepage', url: input.homepage },
  ];
  for (const link of linkInputs) {
    if (!link.url) continue;
    if (/^https?:\/\/\S+$/.test(link.url.trim())) {
      links.push({ label: link.label, url: link.url.trim() });
    } else {
      issues.push({
        code: 'invalid-link',
        message: `${link.label} link "${link.url}" is not an http(s) URL and is not shown.`,
        entry: link.url,
      });
    }
  }

  let rating: number | undefined;
  if (input.rating !== undefined) {
    if (Number.isFinite(input.rating) && input.rating >= 0 && input.rating <= 5) {
      rating = input.rating;
    } else {
      issues.push({
        code: 'invalid-rating',
        message: `Rating ${input.rating} is outside 0–5 and is not shown.`,
        entry: String(input.rating),
      });
    }
  }
  let installCount: number | undefined;
  if (input.installCount !== undefined) {
    if (Number.isInteger(input.installCount) && input.installCount >= 0) {
      installCount = input.installCount;
    } else {
      issues.push({
        code: 'invalid-install-count',
        message: `Install count ${input.installCount} is not a non-negative integer and is not shown.`,
        entry: String(input.installCount),
      });
    }
  }

  return omitUndefined({ links, rating, installCount });
}

/** Build the canonical detail-page model for one extension. */
export function buildExtensionDetailPage(input: ExtensionDetailInput): ExtensionDetailPage {
  const issues: ExtensionDetailIssue[] = [];
  const id = normaliseDetailExtensionId(input.id);
  if (!id) {
    issues.push({
      code: 'invalid-id',
      message: `Malformed extension id "${input.id}"; expected publisher.name.`,
      entry: input.id,
    });
  }
  const [publisher, name] = id ? id.split('.') : [undefined, undefined];

  const { links, rating, installCount } = validateHeaderStats(input, issues);

  const contributions = summariseContributions(input.contributes, issues);
  const dependencies = resolveDependencies(input, id, issues);
  const versionOptions = buildVersionOptions(input, issues);
  const configurationKeys = [...new Set((input.configurationKeys ?? []).map((key) => key.trim()))]
    .filter((key) => key.length > 0)
    .sort();
  const hasSettings =
    configurationKeys.length > 0 || contributions.some((entry) => entry.point === 'configuration');

  const hasReadme = (input.readme?.trim().length ?? 0) > 0;
  const hasChangelog = (input.changelog?.trim().length ?? 0) > 0;
  const tabs: ExtensionDetailTab[] = ['details'];
  if (contributions.length > 0) tabs.push('contributions');
  if (hasChangelog) tabs.push('changelog');
  if (dependencies.length > 0) tabs.push('dependencies');

  const headerVersion = input.installed?.version?.trim() || input.version?.trim() || undefined;

  return {
    ...(id ? { id, publisher, name } : {}),
    displayName: input.displayName?.trim() || name || input.id.trim(),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(headerVersion ? { version: headerVersion, versionLabel: `v${headerVersion}` } : {}),
    categories: dedupePreservingOrder(input.categories),
    keywords: dedupePreservingOrder(input.keywords),
    ...(input.license?.trim() ? { license: input.license.trim() } : {}),
    links,
    ...(rating !== undefined ? { rating } : {}),
    ...(installCount !== undefined ? { installCount } : {}),
    tabs,
    defaultTab: 'details',
    hasReadme,
    hasChangelog,
    contributions,
    contributionTotal: contributions.reduce((sum, entry) => sum + entry.count, 0),
    dependencies,
    settings: {
      hasSettings,
      ...(hasSettings && id ? { query: `@ext:${id}` } : {}),
      keys: configurationKeys,
    },
    actions: deriveActions(input, versionOptions),
    versionOptions,
    issues,
  };
}
