import { describe, expect, test } from 'bun:test';
import {
  assessGithubPatExpiration,
  GITHUB_PAT_EXPIRING_SOON_DAYS,
} from '../../../packages/client/src/lib/github-pat/github-pat-expiration';

const NOW = new Date('2026-12-30T10:00:00.000Z');

describe('assessGithubPatExpiration (PLAN row 57)', () => {
  test('absent header is a token with no expiration', () => {
    for (const header of [null, undefined, '', '  ']) {
      expect(assessGithubPatExpiration(header, NOW)).toEqual({
        kind: 'no-expiry',
        expiresAt: null,
        expired: false,
        expiringSoon: false,
        daysRemaining: null,
      });
    }
  });

  test("GitHub's header shape parses to the exact instant", () => {
    const result = assessGithubPatExpiration('2027-06-30 23:59:59 UTC', NOW);
    expect(result.kind).toBe('expires');
    expect(result.expiresAt).toBe('2027-06-30T23:59:59.000Z');
    expect(result.expired).toBe(false);
    expect(result.expiringSoon).toBe(false);
    expect(result.daysRemaining).toBe(183);
  });

  test('ISO 8601 with an offset normalises to UTC', () => {
    const result = assessGithubPatExpiration('2027-01-20T12:00:00+01:00', NOW);
    expect(result.expiresAt).toBe('2027-01-20T11:00:00.000Z');
    expect(result.expiringSoon).toBe(false);
  });

  test('expiring inside the window is named, boundary inclusive', () => {
    const boundary = new Date(NOW.getTime() + GITHUB_PAT_EXPIRING_SOON_DAYS * 86_400_000);
    const atBoundary = assessGithubPatExpiration(
      boundary
        .toISOString()
        .replace('T', ' ')
        .replace(/\.\d{3}Z$/, ' UTC'),
      NOW,
    );
    expect(atBoundary.expiringSoon).toBe(true);
    expect(atBoundary.daysRemaining).toBe(GITHUB_PAT_EXPIRING_SOON_DAYS);

    const soon = assessGithubPatExpiration('2027-01-05 10:00:00 UTC', NOW);
    expect(soon.expiringSoon).toBe(true);
    expect(soon.expired).toBe(false);
    expect(soon.daysRemaining).toBe(6);
  });

  test('a past expiration is expired, never expiring-soon', () => {
    const result = assessGithubPatExpiration('2026-12-29 10:00:00 UTC', NOW);
    expect(result.kind).toBe('expires');
    expect(result.expired).toBe(true);
    expect(result.expiringSoon).toBe(false);
    expect(result.daysRemaining).toBe(-1);
  });

  test('present but unparseable is unknown, never no-expiry', () => {
    for (const header of [
      'soon',
      '2027-02-31 00:00:00 UTC',
      '31/01/2027',
      '2027-13-01 00:00:00 UTC',
    ]) {
      const result = assessGithubPatExpiration(header, NOW);
      expect(result.kind).toBe('unknown');
      expect(result.expiresAt).toBeNull();
      expect(result.expired).toBe(false);
    }
  });
});
