import { describe, expect, test } from 'bun:test';
import {
  assessPublisherTrust,
  compareExtensionVersions,
  formatCompactCount,
  marketplaceDisplayRow,
  parseMarketplaceListing,
  planChannelSwitch,
  planMarketplaceTrustSurface,
  queryMarketplaceTrust,
  ratingStars,
  selectExtensionVersion,
} from '../../../packages/client/src/lib/vscode-marketplace-trust';

const verifiedListing = {
  id: 'ms-python.python',
  displayName: 'Python',
  publisher: {
    name: 'ms-python',
    displayName: 'Microsoft',
    verified: true,
    domain: 'microsoft.com',
    domainVerified: true,
  },
  versions: [
    { version: '2026.1.0', prerelease: false },
    { version: '2026.3.0', prerelease: true },
    { version: '2026.2.0', prerelease: false },
  ],
  rating: { average: 4.5, count: 1234 },
  downloads: 1_234_567,
  categories: ['Programming Languages'],
  license: 'MIT',
  repository: 'https://example.invalid/python',
};

function listing(raw: unknown) {
  const parsed = parseMarketplaceListing(raw);
  if (!parsed.listing) throw new Error(`unusable listing: ${JSON.stringify(parsed.issues)}`);
  return parsed.listing;
}

describe('VS Code marketplace trust (PLAN row 49)', () => {
  test('normalises a verified listing, versions sorted newest first', () => {
    const { listing: parsed, issues } = parseMarketplaceListing(verifiedListing);
    expect(issues).toEqual([]);
    expect(parsed?.versions.map((v) => v.version)).toEqual(['2026.3.0', '2026.2.0', '2026.1.0']);
    expect(parsed?.publisher.verified).toBe(true);
    expect(parsed?.ratingAverage).toBe(4.5);
  });

  test('malformed listings are refused or nulled by name, never coerced', () => {
    expect(parseMarketplaceListing(null).listing).toBeNull();
    expect(parseMarketplaceListing({ id: 'no-dot' }).issues[0]?.code).toBe('invalid-extension-id');
    const noPublisher = parseMarketplaceListing({ id: 'acme.tools', versions: [] });
    expect(noPublisher.listing).toBeNull();
    expect(noPublisher.issues.map((i) => i.code)).toContain('invalid-publisher');
    const badFields = parseMarketplaceListing({
      ...verifiedListing,
      rating: { average: 9, count: -1 },
      downloads: -5,
      lastUpdated: 'not-a-date',
      versions: [
        { version: '1.0.0' },
        { version: '1.0.0', prerelease: true },
        { version: 'banana' },
        { version: '2.0.0-beta.1', prerelease: false },
      ],
    });
    expect(badFields.listing?.ratingAverage).toBeNull();
    expect(badFields.listing?.downloads).toBeNull();
    const codes = badFields.issues.map((i) => i.code);
    expect(codes).toContain('invalid-rating');
    expect(codes).toContain('invalid-downloads');
    expect(codes).toContain('invalid-date');
    expect(codes).toContain('duplicate-version');
    expect(codes).toContain('invalid-version');
    expect(codes).toContain('prerelease-flag-mismatch');
    const noVersions = parseMarketplaceListing({ ...verifiedListing, versions: [] });
    expect(noVersions.listing).toBeNull();
    expect(noVersions.issues.map((i) => i.code)).toContain('no-valid-versions');
  });

  test('publisher mismatches and verification inconsistencies are named', () => {
    const parsed = parseMarketplaceListing({
      ...verifiedListing,
      publisher: { name: 'someone-else', verified: true, domainVerified: false },
    });
    const codes = parsed.issues.map((i) => i.code);
    expect(codes).toContain('publisher-id-mismatch');
    expect(codes).toContain('verified-without-domain');
    const domainOnly = parseMarketplaceListing({
      ...verifiedListing,
      publisher: { name: 'ms-python', verified: false, domain: 'x.dev', domainVerified: true },
    });
    expect(domainOnly.issues.map((i) => i.code)).toContain('domain-verified-not-verified');
    // A verified domain alone does not earn the badge.
    if (!domainOnly.listing) throw new Error('unusable');
    expect(assessPublisherTrust(domainOnly.listing).badges).toEqual([]);
  });

  test('semver ordering incl. pre-release identifiers, null when invalid', () => {
    expect(compareExtensionVersions('1.0.0', '1.0.0-alpha')).toBe(1);
    expect(compareExtensionVersions('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
    expect(compareExtensionVersions('1.0.0-alpha.1', '1.0.0-alpha.beta')).toBe(-1);
    expect(compareExtensionVersions('1.0.0-beta.2', '1.0.0-beta.11')).toBe(-1);
    expect(compareExtensionVersions('2.0.0', '10.0.0')).toBe(-1);
    expect(compareExtensionVersions('1.0.0+build', '1.0.0')).toBe(0);
    expect(compareExtensionVersions('banana', '1.0.0')).toBeNull();
  });

  test('stable channel never selects a pre-release; pre-release takes newest', () => {
    const parsed = listing(verifiedListing);
    const stable = selectExtensionVersion(parsed, 'stable');
    expect(stable.selected?.version).toBe('2026.2.0');
    expect(stable.newerPrereleaseAvailable).toBe(true);
    const pre = selectExtensionVersion(parsed, 'prerelease');
    expect(pre.selected?.version).toBe('2026.3.0');
    expect(pre.selected?.prerelease).toBe(true);
    // A stable release newer than the last pre-release wins both channels.
    const caughtUp = listing({
      ...verifiedListing,
      versions: [
        { version: '3.0.0', prerelease: false },
        { version: '3.0.0-beta', prerelease: true },
      ],
    });
    expect(selectExtensionVersion(caughtUp, 'prerelease').selected?.version).toBe('3.0.0');
    expect(selectExtensionVersion(caughtUp, 'stable').newerPrereleaseAvailable).toBe(false);
    const preOnly = listing({
      ...verifiedListing,
      versions: [{ version: '0.1.0', prerelease: true }],
    });
    const noStable = selectExtensionVersion(preOnly, 'stable');
    expect(noStable.selected).toBeNull();
    expect(noStable.issues.map((i) => i.code)).toContain('no-stable-version');
  });

  test('channel switch plans name refusals and downgrades', () => {
    const parsed = listing(verifiedListing);
    const toPre = planChannelSwitch(parsed, '2026.2.0', false, 'prerelease');
    expect(toPre.target?.version).toBe('2026.3.0');
    expect(toPre.downgrade).toBe(false);
    const back = planChannelSwitch(parsed, '2026.3.0', true, 'stable');
    expect(back.target?.version).toBe('2026.2.0');
    expect(back.downgrade).toBe(true);
    const same = planChannelSwitch(parsed, '2026.2.0', false, 'stable');
    expect(same.target).toBeNull();
    expect(same.issues.map((i) => i.code)).toContain('already-on-channel');
    const stableOnly = listing({ ...verifiedListing, versions: [{ version: '1.0.0' }] });
    const noPre = planChannelSwitch(stableOnly, '1.0.0', false, 'prerelease');
    expect(noPre.target).toBeNull();
    expect(noPre.issues.map((i) => i.code)).toContain('no-prerelease-version');
  });

  test('trust assessment: badge, blocked, lookalike, policy, warnings', () => {
    const parsed = listing(verifiedListing);
    const trust = assessPublisherTrust(parsed, { knownPublishers: ['ms-python'] });
    expect(trust.level).toBe('verified');
    expect(trust.badges).toEqual(['Verified Publisher']);
    expect(trust.installGate).toBe('allow');
    expect(trust.warnings).toEqual([]);

    const blocked = assessPublisherTrust(parsed, { blockedPublishers: ['MS-Python'] });
    expect(blocked.level).toBe('blocked');
    expect(blocked.installGate).toBe('refuse');
    expect(blocked.warnings.map((w) => w.code)).toContain('blocked-publisher');

    const lookalike = listing({
      ...verifiedListing,
      id: 'ms-pyth0n.python',
      publisher: { name: 'ms-pyth0n', verified: false },
      license: undefined,
      repository: undefined,
      rating: { average: 1.5, count: 40 },
    });
    const flagged = assessPublisherTrust(lookalike, { knownPublishers: ['ms-python'] });
    expect(flagged.lookalikeOf).toBe('ms-python');
    expect(flagged.installGate).toBe('confirm');
    const codes = flagged.warnings.map((w) => w.code);
    expect(codes).toContain('publisher-lookalike');
    expect(codes).toContain('unverified-publisher');
    expect(codes).toContain('no-repository');
    expect(codes).toContain('no-license');
    expect(codes).toContain('low-rating');

    const policy = assessPublisherTrust(lookalike, { requireVerifiedPublisher: true });
    expect(policy.installGate).toBe('refuse');
    expect(policy.warnings.map((w) => w.code)).toContain('verified-required');
    // The known publisher itself is never its own lookalike.
    expect(
      assessPublisherTrust(parsed, { knownPublishers: ['ms-python'] }).lookalikeOf,
    ).toBeUndefined();
  });

  test('rating/downloads display formatting', () => {
    expect(formatCompactCount(999)).toBe('999');
    expect(formatCompactCount(1200)).toBe('1.2K');
    expect(formatCompactCount(1_000_000)).toBe('1M');
    expect(formatCompactCount(1_234_567)).toBe('1.2M');
    expect(formatCompactCount(2_500_000_000)).toBe('2.5B');
    expect(ratingStars(4.5)).toEqual(['full', 'full', 'full', 'full', 'half']);
    expect(ratingStars(4.74)).toEqual(['full', 'full', 'full', 'full', 'half']);
    expect(ratingStars(4.75)).toEqual(['full', 'full', 'full', 'full', 'full']);
    expect(ratingStars(null)).toEqual(['empty', 'empty', 'empty', 'empty', 'empty']);
    const row = marketplaceDisplayRow(listing(verifiedListing));
    expect(row.badges).toEqual(['Verified Publisher']);
    expect(row.version).toBe('2026.2.0');
    expect(row.ratingText).toBe('4.5 (1.2K)');
    expect(row.downloadsText).toBe('1.2M downloads');
    expect(row.newerPrereleaseAvailable).toBe(true);
    const preRow = marketplaceDisplayRow(listing(verifiedListing), { channel: 'prerelease' });
    expect(preRow.badges).toContain('Pre-Release');
    const unrated = marketplaceDisplayRow(
      listing({ ...verifiedListing, rating: undefined, downloads: undefined }),
    );
    expect(unrated.ratingText).toBe('No ratings');
    expect(unrated.downloadsText).toBeNull();
  });

  test('query filters, sorts and surfaces issues; surface plan aggregates', () => {
    const small = {
      id: 'acme.tiny',
      displayName: 'Tiny',
      publisher: { name: 'acme', verified: false },
      versions: [{ version: '0.0.1' }],
      rating: { average: 5, count: 1 },
      downloads: 10,
    };
    const { rows, issues } = queryMarketplaceTrust([small, verifiedListing, { id: 'junk' }], {
      sort: 'rating',
    });
    expect(rows.map((r) => r.id)).toEqual(['ms-python.python', 'acme.tiny']);
    expect(issues.map((i) => i.code)).toContain('invalid-extension-id');
    const verifiedOnly = queryMarketplaceTrust([small, verifiedListing], {
      verifiedOnly: true,
    });
    expect(verifiedOnly.rows.map((r) => r.id)).toEqual(['ms-python.python']);
    const minRating = queryMarketplaceTrust([small, verifiedListing], { minRating: 4.6 });
    expect(minRating.rows.map((r) => r.id)).toEqual(['acme.tiny']);
    const surface = planMarketplaceTrustSurface({
      listings: [verifiedListing],
      switchRequest: {
        id: 'ms-python.python',
        installedVersion: '2026.2.0',
        installedPrerelease: false,
        to: 'prerelease',
      },
    });
    expect(surface.rows).toHaveLength(1);
    expect(surface.channelSwitch?.target?.version).toBe('2026.3.0');
    const missing = planMarketplaceTrustSurface({
      listings: [],
      switchRequest: {
        id: 'acme.gone',
        installedVersion: '1.0.0',
        installedPrerelease: false,
        to: 'stable',
      },
    });
    expect(missing.channelSwitch).toBeNull();
    expect(missing.issues.map((i) => i.code)).toContain('invalid-listing');
  });
});
