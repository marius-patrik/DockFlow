/**
 * Personal access token expiration (PLAN row 57,
 * .agents/notes/requirements/github.md §1). GitHub has no user-token
 * API to list/create/revoke PATs, but every authenticated response
 * for an expiring token carries a
 * `github-authentication-token-expiration` header (for example
 * `2027-01-31 23:59:59 UTC`); a token with no expiration omits it.
 * Dockflow previously discarded that header, so a PAT connected
 * days before it died looked identical to a non-expiring one until
 * panels started failing. This assessment is the honest readout:
 * absent header is `no-expiry`, a parseable header is `expires`
 * with expired / expiring-soon named, and a present-but-unparseable
 * header is `unknown` — never silently reported as no expiry.
 * The token itself is never an input here.
 */

/** A PAT expiring within this window is named expiring-soon. */
export const GITHUB_PAT_EXPIRING_SOON_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/** GitHub's header shape, plus ISO 8601 with an explicit offset. */
const EXPIRATION_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*(UTC|Z|[+-]\d{2}:?\d{2})?$/;

export type GithubPatExpiration =
  | {
      kind: 'no-expiry';
      expiresAt: null;
      expired: false;
      expiringSoon: false;
      daysRemaining: null;
    }
  | {
      kind: 'unknown';
      expiresAt: null;
      expired: false;
      expiringSoon: false;
      daysRemaining: null;
    }
  | {
      kind: 'expires';
      /** Expiration instant, ISO 8601 UTC. */
      expiresAt: string;
      expired: boolean;
      /** Not yet expired, but inside the expiring-soon window. */
      expiringSoon: boolean;
      /** Whole days until expiration, rounded up; negative once past. */
      daysRemaining: number;
    };

function parseExpirationHeader(header: string): Date | null {
  const match = EXPIRATION_PATTERN.exec(header.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second, zone] = match;
  const offset =
    !zone || zone === 'UTC' || zone === 'Z'
      ? 'Z'
      : zone.length === 5
        ? `${zone.slice(0, 3)}:${zone.slice(3)}`
        : zone;
  const parsed = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`);
  if (Number.isNaN(parsed.getTime())) return null;
  // Reject rollover dates (2027-02-31) that Date would silently move.
  if (offset === 'Z') {
    const same =
      parsed.getUTCFullYear() === Number(year) &&
      parsed.getUTCMonth() + 1 === Number(month) &&
      parsed.getUTCDate() === Number(day) &&
      parsed.getUTCHours() === Number(hour) &&
      parsed.getUTCMinutes() === Number(minute) &&
      parsed.getUTCSeconds() === Number(second);
    if (!same) return null;
  }
  return parsed;
}

export function assessGithubPatExpiration(
  header: string | null | undefined,
  now: Date,
): GithubPatExpiration {
  if (header == null || header.trim() === '') {
    return {
      kind: 'no-expiry',
      expiresAt: null,
      expired: false,
      expiringSoon: false,
      daysRemaining: null,
    };
  }
  const expires = parseExpirationHeader(header);
  if (!expires) {
    return {
      kind: 'unknown',
      expiresAt: null,
      expired: false,
      expiringSoon: false,
      daysRemaining: null,
    };
  }
  const remainingMs = expires.getTime() - now.getTime();
  const expired = remainingMs <= 0;
  return {
    kind: 'expires',
    expiresAt: expires.toISOString(),
    expired,
    expiringSoon: !expired && remainingMs <= GITHUB_PAT_EXPIRING_SOON_DAYS * DAY_MS,
    daysRemaining: Math.ceil(remainingMs / DAY_MS),
  };
}
