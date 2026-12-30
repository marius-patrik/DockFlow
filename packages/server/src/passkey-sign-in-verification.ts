/**
 * Passkey sign-in verification verdict (verify passkey sign-in
 * on desktop; issue #255). The desktop ceremony itself needs
 * a human with an authenticator on the enrolled origin — no test or
 * harness can honestly claim it happened. This pure verdict keeps
 * that line exact: every automatable precondition (server RP config
 * resolved, ceremony origin matches this page, secure context,
 * WebAuthn present, a passkey actually enrolled) is a named check,
 * `ready` means only "run the ceremony now", and `verified` is
 * reachable solely when a real ceremony success (credential id +
 * timestamp) is supplied as a fact. `liveVerified` mirrors that, so
 * reports built on this verdict cannot drift into claiming a live
 * sign-in that never ran.
 */
import type { PasskeyConfig } from './resolve-passkey-config';

export interface PasskeyCeremonyResult {
  outcome: 'success' | 'cancelled' | 'failed';
  /** Credential id from a successful assertion; required for success. */
  credentialId?: string | undefined;
  /** ISO timestamp of the ceremony; required for success. */
  at?: string | undefined;
  message?: string | undefined;
}

export interface PasskeySignInFacts {
  /** Resolved server config; undefined means passkeys are off. */
  config: PasskeyConfig | undefined;
  /** `window.location.origin` of the page attempting sign-in. */
  currentOrigin: string;
  isSecureContext: boolean;
  hasPublicKeyCredential: boolean;
  /** Enrolled passkeys on the account; null when not queried. */
  enrolledPasskeyCount: number | null;
  /** The ceremony that was actually run, or null if none ran yet. */
  ceremony: PasskeyCeremonyResult | null;
}

export interface PasskeySignInCheck {
  id:
    | 'server-configured'
    | 'origin-accepted'
    | 'secure-context'
    | 'webauthn-supported'
    | 'passkey-enrolled'
    | 'ceremony';
  ok: boolean;
  detail: string;
}

export interface PasskeySignInVerification {
  status: 'verified' | 'ready' | 'blocked' | 'failed';
  /** True only when a real ceremony success was supplied. */
  liveVerified: boolean;
  checks: PasskeySignInCheck[];
  /** The exact next human/automated step for this verdict. */
  nextStep: string;
}

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, '');
}

export function passkeySignInVerification(facts: PasskeySignInFacts): PasskeySignInVerification {
  const currentOrigin = normalizeOrigin(facts.currentOrigin);
  const ceremonyOrigins = (facts.config?.origins ?? []).map(normalizeOrigin);
  const checks: PasskeySignInCheck[] = [
    {
      id: 'server-configured',
      ok: facts.config !== undefined && ceremonyOrigins.length > 0,
      detail: facts.config
        ? `RP ID ${facts.config.rpId} (${facts.config.source}), origins ${ceremonyOrigins.join(', ')}`
        : 'no RP ID/origin resolved: set PASSKEY_RP_ID + PASSKEY_ORIGIN or serve one https origin',
    },
    {
      id: 'origin-accepted',
      ok: ceremonyOrigins.includes(currentOrigin),
      detail: ceremonyOrigins.includes(currentOrigin)
        ? `${currentOrigin} is a ceremony origin`
        : `sign in from ${ceremonyOrigins.join(', ') || '(none configured)'}, not ${currentOrigin}`,
    },
    {
      id: 'secure-context',
      ok: facts.isSecureContext,
      detail: facts.isSecureContext
        ? 'secure context'
        : `passkeys need https (or localhost); this page is ${currentOrigin}`,
    },
    {
      id: 'webauthn-supported',
      ok: facts.hasPublicKeyCredential,
      detail: facts.hasPublicKeyCredential
        ? 'PublicKeyCredential available'
        : 'browser exposes no WebAuthn; use a current Chrome, Edge, Safari or Firefox',
    },
    {
      id: 'passkey-enrolled',
      ok: facts.enrolledPasskeyCount === null || facts.enrolledPasskeyCount > 0,
      detail:
        facts.enrolledPasskeyCount === null
          ? 'enrolment not queried (sign-in ceremony will prove it)'
          : facts.enrolledPasskeyCount > 0
            ? `${facts.enrolledPasskeyCount} passkey(s) enrolled`
            : 'no passkey enrolled on this account yet (enrol first)',
    },
  ];
  const preconditionsOk = checks.every((check) => check.ok);

  if (facts.ceremony?.outcome === 'success') {
    const proven =
      preconditionsOk &&
      Boolean(facts.ceremony.credentialId) &&
      Boolean(facts.ceremony.at) &&
      facts.enrolledPasskeyCount !== 0;
    checks.push({
      id: 'ceremony',
      ok: proven,
      detail: proven
        ? `assertion accepted for credential ${facts.ceremony.credentialId} at ${facts.ceremony.at}`
        : 'success claimed without credential id, timestamp, enrolment or matching origin',
    });
    return proven
      ? {
          status: 'verified',
          liveVerified: true,
          checks,
          nextStep: 'none: desktop passkey sign-in is verified',
        }
      : {
          status: 'failed',
          liveVerified: false,
          checks,
          nextStep: 're-run the ceremony on the ceremony origin and record its result',
        };
  }

  if (facts.ceremony) {
    checks.push({
      id: 'ceremony',
      ok: false,
      detail:
        facts.ceremony.outcome === 'cancelled'
          ? 'ceremony cancelled or timed out by the user'
          : `ceremony failed${facts.ceremony.message ? `: ${facts.ceremony.message}` : ''}`,
    });
    return {
      status: 'failed',
      liveVerified: false,
      checks,
      nextStep: `retry sign-in at ${ceremonyOrigins[0] ?? currentOrigin} and complete the authenticator prompt`,
    };
  }

  checks.push({
    id: 'ceremony',
    ok: false,
    detail: 'no sign-in ceremony has run yet (live-unverified)',
  });
  return preconditionsOk
    ? {
        status: 'ready',
        liveVerified: false,
        checks,
        nextStep:
          `on the desktop open ${ceremonyOrigins[0] ?? currentOrigin} signed out, ` +
          'choose passkey sign-in, and complete the Windows Hello / authenticator ceremony',
      }
    : {
        status: 'blocked',
        liveVerified: false,
        checks,
        nextStep: `fix: ${checks
          .filter((check) => !check.ok && check.id !== 'ceremony')
          .map((check) => check.detail)
          .join('; ')}`,
      };
}
