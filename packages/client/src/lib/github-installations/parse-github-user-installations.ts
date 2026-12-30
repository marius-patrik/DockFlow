/**
 * Pure, fail-closed parser for `GET /user/installations`
 * (.agents/notes/requirements/github.md §1, account/session surface).
 *
 * The endpoint lists the GitHub Apps installed for the authenticated
 * user, with the account each installation targets, whether it covers
 * all or only selected repositories, its permissions/events, and
 * whether it is suspended. That is access-granting state, so the
 * whole page is refused (null) on any malformed entry instead of
 * returning a partial list that understates what is installed.
 * Unknown extra fields are dropped; nothing is invented.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type GithubInstallationTargetType = 'User' | 'Organization';
export type GithubInstallationRepositorySelection = 'all' | 'selected';
export type GithubInstallationPermissionLevel = 'read' | 'write' | 'admin';

export interface GithubUserInstallation {
  id: number;
  appId: number;
  appSlug: string;
  accountLogin: string;
  targetType: GithubInstallationTargetType;
  repositorySelection: GithubInstallationRepositorySelection;
  /** Sorted by permission name for a stable display order. */
  permissions: Array<{ name: string; level: GithubInstallationPermissionLevel }>;
  events: string[];
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
  suspendedAt: string | null;
}

export interface GithubUserInstallationsPage {
  totalCount: number;
  installations: GithubUserInstallation[];
  /** True when totalCount says another page exists beyond this one. */
  hasMore: boolean;
}

/** GitHub caps `per_page` at 100, so a larger page is not from the API. */
const MAX_INSTALLATIONS_PER_PAGE = 100;
const LOGIN_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/;
const NAME_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function parsePermissions(value: unknown): GithubUserInstallation['permissions'] | null {
  if (!isRecord(value)) return null;
  const permissions: GithubUserInstallation['permissions'] = [];
  for (const [name, level] of Object.entries(value)) {
    if (!NAME_PATTERN.test(name)) return null;
    if (level !== 'read' && level !== 'write' && level !== 'admin') return null;
    permissions.push({ name, level });
  }
  permissions.sort((a, b) => a.name.localeCompare(b.name));
  return permissions;
}

function parseEvents(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const events: string[] = [];
  for (const event of value) {
    if (typeof event !== 'string' || !NAME_PATTERN.test(event)) return null;
    if (events.includes(event)) return null;
    events.push(event);
  }
  return events;
}

function parseInstallation(value: unknown): GithubUserInstallation | null {
  if (!isRecord(value)) return null;
  const {
    id,
    app_id: appId,
    app_slug: appSlug,
    account,
    target_type: targetType,
    repository_selection: repositorySelection,
    permissions: rawPermissions,
    events: rawEvents,
    html_url: htmlUrl,
    created_at: createdAt,
    updated_at: updatedAt,
    suspended_at: suspendedAt,
  } = value;
  if (!isPositiveId(id) || !isPositiveId(appId)) return null;
  if (typeof appSlug !== 'string' || !SLUG_PATTERN.test(appSlug)) return null;
  if (!isRecord(account)) return null;
  const accountLogin = account.login;
  if (typeof accountLogin !== 'string' || !LOGIN_PATTERN.test(accountLogin)) return null;
  if (targetType !== 'User' && targetType !== 'Organization') return null;
  // The account object carries its own type; a mismatch means the
  // payload is not describing one coherent installation.
  if (account.type !== targetType) return null;
  if (repositorySelection !== 'all' && repositorySelection !== 'selected') return null;
  const permissions = parsePermissions(rawPermissions);
  if (permissions === null) return null;
  const events = parseEvents(rawEvents);
  if (events === null) return null;
  if (typeof htmlUrl !== 'string') return null;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(htmlUrl);
  } catch (error) {
    ignoreCaughtError(
      'parse github installation url',
      error,
      'an unparseable html_url refuses the whole page',
    );
    return null;
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) return null;
  if (!isTimestamp(createdAt) || !isTimestamp(updatedAt)) return null;
  if (Date.parse(updatedAt) < Date.parse(createdAt)) return null;
  if (suspendedAt !== null && suspendedAt !== undefined && !isTimestamp(suspendedAt)) {
    return null;
  }
  return {
    id,
    appId,
    appSlug,
    accountLogin,
    targetType,
    repositorySelection,
    permissions,
    events,
    htmlUrl,
    createdAt,
    updatedAt,
    suspendedAt: suspendedAt ?? null,
  };
}

/**
 * Parse one `GET /user/installations` response body. Returns null —
 * never a partial page — when the envelope or any installation is
 * malformed, duplicated, or inconsistent with `total_count`.
 */
export function parseGithubUserInstallations(raw: unknown): GithubUserInstallationsPage | null {
  if (!isRecord(raw)) return null;
  const { total_count: totalCount, installations: rawInstallations } = raw;
  if (
    typeof totalCount !== 'number' ||
    !Number.isSafeInteger(totalCount) ||
    totalCount < 0 ||
    !Array.isArray(rawInstallations) ||
    rawInstallations.length > MAX_INSTALLATIONS_PER_PAGE ||
    totalCount < rawInstallations.length
  ) {
    return null;
  }
  const installations: GithubUserInstallation[] = [];
  const seenIds = new Set<number>();
  for (const entry of rawInstallations) {
    const installation = parseInstallation(entry);
    if (installation === null || seenIds.has(installation.id)) return null;
    seenIds.add(installation.id);
    installations.push(installation);
  }
  return {
    totalCount,
    installations,
    hasMore: totalCount > installations.length,
  };
}
