/**
 * VS Code marketplace trust, contract half (parity §14, PLAN row 49):
 * the pure rules behind publisher verification, pre-release versions
 * and rating/downloads display — normalising a marketplace listing
 * payload, assessing publisher trust (verified badge, domain
 * verification, blocked publishers, typosquat lookalikes of known
 * publishers), selecting the install/update version for the stable
 * vs pre-release channel, planning channel switches, and building
 * the display row (badges, stars, compact counts) a marketplace
 * surface renders. Pure, shared client/server; fetching the
 * marketplace and rendering the Extensions view remain.
 *
 * Fail-closed with named issues: a malformed listing, version,
 * rating or download count is reported by name and excluded, never
 * silently accepted, coerced, or dropped. A stable-channel user is
 * never offered a pre-release as an update.
 */

export type ExtensionChannel = 'stable' | 'prerelease';

export type PublisherTrustLevel = 'verified' | 'unverified' | 'blocked';

export type InstallGate = 'allow' | 'confirm' | 'refuse';

export interface MarketplaceTrustIssue {
  code:
    | 'invalid-listing'
    | 'invalid-extension-id'
    | 'invalid-publisher'
    | 'publisher-id-mismatch'
    | 'verified-without-domain'
    | 'domain-verified-not-verified'
    | 'invalid-version'
    | 'duplicate-version'
    | 'prerelease-flag-mismatch'
    | 'no-valid-versions'
    | 'invalid-rating'
    | 'invalid-downloads'
    | 'invalid-date'
    | 'blocked-publisher'
    | 'publisher-lookalike'
    | 'unverified-publisher'
    | 'no-repository'
    | 'no-license'
    | 'low-rating'
    | 'verified-required'
    | 'no-stable-version'
    | 'no-prerelease-version'
    | 'already-on-channel';
  message: string;
  detail?: string | undefined;
}

export interface MarketplaceVersion {
  version: string;
  prerelease: boolean;
  publishedAt?: string | undefined;
  targetPlatform?: string | undefined;
}

export interface MarketplacePublisher {
  /** Publisher id; the prefix of every extension id it publishes. */
  name: string;
  displayName: string;
  verified: boolean;
  domain?: string | undefined;
  domainVerified: boolean;
}

export interface MarketplaceListing {
  id: string;
  displayName: string;
  publisher: MarketplacePublisher;
  versions: MarketplaceVersion[];
  ratingAverage: number | null;
  ratingCount: number;
  downloads: number | null;
  categories: string[];
  license?: string | undefined;
  repository?: string | undefined;
  lastUpdated?: string | undefined;
}

/** `publisher.name`, the id every extension is keyed by. */
const EXTENSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*\.[A-Za-z0-9][A-Za-z0-9_-]*$/;
const PUBLISHER_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
/** Semver core with optional pre-release and build metadata. */
const SEMVER =
  /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function issue(
  code: MarketplaceTrustIssue['code'],
  message: string,
  detail?: string,
): MarketplaceTrustIssue {
  return detail === undefined ? { code, message } : { code, message, detail };
}

/** Parsed semver parts, or null when the version string is not semver. */
export function parseExtensionVersion(
  version: string,
): { core: [number, number, number]; prerelease: string[] } | null {
  const match = SEMVER.exec(version.trim());
  if (!match) return null;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

/**
 * Semver ordering: core first, a release outranks its pre-releases,
 * pre-release identifiers compare numerically when numeric, numeric
 * identifiers rank below alphanumeric ones, and a shorter identifier
 * list ranks below a longer one it prefixes. Null when either side
 * is not semver — never a guessed order.
 */
export function compareExtensionVersions(a: string, b: string): number | null {
  const left = parseExtensionVersion(a);
  const right = parseExtensionVersion(b);
  if (!left || !right) return null;
  for (let i = 0; i < 3; i++) {
    const diff = (left.core[i] ?? 0) - (right.core[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  if (left.prerelease.length === 0 && right.prerelease.length === 0) return 0;
  if (left.prerelease.length === 0) return 1;
  if (right.prerelease.length === 0) return -1;
  return comparePrereleaseIdentifiers(left.prerelease, right.prerelease);
}

function comparePrereleaseIdentifiers(left: string[], right: string[]): number {
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const l = left[i];
    const r = right[i];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (l === r) continue;
    const lNumeric = /^\d+$/.test(l);
    const rNumeric = /^\d+$/.test(r);
    if (lNumeric && rNumeric) return Number(l) < Number(r) ? -1 : 1;
    if (lNumeric) return -1;
    if (rNumeric) return 1;
    return l < r ? -1 : 1;
  }
  return 0;
}

function parseVersions(raw: unknown, issues: MarketplaceTrustIssue[]): MarketplaceVersion[] {
  if (!Array.isArray(raw)) return [];
  const versions: MarketplaceVersion[] = [];
  const seen = new Map<string, boolean>();
  for (const entry of raw) {
    if (!isRecord(entry) || !asString(entry.version)) {
      issues.push(issue('invalid-version', 'Version entry has no version string'));
      continue;
    }
    const version = (entry.version as string).trim();
    const parsed = parseExtensionVersion(version);
    if (!parsed) {
      issues.push(issue('invalid-version', `Version ${version} is not semver`, version));
      continue;
    }
    const prerelease = entry.prerelease === true;
    const previous = seen.get(version);
    if (previous !== undefined) {
      issues.push(
        issue(
          'duplicate-version',
          previous === prerelease
            ? `Version ${version} is listed twice`
            : `Version ${version} is listed as both stable and pre-release`,
          version,
        ),
      );
      continue;
    }
    seen.set(version, prerelease);
    if (prerelease !== parsed.prerelease.length > 0 && entry.prerelease !== undefined) {
      // The manifest flag is authoritative in VS Code (a pre-release
      // need not carry a semver suffix), but a suffix on a stable
      // flag — or its absence claimed as a suffix — is named.
      if (!prerelease && parsed.prerelease.length > 0) {
        issues.push(
          issue(
            'prerelease-flag-mismatch',
            `Version ${version} has a pre-release suffix but is not flagged pre-release`,
            version,
          ),
        );
      }
    }
    const publishedAt = asString(entry.publishedAt);
    if (publishedAt !== undefined && Number.isNaN(Date.parse(publishedAt))) {
      issues.push(issue('invalid-date', `Version ${version} has an invalid publish date`, version));
    }
    versions.push({
      version,
      prerelease,
      ...(publishedAt !== undefined && !Number.isNaN(Date.parse(publishedAt))
        ? { publishedAt }
        : {}),
      ...(asString(entry.targetPlatform) ? { targetPlatform: asString(entry.targetPlatform) } : {}),
    });
  }
  return versions.sort((a, b) => compareExtensionVersions(b.version, a.version) ?? 0);
}

function parsePublisher(
  raw: unknown,
  id: string,
  issues: MarketplaceTrustIssue[],
): MarketplacePublisher | null {
  const publisherRaw = isRecord(raw) ? raw : {};
  const name = asString(publisherRaw.name);
  if (!name || !PUBLISHER_NAME.test(name)) {
    issues.push(issue('invalid-publisher', `Listing ${id} has no valid publisher name`, id));
    return null;
  }
  const idPublisher = id.slice(0, id.indexOf('.'));
  if (idPublisher.toLowerCase() !== name.toLowerCase()) {
    issues.push(
      issue(
        'publisher-id-mismatch',
        `Publisher ${name} does not match the id prefix ${idPublisher}`,
        id,
      ),
    );
  }
  const verified = publisherRaw.verified === true;
  const domain = asString(publisherRaw.domain);
  const domainVerified = publisherRaw.domainVerified === true;
  if (verified && !domain) {
    issues.push(
      issue('verified-without-domain', `Publisher ${name} is verified with no domain`, id),
    );
  }
  if (domainVerified && !verified) {
    issues.push(
      issue(
        'domain-verified-not-verified',
        `Publisher ${name} has a verified domain but is not a verified publisher`,
        id,
      ),
    );
  }
  return {
    name,
    displayName: asString(publisherRaw.displayName) ?? name,
    verified,
    ...(domain ? { domain } : {}),
    domainVerified,
  };
}

function parseRatingAndDownloads(
  raw: Record<string, unknown>,
  id: string,
  issues: MarketplaceTrustIssue[],
): { ratingAverage: number | null; ratingCount: number; downloads: number | null } {
  let ratingAverage: number | null = null;
  let ratingCount = 0;
  if (raw.rating !== undefined) {
    const rating = isRecord(raw.rating) ? raw.rating : {};
    const { average, count } = rating;
    const valid =
      typeof average === 'number' &&
      Number.isFinite(average) &&
      average >= 0 &&
      average <= 5 &&
      typeof count === 'number' &&
      Number.isInteger(count) &&
      count >= 0;
    if (!valid) {
      issues.push(issue('invalid-rating', `Listing ${id} has an invalid rating`, id));
    } else if ((count as number) > 0) {
      ratingAverage = average as number;
      ratingCount = count as number;
    }
  }
  let downloads: number | null = null;
  if (raw.downloads !== undefined) {
    if (
      typeof raw.downloads !== 'number' ||
      !Number.isInteger(raw.downloads) ||
      raw.downloads < 0
    ) {
      issues.push(issue('invalid-downloads', `Listing ${id} has an invalid download count`, id));
    } else {
      downloads = raw.downloads;
    }
  }
  return { ratingAverage, ratingCount, downloads };
}

/**
 * Normalise one raw marketplace listing. Returns a null listing
 * (with named issues) when the id, publisher or version set is
 * unusable; a bad rating/downloads/date field is named and nulled
 * while the rest of the listing survives.
 */
export function parseMarketplaceListing(raw: unknown): {
  listing: MarketplaceListing | null;
  issues: MarketplaceTrustIssue[];
} {
  const issues: MarketplaceTrustIssue[] = [];
  if (!isRecord(raw)) {
    return { listing: null, issues: [issue('invalid-listing', 'Listing is not an object')] };
  }
  const id = asString(raw.id);
  if (!id || !EXTENSION_ID.test(id)) {
    issues.push(issue('invalid-extension-id', `Extension id ${String(raw.id)} is invalid`));
    return { listing: null, issues };
  }
  const publisher = parsePublisher(raw.publisher, id, issues);
  if (!publisher) return { listing: null, issues };
  const versions = parseVersions(raw.versions, issues);
  if (versions.length === 0) {
    issues.push(issue('no-valid-versions', `Listing ${id} has no valid versions`, id));
    return { listing: null, issues };
  }
  const { ratingAverage, ratingCount, downloads } = parseRatingAndDownloads(raw, id, issues);
  const lastUpdated = asString(raw.lastUpdated);
  if (lastUpdated !== undefined && Number.isNaN(Date.parse(lastUpdated))) {
    issues.push(issue('invalid-date', `Listing ${id} has an invalid last-updated date`, id));
  }
  return {
    listing: {
      id,
      displayName: asString(raw.displayName) ?? id.slice(id.indexOf('.') + 1),
      publisher,
      versions,
      ratingAverage,
      ratingCount,
      downloads,
      categories: Array.isArray(raw.categories)
        ? raw.categories.filter((c): c is string => typeof c === 'string' && c.trim() !== '')
        : [],
      ...(asString(raw.license) ? { license: asString(raw.license) } : {}),
      ...(asString(raw.repository) ? { repository: asString(raw.repository) } : {}),
      ...(lastUpdated !== undefined && !Number.isNaN(Date.parse(lastUpdated))
        ? { lastUpdated }
        : {}),
    },
    issues,
  };
}

/** Compact count as the marketplace shows it: 999, 1.2K, 3.4M, 1B. */
export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  const units: Array<[number, string]> = [
    [1_000_000_000, 'B'],
    [1_000_000, 'M'],
    [1_000, 'K'],
  ];
  for (const [size, suffix] of units) {
    if (count >= size) {
      const value = count / size;
      const text = value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '');
      return `${text}${suffix}`;
    }
  }
  return String(Math.floor(count));
}

/** Star row for a rating average: five slots, nearest half star. */
export function ratingStars(average: number | null): Array<'full' | 'half' | 'empty'> {
  if (average === null || !Number.isFinite(average)) {
    return ['empty', 'empty', 'empty', 'empty', 'empty'];
  }
  const rounded = Math.round(Math.min(5, Math.max(0, average)) * 2) / 2;
  return Array.from({ length: 5 }, (_, i) => {
    if (rounded >= i + 1) return 'full' as const;
    if (rounded >= i + 0.5) return 'half' as const;
    return 'empty' as const;
  });
}

function normalisePublisher(name: string): string {
  return name.toLowerCase().replace(/[-_]/g, '');
}

/** Confusable folding: 0→o, 1→l, i→l, rn→m, vv→w. */
function foldConfusables(name: string): string {
  return normalisePublisher(name)
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/i/g, 'l');
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let previous = rows[0] ?? 0;
    rows[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const current = rows[i] ?? 0;
      rows[i] = Math.min(
        current + 1,
        (rows[i - 1] ?? 0) + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return rows[a.length] ?? 0;
}

export interface PublisherTrustOptions {
  /** Publisher names the user already trusts/installs from. */
  knownPublishers?: string[] | undefined;
  /** Publishers refused outright (admin/policy blocklist). */
  blockedPublishers?: string[] | undefined;
  /** Policy: unverified publishers may not install at all. */
  requireVerifiedPublisher?: boolean | undefined;
}

export interface PublisherTrust {
  level: PublisherTrustLevel;
  /** Badge labels the surface renders, e.g. `Verified Publisher`. */
  badges: string[];
  warnings: MarketplaceTrustIssue[];
  installGate: InstallGate;
  /** Known publisher this one looks like, when flagged. */
  lookalikeOf?: string | undefined;
}

/**
 * Assess one listing's publisher: verified badge only when the
 * marketplace says verified (a verified domain alone does not earn
 * it), blocked publishers refuse, a lookalike of a known publisher
 * (edit distance ≤ 2 or confusable-equal, but not the publisher
 * itself) forces confirmation, and missing repository/license or a
 * poor rating over many ratings warn by name.
 */
export function assessPublisherTrust(
  listing: MarketplaceListing,
  options: PublisherTrustOptions = {},
): PublisherTrust {
  const warnings: MarketplaceTrustIssue[] = [];
  const publisher = listing.publisher;
  const blocked = (options.blockedPublishers ?? []).some(
    (name) => name.toLowerCase() === publisher.name.toLowerCase(),
  );
  const known = options.knownPublishers ?? [];
  const isKnown = known.some((name) => name.toLowerCase() === publisher.name.toLowerCase());
  let lookalikeOf: string | undefined;
  if (!isKnown) {
    for (const name of known) {
      const distance = editDistance(normalisePublisher(publisher.name), normalisePublisher(name));
      const confusable =
        foldConfusables(publisher.name) === foldConfusables(name) &&
        normalisePublisher(publisher.name) !== normalisePublisher(name);
      if (confusable || (distance > 0 && distance <= 2)) {
        lookalikeOf = name;
        break;
      }
    }
  }
  if (blocked) {
    warnings.push(
      issue('blocked-publisher', `Publisher ${publisher.name} is blocked by policy`, listing.id),
    );
  }
  if (lookalikeOf) {
    warnings.push(
      issue(
        'publisher-lookalike',
        `Publisher ${publisher.name} looks like known publisher ${lookalikeOf}`,
        listing.id,
      ),
    );
  }
  if (!publisher.verified) {
    warnings.push(
      issue('unverified-publisher', `Publisher ${publisher.name} is not verified`, listing.id),
    );
  }
  if (!listing.repository) {
    warnings.push(issue('no-repository', `Listing ${listing.id} links no repository`, listing.id));
  }
  if (!listing.license) {
    warnings.push(issue('no-license', `Listing ${listing.id} declares no license`, listing.id));
  }
  if (listing.ratingAverage !== null && listing.ratingAverage < 2.5 && listing.ratingCount >= 20) {
    warnings.push(
      issue(
        'low-rating',
        `Listing ${listing.id} averages ${listing.ratingAverage} over ${listing.ratingCount} ratings`,
        listing.id,
      ),
    );
  }
  let installGate: InstallGate = 'allow';
  if (blocked) {
    installGate = 'refuse';
  } else if (options.requireVerifiedPublisher && !publisher.verified) {
    warnings.push(
      issue(
        'verified-required',
        `Policy requires a verified publisher; ${publisher.name} is not verified`,
        listing.id,
      ),
    );
    installGate = 'refuse';
  } else if (lookalikeOf) {
    installGate = 'confirm';
  }
  return {
    level: blocked ? 'blocked' : publisher.verified ? 'verified' : 'unverified',
    badges: publisher.verified ? ['Verified Publisher'] : [],
    warnings,
    installGate,
    ...(lookalikeOf ? { lookalikeOf } : {}),
  };
}

export interface VersionSelection {
  channel: ExtensionChannel;
  /** Version to install/update to on this channel, null when none. */
  selected: MarketplaceVersion | null;
  latestStable: MarketplaceVersion | null;
  latestPrerelease: MarketplaceVersion | null;
  /** A newer pre-release exists than the stable selection. */
  newerPrereleaseAvailable: boolean;
  issues: MarketplaceTrustIssue[];
}

/**
 * Pick the version for a channel. Stable never selects a
 * pre-release; pre-release selects the newest of either kind (so a
 * stable release newer than the last pre-release wins, as in VS
 * Code). A channel with nothing to offer is named, not guessed.
 */
export function selectExtensionVersion(
  listing: MarketplaceListing,
  channel: ExtensionChannel,
): VersionSelection {
  const latestStable = listing.versions.find((v) => !v.prerelease) ?? null;
  const latestPrerelease = listing.versions.find((v) => v.prerelease) ?? null;
  const issues: MarketplaceTrustIssue[] = [];
  let selected: MarketplaceVersion | null;
  if (channel === 'stable') {
    selected = latestStable;
    if (!selected) {
      issues.push(
        issue('no-stable-version', `Listing ${listing.id} has no stable version`, listing.id),
      );
    }
  } else {
    selected =
      latestStable && latestPrerelease
        ? (compareExtensionVersions(latestStable.version, latestPrerelease.version) ?? 0) >= 0
          ? latestStable
          : latestPrerelease
        : (latestPrerelease ?? latestStable);
    if (!latestPrerelease) {
      issues.push(
        issue(
          'no-prerelease-version',
          `Listing ${listing.id} publishes no pre-release version`,
          listing.id,
        ),
      );
    }
  }
  return {
    channel,
    selected,
    latestStable,
    latestPrerelease,
    newerPrereleaseAvailable:
      latestStable !== null &&
      latestPrerelease !== null &&
      (compareExtensionVersions(latestPrerelease.version, latestStable.version) ?? 0) > 0,
    issues,
  };
}

export interface ChannelSwitchPlan {
  from: ExtensionChannel;
  to: ExtensionChannel;
  /** Version the switch installs, null when the switch is refused. */
  target: MarketplaceVersion | null;
  /** True when switching moves to an older version (downgrade). */
  downgrade: boolean;
  issues: MarketplaceTrustIssue[];
}

/**
 * Plan `Switch to Pre-Release Version` / `Switch to Release
 * Version` for an installed extension. Switching to the channel
 * already in use, or to a channel with no version, is refused by
 * name; switching back to stable from a newer pre-release is a
 * named downgrade the surface confirms.
 */
export function planChannelSwitch(
  listing: MarketplaceListing,
  installedVersion: string,
  installedPrerelease: boolean,
  to: ExtensionChannel,
): ChannelSwitchPlan {
  const from: ExtensionChannel = installedPrerelease ? 'prerelease' : 'stable';
  const issues: MarketplaceTrustIssue[] = [];
  if (from === to) {
    issues.push(
      issue(
        'already-on-channel',
        `Listing ${listing.id} is already on the ${to} channel`,
        listing.id,
      ),
    );
    return { from, to, target: null, downgrade: false, issues };
  }
  const selection = selectExtensionVersion(listing, to);
  issues.push(...selection.issues);
  const target = selection.selected;
  if (!target || (to === 'prerelease' && !selection.latestPrerelease)) {
    return { from, to, target: null, downgrade: false, issues };
  }
  const order = compareExtensionVersions(target.version, installedVersion);
  return { from, to, target, downgrade: order !== null && order < 0, issues };
}

export interface MarketplaceDisplayRow {
  id: string;
  displayName: string;
  publisherName: string;
  publisherDisplayName: string;
  badges: string[];
  trustLevel: PublisherTrustLevel;
  installGate: InstallGate;
  /** Selected version for the requested channel, when one exists. */
  version: string | null;
  prerelease: boolean;
  newerPrereleaseAvailable: boolean;
  stars: Array<'full' | 'half' | 'empty'>;
  /** `4.5 (1.2K)` or `No ratings`. */
  ratingText: string;
  /** `1.2M downloads`, or null when the count is unknown. */
  downloadsText: string | null;
  warnings: MarketplaceTrustIssue[];
}

/** The row a marketplace list/detail surface renders for a listing. */
export function marketplaceDisplayRow(
  listing: MarketplaceListing,
  options: PublisherTrustOptions & { channel?: ExtensionChannel | undefined } = {},
): MarketplaceDisplayRow {
  const trust = assessPublisherTrust(listing, options);
  const selection = selectExtensionVersion(listing, options.channel ?? 'stable');
  const badges = [...trust.badges];
  if (selection.selected?.prerelease) badges.push('Pre-Release');
  return {
    id: listing.id,
    displayName: listing.displayName,
    publisherName: listing.publisher.name,
    publisherDisplayName: listing.publisher.displayName,
    badges,
    trustLevel: trust.level,
    installGate: trust.installGate,
    version: selection.selected?.version ?? null,
    prerelease: selection.selected?.prerelease ?? false,
    newerPrereleaseAvailable: selection.newerPrereleaseAvailable,
    stars: ratingStars(listing.ratingAverage),
    ratingText:
      listing.ratingAverage === null
        ? 'No ratings'
        : `${listing.ratingAverage.toFixed(1)} (${formatCompactCount(listing.ratingCount)})`,
    downloadsText:
      listing.downloads === null ? null : `${formatCompactCount(listing.downloads)} downloads`,
    warnings: [...trust.warnings, ...selection.issues],
  };
}

export interface MarketplaceTrustQuery extends PublisherTrustOptions {
  channel?: ExtensionChannel | undefined;
  verifiedOnly?: boolean | undefined;
  minRating?: number | undefined;
  sort?: 'downloads' | 'rating' | 'trust' | 'name' | undefined;
}

/**
 * Normalise raw listings, drop the unusable ones with their named
 * issues, filter and sort the display rows. Rating sort weights
 * the average by rating count so one 5-star rating cannot outrank
 * a well-established 4.8.
 */
export function queryMarketplaceTrust(
  rawListings: unknown[],
  query: MarketplaceTrustQuery = {},
): { rows: MarketplaceDisplayRow[]; issues: MarketplaceTrustIssue[] } {
  const issues: MarketplaceTrustIssue[] = [];
  const listings: MarketplaceListing[] = [];
  for (const raw of rawListings) {
    const parsed = parseMarketplaceListing(raw);
    issues.push(...parsed.issues);
    if (parsed.listing) listings.push(parsed.listing);
  }
  const filtered = listings.filter((listing) => {
    if (query.verifiedOnly && !listing.publisher.verified) return false;
    if (
      query.minRating !== undefined &&
      (listing.ratingAverage === null || listing.ratingAverage < query.minRating)
    ) {
      return false;
    }
    return true;
  });
  const byId = new Map(filtered.map((listing) => [listing.id, listing]));
  const rows = filtered.map((listing) => marketplaceDisplayRow(listing, query));
  const sort = query.sort ?? 'downloads';
  rows.sort((a, b) => {
    const la = byId.get(a.id);
    const lb = byId.get(b.id);
    if (!la || !lb) return 0;
    if (sort === 'name') return a.displayName.localeCompare(b.displayName);
    if (sort === 'rating') {
      const score = (l: MarketplaceListing) =>
        l.ratingAverage === null ? -1 : l.ratingAverage * Math.log10(l.ratingCount + 10);
      return score(lb) - score(la);
    }
    if (sort === 'trust') {
      const rank = (row: MarketplaceDisplayRow) =>
        row.trustLevel === 'verified' ? 0 : row.trustLevel === 'unverified' ? 1 : 2;
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
    }
    return (lb.downloads ?? -1) - (la.downloads ?? -1);
  });
  return { rows, issues };
}

export interface MarketplaceTrustSurfaceInput {
  listings: unknown[];
  query?: MarketplaceTrustQuery | undefined;
  /** Optional channel-switch plan for one installed extension. */
  switchRequest?:
    | {
        id: string;
        installedVersion: string;
        installedPrerelease: boolean;
        to: ExtensionChannel;
      }
    | undefined;
}

/** Aggregated surface plan behind `settings.extensionsMarketplaceTrust`. */
export function planMarketplaceTrustSurface(input: MarketplaceTrustSurfaceInput): {
  rows: MarketplaceDisplayRow[];
  issues: MarketplaceTrustIssue[];
  channelSwitch: ChannelSwitchPlan | null;
} {
  const { rows, issues } = queryMarketplaceTrust(input.listings, input.query ?? {});
  let channelSwitch: ChannelSwitchPlan | null = null;
  if (input.switchRequest) {
    const request = input.switchRequest;
    const parsed = input.listings
      .map((raw) => parseMarketplaceListing(raw).listing)
      .find((listing) => listing?.id === request.id);
    if (parsed) {
      channelSwitch = planChannelSwitch(
        parsed,
        request.installedVersion,
        request.installedPrerelease,
        request.to,
      );
    } else {
      issues.push(
        issue('invalid-listing', `Switch target ${request.id} is not a usable listing`, request.id),
      );
    }
  }
  return { rows, issues, channelSwitch };
}
