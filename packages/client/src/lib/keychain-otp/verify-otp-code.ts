import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { OtpSecretConfig } from '../keychain-types';
import { otpCode } from './otp-code';

export type OtpCodeVerdict =
  { status: 'match'; offset: -1 | 0 | 1 } | { status: 'mismatch' } | { status: 'invalid-secret' };

/**
 * Check a code the user typed from their authenticator against this
 * config, so enrolment can be proven before the item is saved. TOTP
 * accepts the neighbouring time steps (clock skew between devices);
 * HOTP checks the current counter without advancing it. Spaces in the
 * typed code are ignored, matching the grouped display format.
 */
export function verifyOtpCode(
  config: OtpSecretConfig,
  entered: string,
  timestamp = Date.now(),
): OtpCodeVerdict {
  const candidate = entered.replace(/\s+/g, '');
  if (!candidate) return { status: 'mismatch' };
  try {
    if (config.kind === 'hotp') {
      return otpCode(config, timestamp) === candidate
        ? { status: 'match', offset: 0 }
        : { status: 'mismatch' };
    }
    const stepMs = config.period * 1000;
    for (const offset of [0, -1, 1] as const) {
      if (otpCode(config, timestamp + offset * stepMs) === candidate) {
        return { status: 'match', offset };
      }
    }
    return { status: 'mismatch' };
  } catch (error) {
    ignoreCaughtError(
      'verify otp code',
      error,
      'an undecodable secret is reported as invalid-secret to the caller',
    );
    return { status: 'invalid-secret' };
  }
}
